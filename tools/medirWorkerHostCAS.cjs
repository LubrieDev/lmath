const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const Module = require('node:module');
const { createHash } = require('node:crypto');
const { build } = require('esbuild');
const { construirWorkerHost } = require('./workerHostCAS.cjs');
const { crearPuerto } = require('../tests/referencia/worker-soporte.cjs');
const raiz = path.resolve(__dirname, '..');
const cuantiles = valores => {
  const v = [...valores].sort((a, b) => a - b);
  return { muestras: v.length, mediana: v[Math.floor(v.length / 2)], p95: v[Math.ceil(.95 * v.length) - 1], maximo: v.at(-1) };
};
async function ejecutar() {
  // Build before measuring. No other tests or benchmarks should run concurrently.
  const w = await construirWorkerHost();
  const a = await build({ absWorkingDir: raiz, entryPoints: ['tests/referencia/cas-host.ts'],
    bundle: true, platform: 'node', format: 'cjs', write: false });
  const m = new Module(path.join(raiz, 'tmp/worker-host-bench-api.cjs'), module);
  m.filename = path.join(raiz, 'tmp/worker-host-bench-api.cjs'); m.paths = module.paths;
  m._compile(a.outputFiles[0].text, m.filename); const api = m.exports;
  // The production browser code is unchanged. This Node-only measurement
  // bridge samples the worker realm's heap between completed requests.
  const codigo = w.outputFiles[0].text + `\nconst calculoNativo=globalThis.onmessage;
    globalThis.onmessage=e=>e.data?.tipo==='heap-probe'
      ?globalThis.postMessage({tipo:'heap-probe',memoria:process.memoryUsage()})
      :calculoNativo(e);`;
  const puertos = [];
  const plan = new api.PlanificadorCASHost(() => { const p = crearPuerto(codigo); puertos.push(p); return p; });
  const source = (integrando, n) => `\\int_0^1 ${n}*(${integrando}) dx`;
  const heap = p => new Promise(resolve => {
    const original = p.onmessage;
    p.onmessage = e => { if (e.data?.tipo === 'heap-probe') { p.onmessage = original; resolve(e.data.memoria); } else original?.(e); };
    p.postMessage({ tipo: 'heap-probe' });
  });
  const terminar = r => { assert.equal(r.estado, 'terminado', r.motivo); return r; };
  const familias = [ ['polinomio', 'x^2'], ['quintica', '1/(x^5+x+1)'], ['cubica-repetida', '1/(x^3+x+1)^2'],
    ['agujero', '(x-1/2)/((x-1/2)*(x^4+x+1))'], ['trigonometrica', 'sin(x)'], ['polo', '1/x'] ];
  const resultados = [], arranque = [], memoria = [], mainAntes = process.memoryUsage();
  try {
    // Closing the sole consumer destroys the warm worker: each sample is cold.
    for (let i = 0; i < 7; i++) {
      const s = plan.crearSesion(), trabajo = { tipo: 'integral-panel', source: source('x^2', 101 + i) };
      const t = performance.now(), r = terminar(await s.ejecutar(trabajo)); arranque.push(performance.now() - t);
      assert(Math.abs(r.vista.area.valor - (101 + i) / 3) < 1e-10);
      s.cerrar(); assert.equal(plan.estado().workers, 0); await puertos.at(-1).salida;
    }
    const s = plan.crearSesion();
    // One warmup followed by fresh integer scales avoids source cache hits.
    for (const [familia, integrando] of familias) {
      const muestras = []; let ultimo;
      for (let i = 0; i < 8; i++) {
        const trabajo = { tipo: 'integral-panel', source: source(integrando, 201 + i) };
        const t = performance.now(); ultimo = terminar(await s.ejecutar(trabajo)); const ms = performance.now() - t;
        if (i) muestras.push(ms);
        // Presentation comparison and numerical sanity are OUTSIDE the clock;
        // exact proof and presentation checks are already part of the worker job.
        const local = terminar(api.calcularCASHost(trabajo));
        assert.equal(ultimo.vista.resultado, local.vista.resultado);
        assert.equal(ultimo.vista.garantia, local.vista.garantia);
        if (familia === 'polinomio') assert(Math.abs(ultimo.vista.area.valor - (201 + i) / 3) < 1e-10);
        if (familia === 'trigonometrica') assert(Math.abs(ultimo.vista.area.valor - (201 + i) * (1 - Math.cos(1))) < 1e-8);
        if (familia === 'polo') assert.equal(ultimo.vista.area.tipo, 'etiqueta');
      }
      resultados.push({ familia, garantia: ultimo.vista.garantia, milisegundos: cuantiles(muestras) });
      memoria.push({ familia, memoriaWorker: await heap(puertos.at(-1)), estado: plan.estado() });
    }
    s.cerrar(); await puertos.at(-1).salida;
    const clientes = Array.from({ length: 8 }, () => plan.crearSesion());
    const t = performance.now(), pendientes = clientes.map((c, i) => c.ejecutar({ tipo: 'integral-panel', source: source('x^3', 301 + i) }));
    const admitido = plan.estado(); assert.equal(admitido.ejecutando, 2); assert.equal(admitido.pendientes, 6);
    const valores = await Promise.all(pendientes); const total = performance.now() - t;
    valores.forEach((r, i) => assert(Math.abs(terminar(r).vista.area.valor - (301 + i) / 4) < 1e-10));
    clientes.forEach(c => c.cerrar()); assert.equal(plan.estado().workers, 0);
    await Promise.all(puertos.map(p => p.salida));
    const informe = { fecha: new Date().toISOString(), node: process.version, plataforma: process.platform,
      workerBytes: w.outputFiles[0].contents.length, workerSha256: createHash('sha256').update(w.outputFiles[0].contents).digest('hex'),
      arranque: cuantiles(arranque), resultados, memoria,
      rafaga: { solicitudes: 8, admitido, milisegundos: total, final: plan.estado() },
      memoriaMain: { antes: mainAntes, despues: process.memoryUsage() },
      alcance: 'Mismo bundle browser en worker_threads de Node. Ida y vuelta incluye clone/transporte, álgebra, presentación y cuadratura; arranque incluye inicialización fría. Siete muestras por ruta; comparación posterior fuera del reloj. Heap de cada realm después de operar, sin GC forzado: no mide asignación por operación ni fugas. RSS es compartido por proceso y no se suma entre hilos. Excluye DOM/MathJax, GPU y hardware móvil. No ejecutar junto a otras pruebas.', estado: 'PASS' };
    await fs.mkdir(path.join(raiz, 'tmp/cas-expansion'), { recursive: true });
    await fs.writeFile(path.join(raiz, 'tmp/cas-expansion/host-worker-performance.json'), JSON.stringify(informe, null, 2) + '\n');
    console.log(JSON.stringify(informe, null, 2));
  } finally { plan.cerrar(); await Promise.all(puertos.map(p => p.salida)); }
}
module.exports = { ejecutar };
if (require.main === module) ejecutar().catch(e => { console.error(e); process.exitCode = 1; });
