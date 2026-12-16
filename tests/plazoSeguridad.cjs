// Comparte con las pruebas CJS el plazo de seguridad REAL del CAS, compilado desde su fuente,
// para que ninguna prueba repita a mano el número (ver src/CAS/ejecucion/plazoSeguridad.ts).
const { buildSync } = require('esbuild');
const { runInNewContext } = require('node:vm');
const path = require('node:path');
const codigo = buildSync({
  entryPoints: [path.join(__dirname, '../src/CAS/ejecucion/plazoSeguridad.ts')],
  bundle: true, platform: 'node', format: 'cjs', write: false,
}).outputFiles[0].text;
const modulo = { exports: {} };
runInNewContext(codigo, { module: modulo, exports: modulo.exports });
module.exports = modulo.exports;
