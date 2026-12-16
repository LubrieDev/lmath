const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '..');
function load(contents, independent = false) {
  const bundle = buildSync({ absWorkingDir: root, stdin: { contents, resolveDir: root, loader: 'ts' },
    bundle: true, write: false, metafile: true, platform: 'node', format: 'cjs' });
  const m = new Module(path.join(root, 'tests/memory-notation.cjs'), module); m.paths = module.paths;
  if (independent) m.require = id => { throw new Error('External dependency: ' + id); };
  m._compile(bundle.outputFiles[0].text, m.id);
  return { api: m.exports, bundle };
}
const { api } = load('export {esDeclaracion,separarParametros} from "./src/engine/parsing/parametros";export {extraerIntegral} from "./src/CAS/puente/integralDefinida";');

// Characterize existing consumers before extracting the notation-only reader.
test('P2: declaration shape preserves names, coordinates and incomplete right sides', () => {
  const accepted = ['A=1', 'Vmax = 2;', String.raw`\alpha=1`, String.raw`\phi=0`,
    'e=2', 'pi=3', 'theta2=4', 'a=unknown', 'a=1/0', 'a=sqrt(-1)', 'a=;', 'a=   ', 'a=1\nB'];
  const rejected = ['', 'A=', 'x=2', 'y=2', 'r=2', 't=2', 'theta=2', String.raw`\theta=2`,
    'A_1=2', '1A=2', 'α=2', 'A==2', 'A=B=2', 'f(x)=1', 'a+1=2', String.raw`\pm=1`];
  for (const source of accepted) assert.equal(api.esDeclaracion(source), true, source);
  for (const source of rejected) assert.equal(api.esDeclaracion(source), false, source);
});

test('P2: numeric declaration admission stays distinct from syntactic shape', () => {
  for (const source of ['a=unknown', 'a=1/0', 'a=sqrt(-1)', 'a=;', 'a=   ']) {
    assert.equal(api.esDeclaracion(source), true, source);
    assert.deepEqual(api.separarParametros(source), { parametros: [], source });
  }
  const r = api.separarParametros('A=1\nA=2\ny=2\nx+A');
  assert.deepEqual(r, { parametros: [{ nombre: 'A', escrito: 'A', valor: 2, expresion: '2' }], source: 'y=2\nx+A' });
});

test('P2: custom reserved coordinates and constant shadowing retain their behavior', () => {
  assert.deepEqual(api.separarParametros('x=2\na=3', new Set(['a'])), {
    parametros: [{ nombre: 'x', escrito: 'x', valor: 2, expresion: '2' }], source: 'a=3' });
  assert.deepEqual(api.separarParametros(String.raw`\phi=0`), {
    parametros: [{ nombre: 'phi', escrito: String.raw`\phi`, valor: 0, expresion: '0' }], source: '' });
  for (const name of ['A', 'A1', 'alpha', 'phi', 'e', 'pi', 'theta2']) {
    const source = name + '=2';
    assert.equal(api.esDeclaracion(source), true);
    assert.equal(api.separarParametros(source).parametros[0].nombre, name);
    assert.equal(api.separarParametros(source, new Set([name])).parametros.length, 0);
  }
});

test('P2: the integral consumer trims syntactic declarations without evaluating them', () => {
  const original = api.extraerIntegral(String.raw`\int_0^1 x^2`);
  assert.ok(original);
  for (const suffix of ['a=2', 'a=unknown', 'a=1/0', String.raw`\alpha=sqrt(-1)`])
    assert.deepEqual(api.extraerIntegral(String.raw`\int_0^1 x^2` + '\n' + suffix), original, suffix);
});

test('P2: the notation reader retains raw right sides and replaces default reservations', () => {
  const { api: reader } = load('export {leerFormaDeclaracion,esDeclaracion} from "./src/engine/parsing/formaDeclaracion";', true);
  assert.deepEqual(reader.leerFormaDeclaracion(String.raw`\alpha=1;`), {
    nombre: 'alpha', escrito: String.raw`\alpha`, derecha: '1' });
  assert.deepEqual(reader.leerFormaDeclaracion('a=;'), { nombre: 'a', escrito: 'a', derecha: ';' });
  assert.equal(reader.leerFormaDeclaracion('x=2'), null);
  assert.deepEqual(reader.leerFormaDeclaracion('x=2', new Set(['a'])), { nombre: 'x', escrito: 'x', derecha: '2' });
  assert.equal(reader.leerFormaDeclaracion('a=2', new Set(['a'])), null);
  assert.equal(reader.esDeclaracion('a=unknown'), true);
});

test('P2: notation and the integral bridge do not resolve numerical evaluation or MathJS', () => {
  for (const entry of ['src/engine/parsing/formaDeclaracion', 'src/CAS/puente/integralDefinida']) {
    const { bundle } = load(`export * from "./${entry}";`, true);
    // Check every resolved input, including zero-emitted modules: this boundary
    // must not depend on unused-import tree shaking to avoid the evaluator.
    const inputs = Object.keys(bundle.metafile.inputs);
    assert.ok(!inputs.some(f => /mathjs|algebra\/(evaluador|compilador|contexto)\.ts|parsing\/parametros\.ts/.test(f)), inputs.join('\n'));
  }
});
