const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), Module = require('node:module'), { spawnSync } = require('node:child_process');
const { buildSync } = require('esbuild');
const { huellasFuentesCAS } = require('./huellasFuentesCAS.cjs');
const root = path.resolve(__dirname, '..'), dir = path.resolve(root, process.env.LMATH_PRODUCT_REFERENCE_DIR || 'tmp/cas-integrand-20261016');
assert(dir.startsWith(path.join(root, 'tmp') + path.sep), 'Reference output must remain under repository tmp/');
const files = ['tools/diferencialProductoCocientesCAS.cjs', 'tests/referencia/producto-cocientes.py', 'tests/referencia/integrando-fraccion-compuesta.json', 'tests/referencia/integrando-fraccion-compuesta-formal.json'];
const sources = huellasFuentesCAS(files);
const b = buildSync({ absWorkingDir: root, stdin: { contents: 'export {presentarProductoCocientesTexto,leerEntradaSimbolica} from "./src/CAS/api";', resolveDir: root, loader: 'ts' },
  bundle: true, write: false, metafile: true, platform: 'node', format: 'cjs' });
assert.equal(Object.values(b.metafile.outputs).flatMap(o => Object.entries(o.inputs)).filter(([f, v]) => f.includes('node_modules/mathjs/') && v.bytesInOutput).length, 0);
const m = new Module('own-quotient-reference', module); m.paths = module.paths;
m.require = id => { throw Error('Unexpected runtime dependency: ' + id); };
m._compile(b.outputFiles[0].text, path.join(dir, 'own-reference.cjs'));
const api = m.exports, original = require('../tests/referencia/integrando-fraccion-compuesta.json');
let state = 20261016;
const integer = n => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state % n; };
const cases = [{ kind: 'user', source: original.integrand }];
for (let i = 0; i < 64; i++) {
  const parameters = [integer(7)-3, integer(4), integer(5)-2];
  const [a, b, c] = parameters;
  cases.push({ kind: 'generated', parameters: parameters.map(String), source: `(sin(x)/(x-(${a})))/(sqrt(x+(${b}))+(${c}))` });
}
for (let i = 0; i < 64; i++) {
  const parameters = [integer(5)+1, integer(4)+1, integer(6)+1, integer(4)+1, integer(3)];
  const [a,b,m,k,fn]=parameters, numerator=['sin(x)','ln(x)','ln(x^3+sqrt(x))'][fn];
  cases.push({kind:'laurent',parameters:parameters.map(String),source:`(${numerator}/(${a}*x^(-${m})+${b}))/x^${k}`});
}
for (const c of cases) {
  const r = api.presentarProductoCocientesTexto(c.source, { reloj: () => 0 });
  assert.equal(r.estado, 'calculado', c.source + ': ' + r.motivo);
  if(c.kind==='user')assert.equal(r.valor.latex,require('../tests/referencia/integrando-fraccion-compuesta-formal.json').latex);
  c.text = r.valor.texto; c.latex = r.valor.latex;
  c.printed = [c.text, c.latex].map(s => { const e = api.leerEntradaSimbolica(s, 'lmath'); assert(e, s); return e.expresion; });
}
const points = [[-3, 1], [-1, 1], [-1, 2], [0, 1], [1, 100], [1, 4], [1, 2], [3, 4], [1, 1], [5, 4], [2, 1], [3, 1]];
const py = spawnSync(process.env.LMATH_PYTHON || 'python', ['tests/referencia/producto-cocientes.py'], { cwd: root,
  input: JSON.stringify({ cases, points }, (_k, v) => typeof v === 'bigint' ? String(v) : v), encoding: 'utf8', maxBuffer: 8*1024*1024 });
assert.equal(py.status, 0, py.error?.message || py.stderr);
assert.deepEqual(huellasFuentesCAS(files), sources, 'Sources changed during the independent reference');
const report = { dateUTC: new Date().toISOString(), seed: 20261016, reference: JSON.parse(py.stdout), sources,
  ownBundleSha256: crypto.createHash('sha256').update(b.outputFiles[0].contents).digest('hex'), mathjsBytes: 0,
  scope: 'Original sources and actual emitted internal text/TeX. Fixed clock isolates mathematical coverage, not elapsed-time evidence. No external runtime require.', cases };
fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'independent-reference.json'), JSON.stringify(report, (_k, v) => typeof v === 'bigint' ? String(v) : v, 2)+'\n');
console.log(JSON.stringify({ seed: report.seed, ...report.reference, mathjsBytes: 0 }));
