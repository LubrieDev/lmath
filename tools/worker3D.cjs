const { build } = require('esbuild');
const path = require('node:path');

// The exact browser bundle embedded in main.js; also used by real-thread tests.
function construirWorker3D(opciones = {}) {
  return build({ absWorkingDir: path.resolve(__dirname, '..'),
    entryPoints: ['src/host/espacio/worker.ts'], outfile: 'tmp/worker3d/worker.js',
    bundle: true, platform: 'browser', format: 'iife', target: 'es2020',
    minify: true, charset: 'utf8', legalComments: 'eof', write: false, metafile: true, ...opciones });
}
module.exports = { construirWorker3D };
