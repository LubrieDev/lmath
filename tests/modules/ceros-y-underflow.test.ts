import { assert, aprox, describe, igual, test } from '../runner';
import { crearViewport } from '../../src/engine/scene/viewport-utils';
import { construirObjeto } from '../../src/engine/parsing/construirObjeto';
import { crearProveedor } from '../../src/engine/app/composicion';
import { detectarCerosTrigAfines } from '../../src/engine/analysis/cerosTrigAfines';
import { semillasDeExtremosExponenciales } from '../../src/math/semillasGeometricas';
import { ProveedorCerosTrigAfines } from '../../src/engine/providers/ProveedorCerosTrigAfines';
import { RendererCanvas2D } from '../../src/engine/rendering/RendererCanvas2D';
import type { Geometria, Viewport } from '../../src/engine/contracts';

function geometria(source: string, vp: Viewport, pasada: 'interactiva' | 'final'): Geometria {
  return crearProveedor(construirObjeto(source,'original')).geometria(vp,{desviacionMaxPx:.5,pasoMaxPx:2,pasada});
}
function extremoY(g: Geometria, maximo: boolean): number {
  let valor=maximo ? -Infinity : Infinity;
  for (const r of g.ramas) for (let i=1; i<r.puntos.length; i+=2)
    valor=maximo ? Math.max(valor,r.puntos[i]) : Math.min(valor,r.puntos[i]);
  return valor;
}

describe('Geometría: pistas estructurales frente al underflow',()=>{
  for (const pasada of ['interactiva','final'] as const) for (const ancho of [360,768]) {
    const vp=crearViewport([-8,8],[-7,7],ancho,261,1);
    for (const centro of [.123,-.317]) for (const coeficiente of ['10000000000000000','1000000000000000000000000'])
      test(`pico ${coeficiente}, centro ${centro}, ${ancho}px, ${pasada}`,()=>{
        const source=`exp(-${coeficiente}*(x-(${centro}))^2)`;
        const objeto=construirObjeto(source,'original');
        assert(objeto.tipo==='explicita','tipo original');
        if (objeto.tipo!=='explicita') return;
        igual(objeto.f.eval(centro),1,'valor original en el centro');
        const g=crearProveedor(objeto).geometria(vp,{desviacionMaxPx:.5,pasoMaxPx:2,pasada});
        aprox(extremoY(g,true),1,1e-12,'recupera el pico entero');
        igual(g.asintotas.length,0,'no inventa una asíntota');
        assert(g.ramas.some(r=>Array.from(r.puntos).some((v,i)=>i%2===1&&v===1) &&
          r.puntos[0]<centro && r.puntos[r.puntos.length-2]>centro),'conecta el centro con ambos lados');
      });
    test(`valle, amplitud, recorte y transposición, ${ancho}px, ${pasada}`,()=>{
      aprox(extremoY(geometria('2-3*exp(-10000000000000000*(x-0.123)^2)',vp,pasada),false),-1,1e-12,'evalúa la expresión completa');
      const g=geometria('exp(-10000000000000000*(x-0.123)^2) {0.12<=x<=0.124}',vp,pasada);
      aprox(extremoY(g,true),1,1e-12,'conserva la pista con recorte');
      for (const rama of g.ramas) for(let i=0;i<rama.puntos.length;i+=2)
        assert(rama.puntos[i]>=.12&&rama.puntos[i]<=.124,'respeta los límites');
      igual(extremoY(geometria('exp(-10000000000000000*(x-0.123)^2) {x>=1}',vp,pasada),true),0,'no incluye el pico excluido');
      const transpuesta=geometria('x(t)=exp(-10000000000000000*(t-0.123)^2)',vp,pasada);
      assert(transpuesta.ramas.some(r=>Array.from(r.puntos).some((v,i)=>i%2===0&&v===1)),'conserva la pista al transponer');
    });
    test(`zoom cercano al ancho del pico, ${ancho}px, ${pasada}`,()=>{
      const cerca=crearViewport([.123-5e-8,.123+5e-8],[-.1,1.1],ancho,261,1);
      const g=geometria('exp(-10000000000000000*(x-0.123)^2)',cerca,pasada);
      aprox(extremoY(g,true),1,1e-12,'pico sin pérdida al acercar');
      for (const r of g.ramas) for (let i=0;i<r.puntos.length;i+=2)
        aprox(r.puntos[i+1],Math.exp(-1e16*(r.puntos[i]-.123)**2),1e-12,'cada vértice conserva el valor original');
    });
  }
  test('las pistas no convierten overflow, agujeros o constantes en máximos falsos',()=>{
    const vp=crearViewport([-8,8],[-7,7],768,261,1);
    igual(extremoY(geometria('0*exp(-10000000000000000*(x-0.123)^2)',vp,'final'),true),0,'respeta el factor cero');
    igual(geometria('sqrt(-1)+exp(-10000000000000000*(x-0.123)^2)',vp,'final').ramas.length,0,'respeta el dominio real');
    igual(semillasDeExtremosExponenciales('exp(-x^1000000)').length,0,'no expande grados enormes');
    igual(semillasDeExtremosExponenciales('exp(-1/(x-0.123)^2)').length,0,'no deriva un argumento racional con polos');
    igual(semillasDeExtremosExponenciales('exp(1000)').length,0,'constante sin centro');
    const pistas=semillasDeExtremosExponenciales('exp(-10000000000000000*(x-0.123)^2)+exp(-10000000000000000*(x+0.317)^2)');
    assert(pistas.includes(.123)&&pistas.includes(-.317),'centros independientes');
  });
});

