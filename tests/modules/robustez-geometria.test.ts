import { assert, describe, igual, test } from '../runner';
import { crearViewport } from '../../src/engine/scene/viewport-utils';
import { construirObjeto } from '../../src/engine/parsing/construirObjeto';
import { crearProveedor } from '../../src/engine/app/composicion';
import type { Geometria, Viewport } from '../../src/engine/contracts';
import { reducirPotenciaNula } from '../../src/engine/analysis/potenciaNula';
import { crearFuncionReal } from '../../src/engine/fields/funcionRealMathjs';
import { semillasDeDominioPolinomico } from '../../src/math/semillasGeometricas';

function geometria(source: string, vp: Viewport, pasada: 'interactiva' | 'final'): Geometria {
  return crearProveedor(construirObjeto(source, 'regresion')).geometria(vp,
    { desviacionMaxPx: .5, pasoMaxPx: 2, pasada });
}
function extremos(g: Geometria): [number, number] {
  let min = Infinity, max = -Infinity;
  for (const r of g.ramas) for (let k = 1; k < r.puntos.length; k += 2) {
    min = Math.min(min, r.puntos[k]); max = Math.max(max, r.puntos[k]);
  }
  return [min, max];
}
function cubre(g: Geometria, inferior: number, superior: number): boolean {
  return g.ramas.some(r => {
    let min = Infinity, max = -Infinity;
    for (let k = 1; k < r.puntos.length; k += 2) {
      min = Math.min(min, r.puntos[k]); max = Math.max(max, r.puntos[k]);
    }
    return min <= inferior && max >= superior;
  });
}
describe('Geometría: extremos estrechos y transiciones continuas', () => {
  for (const pasada of ['interactiva', 'final'] as const) {
    for (const [ancho, alto] of [[768, 261], [360, 640]]) {
      const vp = crearViewport([-8, 8], [-7, 7], ancho, alto, 1);
      for (const centro of [.123, -.317]) {
        for (const [nombre, source, minimo] of [
          ['parábola', `1000000*(x-(${centro}))^2`, true],
          ['V', `1000000*abs(x-(${centro}))`, true],
          ['valle', `1-exp(-1000000*(x-(${centro}))^2)`, true],
          ['pico', `exp(-1000000*(x-(${centro}))^2)`, false],
          ['arco', `sqrt(1-1000000*(x-(${centro}))^2)`, false],
        ] as const) test(`${nombre} @ ${centro}, ${ancho}×${alto}, ${pasada}`, () => {
          const g = geometria(source, vp, pasada), [min, max] = extremos(g);
          assert(minimo ? min < .01 : max > .99, `alcanza el extremo: ${min}, ${max}`);
          igual(g.asintotas.length, 0, 'no inventa polos');
          assert(cubre(g, minimo ? .01 : .1, minimo ? .9 : .99), 'el detalle conserva ambos niveles en una rama');
        });
      }
      test(`recta muy empinada, ${ancho}×${alto}, ${pasada}`, () => {
        const g = geometria('1000000000000*(x-0.123)', vp, pasada);
        assert(cubre(g, -7, 7), 'una rama cruza toda la vista');
        igual(g.asintotas.length, 0, 'la recta no tiene polos');
      });
      test(`atan muy empinada, ${ancho}×${alto}, ${pasada}`, () => {
        const g = geometria('atan(1000000000000*(x-0.123))', vp, pasada);
        assert(cubre(g, -1.5, 1.5), 'la transición está conectada');
        igual(g.asintotas.length, 0, 'la transición no tiene polos');
      });
    }
    test(`polos y saltos siguen separados, ${pasada}`, () => {
      const vp = crearViewport([-8, 8], [-7, 7], 768, 261, 1);
      for (const source of ['1/(x-0.123)', '1/(x-0.123)^2', 'floor(x)', 'ceil(x)', 'sign(x-0.123)']) {
        const g = geometria(source, vp, pasada);
        for (const r of g.ramas) for (let k = 0; k + 3 < r.puntos.length; k += 2) {
          if (source.startsWith('1/')) assert(!(r.puntos[k] < .123 && r.puntos[k+2] > .123), `${source}: no une lados del polo`);
          else assert(Math.abs(r.puntos[k+3]-r.puntos[k+1]) < .1, `${source}: no dibuja escalones verticales`);
        }
      }
    });
    test(`dominios estrechos escritos y combinados, ${pasada}`, () => {
      const vp = crearViewport([-8, 8], [-7, 7], 768, 261, 1);
      const g = geometria('x {0.122 <= x <= 0.124}', vp, pasada);
      assert(g.ramas.length > 0, 'el intervalo escrito aparece aunque no haya muestras base');
      for (const r of g.ramas) for (let k=0; k<r.puntos.length; k+=2)
        assert(r.puntos[k] >= .122 && r.puntos[k] <= .124, 'no amplía el intervalo');
      const acotado = geometria('sqrt(1-1000000*(x-0.123)^2) {x>=0.123}', vp, pasada);
      assert(extremos(acotado)[1] > .99, 'la envoltura conserva las semillas');
      for (const r of acotado.ramas) for (let k=0; k<r.puntos.length; k+=2)
        assert(r.puntos[k] >= .123 && r.puntos[k] <= .124+1e-12, 'respeta ambas condiciones');
      igual(geometria('sqrt(-1-1000000*(x-0.123)^2)', vp, pasada).ramas.length, 0, 'no inventa un dominio real');
      igual(geometria('sqrt(1-1000000*(x-0.123)^2) {x>=1}', vp, pasada).ramas.length, 0, 'la intersección vacía no tiene curvas');
      const invertida = geometria('x(t)=sqrt(1-1000000*(t-0.123)^2)', vp, pasada);
      assert(invertida.ramas.some(r => {
        for(let k=0;k<r.puntos.length;k+=2) if(r.puntos[k]>.99) return true;
        return false;
      }), 'conserva el arco al transponer los ejes');
    });
    test(`polos pequeños y próximos conservan sus dos lados, ${pasada}`, () => {
      const vp = crearViewport([-8, 8], [-7, 7], 768, 261, 1);
      for (const source of ['0.00000001/(x-0.123)^2', '-0.00000001/(x-0.123)^2']) {
        const g = geometria(source, vp, pasada), positivo = !source.startsWith('-');
        assert(g.ramas.some(r => r.puntos[0] < .123 && Array.from(r.puntos).some((v,i) => i%2===1 && (positivo?v>7:v<-7))), 'el lado izquierdo alcanza el borde');
        assert(g.ramas.some(r => r.puntos[0] >= .123 && Array.from(r.puntos).some((v,i) => i%2===1 && (positivo?v>7:v<-7))), 'el lado derecho alcanza el borde');
        if (pasada === 'final') {
          igual(g.asintotas.length, 1, 'un único polo');
          assert(Math.abs(Number(g.asintotas[0].valor)-.123)<1e-10, 'posición correcta');
        }
      }
      if (pasada === 'final') {
        igual(geometria('1/x', vp, pasada).asintotas.length, 1, 'el recíproco no duplica su asíntota');
        const cercanos = geometria('1/((x-0.123)*(x-0.124))', vp, pasada);
        const polos = cercanos.asintotas.filter(a=>a.tipo==='vertical').map(a=>Number(a.valor));
        assert(polos.some(x=>Math.abs(x-.123)<1e-9) && polos.some(x=>Math.abs(x-.124)<1e-9), 'no fusiona polos distintos');
      }
      igual(geometria('exp(1000)/(x-0.123)', vp, pasada).asintotas.length, 0, 'no convierte overflow persistente en un polo');
    });
  }
});

