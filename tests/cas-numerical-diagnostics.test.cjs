const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '..');
const bundle = buildSync({ absWorkingDir: root, stdin: { contents:
  'export {compilarProgramaRealDiagnosticado,leerProgramaNumerico} from "./src/CAS/api";', resolveDir: root, loader: 'ts' },
  bundle: true, write: false, metafile: true, platform: 'node', format: 'cjs' });
const m = new Module(path.join(root, 'tests/memory-numerical-diagnostics.cjs'), module); m.paths = module.paths;
m.require = id => { throw new Error('External runtime dependency: ' + id); };
m._compile(bundle.outputFiles[0].text, m.id);
const api = m.exports;
const prepare = (source, vars = []) => {
  const ir = api.leerProgramaNumerico(source); assert.ok(ir, source);
  const f = api.compilarProgramaRealDiagnosticado(ir, vars); assert.equal(typeof f, 'function', source); return f;
};

test('P3b: compensated range remains approximate with an explicit observation', () => {
  for (const [source, value] of [['1/exp(1000)', 0], ['(1e308*1e308)^0', 1],
    ['(1e308*1e308)^-1', 0], ['1/(1e308*1e308)', 0], ['atan(exp(1000))', Math.PI / 2]]) {
    const r = prepare(source)(); assert.equal(r.estado, 'aproximado', source); assert.equal(r.valor, value, source);
    assert.ok(r.advertencias.some(i => i.causa === 'desbordamiento'), source);
  }
});

test('P3b: source zero denominators, power poles and guarded trig poles cannot be hidden', () => {
  for (const source of ['1/(1/0)', '(1/0)^0', '(1/0)^-1', '(0^-1)^-1', '1/tan(pi/2)', '1/sec(pi/2)', '1/csc(0)'])
    assert.equal(prepare(source)().estado, 'rechazo-numerico', source);
});

test('P3b: every evaluated branch keeps its own rejection despite unrelated overflow', () => {
  for (const source of ['1/exp(1000)+(1/0)^-1', '(1/0)^-1+1/exp(1000)',
    '(1e308*1e308)^0+(1/tan(pi/2))']) assert.equal(prepare(source)().estado, 'rechazo-numerico', source);
});

test('P3b: unknown numerical real results and unresolved range are not domain certificates', () => {
  assert.equal(prepare('sqrt(-1)^0')().estado, 'indeterminado');
  assert.equal(prepare('abs(sqrt(-1)^0)')().estado, 'indeterminado');
  assert.equal(prepare('sin(exp(1000))')().estado, 'rango-no-resuelto');
  assert.equal(prepare('exp(1000)')().estado, 'rango-no-resuelto');
  // The written denominator is positive but underflows to zero. The result
  // describes a numerical guard, never proof that the source denominator is 0.
  assert.equal(prepare('1/1e-1000')().estado, 'rechazo-numerico');
});

test('P3b: arguments and returned observations are isolated between calls', () => {
  const f = prepare('1/x', ['x']), r = f(0); assert.equal(r.estado, 'rechazo-numerico');
  r.incidencias.push({ causa: 'division-por-cero', operacion: 'forged' });
  assert.deepEqual(f(2), { estado: 'aproximado', valor: 0.5, advertencias: [] });
  assert.equal(f().estado, 'entrada-invalida'); assert.equal(f(Infinity).estado, 'entrada-invalida');
  assert.deepEqual(f(2), { estado: 'aproximado', valor: 0.5, advertencias: [] });
});

test('P3b: written powers, signed zero and IR snapshots retain their existing contracts', () => {
  assert.equal(prepare('(-32)^(1/5)')().valor, -2);
  assert.equal(prepare('0^1e-1000')().valor, 0);
  assert.ok(Object.is(prepare('-0')().valor, -0));
  const ir = api.leerProgramaNumerico('1/x'), f = api.compilarProgramaRealDiagnosticado(ir, ['x']);
  ir.operador = '*'; ir.derecha.nombre = 'y';
  assert.equal(f(0).incidencias[0].operacion, '/'); assert.equal(f(2).valor, 0.5);
});

test('P3b: exact metadata cannot erase the observed source exponent', () => {
  const ir = { clase: 'binaria', operador: '^', izquierda: { clase: 'numero', valor: 2 },
    derecha: { clase: 'binaria', operador: '/', izquierda: { clase: 'numero', valor: 1 }, derecha: { clase: 'numero', valor: 0 } },
    exponenteExacto: { n: 0n, d: 1n } };
  assert.equal(api.compilarProgramaRealDiagnosticado(ir, [])().estado, 'rechazo-numerico');
});

test('P3b: unexpected primitive errors propagate and do not poison later diagnostic calls', () => {
  const f = prepare('sin(x)', ['x']), original = Math.sin, error = new Error('primitive failure');
  try { Math.sin = () => { throw error; }; assert.throws(() => f(1), e => e === error); }
  finally { Math.sin = original; }
  assert.deepEqual(f(1), { estado: 'aproximado', valor: Math.sin(1), advertencias: [] });
});

test('P3b: diagnostic execution has no MathJS dependency or per-call exact/reading session', () => {
  const f = prepare('sin(x)+x^(2/3)+1/(1+x^2)', ['x']), original = globalThis.performance;
  try {
    globalThis.performance = { now() { throw new Error('diagnostic sample reopened a session'); } };
    for (let i = 1; i <= 512; i++) assert.equal(f(i / 512).estado, 'aproximado');
  } finally { globalThis.performance = original; }
  const emitted = Object.entries(Object.values(bundle.metafile.outputs)[0].inputs).filter(([, v]) => v.bytesInOutput > 0);
  assert.ok(!emitted.some(([file]) => file.includes('node_modules/mathjs/')));
});

test('P3b: preparation retains bounded IR and real finite input admission', () => {
  const cyclic = { clase: 'unaria', operador: '-' }; cyclic.argumento = cyclic;
  assert.equal(api.compilarProgramaRealDiagnosticado(cyclic, []), null);
  assert.equal(api.compilarProgramaRealDiagnosticado({ clase: 'numero', valor: 1 }, ['x', 'x']), null);
  assert.equal(api.compilarProgramaRealDiagnosticado({ clase: 'numero', valor: 1 }, ['x', 'y', 'z']), null);
  assert.equal(api.compilarProgramaRealDiagnosticado({ clase: 'nombre', nombre: 'Infinity' }, []), null);
});