describe('Geometría: familias trigonométricas de ceros repetidos',()=>{
  for (const pasada of ['interactiva','final'] as const) for (const rango of [2,8,32]) for (const ancho of [360,768])
    test(`rectas completas, rango ${rango}, ${ancho}px, ${pasada}`,()=>{
      const vp=crearViewport([-rango,rango],[-rango,rango],ancho,261,1);
      for (const [source,a,b,fase] of [
        ['(sin(x+y)-1)^2=0',1,1,Math.PI/2],
        ['0=((sin(2*x-y)+1)^2)^3',2,-1,-Math.PI/2],
        ['(cos(x+y)-1)^4=0',1,1,0],
        ['(1+cos(x-2*y))^2=0',1,-2,Math.PI],
        ['sin(x+y)=1',1,1,Math.PI/2],
        ['(sin(x)-1)^2=0',1,0,Math.PI/2],
        ['(cos(y)+1)^2=0',0,1,Math.PI],
      ] as const) {
        const objeto=construirObjeto(source,'original');
        const g=crearProveedor(objeto).geometria(vp,{desviacionMaxPx:.5,pasoMaxPx:2,pasada});
        igual(objeto.fuente,source,'conserva la fórmula');
        const limite=(Math.abs(a)+Math.abs(b))*rango;
        const primero=Math.ceil((-limite-fase)/(2*Math.PI)), ultimo=Math.floor((limite-fase)/(2*Math.PI));
        igual(g.ramas.length,ultimo-primero+1,`${source}: todas y solo las rectas visibles`);
        const indices=new Set<number>();
        for (const rama of g.ramas) {
          igual(rama.objetoId,'original','identidad');
          igual(rama.puntos.length,4,'una recta completa, sin fragmentación');
          const k=Math.round((a*rama.puntos[0]+b*rama.puntos[1]-fase)/(2*Math.PI));
          assert(!indices.has(k),'no duplica una componente'); indices.add(k);
          for (let i=0;i<4;i+=2) {
            const x=rama.puntos[i], y=rama.puntos[i+1];
            aprox(a*x+b*y,fase+2*Math.PI*k,1e-10,'permanece sobre el cero real');
            assert(Math.abs(Math.abs(x)-rango)<1e-10 || Math.abs(Math.abs(y)-rango)<1e-10,'llega al borde de la vista');
          }
        }
      }
    });
  for (const pasada of ['interactiva','final'] as const) test(`restricciones y desplazamiento de cámara, ${pasada}`,()=>{
    const vp=crearViewport([-3,13],[-9,5],768,261,1);
    for (const [recorte,eje] of [[' {0.1<=x<=0.2}',0],[' {-0.3<=y<=0.4}',1]] as const) {
      const g=geometria('(sin(x+y)-1)^2=0'+recorte,vp,pasada);
      assert(g.ramas.length>0,'intervalo estrecho conserva las rectas');
      for (const r of g.ramas) for (let i=eje;i<r.puntos.length;i+=2)
        assert(eje===0 ? r.puntos[i]>=.1&&r.puntos[i]<=.2 : r.puntos[i]>=-.3&&r.puntos[i]<=.4,'respeta el recorte');
    }
    igual(geometria('(sin(x+y)-1)^2=0 {x>=100}',vp,pasada).ramas.length,0,'intersección vacía');
    igual(geometria('(sin(x+y)-1)^2=0 {t>=0}',vp,pasada).ramas.length,0,'variable ajena conserva el dominio vacío');
  });
  test('rechaza identidades no certificadas y acota la extracción',()=>{
    for (const source of ['(sin(x+y)-1)^2=1','(sin(x+y)-1)^0=0','(sin(x+y)-1)^(-2)=0',
      '(sin(x+y)-1)^0.5=0','(sin(x+y)-0.99)^2=0','(sin(x/y)-1)^2=0',
      '(sin(x^0+y)-1)^2=0','(sin(x^2+y)-1)^2=0','(sin(x^1000000+y)-1)^2=0',
      '(sin(x/x+y)-1)^2=0','(sin(x+y)-1)^2=0 {x<=desconocido}'])
      igual(detectarCerosTrigAfines(source),null,source);
    assert(detectarCerosTrigAfines('(sin(x/2+y/3+0.123)-1)^2=0')!==null,'fase afín racional');
  });
  test('familias excesivas delegan sin truncar ni bloquear los índices',()=>{
    const familia=detectarCerosTrigAfines('(sin(x+y)-1)^2=0')!;
    const marcador: Geometria={ramas:[],asintotas:[],puntosNotables:[],singularidades:[]};
    let construidos=0, delegados=0;
    const p=new ProveedorCerosTrigAfines('original',familia,()=>{
      construidos++;
      return {objetoId:'original',geometria:()=>{delegados++;return marcador;}};
    });
    const tol={desviacionMaxPx:.5,pasoMaxPx:2,pasada:'final' as const};
    igual(p.geometria(crearViewport([-1e6,1e6],[-1e6,1e6],768,261,1),tol),marcador,'presupuesto de componentes');
    igual(p.geometria(crearViewport([1e20,1e20+1e6],[-8,8],768,261,1),tol),marcador,'índices no representables');
    igual(construidos,1,'reutiliza el proveedor de respaldo'); igual(delegados,2,'delega ambas vistas');
    igual(p.geometria(crearViewport([-8,8],[-7,7],768,261,1),tol).ramas.length,5,'volver de zoom extremo conserva las rectas');
  });
  test('el renderer dibuja el pico y todas las rectas de extremo a extremo',()=>{
    const vp=crearViewport([-8,8],[-7,7],768,261,1);
    for (const source of ['exp(-10000000000000000*(x-0.123)^2)','(sin(x+y)-1)^2=0']) {
      const caminos: number[][]=[];
      let actual: number[]=[];
      const ctx={beginPath(){actual=[];},moveTo(x:number,y:number){actual.push(x,y);},
        lineTo(x:number,y:number){actual.push(x,y);},stroke(){caminos.push(actual);}};
      const g=geometria(source,vp,'final');
      new RendererCanvas2D(ctx as unknown as CanvasRenderingContext2D).dibujar([
        {geometria:g,estilo:{color:[1,0,0,1],grosorPx:2}}],vp);
      if (source.startsWith('exp')) {
        assert(caminos.some(p=>p.some((v,i)=>i%2===1&&Math.abs(v-(261-8/14*261))<1e-9)),'el pico llega a y=1 en pantalla');
      } else {
        igual(caminos.length,5,'cinco trazos completos');
        for (const p of caminos) {
          igual(p.length,4,'cada trazo conecta ambos extremos');
          for(let i=0;i<4;i+=2) assert(Math.min(Math.abs(p[i]),Math.abs(p[i]-768),Math.abs(p[i+1]),Math.abs(p[i+1]-261))<1e-8,'extremo en un borde del lienzo');
        }
      }
    }
  });
});
