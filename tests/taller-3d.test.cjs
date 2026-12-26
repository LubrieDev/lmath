const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { build } = require('esbuild');
const Module = require('node:module');
const path = require('node:path');
const { construirWorker3D } = require('../tools/worker3D.cjs');
const { crearPuerto } = require('./referencia/worker-soporte.cjs');

let api, codigo, metafile;
before(async () => {
  const [a, w] = await Promise.all([
    build({ entryPoints: ['tests/referencia/taller-3d.ts'], bundle: true, platform: 'node', format: 'cjs', write: false }),
    construirWorker3D(),
  ]);
  const m = new Module(path.resolve('tmp/taller-3d-api.cjs'), module);
  m.filename = path.resolve('tmp/taller-3d-api.cjs'); m.paths = module.paths;
  m._compile(a.outputFiles[0].text, m.filename); api = m.exports;
  codigo = w.outputFiles[0].text; metafile = w.metafile;
});

const encargo = (source, rapido = false) => ({ escena: api.leerEscena3D(source), limites: null, caja: null, rapido });
const hiloFalso = () => {
  const h = { onmessage: null, onerror: null, mensajes: [], terminado: 0, postMessage(m) { h.mensajes.push(m); }, terminate() { h.terminado++; } };
  h.contestar = (id, composicion = { id, piezas: [] }) => h.onmessage({ data: { id, composicion } });
  return h;
};

test('el worker real devuelve lo mismo que el cálculo en el hilo de la interfaz', async () => {
  const puerto = crearPuerto(codigo), taller = new api.Taller3D(() => puerto);
  try {
    for (const source of ['x^2+y^2+z^2=9', 'z=x^3-3x+y^2\nshow: contours, height', '(\\cos t, \\sin t, t)\nA=(1,2,3)\n\\vec{v}=(1,1,1)']) {
      const e = encargo(source);
      const r = await new Promise((resolve) => taller.puesto((_, c) => resolve(c)).pedir(e));
      assert.deepEqual(r, api.completar(api.componer(e)), source);
      assert.ok(r.piezas.every((p) => p.objeto === null || e.escena.objetos.includes(p.objeto)), 'cada pieza apunta a su objeto de la escena');
    }
  } finally { taller.cerrar(); await puerto.salida; }
});

test('un cálculo fino se abandona al llegar otro; uno rápido acaba y después va solo el último', () => {
  const h = hiloFalso(), taller = new api.Taller3D(() => h), hechos = [];
  const puesto = taller.puesto((e, c) => hechos.push([e.nota, c.id]));
  const pedir = (nota, rapido) => puesto.pedir({ nota, rapido, escena: { objetos: [] } });
  pedir('fino', false); pedir('a', true);
  assert.deepEqual(h.mensajes.map((m) => m.cancelar ?? m.encargo.nota), ['fino', 1, 'a']);
  h.contestar(1); assert.deepEqual(hechos, []);
  pedir('b', true); pedir('c', true); pedir('d', false);
  assert.equal(h.mensajes.length, 3);
  h.contestar(2); assert.deepEqual(hechos, [['a', 2]]);
  assert.equal(h.mensajes.at(-1).encargo.nota, 'd');
  h.contestar(3); assert.deepEqual(hechos, [['a', 2], ['d', 3]]);
  pedir('e', false); puesto.cerrar();
  assert.deepEqual(h.mensajes.at(-1), { cancelar: 4 });
  h.contestar(4); assert.equal(hechos.length, 2);
});

test('sin worker, o si se rompe, la escena se calcula igualmente', () => {
  const hechos = [], e = encargo('z=x^2+y^2');
  new api.Taller3D(() => null).puesto((_, c) => hechos.push(c)).pedir(e);
  assert.equal(hechos.length, 1);
  const h = hiloFalso(), puesto = new api.Taller3D(() => h).puesto((_, c) => hechos.push(c));
  puesto.pedir(e); h.onerror({});
  assert.equal(h.terminado, 1); assert.equal(hechos.length, 2);
  puesto.pedir(e); assert.equal(hechos.length, 3); assert.equal(h.mensajes.length, 1);
  assert.deepEqual(hechos[1], hechos[0]);
});

test('dentro del worker lo rápido adelanta a lo fino y lo cancelado no contesta', () => {
  const respuestas = [], citas = [];
  let reloj = 0;
  const recibir = api.atender((r) => respuestas.push(r.id), (seguir) => citas.push(seguir), () => reloj += 3);
  recibir({ id: 1, encargo: encargo('x^2+y^2+z^2=9') });
  citas.shift()();
  recibir({ id: 2, encargo: encargo('z=x+y') });
  recibir({ id: 3, encargo: encargo('z=x y', true) });
  recibir({ cancelar: 2 });
  while (citas.length) citas.shift()();
  assert.deepEqual(respuestas, [3, 1]);
});

test('el worker 3D no arrastra Obsidian, la interfaz ni mathjs', () => {
  const entradas = Object.entries(Object.values(metafile.outputs)[0].inputs).filter(([, v]) => v.bytesInOutput > 0).map(([p]) => p);
  assert(!entradas.some((p) => /obsidian|node_modules|src\/i18n|src\/host\/(?!espacio\/(worker|turnos))/.test(p)), entradas.join('\n'));
  assert(codigo.length < 200_000, String(codigo.length));
});
