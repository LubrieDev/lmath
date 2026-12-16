const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '..');
function load(contents) {
  const bundle = buildSync({ absWorkingDir: root, stdin: { contents, resolveDir: root, loader: 'ts' },
    bundle: true, write: false, metafile: true, platform: 'node', format: 'cjs' });
  const m = new Module(path.join(root, 'tests/memory-finite.cjs'), module); m.paths = module.paths;
  m.require = id => { throw new Error('External runtime dependency: ' + id); };
  m._compile(bundle.outputFiles[0].text, m.id);
  return { api: m.exports, bundle };
}
const { api, bundle } = load('export {compilarRealRapido,compilarProgramaReal} from "./src/CAS/api";');
const compile = (source, variables = [], profile = 'finito') => {
  const f = api.compilarRealRapido(source, variables, profile);
  assert.equal(typeof f, 'function', source);
  return f;
};

test('P3: default tracing contract retains IEEE division signals, association and signed zero', () => {
  assert.equal(compile('1/x', ['x'], 'trazado')(0), Infinity);
  assert.equal(api.compilarRealRapido('1/x', ['x'])(0), Infinity);
  assert.equal(api.compilarRealRapido('1/(1/x)', ['x'])(0), 0);
  assert.equal(compile('1e16+(x-1e16)', ['x'], 'trazado')(1), 0);
  assert.ok(Object.is(compile('x/-1', ['x'], 'trazado')(0), -0));
  assert.equal(compile('x^(1/3)', ['x'], 'trazado')(-8), -2);
});

test('P3: prepared sampling does not reopen parsing, exact work or a clock', () => {
  const functions = ['trazado', 'finito'].map(profile => compile('sin(x)+x^(2/3)+1/(1+x^2)', ['x'], profile));
  const original = globalThis.performance;
  try {
    globalThis.performance = { now() { throw new Error('sample opened an exact session'); } };
    for (const f of functions) for (let i = 1; i <= 512; i++) assert.ok(Number.isFinite(f(i / 512)));
  } finally { globalThis.performance = original; }
  const emitted = Object.entries(Object.values(bundle.metafile.outputs)[0].inputs).filter(([, x]) => x.bytesInOutput > 0);
  assert.ok(!emitted.some(([f]) => f.includes('node_modules/mathjs/')));
});

test('P3: finite profile rejects nonfinite operands before a reciprocal or power can hide them', () => {
  for (const source of ['1/(1/0)', '(1/0)^-1', '(1/0)^0', 'sqrt(-1)^0', 'abs(sqrt(-1)^0)',
    '(-32)^1.0000000000000000000001', '(1/0)^1e-1000', '1/exp(1000)',
    '(exp(1000)/exp(1000))^0', '(1e308*1e308)^0', '0^0', '0*sqrt(-1)', '0/(1-1)'])
    assert.ok(Number.isNaN(compile(source)()), source);
  assert.equal(compile('0^1e-1000')(), 0);
  assert.equal(compile('(-32)^(1/5)')(), -2);
  assert.ok(Object.is(compile('-0')(), -0));
});

test('P3: finite IR execution checks live inputs and the source of static power metadata', () => {
  const f = compile('1/x', ['x']);
  assert.ok(Number.isNaN(f(0))); assert.ok(Number.isNaN(f(Infinity))); assert.equal(f(2), 0.5);
  const exponent = { clase: 'binaria', operador: '/', izquierda: { clase: 'numero', valor: 1 }, derecha: { clase: 'numero', valor: 0 } };
  const program = { clase: 'binaria', operador: '^', izquierda: { clase: 'numero', valor: 2 }, derecha: exponent,
    exponenteExacto: { n: 0n, d: 1n } };
  // Static metadata does not authorize skipping numerical definedness checks.
  assert.ok(Number.isNaN(api.compilarProgramaReal(program, [], 'finito')()));
});

test('P3: unknown numerical profiles are rejected before preparation', () => {
  assert.equal(api.compilarRealRapido('1', [], 'arbitrary'), null);
  assert.equal(api.compilarProgramaReal({ clase: 'numero', valor: 1 }, [], 'arbitrary'), null);
});

test('P3: constant admission isolates calculated exponents from written exponent semantics', () => {
  const { api: constants } = load('export {prepararConstanteNativa} from "./src/algebra/constanteNativa";');
  for (const source of ['2^(1e16+1-1e16)', '(-32)^(1/(2+3))', '2^(0.1+0.2)', '2^pi', 'x+1'])
    assert.equal(constants.prepararConstanteNativa(source), null, source);
  // phi is the golden ratio, a named constant of the own reader/compiler since the constant
  // expansion (pi/e/tau/phi). Admission must give exactly the value of the historical MathJS
  // route, so admitting it cannot change what a note draws.
  assert.equal(constants.prepararConstanteNativa('phi')(), (1 + Math.sqrt(5)) / 2);
  for (const source of ['(-32)^1.0000000000000000000001', 'sqrt(-1)^0', '(1/0)^0', '1/(1/0)']) {
    const f = constants.prepararConstanteNativa(source);
    assert.equal(typeof f, 'function', source); assert.ok(Number.isNaN(f()), source);
  }
  assert.equal(constants.prepararConstanteNativa('(-32)^(1/5)')(), -2);
  assert.equal(constants.prepararConstanteNativa('2^3')(), 8);
  assert.equal(constants.prepararConstanteNativa('2^(-3)')(), 0.125);
});

test('P3: finite rejection is not a domain proof and cannot replace the constant consumer yet', () => {
  // exp(1000) exists over the reals; an overflowing intermediate cannot decide
  // that 1/exp(1000) is undefined. No migration/fallback is inferred from NaN.
  assert.ok(Number.isNaN(compile('1/exp(1000)')()));
  assert.equal(compile('1/exp(1000)', [], 'trazado')(), 0);
  assert.ok(Number.isNaN(compile('1/(1/0)')()));
  assert.equal(compile('1/(1/0)', [], 'trazado')(), 0);
});

test('P3: finite closures preserve ordered scopes and snapshot caller-owned IR', () => {
  const f = compile('x-2*y', ['y', 'x']);
  assert.equal(f(7, 3), -11); assert.ok(Number.isNaN(f(7, Infinity))); assert.equal(f(7, 3), -11);
  const program = { clase: 'binaria', operador: '+', izquierda: { clase: 'numero', valor: 1 }, derecha: { clase: 'nombre', nombre: 'x' } };
  const g = api.compilarProgramaReal(program, ['x'], 'finito');
  program.izquierda.valor = 99;
  assert.equal(g(2), 3); assert.ok(Number.isNaN(g(NaN)));
});
