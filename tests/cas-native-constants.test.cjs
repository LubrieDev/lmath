const { test } = require('node:test');
const { plazoSeguridad } = require('./plazoSeguridad.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '..');
const bundle = buildSync({ absWorkingDir: root, stdin: { contents: [
  'export {evaluarConstante,compilarExpresion,compilarFuncion} from "./src/algebra/evaluador";',
  'export * from "./src/algebra/constanteNativa";',
  'export {separarParametros,sustituirParametros} from "./src/engine/parsing/parametros";',
  'export {separarRestriccion} from "./src/engine/parsing/restriccionDominio";',
].join('\n'), resolveDir: root, loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs', external: ['mathjs'] });
const math = require('mathjs'); let blocked = false, calls = 0;
const proxy = new Proxy(math, { get(target, key) {
  const value = Reflect.get(target, key);
  if (!['parse', 'simplify', 'derivative', 'rationalize', 'evaluate', 'compile'].includes(key)) return value;
  return (...args) => { calls++; if (blocked) throw new Error('MathJS operation blocked: ' + key); return Reflect.apply(value, target, args); };
} });
const m = new Module(path.join(root, 'tests/memory-native-constants.cjs'), module); m.paths = module.paths;
m.require = id => { assert.equal(id, 'mathjs'); return proxy; };
m._compile(bundle.outputFiles[0].text, m.id);
const api = m.exports;
function withoutMathJS(f) { const before = calls; blocked = true; try { f(); assert.equal(calls, before, 'no MathJS operation attempted'); } finally { blocked = false; } }

test('P3b: general compatibility evaluation stays distinct from native constant admission', () => {
  assert.equal(api.compilarExpresion('(1/0)^0')({}), 1);
  assert.equal(api.compilarExpresion('a=2')({}), 2);
  assert.equal(api.prepararConstanteDiagnosticada('2^(1e16+1-1e16)'), null);
  assert.equal(api.evaluarConstante('2^(1e16+1-1e16)'), 1);
  assert.ok(Math.abs(api.evaluarConstante('phi') - (1 + Math.sqrt(5)) / 2) < 1e-15);
});

test('P3b: isolated constant diagnostics distinguish recovered range and numerical guards', () => {
  assert.equal(api.prepararConstanteDiagnosticada('1/exp(1000)')().valor, 0);
  assert.equal(api.prepararConstanteDiagnosticada('1/(1/0)')().estado, 'rechazo-numerico');
  assert.notEqual(api.prepararConstanteDiagnosticada('sqrt(-1)^0')().estado, 'aproximado');
});

test('P3b: actual constant evaluation uses own arithmetic, roots, notation and range handling', () => withoutMathJS(() => {
  for (const [source, expected] of [['2', 2], ['2pi', 2 * Math.PI], [String.raw`\frac{3}{4}`, 0.75],
    ['(-32)^(1/5)', -2], ['sqrt(2)', Math.sqrt(2)], ['1/exp(1000)', 0], ['(1e308*1e308)^0', 1],
    ['1.0000000000000000000001-1', 0], ['1e-300', 1e-300], ['0^1e-1000', 0]])
    assert.ok(Object.is(api.evaluarConstante(source), expected), source);
  assert.ok(Object.is(api.evaluarConstante('-0'), -0));
}));

test('P3b: admitted numerical rejection never retries MathJS', () => withoutMathJS(() => {
  for (const source of ['(1/0)^0', 'sqrt(-1)^0', 'abs(sqrt(-1)^0)', '(-32)^1.0000000000000000000001',
    '1/(1/0)', '(0^-1)^-1', '1/tan(90)', '1/sec(90)', '1/csc(0)'])
    assert.equal(api.evaluarConstante(source), null, source);
}));

test('P3b: parameter and interval consumers observe native values and reject source holes', () => withoutMathJS(() => {
  const r = api.separarParametros('A=1/exp(1000)\nB=(-32)^(1/5)\nA+B+x');
  assert.deepEqual(r.parametros.map(p => p.valor), [0, -2]); assert.equal(r.source, 'A+B+x');
  assert.equal(api.separarParametros('A=(1/0)^0').parametros.length, 0);
  const interval = api.separarRestriccion('x {0 <= x <= 2pi}').restriccion;
  assert.equal(interval.min, 0); assert.equal(interval.max, 2 * Math.PI);
}));

test('P3b: seeded parameter replay observes updated scalar values without MathJS operations', () => withoutMathJS(() => {
  let seed = 20261017;
  for (let i = 0; i < 64; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const a = (seed % 2001 - 1000) / 100;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const b = (seed % 2001 - 1000) / 100;
    const read = api.separarParametros(`A=${a}\nB=${b}\nA*x+B`);
    assert.deepEqual(read.parametros.map(p => p.valor), [a, b]);
    const values = new Map([['A', a], ['B', b]]);
    const source = api.sustituirParametros(read.source, read.parametros, values);
    const f = api.compilarFuncion(source, 'x');
    for (const x of [-1.25, 0.75]) assert.ok(Object.is(f(x), a * x + b), `${i}: ${source}`);
  }
}));

test('P4: constant preparation preserves bounded reading outcomes', () => withoutMathJS(() => {
  const prepare = api.prepararConstanteDiagnosticadaAcotada;
  assert.equal(prepare('1+2', { reloj: () => 0 }).valor().valor, 3);
  // Golden ratio, same value as the historical route (see cas-finite-evaluation P3).
  assert.equal(prepare('phi', { reloj: () => 0 }).valor().valor, (1 + Math.sqrt(5)) / 2);
  assert.equal(prepare('2^(1e16+1-1e16)', { reloj: () => 0 }).estado, 'no-soportado');
  assert.equal(prepare('2^(2^4096)', { reloj: () => 0 }).estado, 'no-soportado');
  assert.equal(prepare('1+', { reloj: () => 0 }).estado, 'entrada-invalida');
  assert.equal(prepare('1', { cancelado: () => true }).estado, 'cancelado');
  assert.equal(prepare('1', { presupuesto: { celdas: 0 } }).estado, 'presupuesto');
  assert.equal(prepare('1', { presupuesto: { milisegundos: Infinity } }).estado, 'entrada-invalida');
  let tick = 0;
  const bounded = prepare('1+2+3+4', { reloj: () => (tick += 100), presupuesto: { milisegundos: 10000 } });
  assert.equal(bounded.estado, 'presupuesto'); assert.equal(bounded.motivo, 'tiempo');
}));

test('P4: actual constant consumer never retries MathJS after time or structural exhaustion', () => withoutMathJS(() => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'performance'); let tick = 0;
  try {
    Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => (tick += 100) } });
    assert.equal(api.evaluarConstante('1+2+3+4+5+6+7+8'), null);
  } finally { Object.defineProperty(globalThis, 'performance', original); }
  // Exact written exponent exceeds the existing 4096-bit metadata cap.
  // A huge calculated power can instead be unsupported by its old provider.
  assert.equal(api.evaluarConstante('0^1e-2000'), null);
  assert.equal(api.evaluarConstante('0^1e-5000'), null);
}));

test('P4: preparation checks its final deadline and propagates programming errors', () => withoutMathJS(() => {
  const options = { reloj: () => 0 };
  const ok = api.prepararConstanteDiagnosticadaAcotada('1+2', options); assert.equal(ok.estado, 'calculado');
  let calls = 0;
  api.prepararConstanteDiagnosticadaAcotada('1+2', { reloj: () => { calls++; return 0; } });
  let current = 0;
  const late = api.prepararConstanteDiagnosticadaAcotada('1+2', { reloj: () => ++current < calls ? 0 : plazoSeguridad(24) });
  assert.equal(late.estado, 'presupuesto');
  const sentinel = new Error('cancellation callback');
  assert.throws(() => api.prepararConstanteDiagnosticadaAcotada('1', { cancelado: () => { throw sentinel; } }), e => e === sentinel);
}));
