const { test, before } = require('node:test');
const { plazoSeguridad } = require('./plazoSeguridad.cjs');
const assert = require('node:assert/strict');
const { build } = require('esbuild');
const Module = require('node:module');
const path = require('node:path');
const { construirWorkerHost } = require('../tools/workerHostCAS.cjs');
const { crearPuerto } = require('./referencia/worker-soporte.cjs');
let api, codigo, metafile;
before(async () => {
  const [a, w] = await Promise.all([
    build({ entryPoints: ['tests/referencia/cas-host.ts'], bundle: true, platform: 'node', format: 'cjs', write: false }),
    construirWorkerHost(),
  ]);
  const m = new Module(path.resolve('tmp/cas-host-api.cjs'), module);
  m.filename = path.resolve('tmp/cas-host-api.cjs'); m.paths = module.paths;
  m._compile(a.outputFiles[0].text, m.filename); api = m.exports;
  codigo = w.outputFiles[0].text; metafile = w.metafile;
});
const trabajo = (source = '\\int_0^1 x^2 dx') => ({ tipo: 'integral-panel', source });
const respuesta = source => ({ estado: 'terminado', tipo: 'integral-panel', source,
  vista: { operador: 'op', resultado: 'res', area: null, cuerpo: null, conector: '=', garantia: 'compatibilidad' },
  diagnostico: { proveedor: 'fixture', verificador: 'fixture' } });
function simulado(opciones = {}) {
  const puertos = [];
  const plan = new api.PlanificadorCASHost(() => {
    const w = { onmessage: null, onerror: null, onmessageerror: null, terminaciones: 0, mensajes: [],
      postMessage(data) { w.mensajes.push(data); }, terminate() { w.terminaciones++; },
      responder(r) { const p = w.mensajes.at(-1); w.onmessage?.({ data: { version: 1, id: p.id, resultado: r ?? respuesta(p.trabajo.source) } }); } };
    puertos.push(w); return w;
  }, opciones);
  return { plan, puertos };
}
const vaciar = async () => { await Promise.resolve(); await Promise.resolve(); };
const terminado = r => { assert.equal(r.estado, 'terminado', r.motivo); return r; };

test('frontera del host rechaza formas malformadas sin aceptar cotas ni multiplicidades falsas', () => {
  const t = trabajo('fixture');
  const intervalo = () => ({ inferior: { n: 1n, d: 1n }, superior: { n: 1n, d: 1n } });
  const proyeccion = () => ({ estado: 'calculado', bitsAbsolutos: 32,
    metodo: 'suma-de-raices-con-rangos-y-fases-verificados', ...intervalo(),
    presentacion: { forma: 'exacta', latex: '1', texto: '1', cotas: intervalo() } });
  const validar = p => api.validarResultadoCASHost({ ...respuesta(t.source),
    vista: { ...respuesta(t.source).vista, proyeccionRaices: p } }, t);
  assert.equal(validar(proyeccion()), true);
  for (const p of [null, 0, 1, true, 'calculado', [], () => {},
    { estado: 'calculado' }, { ...proyeccion(), inferior: null },
    { ...proyeccion(), inferior: { n: '1', d: 1n } },
    { ...proyeccion(), inferior: { n: 1n, d: 0n } },
    { ...proyeccion(), inferior: { n: 1n << 2048n, d: 1n } },
    { ...proyeccion(), superior: { n: 0n, d: 1n } },
    { ...proyeccion(), superior: { n: 2n, d: 1n } },
    { ...proyeccion(), presentacion: null },
    { ...proyeccion(), presentacion: { ...proyeccion().presentacion, forma: [] } },
    { ...proyeccion(), presentacion: { ...proyeccion().presentacion, cotas: null } },
    { ...proyeccion(), presentacion: { ...proyeccion().presentacion,
      cotas: { inferior: { n: 2n, d: 1n }, superior: { n: 2n, d: 1n } } } }]) {
    assert.equal(validar(p), false);
  }
  assert.equal(validar({ estado: 'presupuesto', motivo: 'fixture' }), true);
  assert.equal(validar({ estado: 'presupuesto', motivo: 1 }), false);
  const rt = { tipo: 'raices-panel', source: 'fixture' };
  const vista = { intervalo: '[0,1]', completitud: 'completa-en-intervalo',
    raices: [{ intervalo: '[0,1]', multiplicidad: 1 }], intervalosDeCeros: [], regionesNoResueltas: 0 };
  const validarRaices = raices => api.validarResultadoCASHost({ estado: 'terminado', ...rt,
    vista: { ...vista, raices }, diagnostico: { proveedor: 'fixture', verificador: 'fixture' } }, rt);
  assert.equal(validarRaices(vista.raices), true);
  for(const resumenGlobal of [{tipo:'finito',valores:['-1','1']},{tipo:'periodico'},{tipo:'dominio',latex:'R',todo:true}])
    assert.equal(api.validarResultadoCASHost({estado:'terminado',...rt,vista:{...vista,resumenGlobal},diagnostico:{proveedor:'fixture',verificador:'fixture'}},rt),true);
  for(const resumenGlobal of [null,[],{tipo:'finito',valores:[null]},{tipo:'finito',valores:['1'.repeat(32769)]},{tipo:'finito',valores:['1'],ordenRacional:[]},{tipo:'finito',valores:['1'],ordenRacional:[['1','0']]},{tipo:'finito',valores:['1'],ordenRacional:[['1e99','1']]},{tipo:'periodico-falso'},{tipo:'dominio',latex:'R',todo:'sí'}])
    assert.equal(api.validarResultadoCASHost({estado:'terminado',...rt,vista:{...vista,resumenGlobal},diagnostico:{proveedor:'fixture',verificador:'fixture'}},rt),false);
  for(const aproximacion of [null,'1',NaN,Infinity])assert.equal(validarRaices([{intervalo:'[0,1]',multiplicidad:1,aproximacion}]),false);
  assert.equal(validarRaices([{ intervalo: '[0,1]', multiplicidad: null }]), true);
  for (const raices of [null, {}, 'raiz', [null], [1], [true], [[]],
    [{ intervalo: 1, multiplicidad: 1 }], [{ intervalo: '[0,1]', multiplicidad: '1' }],
    [{ intervalo: '[0,1]', multiplicidad: 0 }], [{ intervalo: '[0,1]', multiplicidad: 1.5 }]]) {
    assert.equal(validarRaices(raices), false);
  }
});

