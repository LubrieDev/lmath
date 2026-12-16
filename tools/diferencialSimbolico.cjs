const { spawnSync } = require('node:child_process');
const { buildSync } = require('esbuild');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const raiz = path.resolve(__dirname, '..');
const fixture = path.join(raiz, 'tests/referencia/sympy-exacto.json');
const python = process.env.LMATH_PYTHON ?? 'python';
const r = spawnSync(python, ['tools/oraculoSimbolico.py'], { cwd: raiz, encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024 });
if (r.error || r.status !== 0) {
  console.error(r.error ?? r.stderr);
  console.error('Instala el oráculo aislado: python -m pip install --target tmp/e17/python sympy==1.14.0');
  process.exit(1);
}
const nuevo = JSON.parse(r.stdout);
if (process.argv[2] === '--write') fs.writeFileSync(fixture, JSON.stringify(nuevo, null, 2) + '\n');
else {
  if (process.argv.length > 2) throw new Error('Uso: node tools/diferencialSimbolico.cjs [--write]');
  assert.deepEqual(nuevo, JSON.parse(fs.readFileSync(fixture, 'utf8')), 'El oráculo fresco difiere del corpus registrado; revisar antes de actualizar');
}
buildSync({ absWorkingDir: raiz, entryPoints: ['tests/diferencial.test.ts'], bundle: true,
  platform: 'node', format: 'cjs', outfile: 'tmp/e17/diferencial.cjs' });
const pruebas = spawnSync(process.execPath, ['tmp/e17/diferencial.cjs'], { cwd: raiz, stdio: 'inherit' });
if (pruebas.error) throw pruebas.error;
if (pruebas.status !== 0) process.exit(pruebas.status ?? 1);
fs.mkdirSync(path.join(raiz, 'tmp/e17'), { recursive: true });
fs.writeFileSync(path.join(raiz, 'tmp/e17/diferencial.json'), JSON.stringify({ sympy: nuevo.sympy,
  semilla: nuevo.semilla, casos: nuevo.casos.length, coincidencias: nuevo.casos.length,
  corpusSha256: createHash('sha256').update(fs.readFileSync(fixture)).digest('hex'),
  limite: 'Comparación exacta acotada; no prueba formal ni equivalencia universal de dominios' }, null, 2) + '\n');
console.log(`${nuevo.casos.length} comparaciones exactas con SymPy ${nuevo.sympy}; corpus reproducido sin diferencias.`);
