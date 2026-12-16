const { build } = require('esbuild');
const path = require('node:path');

// The exact browser bundle embedded in main.js; also used by real-thread tests.
function construirWorkerHost(opciones = {}) {
  return build({ absWorkingDir: path.resolve(__dirname, '..'),
    entryPoints: ['src/host/cas/worker.ts'], outfile: 'tmp/cas-worker/host.js',
    bundle: true, platform: 'browser', format: 'iife', target: 'es2020',
    minify: true, charset: 'utf8', legalComments: 'eof', write: false, metafile: true, ...opciones });
}
module.exports = { construirWorkerHost };
