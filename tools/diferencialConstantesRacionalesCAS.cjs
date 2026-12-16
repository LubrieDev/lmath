const { buildSync } = require('esbuild');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { huellasFuentesCAS } = require('./huellasFuentesCAS.cjs');
const root = path.resolve(__dirname, '..');
const extra = ['tools/diferencialConstantesRacionalesCAS.cjs', 'tests/referencia/constantes-racionales.py'];
const hashes = huellasFuentesCAS(extra);
const build = buildSync({ stdin: { contents: 'export {evaluarConstanteRacionalTexto} from "./src/CAS/api";', resolveDir: root, loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs' });
const loaded = new Module('constant-reference', module); loaded.paths = module.paths;
loaded._compile(build.outputFiles[0].text, path.join(root, 'tmp/constant-reference.cjs'));
const seed = Number(process.env.LMATH_CONSTANT_SEED ?? 20261016);
let state = seed >>> 0;
const random = n => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state % n; };
const cases = ['9007199254740993', '0.12345678901234567890123456789', '1.0000000000000000000000000001-1',
  '(-32)^0.2', '(-32)^(1/5)', '0*(1/0)', '0*sqrt(-1)', '0^0', 'sqrt(2)', 'sqrt(16/9)',
  '(-8)^(-2/3)', '1e-100', '(9/8)/(15/16)+(2/3)-(1/15)'];
for (let i = 0; i < 256; i++) {
  const a = random(41) - 20, b = 1 + random(19), c = random(31) - 15, d = 1 + random(17);
  const k = 2 + random(5), q = 1 + random(10), n = 1 + random(9);
  cases.push(`(${a}/${b})/(1+(${c}/${d})^2)`);
  cases.push(`nthRoot(${BigInt(q) ** BigInt(k)}/${BigInt(n) ** BigInt(k)},${k})+0.0000000000000000000000000001`);
}
const results = cases.map(text => {
  // Fixed clock isolates mathematical coverage; all bit/node/op limits remain.
  // Real-clock cold/warm measurements are a separate command/report.
  const r = loaded.exports.evaluarConstanteRacionalTexto(text, { reloj: () => 0 });
  return { text, estado: r.estado, value: r.estado === 'calculado' ? { n: String(r.valor.n), d: String(r.valor.d) } : null };
});
const py = spawnSync(process.env.LMATH_PYTHON ?? 'python', ['tests/referencia/constantes-racionales.py'], {
  cwd: root, input: JSON.stringify(cases), encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
if (py.error || py.status !== 0) throw new Error(py.error?.message ?? py.stderr);
const expected = JSON.parse(py.stdout);
for (let i = 0; i < cases.length; i++) assert.deepEqual(results[i].value, expected[i], cases[i]);
assert.deepEqual(huellasFuentesCAS(extra), hashes, 'Source changed during reference');
const report = { estado: 'PASS', fecha: new Date().toISOString(), seed, cases: cases.length,
  calculated: results.filter(r => r.estado === 'calculado').length,
  scope: 'Own original-source grammar versus independent Python ast/Fraction, exact reconstruction of roots, fixed clock; not timing, visual evidence or universal coverage.',
  python: py.stderr, results, sources: hashes };
const out = path.join(root, 'tmp/cas-migration-20261016', `constant-reference-${seed}.json`);
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ estado: report.estado, seed, cases: report.cases, calculated: report.calculated, out }));
