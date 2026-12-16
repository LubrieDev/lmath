const { test } = require('node:test');
const { plazoSeguridad } = require('./plazoSeguridad.cjs');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const Module = require('node:module');
const path = require('node:path');

// Each fixture owns its module cache and clock; no global clock, installed
// bundle, dependency or mathematical budget is modified by these tests.
const bundle = buildSync({ stdin: { contents: `
  export {integrarExpr} from "./src/solver/integrar";
  export {leerEntradaSimbolica,verificarPrimitivaRealGeneral} from "./src/CAS/api";
`, resolveDir: path.resolve(__dirname, '..'), loader: 'ts' },
  bundle: true, write: false, platform: 'node', format: 'cjs' });
function fixture() {
  const m = new Module(path.resolve(__dirname, 'memory-integral-cache.cjs'), module);
  m.paths = module.paths;
  let ticks = 0, agotado = false, prohibido = false;
  m.reloj = () => {
    if (prohibido) throw new Error('a cache hit must not calculate again');
    // Un cálculo «colgado»: cada lectura avanza 1 s, así que alcanza el plazo de seguridad.
    return agotado ? (ticks += 1000) : 0;
  };
  m._compile('const performance = {now: () => module.reloj()};\n' + bundle.outputFiles[0].text, m.id);
  return { api: m.exports, agotar: () => { agotado = true; },
    recuperar: () => { agotado = false; }, prohibir: () => { prohibido = true; } };
}

test('una petición agotada no impide calcular después la misma primitiva', () => {
  for (const source of ['sin(137*x+4)', 'cos(139*x+3)', 'exp(149*x-2)']) {
    const f = fixture();
    f.agotar(); assert.equal(f.api.integrarExpr(source), null, source);
    f.recuperar(); const primitive = f.api.integrarExpr(source);
    assert.equal(typeof primitive, 'string', source + ': debe volver a intentar');
    const read = s => f.api.leerEntradaSimbolica(s, 'lmath').expresion;
    assert(f.api.verificarPrimitivaRealGeneral(read(primitive), read(source), 'x', [], { reloj: () => 0 }),
      source + ': la recuperación conserva la identidad y el dominio');
  }
});

test('una primitiva obtenida conserva la caché sin repetir el cálculo', () => {
  const f = fixture(), source = 'sin(151*x+7)';
  const primitive = f.api.integrarExpr(source);
  assert.equal(typeof primitive, 'string');
  f.prohibir(); assert.equal(f.api.integrarExpr(source), primitive);
});
