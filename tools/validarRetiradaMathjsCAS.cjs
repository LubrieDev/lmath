// Reproducible sequential checks. Never runs the ordinary build that overwrites
// shared main.js, nor any 3D command. Plugin deadlines are unchanged.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { huellasFuentesCAS } = require('./huellasFuentesCAS.cjs');
const root = path.resolve(__dirname, '..'), dir = path.join(root, 'tmp/cas-migration-20261016');
const npm = path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
const mode = process.argv[2] ?? 'base';
const run = (script, args = [], env = {}) => ({ label: [script, ...args].join(' '), args: [script, ...args], env });
const npmRun = script => ({ label: 'npm ' + (script === 'test' ? 'test' : 'run ' + script), args: [npm, ...(script === 'test' ? ['test'] : ['run', script])] });
const commands = mode === 'base' ? [npmRun('typecheck'), npmRun('test'), npmRun('test:cas-independence'),
  run('--test', ['--test-concurrency=1', 'tests/worker-simbolico.test.cjs', 'tests/cas-host.test.cjs']),
  ...['test:zoom', 'test:ui', 'test:tools', 'test:i18n', 'bateria', 'fuzz', 'fuzz:symbolic', 'test:docs'].map(npmRun)]
  : mode === 'references' ? [
    ...[20261016, 12345].flatMap(seed => [run('tools/diferencialConstantesRacionalesCAS.cjs', [], { LMATH_CONSTANT_SEED: String(seed) }),
      run('tools/diferencialCompiladorPropioCAS.cjs', [], { LMATH_NUMERIC_SEED: String(seed) })]),
    ...['diferencialParametrosCAS', 'diferencialDerivadasCAS', 'diferencialPrimitivasCAS', 'diferencialConvergenciaCAS',
      'diferencialIntegralesDefinidasCAS', 'diferencialEvaluacionRealCAS'].map(n => run('tools/' + n + '.cjs'))]
    : mode === 'build' ? [run('tools/validarCASAislado.cjs', ['build'], { LMATH_CAS_ISOLATED_DIR: 'tmp/cas-migration-20261016/native' })]
      : mode === 'native' ? [run('tools/probarDeslizadoresCAS.cjs', [], { LMATH_CAS_ISOLATED_DIR: 'tmp/cas-migration-20261016/native', LMATH_CAS_SLIDER_DIR: 'tmp/cas-migration-20261016/sliders' })]
        : mode === 'measure' ? [run('tools/medirRetiradaMathjsCAS.cjs')] : null;
assert(commands, 'Use base|references|build|native|measure');
fs.mkdirSync(dir, { recursive: true });
const sources = huellasFuentesCAS(['tools/validarRetiradaMathjsCAS.cjs', 'tools/medirRetiradaMathjsCAS.cjs', 'tools/diferencialCompiladorPropioCAS.cjs', 'tools/diferencialConstantesRacionalesCAS.cjs', 'tests/referencia/constantes-racionales.py', 'tests/cas-independencia.test.cjs']);
const rows = [], report = path.join(dir, `validation-${mode}.json`);
for (let i = 0; i < commands.length; i++) {
  const c = commands[i], log = path.join(dir, `${mode}-${String(i + 1).padStart(2, '0')}.log`);
  console.log(`[${i + 1}/${commands.length}] ${c.label}`);
  const startedUTC = new Date().toISOString();
  const r = spawnSync(process.execPath, c.args, { cwd: root, env: { ...process.env, ...c.env }, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  fs.writeFileSync(log, (r.stdout ?? '') + (r.stderr ?? ''));
  rows.push({ ...c, startedUTC, finishedUTC: new Date().toISOString(), exitCode: r.status, error: r.error?.message, log: path.relative(root, log).replaceAll('\\', '/') });
  const stable = JSON.stringify(huellasFuentesCAS(['tools/validarRetiradaMathjsCAS.cjs', 'tools/medirRetiradaMathjsCAS.cjs', 'tools/diferencialCompiladorPropioCAS.cjs', 'tools/diferencialConstantesRacionalesCAS.cjs', 'tests/referencia/constantes-racionales.py', 'tests/cas-independencia.test.cjs'])) === JSON.stringify(sources);
  fs.writeFileSync(report, JSON.stringify({ mode, dateUTC: new Date().toISOString(), sourcesStable: stable, sources, rows }, null, 2) + '\n');
  if (r.error || r.status !== 0 || !stable) {
    console.error((r.stdout ?? '').split('\n').slice(-14).join('\n') + '\n' + (r.stderr ?? ''));
    throw new Error(r.error?.message ?? (!stable ? 'Sources changed during validation' : 'Failed: ' + c.label));
  }
  console.log('PASS; log: ' + path.relative(root, log));
}
console.log('PASS: ' + mode + ', ' + rows.length + ' sequential stages; ' + report);
