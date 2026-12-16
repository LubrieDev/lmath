const { buildSync } = require('esbuild');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { fileURLToPath } = require('node:url');

const raiz = path.resolve(__dirname, '..');
const suites = ['motor', 'zoom'];
function ejecutar(args) {
  const r = spawnSync(process.execPath, args, { cwd: raiz, stdio: 'inherit', env: process.env });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// Node guarda sources como file://. En mapas de bundles con varias fuentes,
// c8/v8-to-istanbul pasa esas URLs al filtro de rutas antes de resolverlas:
// excluye los contadores pero deja líneas marcadas por defecto como ejecutadas.
// Convertir únicamente las rutas preserva todos los offsets y contadores reales.
function normalizarMapas(dir = path.join(raiz, 'coverage', '.v8')) {
  for (const nombre of fs.readdirSync(dir).filter(n => n.endsWith('.json'))) {
    const archivo = path.join(dir, nombre);
    const datos = JSON.parse(fs.readFileSync(archivo, 'utf8'));
    let cambio = false;
    for (const entrada of Object.values(datos['source-map-cache'] ?? {})) {
      if (!entrada.data?.sources) continue;
      entrada.data.sources = entrada.data.sources.map(source => {
        if (!source.startsWith('file://')) return source;
        cambio = true;
        return fileURLToPath(source).replaceAll('\\', '/');
      });
    }
    if (cambio) fs.writeFileSync(archivo, JSON.stringify(datos));
  }
}

function comprobarInforme() {
  const informe = JSON.parse(fs.readFileSync(path.join(raiz, 'coverage', 'coverage-summary.json'), 'utf8'));
  const entradas = Object.keys(informe).filter(k => k !== 'total');
  const main = entradas.find(p => path.resolve(p) === path.join(raiz, 'main.ts'));
  const fuentes = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? fuentes(path.join(dir, e.name))
      : e.name.endsWith('.ts') && !e.name.endsWith('.d.ts') ? [path.join(dir, e.name)] : []);
  const incluidas = new Set(entradas.map(p => path.resolve(p)));
  const faltantes = fuentes(path.join(raiz, 'src')).filter(p => !incluidas.has(p));
  if (!main || faltantes.length || entradas.some(p => !p.endsWith('.ts') || p.includes('node_modules')) ||
      !informe.total.functions.covered || !informe.total.branches.covered)
    throw new Error('Cobertura incompleta: revisar inclusión y source maps antes de aceptar porcentajes');
  const worker = entradas.find(p => path.resolve(p) === path.join(raiz, 'src/CAS/transformar/ejecucion/worker.ts'));
  if (!worker || !informe[worker].functions.covered)
    throw new Error('Falta cobertura ejecutada del worker: revisar el bundle y los datos V8 de sus hilos');
}

function main() {
  if (process.argv[2] === '--report') {
    normalizarMapas();
    ejecutar([require.resolve('c8/bin/c8.js'), 'report']);
    comprobarInforme();
    console.log('Informe regenerado con los datos existentes; no se han vuelto a ejecutar las pruebas.');
  } else if (process.argv[2] === '--run') {
    for (const suite of suites) ejecutar([`coverage/.bundles/${suite}.cjs`]);
    ejecutar(['--test', 'tests/scroller.test.cjs', 'tests/ajustes.test.cjs', 'tests/cabecera.test.cjs', 'tests/tooling.test.cjs', 'tests/worker-simbolico.test.cjs']);
    normalizarMapas();
  } else {
    if (process.argv.length > 2) throw new Error('Uso: node tools/coverage.cjs [--report]');
    // Los source maps solo acompañan las pruebas; no se añaden al plugin publicado.
    for (const suite of suites) buildSync({
      absWorkingDir: raiz, entryPoints: [`tests/${suite}.test.ts`],
      outfile: `coverage/.bundles/${suite}.cjs`, bundle: true,
      platform: 'node', format: 'cjs', sourcemap: 'inline', sourcesContent: true,
    });
    ejecutar([require.resolve('c8/bin/c8.js'), process.execPath, __filename, '--run']);
    comprobarInforme();
  }
}

module.exports = { normalizarMapas, comprobarInforme };
if (require.main === module) main();