test('integral en worker nativo proyecta RootSum con un intervalo certificado, incluso en infinito',async()=>{
 const plan=new api.PlanificadorCASHost(()=>crearPuerto(codigo)),s=plan.crearSesion();
 try{
  for(const [source,esperado,intervalo] of [['\\int_{-\\infty}^{\\infty}1/(x^4+1)dx',Math.PI/Math.sqrt(2),'[2.221441,2.221442]'],
   ['\\int_0^1 1/(x^3+2)dx',0.4508221292637548,'[0.450822,0.450823]']]){
   const t=trabajo(source),r=terminado(await s.ejecutar(t)),n=r.vista.proyeccionRaices;
   assert.equal(n.estado,'calculado');assert.equal(n.bitsAbsolutos,32);assert.equal(n.presentacion.texto,intervalo);
   assert.equal(r.vista.area.tipo,'valor');assert.equal(r.vista.area.aproximada,true);assert(Math.abs(r.vista.area.valor-esperado)<1e-12);
   assert.match(r.vista.resultado,/\\in \\left\[/);assert.match(r.diagnostico.verificador,/verificarEvaluacionIntegralRaices/);
   assert(api.validarResultadoCASHost(r,t));
   const falso=structuredClone(r);falso.vista.proyeccionRaices.inferior.n=99n;assert(!api.validarResultadoCASHost(falso,t));
   const ancho=structuredClone(r);ancho.vista.proyeccionRaices.presentacion.cotas.superior={n:0n,d:1n};assert(!api.validarResultadoCASHost(ancho,t));
  }
 }finally{s.cerrar();plan.cerrar();}
});

test('worker: singularidades interiores integrables conservan estimación, dominio original y LaTeX aproximado', async () => {
 const plan=new api.PlanificadorCASHost(()=>crearPuerto(codigo)),s=plan.crearSesion();
 try {
  for(const [e,valor] of [['sin(x)/x',1.892166140734366],['ln(abs(x))',-2],
   ['sqrt(x^2)/x',0],['1/sqrt(abs(x))',4],['1/cbrt(x)',0]]) {
   const t=trabajo(`\\int_{-1}^{1}${e}dx`),r=terminado(await s.ejecutar(t));
   assert.equal(r.vista.area.tipo,'valor');assert.equal(r.vista.area.impropia,true);
   assert.equal(r.vista.area.numerica.alcance,'extrapolacion-extremo');
   assert(Math.abs(r.vista.area.valor-valor)<1e-3,e);assert.equal(r.vista.conector,'\\approx');
   assert(api.validarResultadoCASHost(r,t));assert.doesNotMatch(r.vista.resultado,/Fuera de dominio|divergente/);
  }
 } finally {s.cerrar();plan.cerrar();}
});

test('host: infinitos escritos no se etiquetan como límites no numéricos', () => {
 for(const source of ['\\int_0^{\\infty}exp(-x^2)dx','\\int_0^{Infinity}sin(x)/x dx']) {
  const r=api.calcularCASHost(trabajo(source));assert.equal(r.estado,'no-soportado');
  assert.equal(r.motivo,'cuadratura:intervalo-infinito');assert.equal(r.vista,undefined);
 }
 const exacta=terminado(api.calcularCASHost(trabajo('\\int_1^{∞}x^(-3/2)dx')));
 assert.equal(exacta.vista.cuerpo,'2');assert.equal(exacta.vista.conector,'=');
});

test('host y worker: colas admitidas muestran valor exacto o divergencia ordinaria antes de cuadratura', async () => {
 const plan=new api.PlanificadorCASHost(()=>crearPuerto(codigo)),s=plan.crearSesion();
 try {
  for(const [source,valor]of [['\\int_0^{\\infty}exp(-x)dx','1'],['\\int_{\\infty}^0 exp(-x)dx','-1'],
   ['\\int_{-\\infty}^0 exp(x)dx','1'],['\\int_0^{Infinity}exp(x)dx',null],
   ['\\int_0^{inf}sin(x)dx',null],['\\int_1^{∞}1/sqrt(x)dx',null]]) {
   const t=trabajo(source),directo=terminado(api.calcularCASHost(t,2000,{reloj:()=>0},{reloj:()=>0,presupuesto:{evaluaciones:0}}));
   assert.equal(directo.vista.garantia,'cola-elemental-verificada');assert.equal(directo.vista.cuerpo,valor);
   const r=terminado(await s.ejecutar(t));assert.equal(r.vista.cuerpo,valor);assert(api.validarResultadoCASHost(r,t));
   assert.equal(r.vista.conector,'=');assert.match(r.diagnostico.verificador,/verificarIntegralColaElementalTexto/);
   if(valor===null){assert.equal(r.vista.area.etiqueta,'Integral divergente');assert.equal(r.vista.resultado,r.vista.operador);}
   else {assert.equal(r.vista.area.tipo,'valor');assert.equal(r.vista.area.valor,Number(valor));}
  }
 } finally{s.cerrar();plan.cerrar();}
});

test('entradas racionales vacías conservan rechazo y transportan su etiqueta al plano', async () => {
 const plan=new api.PlanificadorCASHost(()=>crearPuerto(codigo));
 try {
  for(const [e,etiqueta]of [['1/0','Indefinida'],['0/0','Indeterminada']]) {
   const source=`\\int_0^1 ${e}dx`,t=trabajo(source),s=plan.crearSesion(),remota=new api.IntegralRemota(s);
   try {
    const r=await remota.calcular(source);assert.equal(r.estado,'entrada-invalida');assert.equal(r.vista,undefined);
    assert.equal(r.etiquetaEntrada.etiqueta,etiqueta);assert(api.validarResultadoCASHost(r,t));
    assert.equal(api.evaluarArea(source).etiqueta,etiqueta);assert.equal(api.cuerpoAreaLatexExacto(source).cuerpo,null);
   } finally{remota.cerrar();}
  }
 } finally{plan.cerrar();}
 const t=trabajo('fixture'),r={estado:'entrada-invalida',motivo:'dominio vacío',etiquetaEntrada:{tipo:'etiqueta',etiqueta:'Indefinida',detalle:'fixture'}};
 assert(api.validarResultadoCASHost(r,t));
 for(const etiquetaEntrada of [null,{},1,{...r.etiquetaEntrada,tipo:'valor'}, {...r.etiquetaEntrada,etiqueta:'Integral divergente'},
  {...r.etiquetaEntrada,detalle:0}])assert(!api.validarResultadoCASHost({...r,etiquetaEntrada},t));
 assert(!api.validarResultadoCASHost({...r,estado:'presupuesto'},t));
 assert(!api.validarResultadoCASHost(r,{tipo:'raices-panel',source:'fixture'}));
});

test('cancelar durante una proyección no publica un resultado terminado',()=>{
 let pasos=0;const r=api.calcularCASHost(trabajo('\\int_{-\\infty}^{\\infty}1/(x^4+1)dx'),2000,
  {reloj:()=>0,cancelado:()=>++pasos>10000});
 assert.equal(r.estado,'cancelado');assert(pasos>10000);
});

test('cuadrados afines en el worker conservan Barrow, orientación, variable y valor exacto',async()=>{
 const plan=new api.PlanificadorCASHost(()=>crearPuerto(codigo)),sesion=plan.crearSesion();
 try {
  for(const [source,valor,variable] of [
   ['\\int_{-2}^{1}sqrt(9*x^2)dx','\\frac{15}{2}','x'],
   ['\\int_{-2}^{1}1.2*sqrt(0.0625*x^2-0.25*x+0.25)dx','\\frac{9}{4}','x'],
   ['\\int_{1}^{-2}-2*sqrt(4*t^2+12*t+9)dt','13','t'],
   ['\\int_{-2}^{1}0*sqrt(4*x^2+12*x+9)dx','0','x']]) {
   const t=trabajo(source),r=terminado(await sesion.ejecutar(t));
   assert.equal(r.vista.garantia,'cuadrado-afin-verificado');assert.equal(r.vista.conector,'=');assert.equal(r.vista.cuerpo,valor);
   assert.match(r.vista.resultado,/^\\left\[/);assert.doesNotMatch(r.vista.resultado,/\\approx|\\sqrt/);
   if(variable==='t') {assert.match(r.vista.resultado,/t/);assert.doesNotMatch(r.vista.resultado,/x/);}
   assert.equal(r.vista.area.impropia,false);assert.match(r.diagnostico.verificador,/verificarPrimitivaCuadradoAfin/);
   assert(api.validarResultadoCASHost(r,t));
  }
 }finally{sesion.cerrar();plan.cerrar();}
});

test('cuadrado afín agotado o cancelado no inicia cuadratura ni publica valor',()=>{
 const t=trabajo('\\int_{-2}^{1}sqrt(4*x^2+12*x+9)dx');
 for(const [opciones,estado] of [[{presupuesto:{operaciones:0}},'presupuesto'],[{cancelado:()=>true},'cancelado']]) {
  const r=api.calcularCASHost(t,2000,{reloj:()=>0,...opciones});
  assert.equal(r.estado,estado);assert.equal(r.vista,undefined);assert.equal(r.numerica,undefined);
 }
});

test('sumas fuera del fragmento productivo conservan su estimación explícitamente aproximada',()=>{
 const t=trabajo('\\int_0^1 1/(x^5+x+1)dx'),r=terminado(api.calcularCASHost(t));
 assert.equal(r.vista.proyeccionRaices.estado,'no-soportado');assert.match(r.vista.proyeccionRaices.motivo,/grado máximo 4/);
 assert.equal(r.vista.area.tipo,'valor');assert.equal(r.vista.area.aproximada,true);
 assert.equal(r.vista.area.numerica.alcance,'estimacion-adaptativa');
 assert.match(r.vista.cuerpo,/sum/);assert.doesNotMatch(r.vista.resultado,/\\in \\left\[/);
 assert(api.validarResultadoCASHost(r,t));
});

test('raíces del host usan el worker real, conservan multiplicidad y aíslan el tipo de respuesta',async()=>{
  const plan=new api.PlanificadorCASHost(()=>crearPuerto(codigo));
  const s=plan.crearSesion();
  try {
    for(const source of ['exp(x)-2','(x-1)^2','0/x','sin(x)^2']){
      const t={tipo:'raices-panel',source},r=terminado(await s.ejecutar(t));
      assert.equal(r.tipo,'raices-panel');assert.equal(r.vista.completitud,'completa-en-intervalo');assert.match(r.vista.intervalo,/-10,10/);
      assert(api.validarResultadoCASHost(r,t));assert(!api.validarResultadoCASHost(r,trabajo(source)));
      if(source==='(x-1)^2')assert.equal(r.vista.raices[0].multiplicidad,2);
      if(source==='0/x')assert.match(r.vista.conjuntoExacto,/setminus/);
      if(source==='sin(x)^2'){assert.equal(r.vista.raices.length,7);assert(r.vista.raices.every(a=>a.multiplicidad===2));}
      assert.match(r.diagnostico.verificador,/verificarRaicesReales/);
      assert(!api.validarResultadoCASHost({...r,vista:{...r.vista,completitud:'parcial',regionesNoResueltas:0}},t));
    }
  }finally{s.cerrar();plan.cerrar();}
  assert.equal(plan.estado().workers,0);
});

test('cola FIFO con dos plazas y consumidores independientes', async () => {
  const { plan, puertos } = simulado();
  try {
    const a = plan.crearSesion(), b = plan.crearSesion(), c = plan.crearSesion();
    const pa = a.ejecutar(trabajo('a')), pb = b.ejecutar(trabajo('b')), pc = c.ejecutar(trabajo('c'));
    assert.deepEqual(plan.estado(), { clientes: 3, pendientes: 1, ejecutando: 2, workers: 2, cerrado: false });
    puertos[0].responder(); assert.equal(terminado(await pa).source, 'a'); await vaciar();
    assert.equal(puertos[0].mensajes.at(-1).trabajo.source, 'c');
    puertos[1].responder(); puertos[0].responder();
    assert.equal(terminado(await pb).source, 'b'); assert.equal(terminado(await pc).source, 'c');
    a.cerrar(); b.cerrar(); assert.equal(plan.estado().workers, 2); c.cerrar();
    assert.equal(plan.estado().workers, 0); assert(puertos.every(p => p.terminaciones === 1));
  } finally { plan.cerrar(); }
});

test('reemplazar un bloque cancela su worker y nunca el cálculo de otro', async () => {
  const { plan, puertos } = simulado();
  try {
    const a = plan.crearSesion(), b = plan.crearSesion();
    const viejo = a.ejecutar(trabajo('viejo')), otro = b.ejecutar(trabajo('otro'));
    const tardio = puertos[0].onmessage, peticion = puertos[0].mensajes[0];
    const nuevo = a.ejecutar(trabajo('nuevo'));
    assert.equal((await viejo).estado, 'obsoleto'); assert.equal(puertos[0].terminaciones, 1);
    assert.equal(puertos[1].terminaciones, 0);
    tardio({ data: { version: 1, id: peticion.id, resultado: respuesta('viejo') } });
    puertos[2].responder(); puertos[1].responder();
    assert.equal(terminado(await nuevo).source, 'nuevo'); assert.equal(terminado(await otro).source, 'otro');
  } finally { plan.cerrar(); }
});

test('reemplazar una solicitud en espera conserva FIFO y copia la entrada', async () => {
  const { plan, puertos } = simulado({ concurrencia: 1 });
  try {
    const a = plan.crearSesion(), b = plan.crearSesion(), c = plan.crearSesion();
    const pa = a.ejecutar(trabajo('a')), viejo = b.ejecutar(trabajo('viejo')), pc = c.ejecutar(trabajo('c'));
    const entrada = trabajo('nuevo'), nuevo = b.ejecutar(entrada); entrada.source = 'mutado';
    assert.equal((await viejo).estado, 'obsoleto');
    puertos[0].responder(); await pa; await vaciar();
    assert.equal(puertos[0].mensajes.at(-1).trabajo.source, 'c');
    puertos[0].responder(); await pc; await vaciar();
    assert.equal(puertos[0].mensajes.at(-1).trabajo.source, 'nuevo'); puertos[0].responder(); await nuevo;
  } finally { plan.cerrar(); }
});

test('entrada inválida después de cancelar drena las solicitudes de otros bloques', async () => {
  const { plan, puertos } = simulado({ concurrencia: 1 });
  try {
    const a = plan.crearSesion(), b = plan.crearSesion();
    const pa = a.ejecutar(trabajo('a')), pb = b.ejecutar(trabajo('b'));
    assert.equal((await a.ejecutar(null)).estado, 'no-soportado'); assert.equal((await pa).estado, 'obsoleto');
    assert.equal(puertos[1].mensajes[0].trabajo.source, 'b'); puertos[1].responder(); await pb;
  } finally { plan.cerrar(); }
});

test('el plazo cuenta el cálculo y no la espera: uno colgado no arrastra al siguiente', async () => {
  const { plan, puertos } = simulado({ concurrencia: 1, milisegundos: 60 });
  try {
    const [a, b, c] = [plan.crearSesion(), plan.crearSesion(), plan.crearSesion()];
    const pa = a.ejecutar(trabajo('a')), pb = b.ejecutar(trabajo('b')), pc = c.ejecutar(trabajo('c'));
    assert.equal((await pa).estado, 'presupuesto'); assert.equal(puertos[0].terminaciones, 1);
    assert.equal((await pb).estado, 'presupuesto'); await vaciar();
    puertos[2].responder(); assert.equal(terminado(await pc).source, 'c');
    assert.equal(plan.estado().pendientes, 0); assert.equal(plan.estado().ejecutando, 0);
  } finally { plan.cerrar(); }
});

test('una nota con muchos bloques abiertos no deja sin cálculo a los siguientes', async () => {
  const { plan, puertos } = simulado();
  try {
    const sesiones = Array.from({ length: 200 }, () => plan.crearSesion());
    const pedidos = sesiones.map((s, i) => s.ejecutar(trabajo(String(i))));
    assert.equal(puertos.length, 2);
    for (let i = 0; i < 100; i++) { for (const p of puertos) p.responder(); await vaciar(); }
    for (const [i, p] of pedidos.entries()) assert.equal(terminado(await p).source, String(i));
    assert.equal(puertos.length, 2); assert.equal(plan.estado().clientes, 200);
    const nuevo = plan.crearSesion().ejecutar(trabajo('guía')); puertos[0].responder();
    assert.equal(terminado(await nuevo).source, 'guía');
    sesiones.forEach((s) => s.cerrar()); assert.equal(plan.estado().clientes, 1);
  } finally { plan.cerrar(); }
});

test('un panel que falló no recalcula al repintar y sí al volver a abrirlo', async () => {
  const respuestas = [{ estado: 'presupuesto', motivo: 'x' }, respuesta('a')]; let llamadas = 0, avisos = 0;
  const plugin = { crearSesionCAS: () => ({ ejecutar: async () => respuestas[llamadas++], cancelar() {}, cerrar() {} }) };
  const panel = api.panelRemoto(plugin, { register() {} }, 'integral-panel', () => 'local', r => r.vista.resultado);
  const pedir = () => panel.obtener('a', () => { avisos++; });
  assert.equal(pedir().estado, 'calculando'); await vaciar();
  assert.deepEqual(pedir(), { estado: 'fallo', causa: 'presupuesto' }); assert.equal(llamadas, 1);
  panel.olvidarFallo(); assert.equal(pedir().estado, 'calculando'); await vaciar();
  assert.deepEqual(pedir(), { estado: 'listo', valor: 'res' });
  panel.olvidarFallo(); assert.equal(pedir().estado, 'listo'); assert.equal(llamadas, 2); assert.equal(avisos, 2);
});

test('cerrar bloques o el plugin resuelve espera y ejecución y libera puertos', async () => {
  const { plan, puertos } = simulado({ concurrencia: 1 });
  const a = plan.crearSesion(), b = plan.crearSesion();
  const pa = a.ejecutar(trabajo('a')), pb = b.ejecutar(trabajo('b'));
  b.cerrar(); b.cerrar(); assert.equal((await pb).estado, 'cancelado');
  plan.cerrar(); plan.cerrar(); assert.equal((await pa).estado, 'cancelado');
  assert.equal(puertos[0].terminaciones, 1); assert.deepEqual(plan.estado(), { clientes: 0, pendientes: 0, ejecutando: 0, workers: 0, cerrado: true });
  assert.equal((await a.ejecutar(trabajo())).estado, 'cancelado');
});

test('la capacidad limita datos y concurrencia antes de crear hilos', async () => {
  const { plan, puertos } = simulado();
  try {
    const a = plan.crearSesion();
    assert.equal((await a.ejecutar(trabajo('x'.repeat(32769)))).estado, 'no-soportado'); assert.equal(puertos.length, 0);
    a.cerrar(); const nuevo = plan.crearSesion(); assert.equal(plan.estado().clientes, 1); nuevo.cerrar();
    for (const opciones of [{ concurrencia: 0 }, { concurrencia: 5 }, { milisegundos: NaN }])
      assert.throws(() => new api.PlanificadorCASHost(() => { throw Error('no crear'); }, opciones));
  } finally { plan.cerrar(); }
});

test('respuesta corrupta, no finita o de otra entrada falla y permite continuar la cola', async () => {
  for (const r of [null, {}, { estado: 'falso', motivo: 'x' }, respuesta('ajena'),
    { ...respuesta('a'), vista: { ...respuesta('a').vista, area: { tipo: 'valor', valor: Infinity, impropia: false } } }]) {
    const { plan, puertos } = simulado({ concurrencia: 1 });
    try {
      const a = plan.crearSesion(), b = plan.crearSesion();
      const pa = a.ejecutar(trabajo('a')), pb = b.ejecutar(trabajo('b'));
      const p = puertos[0].mensajes[0]; puertos[0].onmessage({ data: { version: 1, id: p.id, resultado: r } });
      assert.equal((await pa).estado, 'error'); await vaciar(); assert.equal(puertos[0].terminaciones, 1);
      puertos[1].responder(); assert.equal(terminado(await pb).source, 'b');
    } finally { plan.cerrar(); }
  }
});

test('error de fábrica o de transporte no bloquea el siguiente consumidor', async () => {
  let llamadas = 0;
  const p = new api.PlanificadorCASHost(() => { llamadas++; throw Error('fallo'); }, { concurrencia: 1 });
  try {
    for (let i = 0; i < 2; i++) assert.equal((await p.crearSesion().ejecutar(trabajo())).estado, 'error');
    assert.equal(llamadas, 2); assert.equal(p.estado().ejecutando, 0);
  } finally { p.cerrar(); }
});

test('el dueño se construye y cierra sin globals del navegador ni crear un Blob', async () => {
  const i = new api.InstanciaCASHost();
  assert.equal(i.planificador.estado().workers, 0);
  const s = i.planificador.crearSesion(); assert.equal((await s.ejecutar(trabajo())).estado, 'error');
  i.cerrar(); i.cerrar(); assert.equal(i.planificador.estado().clientes, 0);
});

test('el bundle del host no contiene Obsidian, DOM de paneles ni el cargador recursivo', () => {
  const entradas = Object.keys(metafile.inputs);
  assert(entradas.includes('src/host/cas/calcular.ts'));
  assert(!entradas.some(p => p.includes('obsidian') || /src\/host\/(ui|cas\/(instancia|codigoWorker))\//.test(p)));
  assert(!entradas.includes('src/host/cas/codigoWorker.ts')); assert(!entradas.includes('main.ts'));
});

test('la entrada real del worker exige versión, id y plazo explícitos antes del cálculo', async () => {
  const p = crearPuerto(codigo);
  try {
    const respuesta = new Promise(resolve => { p.onmessage = e => resolve(e.data); });
    p.postMessage({ version: 2, id: 1, trabajo: trabajo(), milisegundos: 2000 });
    p.postMessage({ version: 1, id: -1, trabajo: trabajo(), milisegundos: 2000 });
    p.postMessage({ version: 1, id: 7, trabajo: trabajo() });
    const r = await respuesta; assert.equal(r.id, 7); assert.equal(r.resultado.estado, 'entrada-invalida');
    assert.equal(p.mensajes.length, 1);
  } finally { p.terminate(); await p.salida; }
});

test('worker y propietario remoto conservan la divergencia de sec en pi/2 para el plano', async () => {
  const plan = new api.PlanificadorCASHost(() => crearPuerto(codigo));
  const remota = new api.IntegralRemota(plan.crearSesion());
  try {
    for (const source of [String.raw`\int_{0}^{\pi/2}sec(x)\,dx`,
      String.raw`\int_{\pi/2}^{0}sec(x)\,dx`, String.raw`\int_0^{\pi/2}sec(t)dt`,
      String.raw`\int_0^{\pi}tan(x)dx`, String.raw`\int_{\pi}^0 tan(x)dx`,
      String.raw`\int_0^{\pi}sec(x)dx`, String.raw`\int_1^4 cot(x)dx`, String.raw`\int_1^4 csc(x)dx`]) {
      const r = terminado(await remota.calcular(source));
      assert.equal(r.vista.area.tipo, 'etiqueta');
      assert.equal(r.vista.area.etiqueta, 'Integral divergente');
      assert.equal(api.evaluarArea(source).etiqueta, 'Integral divergente');
      assert.equal(r.vista.cuerpo, null);
      assert.doesNotMatch(r.vista.operador + r.vista.resultado, /divergente|precisión|precisi/);
    }
  } finally { remota.cerrar(); plan.cerrar(); }
});

test('el cálculo host conserva exactamente las fórmulas históricas y declara su garantía', () => {
  for (const [source, garantia] of [
    ['\\int_0^1 x^2 dx', 'racional-verificada'],
    ['\\int_0^1 1/(x^5+x+1) dx', 'racional-verificada'],
    ['\\int_0^1 sin(x) dx', 'compatibilidad'],
    ['\\int_0^1 1/x dx', 'racional-verificada'],
    ['1/(x^5+1)', 'entrada-incompleta'],
  ]) {
    const r = terminado(api.calcularCASHost(trabajo(source))); assert.equal(r.vista.garantia, garantia, source);
    const operador = api.integralOperadorLatex(source), { cuerpo, conector } = garantia === 'entrada-incompleta'
      ? { cuerpo: null, conector: '=' } : api.cuerpoAreaLatexExacto(source);
    const barrow = cuerpo === null ? null : api.integralPrimitivaLatex(source);
    const resultado = cuerpo === null ? operador : barrow ? `${barrow} ${conector} ${cuerpo}` : api.integralValorLatex(source, cuerpo, conector);
    assert.equal(r.vista.operador, operador); assert.equal(r.vista.resultado, resultado);
    assert(api.validarResultadoCASHost(r, trabajo(source)));
    if (garantia === 'racional-verificada') assert.match(r.diagnostico.verificador, /^verificarIntegralDefinida/);
  }
});

test('presupuesto, cancelación e integrando inválido nunca se convierten en compatibilidad exitosa', () => {
  const t = trabajo('\\int_0^1 x^2 dx');
  // Even after a previous successful cache fill, every admission checks resources.
  terminado(api.calcularCASHost(t));
  assert.equal(api.calcularCASHost(t, 2000, { presupuesto: { operaciones: 0 } }).estado, 'presupuesto');
  assert.equal(api.calcularCASHost(t, 2000, { cancelado: () => true }).estado, 'cancelado');
  assert.equal(api.calcularCASHost(trabajo('\\int_0^1 0/0 dx')).estado, 'entrada-invalida');
  for (const plazo of [0, -1, NaN, Infinity, 60001]) assert.equal(api.calcularCASHost(t, plazo).estado, 'entrada-invalida');
});

test('hilo real calcula área y Barrow, conserva singularidades y libera sus recursos', async () => {
  const puertos = [], plan = new api.PlanificadorCASHost(() => { const p = crearPuerto(codigo); puertos.push(p); return p; }, { milisegundos: plazoSeguridad(2000) });
  try {
    const s = plan.crearSesion();
    const simple = terminado(await s.ejecutar(trabajo())); assert.equal(simple.vista.area.valor, 1 / 3);
    assert.match(simple.vista.resultado, /frac/);
    const polo = terminado(await s.ejecutar(trabajo('\\int_0^1 1/x dx'))); assert.equal(polo.vista.area.tipo, 'etiqueta');
    assert.equal(polo.vista.cuerpo, null);
    const quintica = terminado(await s.ejecutar(trabajo('\\int_0^1 1/(x^5+x+1) dx')));
    assert.equal(quintica.vista.garantia, 'racional-verificada'); assert.match(quintica.vista.resultado, /sum/);
    assert.equal(quintica.diagnostico.verificador, 'verificarIntegralDefinidaRaices/presentarIntegralDefinidaRaices');
    const trig = terminado(await s.ejecutar(trabajo('\\int_0^1 sin(x) dx'))); assert.equal(trig.vista.garantia, 'compatibilidad');
    assert(Math.abs(trig.vista.area.valor - (1 - Math.cos(1))) < 1e-10);
    assert.equal(puertos.length, 1); s.cerrar(); assert.equal(plan.estado().workers, 0);
  } finally { plan.cerrar(); await Promise.all(puertos.map(p => p.salida)); }
});

test('el ejemplo csc menos cot devuelve el diagnóstico del plano dentro del plazo normal', async () => {
  const puertos = [], plan = new api.PlanificadorCASHost(() => { const p = crearPuerto(codigo); puertos.push(p); return p; });
  try {
    const s = plan.crearSesion(), source = String.raw`\int_{0}^{\pi/2}\frac{1}{\csc{2x}-\cot{2x}}`;
    const r = terminado(await s.ejecutar(trabajo(source)));
    assert.equal(r.vista.area.tipo, 'etiqueta'); assert.equal(r.vista.area.etiqueta, 'Integral divergente');
    assert.equal(r.vista.cuerpo, null); assert.equal(r.vista.resultado, r.vista.operador);
    assert.equal(api.validarResultadoCASHost(r, trabajo(source)), true);
    assert.equal(puertos[0].terminaciones, 0);
  } finally { plan.cerrar(); await Promise.all(puertos.map(p => p.salida)); }
});

test('el plazo mata álgebra bloqueada en un hilo real y permite otro cálculo', async () => {
  const puertos = []; let primero = true;
  const plan = new api.PlanificadorCASHost(() => {
    const p = crearPuerto(primero ? 'globalThis.onmessage=()=>{while(true){}};' : codigo); primero = false; puertos.push(p); return p;
  }, { milisegundos: 2000 });
  try {
    const s = plan.crearSesion(), r = await s.ejecutar(trabajo()); assert.equal(r.estado, 'presupuesto');
    assert.equal(puertos[0].terminaciones, 1); terminado(await s.ejecutar(trabajo()));
  } finally { plan.cerrar(); await Promise.all(puertos.map(p => p.salida)); }
});

function sesionControlada() {
  const solicitudes = [], s = { cancelaciones: 0, cierres: 0,
    ejecutar(t) { return new Promise(resolve => solicitudes.push({ ...t, resolve })); },
    cancelar() { s.cancelaciones++; }, cerrar() { s.cierres++; } };
  return { s, solicitudes };
}
test('la invalidación inmediata impide repetir álgebra o recuperar el área de parámetros anteriores', async () => {
  const { s, solicitudes } = sesionControlada(), r = new api.IntegralRemota(s);
  const a = '\\int_0^1 17*x dx', b = '\\int_0^1 19*x dx';
  try {
    // Fill the synchronous cache first: a pending remote owner takes precedence.
    assert.equal(api.evaluarArea(a).valor, 8.5);
    const pa = r.calcular(a); assert.equal(api.evaluarArea(a), null);
    r.invalidar(b); assert.equal(api.evaluarArea(b), null); assert.equal(api.cuerpoAreaLatexExacto(b).cuerpo, null);
    solicitudes[0].resolve(respuesta(a)); assert.equal(await pa, null);
    assert.equal(api.obtenerIntegralRemota(a), undefined); assert.equal(api.obtenerIntegralRemota(b).resultado, null);
    const pb = r.calcular(b), vista = respuesta(b); vista.vista.area = { tipo: 'valor', valor: 9.5, impropia: false };
    solicitudes[1].resolve(vista); assert.equal(terminado(await pb).source, b);
    assert.equal(api.evaluarArea(b).valor, 9.5);
  } finally { r.cerrar(); }
  assert.deepEqual(api.estadoIntegralesRemotas(), { fuentes: 0, propietarios: 0 }); assert.equal(s.cierres, 1);
});

test('dos bloques de la misma fuente conservan ownership y comparten solo respuestas completas', async () => {
  const a = sesionControlada(), b = sesionControlada(), ra = new api.IntegralRemota(a.s), rb = new api.IntegralRemota(b.s);
  const source = '\\int_0^1 23*x dx';
  try {
    const pa = ra.calcular(source), pb = rb.calcular(source);
    a.solicitudes[0].resolve(respuesta(source)); await pa;
    assert.equal(api.obtenerIntegralRemota(source).resultado.estado, 'terminado');
    ra.cerrar(); assert.equal(api.obtenerIntegralRemota(source).resultado, null);
    assert.equal(api.evaluarArea(source), null); assert.equal(api.estadoIntegralesRemotas().propietarios, 1);
    b.solicitudes[0].resolve(respuesta(source)); await pb;
  } finally { ra.cerrar(); rb.cerrar(); }
  assert.deepEqual(api.estadoIntegralesRemotas(), { fuentes: 0, propietarios: 0 });
});

test('cerrar durante el cálculo impide publicar y no retiene fuentes históricas', async () => {
  const { s, solicitudes } = sesionControlada(), r = new api.IntegralRemota(s);
  for (let i = 0; i < 200; i++) r.invalidar(`\\int_0^1 ${i}*x dx`);
  assert.deepEqual(api.estadoIntegralesRemotas(), { fuentes: 1, propietarios: 1 });
  const source = '\\int_0^1 200*x dx', p = r.calcular(source); r.cerrar(); r.cerrar();
  solicitudes[0].resolve(respuesta(source)); assert.equal(await p, null);
  assert.equal(await r.calcular(source), null); r.invalidar(source);
  assert.deepEqual(api.estadoIntegralesRemotas(), { fuentes: 0, propietarios: 0 }); assert.equal(s.cierres, 1);
});

test('un fallo remoto conserva la ausencia de área y evita una repetición síncrona', async () => {
  const { s, solicitudes } = sesionControlada(), r = new api.IntegralRemota(s), source = '\\int_0^1 29*x dx';
  try {
    const p = r.calcular(source); solicitudes[0].resolve({ estado: 'presupuesto', motivo: 'fixture' });
    assert.equal((await p).estado, 'presupuesto'); assert.equal(api.evaluarArea(source), null);
    assert.equal(api.cuerpoAreaLatexExacto(source).cuerpo, null);
  } finally { r.cerrar(); }
});

// The existing host gate also checks where its results are presented.
require('./integral-panel.test.cjs');
require('./integral-cache.test.cjs');

test('ⓘ de _system y de implícitas: el worker real resuelve y la frontera valida la forma transportada', async () => {
  const plan = new api.PlanificadorCASHost(() => crearPuerto(codigo));
  const s = plan.crearSesion();
  try {
    const ts = { tipo: 'sistema-panel', source: 'y=x\ny=-x' };
    const r = terminado(await s.ejecutar(ts));
    assert.equal(r.tipo, 'sistema-panel'); assert.equal(r.vista.tipo, 'puntos');
    assert.deepEqual(r.vista.puntos.map(p => [p.x, p.y]), [[0, 0]]);
    assert(api.validarResultadoCASHost(r, ts)); assert(!api.validarResultadoCASHost(r, { ...ts, source: 'y=x' }));
    // Un punto algebraico cruza YA ESCRITO: el generador del CAS no viaja entre hilos.
    const tc = { tipo: 'sistema-panel', source: 'x^3=2\ny=x\ny^3=2' };
    const c = terminado(await s.ejecutar(tc));
    assert.equal(c.vista.puntos.length, 1); const p = c.vista.puntos[0];
    assert.equal(p.algebraico, undefined);
    assert(p.presentacionAlgebraica || p.exactoX, 'coordenada exacta presente');
    assert(api.validarResultadoCASHost(c, tc));
    const tn = { tipo: 'notables-panel', source: 'x^2+y^2=1' };
    const n = terminado(await s.ejecutar(tn));
    assert.deepEqual(n.vista.raices.puntos.map(p => p.x).sort((a, b) => a - b), [-1, 1]);
    assert(api.validarResultadoCASHost(n, tn)); assert(!api.validarResultadoCASHost(n, ts));
    const sinCurva = { tipo: 'notables-panel', source: 'x^2' };
    const nulo = terminado(await s.ejecutar(sinCurva));
    assert.equal(nulo.vista, null); assert(api.validarResultadoCASHost(nulo, sinCurva));
    // Antes congelaba el hilo principal durante ~1 min; ahora la guarda de `simplify` lo acota.
    const prod = Array.from({ length: 12 }, (_, i) => `(x-${i + 1})`).join('*');
    const tp = { tipo: 'notables-panel', source: `y^2=${prod}` };
    assert(api.validarResultadoCASHost(terminado(await s.ejecutar(tp)), tp));
  } finally { s.cerrar(); plan.cerrar(); }
  assert.equal(plan.estado().workers, 0);
});

test('frontera de los ⓘ de sistemas rechaza formas malformadas', () => {
  const t = { tipo: 'sistema-panel', source: 'y=x\ny=-x' };
  const punto = { x: 0, y: 0, exactoX: { a: { n: 0n, d: 1n }, b: { n: 0n, d: 1n }, d: 1n }, exactoY: null };
  const bloque = (cambios = {}) => ({ tipo: 'puntos', puntos: [punto], aproximado: false, parcial: false, exploradas: [], ...cambios });
  const r = vista => ({ estado: 'terminado', ...t, vista, diagnostico: { proveedor: 'f', verificador: 'f' } });
  assert.equal(api.validarResultadoCASHost(r(bloque()), t), true);
  assert.equal(api.validarResultadoCASHost(r(bloque({ puntos: [{ ...punto, presentacionAlgebraica: { latex: ['a', 'b'], texto: ['a', 'b'] } }] })), t), true);
  for (const v of [null, bloque({ tipo: 'otro' }), bloque({ aproximado: 'no' }), bloque({ exploradas: ['z'] }),
    bloque({ puntos: [{ ...punto, x: '0' }] }), bloque({ puntos: [{ ...punto, algebraico: {} }] }),
    bloque({ puntos: [{ ...punto, exactoX: { a: { n: 0n, d: 0n }, b: { n: 0n, d: 1n }, d: 1n } }] }),
    bloque({ puntos: [{ ...punto, presentacionAlgebraica: { latex: ['a'], texto: ['a', 'b'] } }] }),
    bloque({ interrupciones: ['otra'] }), bloque({ puntos: Array(4097).fill(punto) })])
    assert.equal(api.validarResultadoCASHost(r(v), t), false);
  const tn = { tipo: 'notables-panel', source: 'x^2+y^2=1' };
  const rn = vista => ({ estado: 'terminado', ...tn, vista, diagnostico: { proveedor: 'f', verificador: 'f' } });
  const notables = singulares => ({ raices: bloque(), interseccionesY: bloque(), vertices: null, singulares });
  const cruce = { completo: true, aproximado: false, puntos: [{ solucion: punto, clase: 'cruce' }] };
  for (const v of [notables(null), notables(cruce)]) assert.equal(api.validarResultadoCASHost(rn(v), tn), true);
  assert.equal(api.validarResultadoCASHost(rn(null), tn), true);
  for (const v of [notables(undefined), notables({ ...cruce, completo: 1 }), notables({ ...cruce, puntos: [{ solucion: punto, clase: 'otra' }] }), {}, { raices: bloque(), interseccionesY: null, vertices: null }, { raices: bloque({ parcial: 1 }), interseccionesY: bloque(), vertices: null }])
    assert.equal(api.validarResultadoCASHost(rn(v), tn), false);
  assert.equal(api.validarResultadoCASHost({ ...rn(null), source: 'otra' }, tn), false);
});
