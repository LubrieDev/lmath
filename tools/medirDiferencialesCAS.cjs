const { buildSync } = require('esbuild');
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const raiz = path.resolve(__dirname, '..');
const archivo = path.join(raiz, 'tmp/cas-expansion/differential-presentation-api.cjs');
const entry = 'export * from "./src/CAS/api"; export {RecursosExactos} from "./src/CAS/transformar/exactos/recursos";';
const b = buildSync({ stdin: { contents: entry, resolveDir: raiz, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false });
const m = new Module(archivo, module); m.filename = archivo; m.paths = module.paths; m._compile(b.outputFiles[0].text, archivo);
const a = m.exports;
const leer = s => { const e = a.leerEntradaSimbolica(s, 'matematico'); assert(e, s); return e.expresion; };
const vs = ['x', 'y', 'z'];
const escalar = (s, orden = 1) => {
  const expresion = leer(s);
  return opt => ({ tipo: 'derivada', expresion, variable: 'x', orden, resultado: a.derivarGeneral(expresion, 'x', orden, opt) });
};
const vector = (tipo, s) => {
  const expresion = leer(s);
  return opt => ({ tipo, expresion, variables: vs, resultado: (tipo === 'gradiente' ? a.gradienteGeneral : a.hessianoGeneral)(expresion, vs, opt) });
};
const implicita = s => {
  const expresion = leer(s);
  return opt => ({ tipo: 'implicita', expresion, independiente: 'x', dependiente: 'y', orden: 2,
    resultado: a.derivarImplicitaGeneral(expresion, 'x', 'y', 2, opt) });
};
const es = [leer('sin(x*y)'), leer('exp(z)+x')];
const casos = [
  ['compuesta', escalar('exp(sin(x))*log(1+x^2,e)')],
  ['orden-doce', escalar('sin(x)', 12)],
  ['coeficiente-exacto-grande', escalar('9007199254740993*sin(x)')],
  ['modulo-con-exclusion', escalar('abs(x)')],
  ['indice-variable-segunda', escalar('nthRoot(x,2+x)', 2)],
  ['gradiente-3D', vector('gradiente', 'sin(x*y)+z^2')],
  ['jacobiano-2x3', opt => ({ tipo: 'jacobiano', expresiones: es, variables: vs, resultado: a.jacobianoGeneral(es, vs, opt) })],
  ['hessiano-3x3', vector('hessiano', 'sin(x*y)+z^2+exp(z)')],
  ['hessiano-hypot-3x3', vector('hessiano', 'hypot(x,y,z)')],
  ['implicita-circulo', implicita('x^2+y^2-1')],
  ['implicita-no-lineal', implicita('exp(x)+y^3')],
];
const resultados = casos.map(([nombre, generar]) => {
  const ejecutar = () => {
    const inicio = performance.now(), recursos = new a.RecursosExactos(), opt = { recursos };
    const { resultado, ...peticion } = generar(opt);
    const presentado = resultado.estado === 'calculado' ? a.presentarDiferencial({ ...peticion, valor: resultado.valor }, opt) : null;
    const copia = presentado?.estado === 'calculado' ? structuredClone(presentado.valor) : null, ms = performance.now() - inicio;
    assert.equal(resultado.estado, 'calculado', nombre + ': generación');
    assert.equal(presentado?.estado, 'calculado', nombre + ': ' + presentado?.motivo);
    assert.equal(copia.dominio, 'suficiente-abierto');
    if (nombre === 'coeficiente-exacto-grande') assert(copia.latex.includes('9007199254740993'));
    return { ms, operaciones: recursos.estadisticas.operaciones, celdas: recursos.estadisticas.celdas,
      caracteresTexto: copia.textosCondicionados.flat().reduce((n, s) => n + s.length, 0), caracteresLatex: copia.latex.length };
  };
  const frio = ejecutar(); ejecutar(); ejecutar();
  const muestras = Array.from({ length: 7 }, ejecutar).map(r => r.ms).sort((a, b) => a - b);
  return { nombre, frioMs: frio.ms, p50Ms: muestras[3], p95Ms: muestras[6], operaciones: frio.operaciones,
    celdas: frio.celdas, caracteresTexto: frio.caracteresTexto, caracteresLatex: frio.caracteresLatex };
});
const informe = { fecha: new Date().toISOString(), node: process.version, plataforma: process.platform, cpu: os.cpus()[0]?.model,
  cache: false, calentamientos: 2, repeticiones: 7, resultados, memoriaFinalProceso: process.memoryUsage(),
  alcance: 'Generación, prueba diferencial independiente, prueba de dominio original, escritura exacta, relectura, construcción de guardas y structured clone. Una sesión con los techos predeterminados del proveedor por muestra. Admisión de los textos de entrada y aserciones de salida fuera del reloj; no mide el host ni asignaciones por operación.' };
fs.mkdirSync(path.dirname(archivo), { recursive: true });
fs.writeFileSync(path.join(path.dirname(archivo), 'differential-presentation-performance.json'), JSON.stringify(informe, null, 2) + '\n');
console.table(resultados); console.log('tmp/cas-expansion/differential-presentation-performance.json');
