import { trozoALatex } from "../../src/vector/latexVector";
import { fueraDeDominio } from "../../src/math/dominio";
import { parse } from 'mathjs';
import { describe, test, assert, igual, aprox } from '../runner';
import { simplificarEcuaciones, derivarExpr, integrarExpr, compilarFuncion, exprALatex, integralOperadorLatex, integralPrimitivaLatex, normalizarEntrada } from '../../src/CAS/api-legado';
import { extraerIntegral } from '../../src/CAS/api';
import { insertarProductoImplicito } from '../../src/engine/parsing/productoImplicito';
import { simplificarEnIntervalo } from '../../src/algebra/simplificar';
import { evaluarArea, cuerpoAreaLatexExacto } from '../../src/host/analysis/areaIntegral';
import { constanteExacta } from '../../src/math/simbolico/constanteExacta';
import type { Nodo } from '../../src/algebra/expr/nodo';
import { expandirFactorRacionalConstante } from '../../src/algebra/expr/expansion';
import { separarParametros, sustituirParametros } from '../../src/engine/parsing/parametros';

const casos = [[3,7,3,-2.5],[2.5,3.5,6,-2.5],[2.5,6.5,6,-3],[.5,4.5,5,2.5],[2,6,.5,1.5],[2.5,4,1.5,4],[2.5,5.5,1,1.5],[3,4.5,4,-2],[1.5,3.5,2.5,-2.5],[2,6,3,5]];
const funcion = (A:number,B:number,T:number,r:number) => `${T*(1-r)}/((${B}^(${1-r})-${A}^(${1-r}))*x^(${r}))`;
const sinRuido = (s:string) => assert(!/\d\.\d{7}|_lmathConstante|\+\s*-/.test(s), s);
const normalizada = (s:string) => insertarProductoImplicito(normalizarEntrada(s));
const operadores = [
  String.raw`\int_{3}^{7} \frac{21x^{2}\sqrt{x}}{686\sqrt{7}-54\sqrt{3}}\,dx`,
  String.raw`\int_{\frac{5}{2}}^{\frac{7}{2}} \frac{336x^{2}\sqrt{x}}{343\sqrt{14}-125\sqrt{10}}\,dx`,
  String.raw`\int_{\frac{5}{2}}^{\frac{13}{2}} \frac{4x^{3}}{291}\,dx`,
  String.raw`\int_{\frac{1}{2}}^{\frac{9}{2}} \frac{405\sqrt{2}}{208x^{2}\sqrt{x}}\,dx`,
  String.raw`\int_{2}^{6} \frac{\sqrt{6}+3\sqrt{2}}{8x\sqrt{x}}\,dx`,
  String.raw`\int_{\frac{5}{2}}^{4} \frac{4000}{43x^{4}}\,dx`,
  String.raw`\int_{\frac{5}{2}}^{\frac{11}{2}} \frac{5\sqrt{22}+11\sqrt{10}}{24x\sqrt{x}}\,dx`,
  String.raw`\int_{3}^{\frac{9}{2}} \frac{32x^{2}}{171}\,dx`,
  String.raw`\int_{\frac{3}{2}}^{\frac{7}{2}} \frac{140x^{2}\sqrt{x}}{343\sqrt{14}-27\sqrt{6}}\,dx`,
  String.raw`\int_{2}^{6} \frac{972}{5x^{5}}\,dx`,
];
describe('Distribución racional acotada de constantes', () => {
  test('conserva orden y signos con el factor a cada lado y coeficientes fraccionarios', () => {
    for (const [entrada, salida] of [
      ['2*(32-4*sqrt(2))', '64 - 8 * sqrt(2)'],
      ['(32-4*sqrt(2))*2', '64 - 8 * sqrt(2)'],
      ['(-3/2)*(2*sqrt(3)+4-sqrt(2))', '-3 * sqrt(3) + -6 - -3 / 2 * sqrt(2)'],
      ['2*(sqrt(2)-(-3*sqrt(3)))', '2 * sqrt(2) - -6 * sqrt(3)'],
    ]) {
      const original = parse(entrada) as unknown as Nodo;
      const expandida = expandirFactorRacionalConstante(original);
      igual(expandida.toString(), salida);
      aprox(expandida.evaluate(), original.evaluate(), 1e-12);
      // Una forma ya desarrollada no vuelve a factorizarse.
      igual(expandirFactorRacionalConstante(expandida).toString(), salida);
    }
  });
  test('conserva variables, productos de sumas, potencias, factor cero y coeficientes inseguros', () => {
    for (const entrada of [
      '2*(x-sqrt(2))', '2*(sqrt(2)-1)*x', '(sqrt(2)+1)*(sqrt(3)-1)',
      '2*(sqrt(2)+1)^8', '0*(sqrt(-1)+1)', '2*(9007199254740991*sqrt(2)-1)',
      '2*(1+2+3+4+5+6+7+8+9+10+11+12+13+14+15+16+sqrt(2))',
    ]) {
      const original = parse(entrada) as unknown as Nodo;
      igual(expandirFactorRacionalConstante(original), original, entrada);
    }
  });
});
describe('Cálculo: constantes exactas y ley de potencia normalizada', () => {
  casos.forEach(([A,B,T,r],i) => test(`integral normalizada ${i+1}: presentación del operador y límites`, () => {
    const f = funcion(A,B,T,r);
    const fuente = `\\int_{${A}}^{${B}} \\frac{${T*(1-r)}}{(${B}^{${1-r}}-${A}^{${1-r}})x^{${r}}} \\,dx`;
    const latex = integralOperadorLatex(fuente);
    igual(latex, operadores[i]);
    const mostrada = extraerIntegral(latex);
    assert(mostrada !== null, latex);
    const original = compilarFuncion(f,'x'), final = compilarFuncion(normalizada(mostrada!.integrando),'x');
    for (let k=0;k<=10;k++) {
      const x=A+(B-A)*k/10;
      aprox(Number(final(x)),Number(original(x)),1e-10);
    }
    const primitiva = integralPrimitivaLatex(fuente);
    assert(primitiva !== null && !/\d\.\d/.test(primitiva), String(primitiva));
  }));
  test('simplificar el operador no elimina huecos dentro del intervalo ni en sus extremos', () => {
    for (const [a,b,c] of [[0,2,0],[0,2,1],[100,102,101],[2,0,1]]) {
      const f=`1/((x-${c})^(-2))`, fuente=`\\int_{${a}}^{${b}} ${f} \\,dx`;
      const sencilla=simplificarEnIntervalo(f,{variable:'x',min:Math.min(a,b),max:Math.max(a,b)});
      assert(fueraDeDominio(sencilla,{x:c}),sencilla);
      const latex=integralOperadorLatex(fuente);
      assert(latex.includes('^{-2}'),latex);
    }
  });
  test('límites invertidos y diferencial distinto de x conservan la simplificación', () => {
    const fuente=String.raw`\int_{3.5}^{2.5} \frac{21}{(3.5^{3.5}-2.5^{3.5})t^{-2.5}}\,dt`;
    igual(integralOperadorLatex(fuente), String.raw`\int_{\frac{7}{2}}^{\frac{5}{2}} \frac{336t^{2}\sqrt{t}}{343\sqrt{14}-125\sqrt{10}}\,dt`);
  });
  test('sin límites numéricos se conserva el dominio global del integrando', () => {
    for (const limite of ['b', String.raw`\infty`]) {
      const mostrada=extraerIntegral(integralOperadorLatex(`\\int_{0}^{${limite}} 1/x^(-2) \\,dx`));
      assert(mostrada!==null && fueraDeDominio(normalizada(mostrada.integrando),{x:0}), String(mostrada?.integrando));
    }
  });
  test('el conjugado no convierte una división entre cero en un valor finito', () => {
    const fuente=String.raw`\int_1^2 1/(sqrt(8)-2*sqrt(2)) \,dx`;
    const mostrada=extraerIntegral(integralOperadorLatex(fuente));
    assert(mostrada!==null,fuente);
    assert(!Number.isFinite(compilarFuncion(normalizada(mostrada!.integrando),'x')(1)),mostrada!.integrando);
  });
  casos.forEach(([A,B,T,r],i) => test(`integral normalizada ${i+1}: forma exacta, primitiva y valor`, () => {
    const f = funcion(A,B,T,r), fuente = `\\int_{${A}}^{${B}} ${f} \\, dx`;
    const sencilla = simplificarEcuaciones([f])[0];
    const F = integrarExpr(f);
    assert(F !== null, f);
    sinRuido(sencilla); sinRuido(F!); sinRuido(exprALatex(F!));
    const primitiva = compilarFuncion(F!, 'x');
    aprox(Number(primitiva(B))-Number(primitiva(A)),T,1e-8);
    const area = evaluarArea(fuente);
    assert(area?.tipo === 'valor', fuente);
    if(area?.tipo === 'valor') aprox(area.valor,T,1e-8);
    const esperado = T === .5 ? '\\frac{1}{2}' : T === 1.5 ? '\\frac{3}{2}' : T === 2.5 ? '\\frac{5}{2}' : String(T);
    igual(cuerpoAreaLatexExacto(fuente).cuerpo,esperado);
    for(const x of [A,(A+B)/2,B]) aprox(Number(compilarFuncion(sencilla,'x')(x)),Number(compilarFuncion(f,'x')(x)),1e-8);
    if(r<0) assert(fueraDeDominio(sencilla,{x:0}), 'No eliminar el hueco en cero');
  }));
  for(const r of [-3.5,-1.5,-.5,0,.5,2,3.5,6]) test(`familia adicional r=${r}`, () => {
    const f=funcion(1,4,2,r), F=integrarExpr(f);
    assert(F!==null,f);
    const evalF=compilarFuncion(F!,'x');
    aprox(Number(evalF(4))-Number(evalF(1)),2,1e-8);
    sinRuido(F!);
  });
  test('potencias constantes negativas e indeterminación', () => {
    const exacta=(s:string)=>constanteExacta(parse(s) as unknown as Nodo);
    igual(String(exacta('2^(-3)')?.n),'1'); igual(String(exacta('2^(-3)')?.d),'8');
    igual(String(exacta('(4/9)^(-1/2)')?.n),'3'); igual(String(exacta('(4/9)^(-1/2)')?.d),'2');
    igual(exacta('0^0'),null); igual(exacta('0^(-1)'),null);
    igual(exacta('(-32)^0.2'),null); igual(String(exacta('(-32)^(1/5)')?.n),'-2');
  });
  test('sumas de radicales sobreviven en simplificación, derivación e integración', () => {
    for(const f of ['(sqrt(2)+sqrt(3))*x','(sqrt(7)-sqrt(3))*x','(sqrt(2)+sqrt(3))*x^2']) {
      for(const s of [simplificarEcuaciones([f])[0],derivarExpr(f)!,integrarExpr(f)!]) {
        assert(s.includes('sqrt'),s); sinRuido(s);
      }
    }
    const d=compilarFuncion(derivarExpr('(sqrt(2)+sqrt(3))*x')!,'x');
    aprox(Number(d(2)),Math.sqrt(2)+Math.sqrt(3),1e-12);
  });
  test('un exponente decimal no amplía el dominio negativo', () => {
    const s=simplificarEcuaciones(['sqrt(2)*x^0.2'])[0];
    assert(!Number.isFinite(compilarFuncion(s,'x')(-1)),s);
  });
  test('las constantes fuera del entero seguro conservan su estructura exacta', () => {
    const s=simplificarEcuaciones(['3^64'])[0];
    assert(s.includes('^') && s.includes('64'),s);
  });
  test('los decimales cortos escritos son racionales, incluso con denominador mayor de 64', () => {
    igual(trozoALatex('0.13'), '\\frac{13}{100}');
    const d=derivarExpr('0.13*x');
    assert(d !== null && d.includes('13') && d.includes('100') && !d.includes('0.13'),String(d));
    const s=simplificarEcuaciones(['0.13*x'])[0];
    assert(s.includes('100') && !s.includes('0.13'),s);
  });
  test('las tarjetas vectoriales simplifican fracciones y radicales', () => {
    igual(trozoALatex('0.5'), '\\frac{1}{2}');
    igual(trozoALatex('sqrt(12)'), '2\\sqrt{3}');
    const s=trozoALatex('sqrt(2)+sqrt(3)');
    assert(s.includes('sqrt'),s); sinRuido(s);
  });
  test('los parámetros conservan radicales y la sustitución es simultánea', () => {
    const p=separarParametros('A=sqrt(2)\nB=pi\npi=3').parametros;
    const s=sustituirParametros('A+B+pi',p);
    assert(s.includes('sqrt(2)') && s.includes('(pi)'),s);
    aprox(Number(compilarFuncion(s,'x')(0)),Math.sqrt(2)+Math.PI+3,1e-12);
  });
  test('los parámetros de cálculo admiten r y conservan las coordenadas', () => {
    const p=separarParametros('A=3\nB=7\nT=3\nr=-2.5\nx=2\nT*x^r',new Set(['x','y']));
    igual(p.parametros.length,4); assert(p.source.includes('x=2'),p.source);
    const f=sustituirParametros('T*x^r',p.parametros,new Map([['T',6]]));
    aprox(Number(compilarFuncion(f,'x')(2)),6*2**(-2.5),1e-12);
  });
});
