import { normalizarEntrada } from '../src/algebra/parser';
import { compilarCampo, compilarExpresion, compilarFuncion } from '../src/algebra/evaluador';
import { construirObjeto } from '../src/engine/parsing/construirObjeto';
import { crearProveedor } from '../src/engine/app/composicion';
import { crearViewport } from '../src/engine/scene/viewport-utils';

// Corpus determinista: dos calentamientos y mediana de cinco bloques completos.
// La suma mantiene observables los resultados; los tiempos no son aserciones.
let suma = 0;
function medir(nombre: string, veces: number, fn: (i: number) => number) {
  const tiempos: number[] = [];
  for (let vuelta = 0; vuelta < 7; vuelta++) {
    const inicio = performance.now();
    for (let i = 0; i < veces; i++) suma += fn(i) || 0;
    if (vuelta > 1) tiempos.push(performance.now() - inicio);
  }
  tiempos.sort((a, b) => a - b);
  return { nombre, veces, medianaMs: tiempos[2], minMs: tiempos[0], maxMs: tiempos[4] };
}

const formulas = [String.raw`\frac{x^2}{8}`, String.raw`\sin x+\cos{2x}`,
  String.raw`\sqrt[3]{x}`, String.raw`0.01x^{-0.0218}`];
const expresiones = ['x^2/8', 'sin(x)+cos(2*x)', 'nthRoot(x,3)', '0.01*x^(-0.0218)'];
const campos = ['x*x+y*y-9', 'sin(x*y)-y', 'x^(1/3)+y', 'tan(x)-y'];
let siguiente = 0;
const resultados = [
  medir('normalizacion-repetida', 2500, i => normalizarEntrada(formulas[i % 4]).length),
  medir('compilacion-funcion-repetida', 150, i => Number(compilarFuncion(expresiones[i % 4], 'x')(1.3))),
  medir('compilacion-campo-repetida', 80, i => Number(compilarCampo(campos[i % 4])(1.3, .3))),
  medir('compilacion-funcion-nueva', 100, () => Number(compilarFuncion(`sin(x)+${++siguiente}*x`, 'x')(1.3))),
];
const nativa = compilarFuncion('sin(x)+cos(2*x)+0.01*x^(0.01*(-2.18))', 'x');
const general = compilarExpresion('sin(x)+cos(2*x)+0.01*x^(0.01*(-2.18))');
const fallback = compilarFuncion('erf(x)+gamma(x+5)', 'x');
resultados.push(medir('evaluacion-nativa', 100000, i => Number(nativa(1 + (i % 1000) / 1000))));
resultados.push(medir('evaluacion-mathjs', 20000, i => Number(general({ x: 1 + (i % 1000) / 1000 }))));
resultados.push(medir('evaluacion-fallback', 20000, i => Number(fallback(1 + (i % 1000) / 1000))));

const viewport = crearViewport([-12, 12], [-7, 7], 554, 320, 1);
for (const expr of ['0.01*x^(-0.0218)', 'sin(x)', 'tan(x^2)', 'erf(x)']) {
  const proveedor = crearProveedor(construirObjeto(expr, 'bench'));
  resultados.push(medir('trazado ' + expr, 12, () => proveedor.geometria(viewport, {
    desviacionMaxPx: .5, pasoMaxPx: 2, pasada: 'final',
  }).ramas.reduce((n, r) => n + r.puntos.length, 0)));
}
console.log(JSON.stringify({ node: process.version, resultados, suma }, null, 2));
