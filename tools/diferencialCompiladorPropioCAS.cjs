// Compatibility oracle remains development-only. Exact/domain corrections are
// separate analytical controls, never hidden as successful MathJS agreement.
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const assert = require('node:assert/strict'), { buildSync } = require('esbuild');
const { huellasFuentesCAS } = require('./huellasFuentesCAS.cjs');
const root = path.resolve(__dirname, '..'), source = huellasFuentesCAS(['tools/diferencialCompiladorPropioCAS.cjs']);
const b = buildSync({ stdin: { contents: 'export {compilarRealRapido} from "./src/CAS/api";export {compilarNativo} from "./src/algebra/compilador";export {compilarExpresion} from "./src/algebra/evaluador";', resolveDir: root, loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs' });
const m = new Module('compiler-reference', module); m.paths = module.paths;
m._compile(b.outputFiles[0].text, path.join(root, 'tmp/compiler-reference.cjs')); const a = m.exports;
const seed = Number(process.env.LMATH_NUMERIC_SEED ?? 20261016); let state = seed >>> 0;
const random = n => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state % n; };
const cases = [];
for (let i = 0; i < 32; i++) {
  const c = (random(1001) - 500) / 100, d = (1 + random(49)) / 10;
  for (const [family, text] of [
    ['polynomial', `${c}*x^3-${d}*x+1`],
    ['rational', `(${c}*x+${d})/(1+x^2)`],
    ['trig', `sin(${d}*x)+cos(x)^2`],
    ['radical', `nthRoot(x,3)+sqrt(x^2+${d})`],
    ['fraction-power', `x^(1/3)+x^(2/3)`],
    ['elementary', `exp(-${d}*x^2)+log(x^2+${d})`],
    ['two-variable', `atan2(y,x)+hypot(x,y,${d})`],
    ['hyperbolic', `asinh(x)+acsch(x)+acoth(x^2+${d}+1)`],
  ]) cases.push({ family, text });
}
for (const text of ['x^pi', 'erf(x)', 'gamma(x+5)', 'x mod 3']) cases.push({ family: 'compatibility-only', text });
const points = [-8, -3, -1, -0, 0, 1, 3, 8, 42];
for (let i = 0; i < 96; i++) points.push((random(10001) - 5000) / 1000);
const clean = x => typeof x === 'number' ? x : NaN;
const same = (x, y) => Number.isNaN(x) || Number.isNaN(y) ? Number.isNaN(x) && Number.isNaN(y)
  : !Number.isFinite(x) || !Number.isFinite(y) ? x === y
    : Math.abs(x - y) <= 1e-12 * Math.max(Math.abs(x), Math.abs(y), Number.MIN_VALUE);
let checks = 0, admitted = 0, compatibility = 0;
const rows = [];
for (const { family, text } of cases) {
  const vars = family === 'two-variable' ? ['x', 'y'] : ['x'];
  const reference = a.compilarExpresion(text), f = a.compilarRealRapido(text, vars);
  if (!f) {
    compatibility++;
    assert.equal(family, 'compatibility-only', 'Unexpected own admission loss: ' + text);
    if (text === 'x^pi' || text === 'x mod 3') {
      const old = a.compilarNativo(text, vars, ([x, y]) => reference({ x, y }));
      assert(old, 'Existing accelerated compatibility route must remain: ' + text);
    }
    rows.push({ family, text, admission: 'compatibility' }); continue;
  }
  admitted++;
  for (let i = 0; i < points.length; i++) {
    const x = points[i], y = points[(i * 7 + 3) % points.length];
    const got = f(x, y), expected = clean(reference({ x, y }));
    assert(same(got, expected), `${text} at ${x},${y}: ${got} versus ${expected}`); checks++;
  }
  rows.push({ family, text, admission: 'own', checks: points.length });
}
const controls = [
  ['x^1.0000000000000000000001', -1, NaN],
  ['x^1e-1000', 0, 0],
  ['(1/(x-42))^0', 42, NaN],
  ['((x-42)^0)^0', 42, NaN],
  ['0.01*x^(0.01*(-2.18))', 0, Infinity],
];
for (const [text, x, expected] of controls) {
  const f = a.compilarRealRapido(text, ['x']); assert(f, text);
  assert(Object.is(f(x), expected) || Number.isNaN(f(x)) && Number.isNaN(expected), text);
}
assert.deepEqual(huellasFuentesCAS(['tools/diferencialCompiladorPropioCAS.cjs']), source, 'Sources changed');
const report = { estado: 'PASS', fecha: new Date().toISOString(), seed, admitted, compatibility, checks,
  analyticalControls: controls.length, rows, sources: source,
  scope: 'Finite seeded compatibility corpus against the guarded MathJS evaluator, plus separately justified exact-domain controls; no timing, painting, mobile or universal coverage claim.' };
const output = path.join(root, 'tmp/cas-migration-20261016', `numeric-reference-${seed}.json`);
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ estado: report.estado, seed, admitted, compatibility, checks, analyticalControls: controls.length, output }));
