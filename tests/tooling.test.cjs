const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { opciones, resumir } = require('../tools/build.cjs');
const { normalizarMapas } = require('../tools/coverage.cjs');
require('./cas-capabilities.test.cjs');
require('./cas-execution.test.cjs');
require('./cas-notation-boundary.test.cjs');
require('./cas-finite-evaluation.test.cjs');
require('./cas-numerical-diagnostics.test.cjs');
require('./cas-native-constants.test.cjs');
require('./cas-bounded-numeric-reader.test.cjs');

test('el informe del bundle atribuye bytes emitidos, conserva fachadas vacías y separa overhead', () => {
  const r = resumir({
    inputs: { 'src/CAS/api.ts': { bytes: 999 } },
    outputs: { 'main.js': { entryPoint: 'main.ts', bytes: 100, inputs: {
      'node_modules/mathjs/parse.js': { bytesInOutput: 40 },
      'assets/font.ttf': { bytesInOutput: 20 },
      'src/CAS/api.ts': { bytesInOutput: 0 },
      'src/host/a.ts': { bytesInOutput: 30 },
    } } },
  }, Buffer.alloc(100));
  assert.equal(r.groups.reduce((n, g) => n + g.bytes, 0), 100);
  assert.equal(r.groups.find(g => g.name === 'generated overhead').bytes, 10);
  assert.equal(r.files.find(f => f.path === 'src/CAS/api.ts').bytes, 0);
  assert.match(r.sha256, /^[a-f0-9]{64}$/);
  assert.throws(() => resumir({ outputs: {} }, Buffer.alloc(0)), /main.ts/);
});

test('normalizar source maps preserva contadores y offsets, admite espacios y es idempotente', () => {
  const raizTmp = path.resolve(__dirname, '../tmp');
  fs.mkdirSync(raizTmp, { recursive: true });
  const dir = fs.mkdtempSync(path.join(raizTmp, 'cobertura-test-'));
  const archivo = path.join(dir, 'coverage.json');
  const fuente = path.resolve(__dirname, '../src/archivo con espacio.ts');
  const original = {
    result: [{ url: 'file:///bundle.cjs', functions: [{ ranges: [{ startOffset: 3, endOffset: 9, count: 0 }] }] }],
    'source-map-cache': {
      'file:///bundle.cjs': { data: { sources: [pathToFileURL(fuente).href, '../relativa.ts'], mappings: 'AAAA', sourcesContent: ['codigo', 'otro'] } },
      vacio: { data: null },
    },
  };
  try {
    fs.writeFileSync(archivo, JSON.stringify(original));
    normalizarMapas(dir);
    const texto = fs.readFileSync(archivo, 'utf8');
    const final = JSON.parse(texto);
    assert.deepEqual(final.result, original.result);
    const mapa = final['source-map-cache']['file:///bundle.cjs'].data;
    assert.deepEqual(mapa.sources, [fuente.replaceAll('\\', '/'), '../relativa.ts']);
    assert.equal(mapa.mappings, 'AAAA');
    assert.deepEqual(mapa.sourcesContent, ['codigo', 'otro']);
    normalizarMapas(dir);
    assert.equal(fs.readFileSync(archivo, 'utf8'), texto);
  } finally {
    // Solo el directorio creado por este test, dentro del tmp del repositorio.
    assert.equal(path.dirname(path.resolve(dir)), raizTmp);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('la atribución del worker embebido se separa del host sin duplicar los bytes del bundle', () => {
  const r = resumir({ outputs: { 'main.js': { entryPoint: 'main.ts', bytes: 80, inputs: {
    'src/host/cas/codigoWorker.ts': { bytesInOutput: 60 }, 'src/host/cas/instancia.ts': { bytesInOutput: 10 },
  } } } }, Buffer.alloc(80));
  assert.equal(r.groups.find(g => g.name === 'embedded CAS worker').bytes, 60);
  assert.equal(r.groups.find(g => g.name === 'src/host').bytes, 10);
  assert.equal(r.groups.reduce((n, g) => n + g.bytes, 0), 80);
  const w = resumir({ outputs: { 'worker.js': { entryPoint: 'src/host/cas/worker.ts', bytes: 32, inputs: {} } } },
    Buffer.alloc(32), 'src/host/cas/worker.ts');
  assert.equal(w.bytes, 32); assert.equal(w.groups[0].name, 'generated overhead');
});

test('activar el plugin no evalúa el motor: solo se llega a él con import()', async () => {
  const { metafile } = await require('esbuild').build({ ...opciones, minify: false, write: false, metafile: true, logLevel: 'error' });
  const alArrancar = new Set(['main.ts']);
  for (const archivo of alArrancar) for (const i of metafile.inputs[archivo].imports) {
    if (!i.external && i.kind !== 'dynamic-import' && metafile.inputs[i.path]) alArrancar.add(i.path);
  }
  const pesados = [...alArrancar].filter((f) => /^(node_modules|src\/(CAS|algebra|solver|math|expresiones|espacio))\//.test(f));
  assert.deepEqual(pesados, []);
  assert.ok(metafile.inputs['src/CAS/api.ts'], 'El motor debe seguir dentro del bundle');
});
