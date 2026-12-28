// El servicio usa los temporizadores de `window`, que Node no tiene.
globalThis.window ??= globalThis;
const { build } = require('esbuild');
const { Worker } = require('node:worker_threads');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { construir } = require('../../tools/workerSimbolico.cjs');

const raiz = path.resolve(__dirname, '../..');
const conCobertura = !!process.env.NODE_V8_COVERAGE;
const directorio = conCobertura ? 'coverage/.bundles' : 'tmp/e16';
let preparacion;
let codigoMapeado;
function preparar() {
  return preparacion ??= (async () => {
    const [worker, api] = await Promise.all([
      construir({ write: false, ...(conCobertura ? { sourcemap: 'inline', sourcesContent: true,
        outfile: 'coverage/.bundles/simbolico-worker.cjs' } : {}) }),
      build({ absWorkingDir: raiz, entryPoints: ['tests/referencia/worker-simbolico.ts'],
        bundle: true, platform: 'node', format: 'cjs', outfile: `${directorio}/worker-api.cjs`, write: false,
        ...(conCobertura ? { sourcemap: 'inline', sourcesContent: true } : {}) }),
    ]);
    await mkdir(path.join(raiz, directorio), { recursive: true });
    await writeFile(path.join(raiz, directorio, 'worker-api.cjs'), api.outputFiles[0].contents);
    if (conCobertura) {
      await writeFile(path.join(raiz, directorio, 'simbolico-worker.cjs'), worker.outputFiles[0].contents);
      codigoMapeado = worker.outputFiles[0].text;
    }
    return { api: require(path.join(raiz, directorio, 'worker-api.cjs')),
      codigo: worker.outputFiles[0].text, bytesWorker: worker.outputFiles[0].contents.length };
  })();
}
/** Ejecuta el MISMO bundle browser mediante un puente de mensajería Node. Las
 * pruebas ejercitan un hilo real; no simulan el cálculo del worker. */
function crearPuerto(codigo) {
  const puente = `
    const { parentPort } = require('node:worker_threads');
    globalThis.self = globalThis;
    globalThis.postMessage = data => {
      ${conCobertura ? "require('node:v8').takeCoverage();" : ''}
      parentPort.postMessage(data);
    };
    parentPort.on('message', data => globalThis.onmessage({data}));
  `;
  // Separar el puente del módulo evita desplazar los offsets del source map.
  // Solo las pruebas con cobertura escriben el bundle browser en disco.
  const carga = conCobertura && codigo === codigoMapeado
    ? `require(${JSON.stringify(path.join(raiz, directorio, 'simbolico-worker.cjs'))});`
    : codigo;
  const w = new Worker(puente + carga, { eval: true });
  const puerto = { onmessage: null, onerror: null, onmessageerror: null,
    postMessage: data => w.postMessage(data), terminate: () => { puerto.terminaciones++; void w.terminate(); },
    terminaciones: 0, mensajes: [], salida: new Promise(resolve => w.once('exit', resolve)) };
  w.on('message', data => { puerto.mensajes.push(data); puerto.onmessage?.({ data }); });
  w.on('error', error => puerto.onerror?.(error));
  w.on('messageerror', error => puerto.onmessageerror?.(error));
  return puerto;
}
module.exports = { preparar, crearPuerto };
