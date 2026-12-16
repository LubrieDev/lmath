const { buildSync } = require('esbuild');
const Module = require('node:module'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
const raiz = path.resolve(__dirname, '..'), archivo = path.join(raiz, 'tmp/cas-expansion/productive-differential-api.cjs');
const entry = 'export * from "./src/CAS/api"; export {derivarExpr,derivadaLatex,derivadaOperadorSimplificadoLatex} from "./src/solver/derivar";';
const b = buildSync({ stdin: { contents: entry, resolveDir: raiz, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false });
const m = new Module(archivo, module); m.filename = archivo; m.paths = module.paths; m._compile(b.outputFiles[0].text, archivo); const a = m.exports;
const casos = [
  ['seno', 'sin(x)'], ['coeficiente-grande', '9007199254740993*sin(x)'], ['raiz-cuadrada', 'sqrt(x)'],
  ['arcotangente-compuesta', 'atan(sqrt(x+1)/(x^2+1))'], ['producto-distribuido', 'acot(x^2)*sqrt(x)'],
  ['potencia-variable', 'x^x'], ['raiz-impar', 'x^(1/3)'], ['cero-intermedio-removible', 'nthRoot(x^3,3)'],
  ['modulo', 'abs(x)'], ['escalon-con-agujero', 'floor(x^2/x)'], ['cociente-con-agujero', 'x^2/x'], ['exponente-decimal', 'x^1.01'],
];
let indice = 0;
const resultados = casos.map(([nombre, expr]) => {
  const ejecutar = () => {
    const texto = `(${++indice + 1})*(${expr})`;
    const inicio = performance.now();
    const derivada = a.derivarExpr(texto), latex = a.derivadaLatex([texto]), operador = a.derivadaOperadorSimplificadoLatex([texto]);
    const ms = performance.now() - inicio;
    const cacheInicio = performance.now();
    const repetida = [a.derivarExpr(texto), a.derivadaLatex([texto]), a.derivadaOperadorSimplificadoLatex([texto])];
    const cacheMs = performance.now() - cacheInicio;
    // Validation and exact parsing stay outside both measured intervals.
    assert(derivada && !latex.includes('[...]') && !operador.includes('[...]'), nombre);
    assert.deepEqual(repetida, [derivada, latex, operador]);
    const original = a.leerEntradaSimbolica(texto, 'lmath').expresion;
    const generado = a.derivarGeneral(original, 'x', 1, { reloj: () => 0 }); assert.equal(generado.estado, 'calculado');
    const condicionada = a.leerEntradaSimbolica(derivada, 'matematico').expresion;
    let cuerpo = condicionada; while (cuerpo.clase === 'condicionado') cuerpo = cuerpo.cuerpo;
    assert(a.verificarDerivadaGeneral(original, 'x', 1, { ...generado.valor, derivada: cuerpo }, { reloj: () => 0 }), nombre + ': valor');
    assert(a.verificarCondicionesDesdeDefinicionDiferencial(condicionada, generado.valor.condiciones, { reloj: () => 0 }), nombre + ': dominio');
    return { ms, cacheMs, caracteresTexto: derivada.length, caracteresLatex: latex.length };
  };
  const frio = ejecutar(); ejecutar(); ejecutar();
  const muestras = Array.from({ length: 7 }, ejecutar), tiempos = muestras.map(r => r.ms).sort((a, b) => a - b), cache = muestras.map(r => r.cacheMs).sort((a, b) => a - b);
  return { nombre, frioMs: frio.ms, p50Ms: tiempos[3], p95Ms: tiempos[6], cacheP50Ms: cache[3], cacheP95Ms: cache[6], caracteresTexto: frio.caracteresTexto, caracteresLatex: frio.caracteresLatex };
});
const informe = { fecha: new Date().toISOString(), node: process.version, plataforma: process.platform, cpu: os.cpus()[0]?.model,
  repeticiones: 7, calentamientos: 2, resultados, memoriaFinalProceso: process.memoryUsage(),
  alcance: 'Ruta pública 2D: derivarExpr, derivadaLatex y operador simplificado. Fuente nueva con coeficiente entero distinto por muestra para evitar la caché; incluye admisión, cálculo, comprobación, propuesta tipográfica y guardas. Segundo intervalo mide las tres llamadas con la entrada recién cacheada. Aserciones y certificados independientes fuera del reloj. No mide Obsidian ni asignaciones por operación.' };
fs.mkdirSync(path.dirname(archivo), { recursive: true }); fs.writeFileSync(path.join(path.dirname(archivo), 'productive-differential-performance.json'), JSON.stringify(informe, null, 2) + '\n');
console.table(resultados); console.log('tmp/cas-expansion/productive-differential-performance.json');
