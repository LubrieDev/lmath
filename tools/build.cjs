const { build, version: esbuildVersion } = require('esbuild');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { createHash } = require('node:crypto');
const { construirWorkerHost } = require('./workerHostCAS.cjs');
const { construirWorker3D } = require('./worker3D.cjs');

const raiz = path.resolve(__dirname, '..');
// Una sola configuración: medir y publicar deben analizar exactamente el mismo bundle.
const opciones = {
  absWorkingDir: raiz, entryPoints: ['main.ts'], outfile: 'main.js',
  bundle: true, external: ['obsidian'], format: 'cjs', platform: 'browser',
  target: 'es2020', loader: { '.woff2': 'dataurl' },
  // Sin keepNames: envolvía cada función y clase en __name(), un defineProperty por función al
  // activar el plugin, ≈ 21–25 ms de los ≈ 50 ms que 2.1.0 tardaba más que 2.0.1 en frío. mathjs
  // no lo necesita: typed-function nombra sus funciones con el nombre explícito de cada fábrica.
  // charset utf8: con el valor por defecto, cada carácter no ASCII de las traducciones ocupa 6 bytes.
  minify: true, charset: 'utf8', legalComments: 'eof',
};

function grupo(ruta) {
  if (ruta === 'src/host/cas/codigoWorker.ts') return 'embedded CAS worker';
  if (ruta === 'src/host/espacio/codigoWorker.ts') return 'embedded 3D worker';
  if (ruta.startsWith('node_modules/mathjs/')) return 'mathjs';
  if (ruta.startsWith('node_modules/')) return 'other dependencies';
  if (ruta.startsWith('assets/')) return 'assets';
  if (ruta.startsWith('src/')) return ruta.split('/').slice(0, 2).join('/');
  return 'entry and other files';
}

function resumir(metafile, contenido, entrada = 'main.ts') {
  const salida = Object.values(metafile.outputs).find(o => o.entryPoint === entrada);
  if (!salida) throw new Error(`No se encontró el bundle de ${entrada}`);
  const archivos = Object.entries(salida.inputs).map(([ruta, v]) => ({
    path: ruta.replaceAll('\\', '/'), bytes: v.bytesInOutput,
  })).sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path));
  const grupos = {};
  for (const f of archivos) grupos[grupo(f.path)] = (grupos[grupo(f.path)] ?? 0) + f.bytes;
  // Esbuild no atribuye a los inputs todos sus helpers, separadores y envoltorios.
  grupos['generated overhead'] = salida.bytes - archivos.reduce((s, f) => s + f.bytes, 0);
  return {
    schemaVersion: 1, node: process.version, esbuild: esbuildVersion,
    bytes: salida.bytes, gzipBytes: gzipSync(contenido, { level: 9 }).length,
    sha256: createHash('sha256').update(contenido).digest('hex'),
    groups: Object.entries(grupos).map(([name, bytes]) => ({ name, bytes, percent: 100 * bytes / salida.bytes }))
      .sort((a, b) => b.bytes - a.bytes),
    files: archivos,
  };
}

async function ejecutar(args = process.argv.slice(2)) {
  if (args.some(a => a !== '--analyze') || args.length > 1) throw new Error('Uso: node tools/build.cjs [--analyze]');
  const analizar = args.includes('--analyze');
  const [worker, worker3D] = await Promise.all([construirWorkerHost(), construirWorker3D()]);
  const codigo = worker.outputFiles[0].text;
  const resultado = await build({ ...opciones, define: { __LMATH_WORKER__: JSON.stringify(codigo), __LMATH_WORKER_3D__: JSON.stringify(worker3D.outputFiles[0].text) },
    write: !analizar, metafile: analizar, logLevel: 'info' });
  if (!analizar) return;
  const contenido = resultado.outputFiles.find(f => path.basename(f.path) === 'main.js').contents;
  const resumen = resumir(resultado.metafile, contenido);
  resumen.worker = resumir(worker.metafile, worker.outputFiles[0].contents, 'src/host/cas/worker.ts');
  const destino = path.join(raiz, 'tmp', 'bundle');
  await mkdir(destino, { recursive: true });
  await writeFile(path.join(destino, 'metafile.json'), JSON.stringify(resultado.metafile, null, 2));
  await writeFile(path.join(destino, 'summary.json'), JSON.stringify(resumen, null, 2));
  await writeFile(path.join(destino, 'worker-metafile.json'), JSON.stringify(worker.metafile, null, 2));
  console.log(`main.js: ${resumen.bytes} bytes; gzip (nivel 9): ${resumen.gzipBytes} bytes`);
  console.table(resumen.groups.map(g => ({ group: g.name, bytes: g.bytes, percent: g.percent.toFixed(2) })));
  console.log('Informe: tmp/bundle/summary.json · Metafile: tmp/bundle/metafile.json');
  console.log('La medición no escribe main.js. Los bytes por módulo son sin comprimir.');
}

module.exports = { opciones, resumir, ejecutar };
if (require.main === module) ejecutar().catch(e => { console.error(e); process.exitCode = 1; });
