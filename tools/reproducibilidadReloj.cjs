// Reproducibilidad frente a la velocidad de la máquina.
//
// Ejecuta la suite principal (tests/motor.test.ts) tres veces con performance.now() congelado,
// real y ×10 (tools/relojEscalado.cjs) y compara el resultado de CADA prueba. Una prueba cuyo
// resultado cambia con el reloj es un resultado que depende de la velocidad del equipo.
//
// Uso: npm run test:reproducibility [-- --relojes=0,1,10]
// Sale con 1 si alguna prueba cambia entre relojes (fuera de las exentas) o si alguna falla
// con el reloj real.
'use strict';
const { spawnSync } = require('node:child_process');
const { buildSync } = require('esbuild');
const path = require('node:path');

const raiz = path.resolve(__dirname, '..');
const bundle = path.join(raiz, 'tmp', 'tests', 'reproducibilidad.cjs');
const precarga = path.join(__dirname, 'relojEscalado.cjs');
const arg = process.argv.find((a) => a.startsWith('--relojes='));
const relojes = (arg ? arg.slice('--relojes='.length) : '0,1,10').split(',').map(Number);

// Pruebas que comprueban el PROPIO mecanismo de plazos con reloj real; con un reloj congelado o
// acelerado cambian por definición, no porque un resultado matemático dependa de la máquina.
const EXENTAS = [
  { nombre: 'un plazo mínimo no guarda resultados incompletos', motivo: 'plazo real del motor de trabajos (worker)' },
];
const exenta = (clave) => EXENTAS.find((e) => clave.endsWith(' › ' + e.nombre));

buildSync({
  entryPoints: [path.join(raiz, 'tests', 'motor.test.ts')], bundle: true,
  platform: 'node', format: 'cjs', outfile: bundle, logLevel: 'warning',
});

/** Ejecuta la suite con un reloj y devuelve Map(clave → '✓'|'✗'). */
function ejecutar(k) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['--require', precarga, bundle], {
    cwd: raiz, env: { ...process.env, LMATH_RELOJ: String(k) }, encoding: 'utf8', maxBuffer: 1 << 28,
  });
  const resultados = new Map();
  let grupo = '';
  const repetidas = new Map();
  for (const linea of (r.stdout || '').split(/\r?\n/)) {
    const m = linea.match(/^  ([✓✗]) (.+)$/);
    if (m) {
      const base = `${grupo} › ${m[2]}`;
      const n = (repetidas.get(base) ?? 0) + 1; repetidas.set(base, n);
      resultados.set(n > 1 ? `${base} #${n}` : base, m[1]);
    } else if (linea && !linea.startsWith(' ') && !/^(─|FALLOS|OK|\d+ pasaron)/.test(linea)) grupo = linea.trim();
  }
  const segundos = ((Date.now() - t0) / 1000).toFixed(0);
  const fallos = [...resultados.values()].filter((v) => v === '✗').length;
  console.log(`reloj ×${k}: ${resultados.size} pruebas, ${fallos} fallos, ${segundos} s`);
  if (resultados.size === 0) { console.error((r.stderr || '').slice(0, 2000)); process.exit(1); }
  return resultados;
}

const porReloj = relojes.map((k) => [k, ejecutar(k)]);
const claves = new Set(porReloj.flatMap(([, m]) => [...m.keys()]));
const cambian = [], exentasVistas = [], fallanReal = [];
for (const clave of claves) {
  const estados = porReloj.map(([k, m]) => [k, m.get(clave) ?? '·']);
  const real = estados.find(([k]) => k === 1);
  if (real && real[1] === '✗') fallanReal.push(clave);
  if (new Set(estados.map(([, v]) => v)).size > 1) {
    const e = exenta(clave);
    (e ? exentasVistas : cambian).push(`${estados.map(([k, v]) => `×${k} ${v}`).join('  ')}  ${clave}${e ? `  (exenta: ${e.motivo})` : ''}`);
  }
}
console.log(`\nPruebas cuyo resultado depende del reloj: ${cambian.length}`);
for (const c of cambian) console.log('  ' + c);
if (exentasVistas.length) { console.log(`Exentas (prueban el propio plazo): ${exentasVistas.length}`); for (const c of exentasVistas) console.log('  ' + c); }
if (fallanReal.length) { console.log(`Fallan con el reloj real: ${fallanReal.length}`); for (const c of fallanReal) console.log('  ' + c); }
process.exit(cambian.length || fallanReal.length ? 1 : 0);
