const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '..');
function load(contents, independent = false) {
  const bundle = buildSync({ absWorkingDir: root, stdin: { contents, resolveDir: root, loader: 'ts' },
    bundle: true, write: false, metafile: true, platform: 'node', format: 'cjs' });
  const m = new Module(path.join(root, 'tests/memory-execution.cjs'), module); m.paths = module.paths;
  if (independent) m.require = id => { throw new Error('External dependency: ' + id); };
  m._compile(bundle.outputFiles[0].text, m.id);
  return { api: m.exports, bundle };
}
const legacy = load('export {conRecursos} from "./src/CAS/transformar/exactos/proveedores";export {RecursosExactos,FalloProveedor} from "./src/CAS/transformar/exactos/recursos";').api;
const clock = () => 0;
const run = (options, fn) => legacy.conRecursos(options, p => fn(p.r));

// Characterization of the existing adapter, written before changing execution.
test('P1: existing execution snapshots exact results and resource counters', () => {
  const r = run({ reloj: clock }, resource => { resource.paso(3); resource.reservar(2); return 7n; });
  assert.deepEqual(r, { estado: 'calculado', valor: 7n, estadisticas: { operaciones: 4, celdas: 2, bitsMaximos: 0 } });
});
test('P1: declared failures preserve states, reasons and counters', () => {
  for (const state of ['presupuesto', 'cancelado', 'no-soportado', 'entrada-invalida']) {
    const r = run({ reloj: clock }, resource => { resource.paso(2); throw new legacy.FalloProveedor(state, 'witness'); });
    assert.deepEqual(r, { estado: state, motivo: 'witness', estadisticas: { operaciones: 2, celdas: 0, bitsMaximos: 0 } });
  }
});
test('P1: constructor failures report existing parent counters without restarting work', () => {
  const parent = new legacy.RecursosExactos({ reloj: clock }); parent.paso(3);
  const r = run({ recursos: parent, presupuesto: { operaciones: -1 } }, () => assert.fail('callback must not run'));
  assert.equal(r.estado, 'entrada-invalida'); assert.equal(r.estadisticas.operaciones, 3);
});
test('P1: final deadline check rejects a value completed after the shared deadline', () => {
  let time = 0;
  const r = run({ reloj: () => time, presupuesto: { milisegundos: 24 } }, () => { time = 24; return 1; });
  assert.equal(r.estado, 'presupuesto'); assert.equal(r.motivo, 'tiempo');
});
test('P1: nested execution shares cancellation, budget poison and detached statistics', () => {
  const parent = new legacy.RecursosExactos({ reloj: clock, presupuesto: { operaciones: 2 } });
  const first = run({ recursos: parent }, r => { r.paso(2); return 1; });
  assert.equal(first.estado, 'calculado');
  parent.estadisticas.celdas = 3; assert.equal(first.estadisticas.celdas, 0);
  assert.equal(run({ recursos: parent }, r => r.paso()).estado, 'presupuesto');
  assert.equal(run({ recursos: parent }, () => assert.fail('poisoned session revived')).estado, 'presupuesto');
  const cancelled = new legacy.RecursosExactos({ reloj: clock });
  assert.equal(run({ recursos: cancelled, cancelado: () => true }, () => 1).estado, 'cancelado');
  assert.equal(run({ recursos: cancelled }, () => 2).estado, 'cancelado');
});
test('P1: unexpected callback exceptions propagate with their original identity', () => {
  const error = new Error('caller error');
  for (const call of [() => run({ reloj: clock }, () => { throw error; }),
    () => run({ reloj: () => { throw error; } }, () => 1),
    () => run({ cancelado: () => { throw error; } }, () => 1)]) assert.throws(call, e => e === error);
});

test('P1: isolated generic execution matches the existing polynomial adapter', () => {
  const { api } = load('export {ejecutarConRecursos} from "./src/CAS/api";', true);
  const callbacks = [r => { r.paso(3); r.reservar(2); return { value: 7n }; },
    r => r.producto(r.racional(2n, 3n), r.racional(7n, 5n))];
  for (const fn of callbacks) {
    for (const presupuesto of [{}, { operaciones: 0 }, { celdas: 0 }, { bits: 1 }, { milisegundos: 0 }])
      assert.deepEqual(api.ejecutarConRecursos({ reloj: clock, presupuesto }, fn), run({ reloj: clock, presupuesto }, fn));
  }
});
test('P1: the isolated execution module has no polynomial, AST, MathJS or external runtime dependency', () => {
  // CAS/api retains unrelated barrel initialization; this checks the kernel
  // module boundary, while the preceding test exercises the public facade.
  const { api, bundle } = load('export {ejecutarConRecursos} from "./src/CAS/ejecucion/operacionExacta";', true);
  const emitted = Object.entries(Object.values(bundle.metafile.outputs)[0].inputs).filter(([, v]) => v.bytesInOutput > 0).map(([f]) => f);
  assert.ok(!emitted.some(f => /mathjs|exactos\/polinomios|nucleo\/expresion/.test(f)), emitted.join('\n'));
  assert.equal(api.ejecutarConRecursos({ reloj: clock }, r => { r.paso(); return 9n; }).valor, 9n);
});

test('P1: five certified numerical providers execute independently of polynomial services', () => {
  const providers = [
    ['cotasPi', 'encerrarPi', 'verificarEncierroPi', null],
    ['cotasExponencial', 'encerrarExponencial', 'verificarEncierroExponencial', { n: 1n, d: 2n }],
    ['cotasLogaritmo', 'encerrarLogaritmo', 'verificarEncierroLogaritmo', { n: 2n, d: 1n }],
    ['cotasArcotangente', 'encerrarArcotangente', 'verificarEncierroArcotangente', { n: 1n, d: 2n }],
    ['cotasTrigonometrico', 'encerrarSenoCoseno', 'verificarEncierroSenoCoseno', { n: 1n, d: 2n }],
  ];
  for (const [file, generate, verify, input] of providers) {
    const { api, bundle } = load(`export {${generate},${verify}} from "./src/CAS/numeros/${file}";`, true);
    const emitted = Object.entries(Object.values(bundle.metafile.outputs)[0].inputs).filter(([, v]) => v.bytesInOutput > 0).map(([f]) => f);
    assert.ok(!emitted.some(f => /mathjs|exactos\/polinomios|nucleo\/expresion/.test(f)), file + ': ' + emitted.join('\n'));
    const prefix = input ? [input] : [], r = api[generate](...prefix, 32, { reloj: clock });
    assert.equal(r.estado, 'calculado', file);
    assert.equal(api[verify](...prefix, r.valor, { reloj: clock }), true, file);
    assert.equal(api[verify](...prefix, r.valor, { presupuesto: { operaciones: 0 } }), false, file);
  }
});
