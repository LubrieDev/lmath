const { buildSync } = require('esbuild');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const raiz = path.resolve(__dirname, '..');
const [semilla = '23', casos = '256'] = process.argv.slice(2);
if (process.argv.length > 4) throw new Error('Uso: npm run fuzz:symbolic -- [semilla uint32] [casos 1..2048]');
buildSync({ absWorkingDir: raiz, entryPoints: ['tests/fuzz-simbolico.test.ts'], bundle: true,
  platform: 'node', format: 'cjs', outfile: 'tmp/e17/fuzz.cjs' });
console.log(`Fuzz simbólico: semilla=${semilla}, casos por propiedad=${casos}; modelo racional con dominio estricto.`);
const r = spawnSync(process.execPath, ['tmp/e17/fuzz.cjs'], { cwd: raiz, stdio: 'inherit',
  env: { ...process.env, LMATH_FUZZ_SEED: semilla, LMATH_FUZZ_CASES: casos } });
if (r.error) throw r.error;
process.exitCode = r.status ?? 1;
