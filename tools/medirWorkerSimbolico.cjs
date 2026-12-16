const { preparar, crearPuerto } = require('../tests/referencia/worker-soporte.cjs');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');

async function medir() {
  const { api, codigo, bytesWorker } = await preparar();
  const x = api.simbolo('x'), contexto = { uso: 'presentar', variable: 'x', supuestos: [] };
  const integral = { tipo: 'integral', contexto: { ...contexto, uso: 'integrar' }, peticion: {
    tipo: 'integral-propia', variable: 'x', inferior: api.entero(1), superior: api.entero(2),
    integrando: api.potencia(x, api.entero(2)) } };
  const lectura = api.leerEntradaSimbolica(String.raw`\frac{c(1-d)}{(b^{1-d}-a^{1-d})x^d}`, 'matematico');
  if (!lectura) throw new Error('No se pudo leer la familia');
  const familia = { tipo: 'integral', peticion: { tipo: 'integral-propia', variable: 'x',
    integrando: lectura.expresion, inferior: api.simbolo('a'), superior: api.simbolo('b') },
    contexto: { uso: 'integrar', variable: 'x', supuestos: [{ simbolo: 'a', propiedad: 'positivo' }, { simbolo: 'b', propiedad: 'positivo' }],
      condiciones: { tipo: 'y', condiciones: [
        { tipo: 'comparacion', izquierda: api.simbolo('a'), operador: '!=', derecha: api.simbolo('b') },
        { tipo: 'comparacion', izquierda: api.simbolo('d'), operador: '!=', derecha: api.entero(1) },
      ] } } };
  const casos = [
    { nombre: 'racional-grande', trabajo: { tipo: 'buscar', contexto,
      expresion: api.suma([api.entero(9007199254740993n), api.entero(2)]) } },
    { nombre: 'haz-diverso', trabajo: { tipo: 'buscar', contexto, presupuesto: { milisegundos: 250 },
      expresion: api.producto([api.suma([x, api.entero(1)]), api.suma([x, api.entero(2)]), api.suma([x, api.entero(3)])]) } },
    { nombre: 'radical-exacto', trabajo: { tipo: 'exacto', peticion: { operacion: 'radical', radicando: { n: 2n, d: 1n }, indice: 2 } } },
    { nombre: 'integral-propia', trabajo: integral },
    { nombre: 'familia-simbolica', trabajo: familia },
  ];
  const muestras = [];
  // Workers nuevos por caso: el primer resultado incluye arranque, sin caché previa.
  for (const caso of casos) {
    const s = new api.ServicioSimbolicoWorker(() => crearPuerto(codigo), { milisegundos: 3000 });
    try {
      for (let vuelta = 0; vuelta < 6; vuelta++) {
        const antes = process.memoryUsage(), inicio = performance.now();
        const r = await s.ejecutar(caso.trabajo), ms = performance.now() - inicio, despues = process.memoryUsage();
        if (r.estado !== 'terminado') throw new Error(`${caso.nombre}: ${r.estado} ${r.motivo}`);
        muestras.push({ caso: caso.nombre, vuelta, cache: r.cache, idaVueltaMs: ms, trabajoMs: r.milisegundos,
          bytesDatosEstimados: r.bytesDatos, estadisticas: r.valor.estadisticas,
          parada: r.valor.parada ?? r.valor.estado,
          // RSS incluye todos los hilos y el runtime; heapUsed es del hilo principal.
          rssAntes: antes.rss, rssDespues: despues.rss, heapPrincipalAntes: antes.heapUsed, heapPrincipalDespues: despues.heapUsed });
      }
    } finally { s.cerrar(); }
  }
  const s = new api.ServicioSimbolicoWorker(() => crearPuerto(`globalThis.onmessage=()=>{
    globalThis.postMessage({version:1,id:0});while(true){}
  };`), { milisegundos: 250 });
  let ticks = 0;
  const timer = setInterval(() => ticks++, 10), inicio = performance.now();
  const detenido = await s.ejecutar(casos[0].trabajo);
  const cancelacion = { estado: detenido.estado, msObservados: performance.now() - inicio, ticksPrincipal: ticks, plazoConfiguradoMs: 250 };
  clearInterval(timer); s.cerrar();
  if (detenido.estado !== 'presupuesto' || ticks < 1) throw new Error('El bloqueo no fue aislado');
  const informe = { fechaUTC: new Date().toISOString(), node: process.version, plataforma: process.platform,
    bytesWorker, muestras, cancelacion,
    limites: 'Medición Node de un bundle browser, sin Obsidian. RSS y heap observados no son cotas de memoria ni pruebas de equivalencia.' };
  const dir = path.resolve(__dirname, '../tmp/e16'); await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'medicion-worker.json'), JSON.stringify(informe, null, 2));
  console.table(muestras.map(m => ({ caso: m.caso, vuelta: m.vuelta, cache: m.cache,
    ms: +m.idaVueltaMs.toFixed(2), datos: m.bytesDatosEstimados, parada: m.parada })));
  console.log(JSON.stringify({ bytesWorker, cancelacion, informe: 'tmp/e16/medicion-worker.json' }));
}
if (require.main === module) medir().catch(e => { console.error(e); process.exitCode = 1; });
module.exports = { medir };
