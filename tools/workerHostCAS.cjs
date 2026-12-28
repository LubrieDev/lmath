const { build } = require('esbuild');
const path = require('node:path');

// The CAS worker on its own, for real-thread tests; main.js reuses its own code (src/host/codigoWorker.ts).
function construirWorkerHost(opciones = {}) {
  return build({ absWorkingDir: path.resolve(__dirname, '..'),
    entryPoints: ['src/host/cas/worker.ts'], outfile: 'tmp/cas-worker/host.js',
    bundle: true, platform: 'browser', format: 'iife', target: 'es2020',
    minify: true, charset: 'utf8', legalComments: 'eof', write: false, metafile: true, ...opciones });
}
module.exports = { construirWorkerHost };