describe('Geometría: conjuntos polinómicos de ceros repetidos', () => {
  for (const pasada of ['interactiva', 'final'] as const) {
    for (const rango of [2,8]) test(`círculo repetido, rango ${rango}, ${pasada}`, () => {
      const vp=crearViewport([-rango,rango],[-rango,rango],768,261,1);
      for (const source of ['(x^2+y^2-1)^2=0', '0=((x^2+y^2-1)^2)^3']) {
        const objeto=construirObjeto(source,'original');
        const g=crearProveedor(objeto).geometria(vp,{desviacionMaxPx:.5,pasoMaxPx:2,pasada});
        igual(objeto.fuente,source,'conserva el objeto original');
        assert(g.ramas.length>0,'el círculo aparece');
        let xMin=Infinity,xMax=-Infinity,yMin=Infinity,yMax=-Infinity;
        for(const r of g.ramas) for(let k=0;k<r.puntos.length;k+=2) {
          const x=r.puntos[k],y=r.puntos[k+1];
          assert(Math.abs(x*x+y*y-1)<.02,'permanece sobre el círculo');
          xMin=Math.min(xMin,x);xMax=Math.max(xMax,x);yMin=Math.min(yMin,y);yMax=Math.max(yMax,y);
          igual(r.objetoId,'original','conserva identidad');
        }
        assert(xMin<-.95&&xMax>.95&&yMin<-.95&&yMax>.95,'cubre las cuatro direcciones');
      }
    });
    test(`recta repetida con recorte, ${pasada}`, () => {
      const vp=crearViewport([-8,8],[-7,7],768,261,1);
      const g=geometria('(x-0.123)^2=0',vp,pasada);
      const intervalos=g.ramas.map(r=> {
        let min=Infinity,max=-Infinity;
        for(let k=1;k<r.puntos.length;k+=2) { min=Math.min(min,r.puntos[k]);max=Math.max(max,r.puntos[k]); }
        return [min,max];
      }).sort((a,b)=>a[0]-b[0]);
      let cubierto=-7;
      for(const [min,max] of intervalos) {
        assert(min<=cubierto+1e-6,'las piezas de la recta no dejan huecos');
        cubierto=Math.max(cubierto,max);
      }
      assert(cubierto>=7,'la recta atraviesa toda la vista');
      for(const r of g.ramas) for(let k=0;k<r.puntos.length;k+=2)
        assert(Math.abs(r.puntos[k]-.123)<1e-5,'posición de la recta');
      const acotada=geometria('(x^2+y^2-1)^2=0 {x>=0}',vp,pasada);
      assert(acotada.ramas.length>0,'el semicírculo aparece');
      for(const r of acotada.ramas) for(let k=0;k<r.puntos.length;k+=2)
        assert(r.puntos[k]>=-1e-12,'conserva el recorte');
    });
  }
  test('la reducción solo acepta potencias polinómicas nulas sin agujeros', () => {
    for(const source of ['(x^2+y^2-1)^2=1','(x^2+y^2-1)^0=0','(x^2+y^2-1)^(-2)=0',
      '(x/x)^2=0','(x^0+y)^2=0','sin(x)^2=0','(x^2+y^2)^0.5=0'])
      igual(reducirPotenciaNula(source),null,source);
    assert(reducirPotenciaNula('(x/2+y/3)^2=0')!==null,'los coeficientes racionales son polinómicos');
  });
  test('las pistas opcionales rechazan expansiones enormes y conservan el evaluador', () => {
    igual(reducirPotenciaNula('(x^1000000+y)^2=0'),null,'no expande un millón de grados');
    igual(reducirPotenciaNula('(x+(((2^16)^16)^16))^2=0'),null,'acota el crecimiento de coeficientes');
    igual(semillasDeDominioPolinomico('sqrt(x^1000000)').length,0,'no expande un radicando enorme');
    const f=crearFuncionReal('sqrt(x^1000000)');
    igual(f.eval(1),1,'conserva la evaluación sin pistas');
    igual(f.eval(2),Infinity,'conserva el overflow anterior');
  });
});
