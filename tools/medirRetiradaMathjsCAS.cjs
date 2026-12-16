// Sequential fresh-process preparation and sampling. No cached timing is
// presented as a new calculation; defaults/cold budget outcomes are retained.
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const os = require('node:os'), assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process'), { buildSync } = require('esbuild');
const { huellasFuentesCAS } = require('./huellasFuentesCAS.cjs');
const root = path.resolve(__dirname, '..');
const numeric = [
  ['trig-polynomial', 'sin(x)+cos(2*x)+x^2', ['x']],
  ['slow-pole', '0.01*x^(0.01*(-2.18))', ['x']],
  ['implicit', 'x^2+y^2-1', ['x', 'y']],
  ['root-field', 'nthRoot(x,3)+atan2(y,x)', ['x', 'y']],
];
const constants = ['9007199254740993', '1.0000000000000000000000000001-1', 'sqrt(16/9)+nthRoot(64,3)', '1/((8/5)+1/((17/14)+1/((8/5)+(17/14))))'];
if (process.argv[2] === '--child') {
  const mode = process.argv[3], index = Number(process.argv[4]);
  const b = buildSync({ stdin: { contents: 'export {evaluarConstanteRacionalTexto,compilarRealRapido} from "./src/CAS/api";export {compilarFuncion,compilarCampo} from "./src/algebra/evaluador";', resolveDir: root, loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs' });
  const m = new Module('retirement-bench', module); m.paths = module.paths;
  m._compile(b.outputFiles[0].text, path.join(root, 'tmp/retirement-bench.cjs')); const a = m.exports;
  const [name, text, vars] = numeric[index], times = [], outcomes = []; let checksum = 0;
  const samples = 10000;
  let compiled;
  if (mode === 'sample-own') { compiled = a.compilarRealRapido(text, vars); assert(compiled, text); }
  for (let i = 0; i < 25; i++) {
    const start = performance.now(); let value;
    if (mode === 'constant') value = a.evaluarConstanteRacionalTexto(constants[index]);
    else if (mode === 'prepare-own') value = a.compilarRealRapido(text, vars);
    else if (mode === 'prepare-consumer-cache') value = vars.length === 2 ? a.compilarCampo(text) : a.compilarFuncion(text, vars[0]);
    else {
      let sum = 0;
      for (let j = 0; j < samples; j++) sum += compiled(1 + (j % 1000) / 1000, 0.3 + (j % 500) / 1000);
      value = sum;
    }
    times.push(performance.now() - start);
    if (mode === 'constant') {
      outcomes.push(value.estado); if (value.estado === 'calculado') checksum += Number(value.valor.n) / Number(value.valor.d);
    } else if (mode === 'sample-own') { assert(Number.isFinite(value)); checksum += value; outcomes.push('binary64-block'); }
    else { outcomes.push(value ? 'compiled' : 'conserved'); if (value) checksum += Number(value(1.25, 0.5)); }
  }
  const warm = times.slice(4).sort((a, b) => a - b);
  console.log(JSON.stringify({ mode, case: mode === 'constant' ? constants[index] : name,
    firstMs: times[0], firstOutcome: outcomes[0], warmups: 3, observations: 21,
    p50Ms: warm[10], p95Ms: warm[19], outcomes, checksum,
    samplesPerObservation: mode === 'sample-own' ? samples : 0,
    scope: mode === 'prepare-consumer-cache' ? 'Repeated-source consumer preparation INCLUDING bounded cache lookup; warm values are not new compilation.'
      : mode === 'sample-own' ? '10000 binary64 samples per block AFTER separate preparation; no exact algebra per sample.'
        : 'No-result-cache operation; includes parse/preparation or exact evaluation; excludes module build/load.' }));
} else {
  const sources = huellasFuentesCAS(['tools/medirRetiradaMathjsCAS.cjs']), results = [];
  for (const mode of ['constant', 'prepare-own', 'prepare-consumer-cache', 'sample-own']) for (let i = 0; i < numeric.length; i++) {
    const r = spawnSync(process.execPath, [__filename, '--child', mode, String(i)], { cwd: root, encoding: 'utf8', maxBuffer: 1024 * 1024 });
    if (r.error || r.status !== 0) throw new Error(r.error?.message ?? r.stderr);
    results.push(JSON.parse(r.stdout));
  }
  assert.deepEqual(huellasFuentesCAS(['tools/medirRetiradaMathjsCAS.cjs']), sources, 'Sources changed during sequential measurement');
  const report = { fecha: new Date().toISOString(), node: process.version, platform: process.platform + '/' + process.arch,
    cpu: os.cpus()[0]?.model, scope: 'Sequential fresh desktop Node process per operation/input. First call excludes build/load. Three warmups and 21 warm observations. Cache lookup and calculation are separate. Not native transport, paint, startup or mobile.', results, sources };
  const output = path.join(root, 'tmp/cas-migration-20261016/performance.json');
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ output, rows: results.length, results: results.map(({ mode, case: name, firstMs, firstOutcome, p50Ms, p95Ms }) => ({ mode, case: name, firstMs, firstOutcome, p50Ms, p95Ms })) }));
}
