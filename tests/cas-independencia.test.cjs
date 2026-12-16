const { test } = require('node:test');
const { plazoSeguridad } = require('./plazoSeguridad.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '..');
const result = buildSync({ absWorkingDir: root,
  stdin: { contents: 'export {leerRacionalConstante,evaluarConstanteRacionalTexto,LIMITES_CONSTANTE_TEXTO,compilarRealRapido,compilarProgramaReal,leerProgramaNumerico,integralColaElementalTexto,verificarIntegralColaElementalTexto} from "./src/CAS/api";', resolveDir: root, loader: 'ts' },
  bundle: true, write: false, metafile: true, platform: 'node', format: 'cjs' });
const loaded = new Module('cas-independent', module);
loaded.paths = module.paths;
loaded.require = id => { throw new Error('Unexpected runtime dependency: ' + id); };
loaded._compile(result.outputFiles[0].text, path.join(root, 'tmp/cas-independent.cjs'));
const api = loaded.exports;
// V1 is a real consumer of the own facade; keep its isolation checks in the
// maintained independence command without changing package scripts.
require('./vector-operaciones-independencia.test.cjs');
require('./graph-raices-independencia.test.cjs');
require('./system-simbolico-independencia.test.cjs');

test('an exhausted rational proof preserves typography without changing any written token', () => {
  const bundle = buildSync({ absWorkingDir: root,
    stdin: { contents: 'export {simplificarEcuaciones} from "./src/algebra/simplificar";export {simplificarRacionalTexto} from "./src/CAS/api";', resolveDir: root, loader: 'ts' },
    bundle: true, write: false, platform: 'node', format: 'cjs' });
  const m = new Module('conserved-spacing', module); m.paths = module.paths;
  m._compile(bundle.outputFiles[0].text, path.join(root, 'tmp/conserved-spacing.cjs'));
  const original = globalThis.performance; let time = 0;
  try {
    globalThis.performance = { now: () => time += 100 };
    assert.deepEqual(m.exports.simplificarRacionalTexto('x/(x^2+1)'), { estado: 'conservada', motivo: 'presupuesto: tiempo' });
    assert.equal(m.exports.simplificarEcuaciones(['x/(x^2+1)'])[0], 'x / (x ^ 2 + 1)');
    for (const s of ['9007199254740993/(x-1)', '0.12345678901234567890123456789/(x-1)', '(x^2-1)/(x-1)', '0/(x-x)'])
      assert.equal(m.exports.simplificarEcuaciones([s])[0].replace(/\s/g, ''), s, s);
  } finally { globalThis.performance = original; }
});
test('exact rational facade executes with no external require and no emitted MathJS', () => {
  const output = Object.values(result.metafile.outputs)[0];
  assert.equal(Object.entries(output.inputs).filter(([f, v]) => f.includes('node_modules/mathjs/') && v.bytesInOutput > 0).length, 0);
  assert.equal(api.LIMITES_CONSTANTE_TEXTO.milisegundos, plazoSeguridad(24));
});

test('Unicode scalar aliases reach the own reader/compiler without MathJS or external require', () => {
  const bundle = buildSync({ absWorkingDir: root,
    stdin: { contents: 'export {leerEntradaSimbolica,expresionExactaTexto,compilarRealRapido} from "./src/CAS/api";', resolveDir: root, loader: 'ts' },
    bundle: true, write: false, metafile: true, platform: 'node', format: 'cjs' });
  const output = Object.values(bundle.metafile.outputs)[0];
  assert.equal(Object.entries(output.inputs).filter(([f, v]) => f.includes('node_modules/mathjs/') && v.bytesInOutput > 0).length, 0);
  const m = new Module('unicode-independent', module);
  m.require = id => { throw new Error('Unexpected runtime dependency: ' + id); };
  m._compile(bundle.outputFiles[0].text, path.join(root, 'tmp/unicode-independent.cjs'));
  for (const source of ['√(x²)', '∛x', '∜x', '⌊x⌋', '⌈x⌉']) {
    const parsed = m.exports.leerEntradaSimbolica(source, 'matematico');
    assert(parsed, source);
    const f = m.exports.compilarRealRapido(m.exports.expresionExactaTexto(parsed.expresion), ['x']);
    assert(f, source); assert(Number.isFinite(f(2)), source);
  }
});

test('checked elementary tails execute and replay with no external require or emitted MathJS', () => {
  for(const [e,a,b,tipo]of [['exp(-x)','0','inf','valor'],['exp(x)','0','inf','divergente'],
    ['sin(x)','0','inf','divergente'],['1/sqrt(x)','1','inf','divergente']]) {
    const r=api.integralColaElementalTexto(e,a,b,{reloj:()=>0});assert.equal(r.estado,'calculado');
    assert.equal(r.valor.certificado.tipo,tipo);assert(api.verificarIntegralColaElementalTexto(e,a,b,r.valor.certificado,{reloj:()=>0}));
  }
});
test('written integer/decimal digits survive beyond binary64 and near integers', () => {
  for (const [s, n, d] of [
    ['9007199254740993', 9007199254740993n, 1n],
    ['0.12345678901234567890123456789', 12345678901234567890123456789n, 100000000000000000000000000000n],
    ['1.0000000000000000000000000001', 10000000000000000000000000001n, 10000000000000000000000000000n],
    ['1e-100', 1n, 10n ** 100n],
    ['1.0000000000000000000000000001-1', 1n, 10n ** 28n],
  ]) assert.deepEqual(api.leerRacionalConstante(s), { n, d }, s);
});
test('nested fractions, perfect radicals and written fraction branches stay exact', () => {
  for (const [s, n, d] of [
    ['(9/8)/(15/16)+(2/3)-(1/15)', 9n, 5n],
    ['sqrt(16/9)', 4n, 3n], ['nthRoot(64,3)', 4n, 1n],
    ['(-32)^(1/5)', -2n, 1n], ['(-8)^(-2/3)', 1n, 4n],
    ['1/2/3', 1n, 6n], ['(1/2)/(1/3)', 3n, 2n],
  ]) assert.deepEqual(api.leerRacionalConstante(s), { n, d }, s);
});
test('the supplied 458-character fraction also reaches the own rational reader directly', () => {
  const source = fs.readFileSync(path.join(root, 'tests/modules/fracciones-anidadas.test.ts'), 'utf8');
  const text = /const entrada = String\.raw`([\s\S]*?)`/.exec(source)[1];
  assert.equal(text.length, 458);
  const r = api.evaluarConstanteRacionalTexto(text, { reloj: () => 0 });
  assert.equal(r.estado, 'calculado'); assert.deepEqual(r.valor, { n: 9n, d: 5n });
});
test('zero folding does not erase undefined operands or unsupported real branches', () => {
  for (const s of ['0*(1/0)', '0*sqrt(-1)', '(1/0)^0', '0^0', '0^-1', '0/(x-y)',
    '(-32)^0.2', '(-32)^(1/(2+3))', 'sqrt(-4)', 'nthRoot(-4,2)', 'nthRoot(4,0)',
    'sqrt(2)', 'pi', 'pi-pi', 'abs(sqrt(-1))']) assert.equal(api.leerRacionalConstante(s), null, s);
});
test('typed cancellation, budget and invalid notation remain distinct', () => {
  assert.equal(api.evaluarConstanteRacionalTexto('1', { cancelado: () => true }).estado, 'cancelado');
  assert.equal(api.evaluarConstanteRacionalTexto('1', { presupuesto: { operaciones: 0 } }).estado, 'presupuesto');
  assert.equal(api.evaluarConstanteRacionalTexto('1e100000').estado, 'presupuesto');
  assert.equal(api.evaluarConstanteRacionalTexto('sqrt(2)').estado, 'no-soportado');
  assert.equal(api.evaluarConstanteRacionalTexto('1+(').estado, 'entrada-invalida');
  assert.equal(api.evaluarConstanteRacionalTexto('1.2.3').estado, 'entrada-invalida');
  assert.equal(api.evaluarConstanteRacionalTexto('1', { reloj: () => NaN }).estado, 'entrada-invalida');
  let now = 0;
  const timed = api.evaluarConstanteRacionalTexto('1+2+3', { reloj: () => now += 100, presupuesto: { milisegundos: 10000 } });
  assert.equal(timed.estado, 'presupuesto', 'adapter still caps the shared clock at its safety deadline');
});
test('a failing caller callback is not disguised as an unsupported expression', () => {
  assert.throws(() => api.evaluarConstanteRacionalTexto('1', { cancelado: () => { throw new Error('caller failure'); } }), /caller failure/);
});
test('power work consumes the shared operation budget and bounds intermediates before multiplication', () => {
  const small = api.evaluarConstanteRacionalTexto('2^1', { reloj: () => 0 });
  assert.equal(small.estado, 'calculado');
  const larger = api.evaluarConstanteRacionalTexto('2^64', { reloj: () => 0 });
  assert.equal(larger.estado, 'calculado');
  assert(larger.estadisticas.operaciones > small.estadisticas.operaciones);
  const limited = api.evaluarConstanteRacionalTexto('2^64', { reloj: () => 0, presupuesto: { operaciones: small.estadisticas.operaciones } });
  assert.equal(limited.estado, 'presupuesto');
  const bits = api.evaluarConstanteRacionalTexto('2^64', { reloj: () => 0, presupuesto: { bits: 64 } });
  assert.equal(bits.estado, 'presupuesto'); assert(bits.estadisticas.bitsMaximos <= 64);
});
const compile = (s, vars = ['x']) => {
  const f = api.compilarRealRapido(s, vars);
  assert.equal(typeof f, 'function', 'own compilation admitted: ' + s);
  return f;
};
test('numerical IR preserves written association, division and signed zero', () => {
  assert.equal(compile('1e16+(x-1e16)')(1), 0);
  assert.equal(compile('(1e16+x)-1e16')(1), 0);
  assert.equal(compile('1e16+(x-1e16)')(3), 4);
  assert.equal(compile('x+(1e16-1e16)')(1), 1);
  assert.equal(compile('1e308/x')(1e308), 1);
  assert.equal(compile('1/(1/x)')(1e-308), 1 / (1 / 1e-308));
  assert.equal(compile('5e-324+x')(0), Number.MIN_VALUE);
  assert(Object.is(compile('-x')(0), -0));
  assert(Object.is(compile('x/-1')(0), -0));
  assert(Object.is(compile('x^3')(-0), -0));
  assert.equal(compile('x^-1')(-0), -Infinity);
  assert.equal(compile('0.01*x^(0.01*(-2.18))')(0), Infinity);
});
test('scalar/field closures keep live values and declared variable order', () => {
  assert.equal(compile('x-2*y', ['x', 'y'])(7, 3), 1);
  assert.equal(compile('x-2*y', ['y', 'x'])(7, 3), -11);
  const f = compile('sin(theta)+theta^2', ['theta']);
  assert.equal(f(0), 0); assert.equal(f(1), Math.sin(1) + 1); assert.equal(f(0), 0);
  assert.equal(api.compilarRealRapido('x+1', ['t']), null);
  assert.equal(api.compilarRealRapido('x', ['x', 'x']), null);
});
test('compiled closures snapshot the supplied numerical IR', () => {
  const program = api.leerProgramaNumerico('1+x');
  const f = api.compilarProgramaReal(program, ['x']);
  assert(f); assert.equal(f(2), 3);
  program.izquierda.valor = 100;
  assert.equal(f(2), 3, 'caller-owned IR cannot mutate an existing compiled closure');
});
test('numerical real powers retain literal fractions, decimal branches and source holes', () => {
  assert.equal(compile('x^(1/3)')(-8), -2);
  assert.equal(compile('x^(-2/3)')(-8), 0.25);
  for (const s of ['x^0.2', 'x^(1/(2+3))', 'x^1.0000000000000000000001'])
    assert(Number.isNaN(compile(s)(-32)), s);
  assert.equal(compile('x^1e-1000')(0), 0);
  for (const s of ['(1/(x-42))^0', '((x-42)^0)^0', '0/(x-42)', '0*sqrt(x-43)'])
    assert(Number.isNaN(compile(s)(42)), s);
});
test('poles, real roots, logarithm domains, atan2 cut and branch guards survive lowering', () => {
  assert.equal(compile('tan(x)^2')(Math.PI / 2), Infinity);
  assert.equal(compile('sin(x)^2')(Math.PI), 0);
  assert(Number.isNaN(compile('abs(sqrt(x))')(-1)));
  assert(Number.isNaN(compile('log(x,1)')(2)));
  assert.equal(compile('nthRoot(x,3)')(-8), -2);
  assert.equal(compile('nthRoot(x)')(9), 3);
  assert.equal(compile('atan2(y,x)', ['y', 'x'])(0, -1), Math.PI);
  assert(Number.isNaN(compile('atan2(y,x)', ['y', 'x'])(0, 0)));
  assert(Number.isNaN(compile('dom(x,x-1)')(0)));
  assert.equal(compile('mp2(x)')(3), -3);
});
test('unsupported grammar and nonrational closed-exponent proof keep compatibility admission explicit', () => {
  for (const s of ['a=x+1', '[x,2]', 'x mod 3', 'sin(x,2)', 'constructor(x)', 'x^pi', '1e-100000', '1.2.3', '2x'])
    assert.equal(api.compilarRealRapido(s, ['x']), null, s);
  const cyclic = { clase: 'unaria', operador: '-' }; cyclic.argumento = cyclic;
  assert.equal(api.compilarProgramaReal(cyclic, ['x']), null);
  for (const nombre of ['constructor', 'toString', '__proto__'])
    assert.equal(api.compilarProgramaReal({ clase: 'funcion', nombre, argumentos: [{ clase: 'numero', valor: 1 }] }, []), null);
});
test('samples do not reopen resource/reading sessions', () => {
  const f = compile('sin(x)+x^(2/3)+1/(1+x^2)');
  const original = globalThis.performance;
  try {
    globalThis.performance = { now() { throw new Error('sampling reopened an exact session'); } };
    for (let i = 1; i <= 1000; i++) assert(Number.isFinite(f(i / 1000)));
  } finally { globalThis.performance = original; }
});
test('existing explicit, field, parametric and polar consumers use admitted preparation without MathJS parsing', () => {
  const b = buildSync({ absWorkingDir: root, stdin: { contents: [
    'export {compilarFuncion,compilarCampo} from "./src/algebra/evaluador";',
    'export {crearFuncionReal} from "./src/engine/fields/funcionRealMathjs";',
    'export {crearCampoEscalar} from "./src/engine/fields/campoEscalarMathjs";',
    'export {crearParametrizacionCartesiana,crearParametrizacionPolar} from "./src/engine/fields/parametrizacionMathjs";',
  ].join('\n'), resolveDir: root, loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs', external: ['mathjs'] });
  const math = require('mathjs'); let calls = 0;
  const blocked = new Proxy(math, { get(target, key) {
    if (['parse', 'derivative', 'simplify', 'rationalize'].includes(key)) return () => { calls++; throw new Error('MathJS operation forbidden: ' + String(key)); };
    return Reflect.get(target, key);
  } });
  const m = new Module('consumers', module); m.paths = module.paths;
  m.require = id => { assert.equal(id, 'mathjs'); return blocked; };
  m._compile(b.outputFiles[0].text, path.join(root, 'tmp/consumer-independence.cjs'));
  const a = m.exports;
  assert.equal(a.compilarFuncion('x^2+1', 'x')(3), 10);
  assert.equal(a.compilarCampo('x^2+y^2-1')(3, 4), 24);
  assert.equal(a.crearFuncionReal('sin(x)+cos(x)').eval(0), 1);
  assert.equal(a.crearCampoEscalar('x^2+y^2-1').eval(3, 4), 24);
  assert.deepEqual(a.crearParametrizacionCartesiana('cos(t)', 'sin(t)', [0, 6]).eval(0), { x: 1, y: 0 });
  assert.deepEqual(a.crearParametrizacionPolar('2+cos(theta)', [0, 6]).eval(0), { x: 3, y: 0 });
  assert.equal(calls, 0);
  // This proves no MathJS operation in these admitted preparations/samples.
  // General syntax, explicit polynomial-domain seeds and other consumers still
  // retain compatibility imports and are not declared independent.
});

require("./system-algebraico-independencia.test.cjs");
