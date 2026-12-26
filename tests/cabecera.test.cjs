const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const { runInNewContext } = require('node:vm');
const path = require('node:path');

const codigo = buildSync({
  entryPoints: [path.join(__dirname, '../src/host/cabeceraGraph.ts')],
  bundle: true, platform: 'node', format: 'cjs', write: false,
}).outputFiles[0].text;
const modulePrueba = { exports: {} };
runInNewContext(codigo, {
  module: modulePrueba, exports: modulePrueba.exports,
  createDiv: () => ({ dataset: {} }),
});
const { procesarCabecerasGraph, leerCabeceraGraph } = modulePrueba.exports;

function codigoBloque(lenguaje, source) {
  const code = { classList: [lenguaje, 'is-loaded'], textContent: source };
  code.parentElement = { replaceWith: el => { code.sustituto = el; } };
  return code;
}

test('lectura procesa el lenguaje con paréntesis y conserva el cuerpo matemático', async () => {
  const code = codigoBloque('language-_graph(-4,4:3,-2)', 'A=2\ny=A*\\sin{x}\n');
  const ctx = { getSectionInfo: () => null };
  const llamadas = [];
  await procesarCabecerasGraph({ querySelectorAll: () => [code] }, ctx, async (modo, source, el, contexto) => {
    assert.equal(modo, 'graph');
    llamadas.push(source);
    assert.equal(contexto, ctx);
    assert.equal(el.className, 'block-language-_graph');
    assert.equal(leerCabeceraGraph(el, ctx), '_graph(-4,4:3,-2)');
  });
  assert.deepEqual(llamadas, ['A=2\ny=A*\\sin{x}']);
  assert.ok(code.sustituto);
});

test('no duplica los bloques normales ni procesa lenguajes ajenos', async () => {
  const codes = ['language-_graph', 'language-_system', 'language-_trig(1,2:3,4)', 'language-css']
    .map(l => codigoBloque(l, '_graph(-4,4:3,-2)\ny=x\n'));
  await procesarCabecerasGraph({ querySelectorAll: () => codes }, {}, async () => {
    assert.fail('solo corresponde procesar encabezados de bloques con plano');
  });
  assert.ok(codes.every(c => !c.sustituto));
});

test('los bloques con plano aceptan encabezado y llegan a su propio motor', async () => {
  const codes = ['graph', 'system', 'derivate', 'integral', 'limit', 'sum', 'taylor']
    .map(m => codigoBloque(`language-_${m}(-4,4:3,-2)`, 'y=x\n'));
  const modos = [];
  await procesarCabecerasGraph({ querySelectorAll: () => codes }, { getSectionInfo: () => null }, async (modo, _s, el) => {
    modos.push(modo);
    assert.equal(el.className, `block-language-_${modo}`);
  });
  assert.deepEqual(modos, ['graph', 'system', 'derivate', 'integral', 'limit', 'sum', 'taylor']);
});

test('con espacios en el encabezado usa la sección completa, no el lenguaje truncado', async () => {
  const code = codigoBloque('language-_graph(-4,', 'y=x\n');
  const ctx = { getSectionInfo: () => ({
    text: '~~~_graph(-4, 4 : 3, -2)\ny=x\n~~~', lineStart: 0, lineEnd: 2,
  }) };
  await procesarCabecerasGraph({ querySelectorAll: () => [code] }, ctx, async (_m, _s, el) => {
    assert.equal(leerCabeceraGraph(el, ctx), '_graph(-4, 4 : 3, -2)');
    assert.equal(el.dataset.lmathGraphHeader, '_graph(-4, 4 : 3, -2)');
  });
});
