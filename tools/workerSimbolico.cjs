const { build } = require('esbuild');
const path = require('node:path');

// Artefacto opt-in independiente. Nunca escribe main.js ni activa el host.
function construir(opciones = {}) {
  return build({
    absWorkingDir: path.resolve(__dirname, '..'),
    entryPoints: ['src/CAS/transformar/ejecucion/worker.ts'],
    outfile: 'tmp/cas-worker/simbolico.js', bundle: true,
    platform: 'browser', format: 'iife', target: 'es2020', metafile: true,
    ...opciones,
  });
}
module.exports = { construir };
if (require.main === module) construir().then(r => {
  const salida = Object.values(r.metafile.outputs)[0];
  console.log(`Worker opt-in: tmp/cas-worker/simbolico.js (${salida.bytes} bytes)`);
}).catch(e => { console.error(e); process.exitCode = 1; });
