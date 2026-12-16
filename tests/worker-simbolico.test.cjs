const { test, before } = require('node:test');
const { plazoSeguridad, PLAZO_WORKER_MS } = require('./plazoSeguridad.cjs');
const assert = require('node:assert/strict');
const { preparar, crearPuerto } = require('./referencia/worker-soporte.cjs');
let api, codigo;
const contexto = { uso: 'presentar', variable: 'x', supuestos: [] };
before(async () => { ({ api, codigo } = await preparar()); });
const buscar = e => ({ tipo: 'buscar', expresion: e, contexto });

// Por defecto, el plazo de PRODUCCIÓN del servicio (de seguridad); las pruebas del propio plazo
// pasan el suyo, corto, de forma explícita.
function servicio(cod = codigo, plazo = PLAZO_WORKER_MS) {
  const puertos = [];
  const s = new api.ServicioSimbolicoWorker(() => {
    const p = crearPuerto(cod); puertos.push(p); return p;
  }, { milisegundos: plazo });
  return { s, puertos };
}
const terminado = r => { assert.equal(r.estado, 'terminado', r.motivo); return r; };

test('worker conserva dominios reales de acoth/asech/acsch, precisión y rechazo complejo explícito',async()=>{
 const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
 try{
  for(const fuente of ['acoth(2)','asech(1/2)','acsch(-2)']){
   const peticion={dominio:'real',expresion:leer(fuente),bitsAbsolutos:64},t={tipo:'evaluacion-real',peticion},r=terminado(await s.ejecutar(t));
   assert.equal(r.valor.estado,'calculado');assert(api.verificarEvaluacionReal(peticion,r.valor.valor));
   assert.equal(terminado(await s.ejecutar(t)).cache,true);
   const p={dominio:'complejo',rama:'principal',norma:'maximo',expresion:leer(fuente),bitsAbsolutos:64},c=terminado(await s.ejecutar({tipo:'evaluacion-compleja',peticion:p}));
   assert.equal(c.valor.estado,'no-soportado');assert.equal(c.cache,false);
  }
  for(const fuente of ['acoth(1)','asech(0)','acsch(0)','0*acsch(0)']){
   const r=terminado(await s.ejecutar({tipo:'evaluacion-real',peticion:{dominio:'real',expresion:leer(fuente),bitsAbsolutos:64}}));assert.equal(r.valor.estado,'no-soportado');assert.equal(r.cache,false);
  }
 }finally{s.cerrar();}
});

test('worker verifica rangos complejos y sumas numéricas sin confundir dominios o precisión',async()=>{
 const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion,q=n=>({n:BigInt(n),d:1n});
 const p={dominio:'complejo',rama:'principal',norma:'maximo',expresion:leer('ln(z)'),variable:'z',bitsTrabajo:48,
  intervalo:{real:{inferior:q(1),superior:q(2)},imaginaria:{inferior:q(1),superior:q(2)}}};
 try{
  const t={tipo:'rango-complejo',peticion:p},v=terminado(await s.ejecutar(t));assert.equal(v.valor.estado,'calculado');assert(api.verificarEvaluacionIntervaloComplejo(p,v.valor.valor));
  assert.equal(terminado(await s.ejecutar(t)).cache,true);
  const cambio=terminado(await s.ejecutar({...t,peticion:{...p,bitsTrabajo:64}}));assert.equal(cambio.cache,false);assert.equal(cambio.valor.estado,'calculado');
  assert.equal(terminado(await s.ejecutar({...t,peticion:{...p,dominio:'real'}})).valor.estado,'entrada-invalida');
  const peticion={dominio:'real',complejo:{dominio:'complejo',rama:'principal',norma:'maximo'},bitsAbsolutos:32,
   integral:{expresion:leer('1/(x^3+2)'),variable:'x',inferior:{tipo:'finito',valor:q(0)},superior:{tipo:'finito',valor:q(1)}}};
  const u={tipo:'evaluacion-integral-raices',peticion},r=terminado(await s.ejecutar(u));assert.equal(r.valor.estado,'calculado');
  assert(api.verificarEvaluacionIntegralRaices(peticion,r.valor.valor));assert.equal(r.diagnostico.verificador,'verificarEvaluacionIntegralRaices');
  r.valor.valor.inferior.n=99n;const c=terminado(await s.ejecutar(u));assert.equal(c.cache,true);assert(api.verificarEvaluacionIntegralRaices(peticion,c.valor.valor));
  const n=terminado(await s.ejecutar({...u,peticion:{...peticion,bitsAbsolutos:48}}));assert.equal(n.cache,false);assert.equal(n.valor.estado,'calculado');
  assert.equal(terminado(await s.ejecutar({...u,peticion:{...peticion,complejo:undefined}})).valor.estado,'entrada-invalida');
 }finally{s.cerrar();}
});

test('worker certifica todas las raíces complejas, conserva multiplicidades y aísla contratos de dominio',async()=>{
  const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
  const peticion={dominio:'complejo',rama:'principal',norma:'maximo',expresion:leer('(x^2+1)^2*(x-1)^3'),variable:'x',bitsAbsolutos:32};
  try {
    const t={tipo:'raices-complejas',peticion},r=terminado(await s.ejecutar(t));assert.equal(r.valor.estado,'calculado');
    const v=r.valor.valor;assert.equal(v.raices.length,3);assert.equal(v.raices.reduce((a,b)=>a+b.multiplicidad,0),7);
    assert(api.verificarRaicesComplejas(peticion,v));assert.equal(r.diagnostico.verificador,'verificarRaicesComplejas');
    v.raices[0].centro.real.n=99n;const c=terminado(await s.ejecutar(t));assert.equal(c.cache,true);assert(api.verificarRaicesComplejas(peticion,c.valor.valor));
    const u=terminado(await s.ejecutar({...t,peticion:{...peticion,bitsAbsolutos:48}}));assert.equal(u.cache,false);assert.equal(u.valor.estado,'calculado');
    const real=terminado(await s.ejecutar({...t,peticion:{...peticion,dominio:'real'}}));assert.equal(real.cache,false);assert.equal(real.valor.estado,'entrada-invalida');
  }finally{s.cerrar();}
});

test('worker cuadrático conserva raíces diminutas, separación y caché por precisión',async()=>{
 const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
 try{
  for(const fuente of ['x^2+3*2^-400','(x-1)^2+3*2^-400','x^2-2^400*x+1']){
   const peticion={dominio:'complejo',rama:'principal',norma:'maximo',expresion:leer(fuente),variable:'x',bitsAbsolutos:64};
   const t={tipo:'raices-complejas',peticion},r=terminado(await s.ejecutar(t));assert.equal(r.valor.estado,'calculado');
   assert.equal(r.valor.valor.raices.length,2);assert(api.verificarRaicesComplejas(peticion,r.valor.valor));
   assert.equal(terminado(await s.ejecutar(t)).cache,true);
   const u=terminado(await s.ejecutar({...t,peticion:{...peticion,bitsAbsolutos:32}}));assert.equal(u.cache,false);assert.equal(u.valor.estado,'calculado');
   r.valor.valor.raices.pop();assert.equal(terminado(await s.ejecutar(t)).valor.valor.raices.length,2,'copia de caché independiente');
  }
  const peticion={dominio:'complejo',rama:'principal',norma:'maximo',expresion:leer('x^2+3*2^-1200'),variable:'x',bitsAbsolutos:64};
  const t={tipo:'raices-complejas',peticion};for(let j=0;j<2;j++){const r=terminado(await s.ejecutar(t));assert.equal(r.valor.estado,'presupuesto');assert.equal(r.cache,false);}
 }finally{s.cerrar();}
});

test('worker transporta rangos y raíces con pruebas, aísla intervalo/precisión y no cachea búsquedas parciales',async()=>{
  const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion,q=n=>({n:BigInt(n),d:1n});
  const peticion={dominio:'real',expresion:leer('exp(x)-2'),variable:'x',intervalo:{inferior:q(0),superior:q(1)},bitsAbsolutos:32};
  const t={tipo:'raices-reales',peticion};
  try {
    const r=terminado(await s.ejecutar(t));assert.equal(r.valor.estado,'calculado');assert.equal(r.valor.valor.completitud,'completa-en-intervalo');
    assert(api.verificarRaicesReales(peticion,r.valor.valor));assert.equal(r.diagnostico.verificador,'verificarRaicesReales');
    assert.equal(terminado(await s.ejecutar(t)).cache,true);
    for(const p of [{...peticion,bitsAbsolutos:48},{...peticion,intervalo:{inferior:q(1),superior:q(2)}}])assert.equal(terminado(await s.ejecutar({...t,peticion:p})).cache,false);
    const parcial={...t,peticion:{...peticion,expresion:leer('sin(x)^2+sin(x)^4'),intervalo:{inferior:q(-1),superior:q(1)},profundidad:0,regiones:1}};
    for(let k=0;k<2;k++){const u=terminado(await s.ejecutar(parcial));assert.equal(u.valor.estado,'calculado');assert.equal(u.valor.valor.completitud,'parcial');assert.equal(u.cache,false);assert.equal(u.diagnostico.verificador,'verificarRaicesReales');}
    const rango={tipo:'rango-real',peticion:{dominio:'real',expresion:leer('x^2'),variable:'x',intervalo:{inferior:q(-2),superior:q(3)},bitsTrabajo:32}};
    const u=terminado(await s.ejecutar(rango));assert.equal(u.valor.estado,'calculado');assert.equal(u.valor.valor.superior.n,9n);assert(api.verificarEvaluacionIntervaloReal(rango.peticion,u.valor.valor));
    u.valor.valor.superior.n=8n;assert.equal(terminado(await s.ejecutar(rango)).valor.valor.superior.n,9n);
  }finally{s.cerrar();}
});

test('worker certifica familias periódicas múltiples y conserva índices exactos al cachear',async()=>{
  const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion,q=n=>({n:BigInt(n),d:1n});
  const peticion={dominio:'real',expresion:leer('sin(x)^2'),variable:'x',intervalo:{inferior:q(-10),superior:q(10)},bitsAbsolutos:64};
  try {
    const t={tipo:'raices-reales',peticion},r=terminado(await s.ejecutar(t));assert.equal(r.valor.estado,'calculado');
    const v=r.valor.valor;assert.equal(v.metodo,'periodica-elemental');assert.equal(v.multiplicidad,2);assert.equal(v.raices.length,7);
    assert(api.verificarRaicesReales(peticion,v));assert.equal(typeof v.primero,'bigint');
    v.indices[0]=99n;const c=terminado(await s.ejecutar(t));assert.equal(c.cache,true);assert.equal(c.valor.valor.indices[0],-3n);
    const u=terminado(await s.ejecutar({...t,peticion:{...peticion,expresion:leer('cos(x)^3')}}));
    assert.equal(u.cache,false);assert.equal(u.valor.valor.multiplicidad,3);assert.equal(u.valor.valor.raices.length,6);
  }finally{s.cerrar();}
});

test('worker verifica derivadas generales, matrices e implícitas y aísla órdenes y variables',async()=>{
  const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
  const expresion=leer('sin(x*y)+z^2');
  const trabajos=[
    {tipo:'derivada-general',expresion,variable:'x',orden:2},
    {tipo:'gradiente-general',expresion,variables:['x','y','z']},
    {tipo:'jacobiano-general',expresiones:[expresion,leer('x+y+z')],variables:['x','y','z']},
    {tipo:'hessiano-general',expresion,variables:['x','y','z']},
    {tipo:'derivada-implicita',expresion:leer('x^2+y^2-1'),independiente:'x',dependiente:'y',orden:2},
  ];
  try {
    for(const t of trabajos){const r=terminado(await s.ejecutar(t));assert.equal(r.tipo,t.tipo);assert.equal(r.valor.estado,'calculado');
      assert(r.diagnostico.verificador.startsWith('verificar'));assert.equal(r.cache,false);
      assert.equal(terminado(await s.ejecutar(t)).cache,true);
      if(t.tipo==='derivada-general')assert(api.verificarDerivadaGeneral(t.expresion,t.variable,t.orden,r.valor.valor));
      if(t.tipo==='gradiente-general')assert(api.verificarGradienteGeneral(t.expresion,t.variables,r.valor.valor));
      if(t.tipo==='jacobiano-general')assert(api.verificarJacobianoGeneral(t.expresiones,t.variables,r.valor.valor));
      if(t.tipo==='hessiano-general')assert(api.verificarHessianoGeneral(t.expresion,t.variables,r.valor.valor));
      if(t.tipo==='derivada-implicita')assert(api.verificarDerivadaImplicitaGeneral(t.expresion,t.independiente,t.dependiente,t.orden,r.valor.valor));
    }
    for(const variante of [{variable:'y',orden:2},{variable:'x',orden:1}]){const r=terminado(await s.ejecutar({...trabajos[0],...variante}));assert.equal(r.cache,false);}
    const alterada=terminado(await s.ejecutar(trabajos[1]));alterada.valor.valor.expresiones[0][0]=api.entero(999);
    assert(!api.iguales(terminado(await s.ejecutar(trabajos[1])).valor.valor.expresiones[0][0],api.entero(999)));
  }finally{s.cerrar();}
});

test('worker real transporta bigint exacto y devuelve una trayectoria verificada', async () => {
  const { s } = servicio();
  try {
    const e = api.suma([api.entero(9007199254740993n), api.entero(2)]);
    const r = terminado(await s.ejecutar(buscar(e)));
    assert(api.iguales(r.valor.expresion, api.entero(9007199254740995n)));
    assert(api.verificarTrayectoria(e, r.valor, contexto));
    assert(r.bytesDatos > 0 && r.milisegundos >= 0);
  } finally { s.cerrar(); }
});

test('worker reutilizado conserva caché y aísla contexto de parámetros', async () => {
  const { s, puertos } = servicio();
  try {
    const e = api.cociente(api.simbolo('x'), api.simbolo('x'));
    const positivo = { ...contexto, supuestos: [{ simbolo: 'x', propiedad: 'positivo' }] };
    const trabajo = { ...buscar(e), contexto: positivo };
    assert.equal(terminado(await s.ejecutar(trabajo)).cache, false);
    assert.equal(terminado(await s.ejecutar(trabajo)).cache, true);
    const r = terminado(await s.ejecutar(buscar(e)));
    assert.equal(r.cache, false);
    assert(!api.iguales(r.valor.expresion, api.entero(1)));
    assert(api.verificarTrayectoria(e, r.valor, contexto));
    assert.equal(puertos.length, 1);
  } finally { s.cerrar(); }
});

test('worker elemental comprueba sustituciones anidadas y aísla signos y singularidades', async () => {
  const {s}=servicio();
  const leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
  try {
    for(const [texto,salida] of [['cosh(x)^2-sinh(x)^2','1'],['-sin(-x)','sin(x)'],['acos(0)','pi/2']]) {
      const e=leer(texto),r=terminado(await s.ejecutar(buscar(e)));
      assert(api.verificarTrayectoria(e,r.valor,contexto),texto);
      assert(api.iguales(r.valor.expresion,api.buscarTransformacion(leer(salida),contexto,{reloj:()=>0}).expresion),texto);
      assert.equal(terminado(await s.ejecutar(buscar(e))).cache,true);
    }
    const e=leer('exp(ln(x))'),positivo={...contexto,supuestos:[{simbolo:'x',propiedad:'positivo'}]};
    const a=terminado(await s.ejecutar({...buscar(e),contexto:positivo}));
    assert(api.iguales(a.valor.expresion,api.simbolo('x')));assert(api.verificarTrayectoria(e,a.valor,positivo));
    const b=terminado(await s.ejecutar(buscar(e)));assert.equal(b.cache,false);
    assert(!api.iguales(b.valor.expresion,api.simbolo('x')));assert(api.verificarTrayectoria(e,b.valor,contexto));
    const polo=leer('cosh(1/x)^2-sinh(1/x)^2'),r=terminado(await s.ejecutar(buscar(polo)));
    assert(!api.iguales(r.valor.expresion,api.entero(1)));assert(api.verificarTrayectoria(polo,r.valor,contexto));
  } finally {s.cerrar();}
});

test('worker transporta intervalos con pi y conserva extremos abiertos en la caché', async()=>{
  const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
  const cmp=(operador,t)=>({tipo:'comparacion',izquierda:leer('x'),operador,derecha:leer(t)});
  const rama=(abierto)=>({...contexto,condiciones:{tipo:'y',condiciones:[cmp(abierto?'>':'>=','-pi/2'),cmp(abierto?'<':'<=','pi/2')]}});
  try {
    const seno=leer('asin(sin(x))'),c=rama(false),a=terminado(await s.ejecutar({...buscar(seno),contexto:c}));
    assert(api.iguales(a.valor.expresion,leer('x')));assert(api.verificarTrayectoria(seno,a.valor,c));
    assert.equal(terminado(await s.ejecutar({...buscar(seno),contexto:c})).cache,true);
    const b=terminado(await s.ejecutar(buscar(seno)));assert.equal(b.cache,false);assert(!api.iguales(b.valor.expresion,leer('x')));
    const tangente=leer('atan(tan(x))'),abierto=rama(true);
    const t=terminado(await s.ejecutar({...buscar(tangente),contexto:abierto}));assert(api.iguales(t.valor.expresion,leer('x')));
    assert(api.verificarTrayectoria(tangente,t.valor,abierto));
    const cerrado=terminado(await s.ejecutar({...buscar(tangente),contexto:c}));assert.equal(cerrado.cache,false);
    assert(!api.iguales(cerrado.valor.expresion,leer('x')));assert(api.verificarTrayectoria(tangente,cerrado.valor,c));
  }finally{s.cerrar();}
});

test('proveedor exacto y cálculo integral pasan por el worker y se comprueban', async () => {
  const { s } = servicio();
  try {
    const p = { operacion: 'radical', radicando: { n: -8n, d: 1n }, indice: 3 };
    const a = terminado(await s.ejecutar({ tipo: 'exacto', peticion: p }));
    assert.equal(a.valor.estado, 'calculado');
    assert.equal(api.verificarProveedorExacto(p, a.valor.valor).estado, 'demostrada');
    const c = { ...contexto, uso: 'integrar' };
    const peticion = { tipo: 'integral-propia', variable: 'x', integrando: api.potencia(api.simbolo('x'), api.entero(2)),
      inferior: api.entero(1), superior: api.entero(2) };
    const b = terminado(await s.ejecutar({ tipo: 'integral', peticion, contexto: c }));
    assert.equal(b.valor.estado, 'demostrada');
    assert(api.verificarCalculo(peticion, b.valor, c));
  } finally { s.cerrar(); }
});

test('cambio inmediato de parámetros termina el worker viejo y solo entrega el último', async () => {
  const { s, puertos } = servicio();
  try {
    const vieja = s.ejecutar(buscar(api.entero(1)));
    const nueva = s.ejecutar(buscar(api.entero(2)));
    assert.equal((await vieja).estado, 'obsoleto');
    const r = terminado(await nueva);
    assert(api.iguales(r.valor.expresion, api.entero(2)));
    assert.equal(puertos[0].terminaciones, 1); assert.equal(puertos.length, 2);
    await puertos[0].salida;
  } finally { s.cerrar(); }
});

test('el worker real transporta y comprueba las operaciones de expansión', async () => {
  const { s } = servicio();
  const q = n => ({ n: BigInt(n), d: 1n });
  const leer = texto => api.leerEntradaSimbolica(texto, 'matematico').expresion;
  const trabajos = [
    ...['simplificar','cancelar','factorizar'].map(operacion=>[
      {tipo:'operacion-expresion',peticion:{operacion,expresion:leer('(x^2-1)/(x-1)'),variable:'x'}},
      (t,v)=>api.verificarOperacionExpresion(t.peticion,v.valor)]),
    ...['expandir','agrupar'].map(operacion=>[
      {tipo:'operacion-expresion',peticion:{operacion,expresion:leer('(x+y)^3'),variables:['x','y'],...(operacion==='agrupar'?{variable:'x'}:{})}},
      (t,v)=>api.verificarOperacionExpresion(t.peticion,v.valor)]),
    [{ tipo:'operacion-expresion',peticion:{operacion:'parciales',expresion:leer('1/(x^5+1)'),variable:'x'} },
      (t,v)=>api.verificarOperacionExpresion(t.peticion,v.valor)],
    [{ tipo: 'lineal-general', matriz: [[q(1), q(1)], [q(2), q(2)]], independientes: [q(1), q(2)] },
      (t, v) => api.verificarLinealExacto(t.matriz, t.independientes, v)],
    [{ tipo: 'factor-racional', polinomio: [-1, 0, 0, 0, 1].map(q) },
      (t, v) => api.verificarFactorizacionRacional(t.polinomio, v.valor)],
    [{ tipo: 'integral-racional', expresion: leer('1/(x^2+x+1)'), variable: 'x' },
      (t, v) => api.verificarPrimitivaRacional(t.expresion, v.valor)],
    [{ tipo: 'integral-racional', expresion: leer('-(3*x^2+1)/(x^3+x+1)^2'), variable: 'x' },
      (t,v)=>v.valor.metodo==='hermite-racional'&&api.verificarPrimitivaRacional(t.expresion,v.valor)],
    [{ tipo: 'integral-racional', expresion: leer('(3*x^2+1)/(x^3+x+1)+1/(x^2+1)'), variable: 'x' },
      (t,v)=>v.valor.metodo==='hermite-logaritmica-racional'&&api.verificarPrimitivaRacional(t.expresion,v.valor)],
    [{ tipo: 'hermite-racional', expresion: leer('1/(x^3+x+1)^2'), variable: 'x' },
      (t,v)=>api.verificarReduccionHermiteRacional(t.expresion,t.variable,v.valor)],
    [{ tipo: 'integral-racional-raices', expresion: leer('1/(x^5+1)'), variable: 'x' },
      (t,v)=>api.verificarPrimitivaRacionalRaices(t.expresion,t.variable,v.valor)],
    [{ tipo: 'integral-racional-raices', expresion: leer('1/(x^3+x+1)^2+0/(x-2)'), variable: 'x' },
      (t,v)=>v.valor.hermite.exclusiones.length===2&&api.verificarPrimitivaRacionalRaices(t.expresion,t.variable,v.valor)],
    [{ tipo: 'convergencia-racional', peticion: { expresion: leer('(x^2-2)/((x^2-2)*(x^2+1))'), variable: 'x', inferior: {tipo:'infinito',signo:-1}, superior:{tipo:'infinito',signo:1} } },
      (t,v)=>v.valor.tipo==='impropia-convergente'&&v.valor.removibles.length===2&&api.verificarConvergenciaRacional(t.peticion,v.valor)],
    [{ tipo: 'integral-definida-racional', peticion: { expresion: leer('1/(x^2+1)'), variable: 'x', inferior: {tipo:'infinito',signo:-1}, superior:{tipo:'infinito',signo:1} } },
      (t,v)=>v.valor.tipo==='valor'&&api.verificarIntegralDefinidaRacional(t.peticion,v.valor)],
    [{ tipo: 'integral-definida-raices', peticion: { expresion: leer('1/(x^5+1)'), variable: 'x', inferior: {tipo:'finito',valor:q(0)}, superior:{tipo:'infinito',signo:1} } },
      (t,v)=>v.valor.tipo==='valor'&&api.verificarIntegralDefinidaRaices(t.peticion,v.valor)],
    [{ tipo: 'integral-definida-raices', peticion: { expresion: leer('1/(x^4+1)'), variable: 'x', inferior: {tipo:'infinito',signo:-1}, superior:{tipo:'infinito',signo:1} } },
      (t,v)=>v.valor.tipo==='valor'&&v.valor.valor.logaritmos.fase.n===-1n&&api.verificarIntegralDefinidaRaices(t.peticion,v.valor)],
    [{ tipo: 'ecuacion-radical', peticion: { expresion: leer('sqrt(x+1)-(x-1)'), variable: 'x' } },
      (t,v)=>v.valor.tipo==='finitas'&&v.valor.admitidas.filter(Boolean).length===1&&api.verificarEcuacionRadical(t.peticion,v.valor)],
    [{ tipo: 'sistema-radical-afin', peticion: { ecuaciones: ['sqrt(x+1)-(x-1)','y-x','z-2*x'].map(leer), variables: ['x','y','z'], indiceRadical: 0 } },
      (t,v)=>v.valor.tipo==='reducido'&&v.valor.radical.tipo==='finitas'&&api.verificarSistemaRadicalAfin(t.peticion,v.valor)],
    [{ tipo: 'limite-racional', peticion: { expresion: leer('(x^2-1)/(x-1)'), variable: 'x', punto: { tipo: 'finito', valor: q(1) }, direccion: 'ambas' } },
      (t, v) => api.verificarLimiteRacional(t.peticion, v.valor)],
    [{ tipo: 'serie-racional', peticion: { expresion: leer('1/(x*(1-x))'), variable: 'x', centro: q(0), orden: 5 } },
      (t, v) => api.verificarSerieRacional(t.peticion, v.valor)],
    [{ tipo: 'matriz-exacta', matriz: [[q(1), q(2)], [q(3), q(4)]] },
      (t, v) => api.verificarMatrizExacta(t.matriz, v.valor)],
    [{ tipo: 'groebner', polinomios: api.extraerPolinomiosMultivariantes([leer('x-y'), leer('y^2-2')], ['x','y']).valor, variables: ['x','y'] },
      (t, v) => api.verificarGroebner(t.polinomios, t.variables, v.valor)],
    ...['grlex','grevlex'].map(orden=>[
      {tipo:'groebner',polinomios:api.extraerPolinomiosMultivariantes([leer('x*z-y^2'),leer('x^2-z')],['x','y','z']).valor,variables:['x','y','z'],orden},
      (t,v)=>v.valor.orden===t.orden&&api.verificarGroebner(t.polinomios,t.variables,v.valor,{orden:t.orden})]),
    ...['lex','grlex'].map(orden=>{
      const variables=['x','y'],polinomios=api.extraerPolinomiosMultivariantes([leer('x^2-y'),leer('x*y-1')],variables).valor;
      const inicial=api.calcularGroebner(polinomios,variables,{orden:'grevlex'}).valor;
      return [{tipo:'cambiar-orden-groebner',polinomios,variables,inicial,orden},
        (t,v)=>v.valor.orden===t.orden&&api.verificarGroebner(t.polinomios,t.variables,v.valor,{orden:t.orden})];
    }),
    [{tipo:'groebner',polinomios:api.extraerPolinomiosMultivariantes([leer('x^2-y'),leer('x*y-1')],['x','y']).valor,
      variables:['x','y'],orden:'lex',ordenInicial:'grevlex'},
      (t,v)=>v.valor.orden==='lex'&&api.verificarGroebner(t.polinomios,t.variables,v.valor,{orden:'lex'})],
    [{ tipo: 'sistema-polinomico', ecuaciones: [leer('x-y'), leer('y^2-2')], variables: ['x','y'] },
      (t, v) => api.verificarSistemaPolinomicoExacto(t.ecuaciones, t.variables, v.valor)],
    [{ tipo: 'ceros-polinomicos', expresion: leer('-3*(x-1)^2*(y+2)^4'), variables: ['x','y'] },
      (t,v)=>api.verificarReduccionCerosPolinomicos(t.expresion,t.variables,v.valor)],
    [{ tipo: 'ecuacion-radical', peticion: { expresion: leer('sqrt(x^2-2)+sqrt(2-x^2)'), variable: 'x' } },
      (t,v)=>v.valor.tipo==='finitas'&&v.valor.refinamiento&&v.valor.admitidas.filter(Boolean).length===2&&api.verificarEcuacionRadical(t.peticion,v.valor)],
    [{ tipo: 'sistema-radical-afin', peticion: { ecuaciones: ['sqrt(x^2-2)+sqrt(2-x^2)','y-3*x-1','z+2*x-5'].map(leer), variables: ['x','y','z'], indiceRadical: 0 } },
      (t,v)=>v.valor.tipo==='reducido'&&v.valor.radical.refinamiento&&v.valor.radical.admitidas.filter(Boolean).length===2&&api.verificarSistemaRadicalAfin(t.peticion,v.valor)],
    [{ tipo: 'radical-ideal', polinomios: api.extraerPolinomiosMultivariantes([leer('x^2'),leer('y^3')],['x','y']).valor, variables: ['x','y'] },
      (t,v)=>v.valor.tipo==='cero-dimensional'&&api.verificarRadicalIdealCeroDimensional(t.polinomios,t.variables,v.valor)],
    [{ tipo: 'sistema-polinomico-refinado', ecuaciones: [leer('x^2'),leer('y^3')], variables: ['x','y'] },
      (t,v)=>v.valor.tipo==='refinado'&&v.valor.sistema.tipo==='finitas'&&v.valor.sistema.raices.length===1&&api.verificarSistemaPolinomicoRefinado(t.ecuaciones,t.variables,v.valor)],
    [{ tipo: 'relacion-racional', peticion: { expresion: leer('(x^2-1)/(x-1)'), variable: 'x', operador: '>=' } },
      (t, v) => api.verificarRelacionRacional(t.peticion, v.valor)],
    [{ tipo: 'cuadratica-exacta', expresion: leer('(x-1)^2+2*(y+2)^2+3'), variables: ['x','y'] },
      (t, v) => api.verificarCuadraticaExacta(t.expresion, t.variables, v.valor)],
    [{ tipo: 'suma-polinomica', peticion: { expresion: leer('x^3'), variable: 'x', inferior: 1n, superior: 1000n } },
      (t, v) => api.verificarSumaPolinomica(t.peticion, v.valor)],
    [{ tipo: 'recurrencia-racional', peticion: { coeficientes: [q(1),q(1)], iniciales: [q(0),q(1)] } },
      (t, v) => api.verificarRecurrenciaRacional(t.peticion, v.valor)],
    [{ tipo: 'termino-recurrencia', peticion: { coeficientes: [q(1),q(1)], iniciales: [q(0),q(1)] }, indice: 100n },
      (t, v) => api.verificarTerminoRecurrencia(t.peticion, t.indice, v.valor)],
    [{ tipo: 'edo-lineal', peticion: { a:q(1),b:q(2),forzamiento:[q(0),q(0),q(1)],variable:'x',inicial:{punto:q(2),valor:q(5)} } },
      (t, v) => api.verificarEDOLineal(t.peticion, v.valor)],
    [{ tipo: 'lineal-parametrica', peticion: {a:[q(-2),q(0),q(1)],b:[q(1)],parametro:'p',variable:'x'} },
      (t, v) => api.verificarLinealParametrica(t.peticion, v.valor)],
    [{tipo:'factor-finito',polinomio:[1,0,0,0,1],primo:5},
      (t,v)=>api.verificarFactorizacionFinita(t.polinomio,t.primo,v.valor)],
    [{tipo:'hensel',polinomio:[q(-1),q(0),q(0),q(0),q(1)],primo:3,exponente:6},
      (t,v)=>api.verificarHensel(t.polinomio,v.valor)],
    [{tipo:'sistema-parametrico',peticion:{parametro:'p',variables:['x','y'],matriz:[[[q(-2),q(0),q(1)],[]],[[],[q(1)]]],independientes:[[q(1)],[q(2)]]}},
      (t,v)=>api.verificarSistemaParametrico(t.peticion,v.valor)],
    [{tipo:'lineal-algebraica',raiz:{polinomio:[q(-2),q(0),q(1)],a:q(1),b:q(2)},matriz:[[[q(0),q(1)],[q(1)]],[[q(1)],[q(0),q(1)]]],independientes:[[q(2),q(1)],[q(1),q(2)]]},
      (t,v)=>api.verificarLinealAlgebraico(t.raiz,t.matriz,t.independientes,v.valor)],
    [{tipo:'espacios-propios-reales',matriz:[[q(0),q(2)],[q(1),q(0)]]},
      (t,v)=>api.verificarEspaciosPropiosReales(t.matriz,v.valor)],
    [{tipo:'serie-elemental',peticion:{expresion:leer('sin(x)/x'),variable:'x',centro:q(0),orden:6}},
      (t,v)=>api.verificarSerieElemental(t.peticion,v.valor)],
    [{tipo:'limite-elemental',peticion:{expresion:leer('sin(x)/x'),variable:'x',punto:{tipo:'finito',valor:q(0)},direccion:'ambas'}},
      (t,v)=>api.verificarLimiteElemental(t.peticion,v.valor)],
  ];
  try {
    for (const [trabajo, verificar] of trabajos) {
      const r = terminado(await s.ejecutar(trabajo));
      assert.equal(r.tipo, trabajo.tipo); assert.ok(verificar(trabajo, r.valor));
      assert.ok(r.diagnostico.verificador && !r.diagnostico.verificador.startsWith('no-'));
      assert.equal(terminado(await s.ejecutar(trabajo)).cache, true);
    }
  } finally { s.cerrar(); }
});

test('cancelación y cierre resuelven pendientes y no reabren el servicio', async () => {
  const { s, puertos } = servicio();
  const pendiente = s.ejecutar(buscar(api.entero(1)));
  s.cancelar(); assert.equal((await pendiente).estado, 'cancelado');
  await puertos[0].salida;
  terminado(await s.ejecutar(buscar(api.entero(2))));
  s.cerrar(); assert.equal(puertos[1].terminaciones, 1);
  assert.equal((await s.ejecutar(buscar(api.entero(3)))).estado, 'error');
});

test('un worker con código síncrono bloqueado se termina sin congelar el hilo principal', async () => {
  const { s, puertos } = servicio(`globalThis.onmessage = () => {
    globalThis.postMessage({version:1,id:0}); while (true) {}
  };`, 250);
  let tick = false;
  const temporizador = setTimeout(() => { tick = true; }, 10);
  try {
    const r = await s.ejecutar(buscar(api.entero(1)));
    assert.equal(r.estado, 'presupuesto'); assert(tick, 'hilo principal responde');
    assert(puertos[0].mensajes.some(m => m.id === 0), 'el cálculo bloqueante llegó a iniciarse');
    assert.equal(puertos[0].terminaciones, 1); await puertos[0].salida;
  } finally { clearTimeout(temporizador); s.cerrar(); }
});

test('respuestas de solicitudes obsoletas y con id incorrecto no publican resultados', async () => {
  const puertos = [];
  const s = new api.ServicioSimbolicoWorker(() => {
    const p = { onmessage: null, onerror: null, onmessageerror: null, postMessage: data => { p.peticion = data; },
      terminate: () => {} }; puertos.push(p); return p;
  });
  try {
    const a = s.ejecutar(buscar(api.entero(1))), manejadorViejo = puertos[0].onmessage;
    const b = s.ejecutar(buscar(api.entero(2))); assert.equal((await a).estado, 'obsoleto');
    const r = { estado: 'error', motivo: 'respuesta vieja' };
    manejadorViejo({ data: { version: 1, id: 1, resultado: r } });
    puertos[1].onmessage({ data: { version: 1, id: 999, resultado: r } });
    puertos[1].onmessage({ data: { version: 1, id: 2, resultado: { estado: 'cancelado', motivo: 'actual' } } });
    assert.equal((await b).motivo, 'actual');
  } finally { s.cerrar(); }
});

test('fallos de creación, transporte, ejecución y decodificación cierran el worker', async () => {
  for (const evento of ['crear', 'enviar', 'onerror', 'onmessageerror']) {
    let terminadoWorker = false, p;
    const s = new api.ServicioSimbolicoWorker(() => {
      if (evento === 'crear') throw new Error('creación');
      p = { onmessage: null, onerror: null, onmessageerror: null,
        postMessage: () => { if (evento === 'enviar') throw new Error('transporte'); }, terminate: () => { terminadoWorker = true; } };
      return p;
    });
    const respuesta = s.ejecutar(buscar(api.entero(1)));
    if (evento === 'onerror' || evento === 'onmessageerror') p[evento]({});
    assert.equal((await respuesta).estado, 'error');
    if (evento !== 'crear') assert(terminadoWorker);
    s.cerrar();
  }
});

test('clone de solicitud y retornos de caché no comparten objetos con el cliente', async () => {
  const { s } = servicio();
  try {
    const trabajo = buscar(api.entero(3));
    const pendiente = s.ejecutar(trabajo); trabajo.expresion = api.entero(7);
    const r = terminado(await pendiente); assert(api.iguales(r.valor.expresion, api.entero(3)));
    r.valor.expresion = api.entero(9);
    const copia = terminado(await s.ejecutar(buscar(api.entero(3))));
    assert(copia.cache); assert(api.iguales(copia.valor.expresion, api.entero(3)));
  } finally { s.cerrar(); }
});

test('rechaza ciclos, funciones y plazos inválidos antes de lanzar worker', async () => {
  let creados = 0;
  const s = new api.ServicioSimbolicoWorker(() => { creados++; throw new Error('no crear'); });
  try {
    const ciclo = buscar(api.entero(1)); ciclo.ciclo = ciclo;
    assert.equal((await s.ejecutar(ciclo)).estado, 'error');
    assert.equal((await s.ejecutar({ ...buscar(api.entero(1)), callback: () => 1 })).estado, 'error');
    assert.equal(creados, 0);
    for (const milisegundos of [0, -1, NaN, Infinity, 60001])
      assert.throws(() => new api.ServicioSimbolicoWorker(() => {}, { milisegundos }));
  } finally { s.cerrar(); }
});

test('entrada real del worker descarta versiones e ids inválidos antes de calcular', async () => {
  const p = crearPuerto(codigo);
  const respuesta = new Promise((resolve, reject) => {
    p.onmessage = ({ data }) => resolve(data);
    p.onerror = reject;
  });
  const timeout = setTimeout(() => p.onerror(new Error('worker sin respuesta válida')), 5000);
  try {
    // Si cualquiera cruza la guarda, su trabajo null hace fallar el cálculo.
    for (const [version, id] of [[2, 1], [1, NaN], [1, Infinity], [1, 1.5]])
      p.postMessage({ version, id, trabajo: null });
    p.postMessage({ version: 1, id: 7, trabajo: buscar(api.entero(9)), milisegundos: 2000 });
    const r = await respuesta;
    assert.equal(r.id, 7); assert.equal(r.version, 1);
    assert(api.iguales(terminado(r.resultado).valor.expresion, api.entero(9)));
    assert.equal(p.mensajes.length, 1, 'solo la solicitud válida publica respuesta');
  } finally { clearTimeout(timeout); p.terminate(); await p.salida; }
});

test('el adaptador conserva código custom aunque tenga una referencia de source map', async () => {
  const custom = `globalThis.onmessage = ({data}) => globalThis.postMessage({version:1,id:data.id,
    resultado:{estado:'error',motivo:'código custom'}});
    //# sourceMappingURL=custom-inexistente.map`;
  const { s } = servicio(custom);
  try {
    const r = await s.ejecutar(buscar(api.entero(1)));
    assert.equal(r.estado, 'error'); assert.equal(r.motivo, 'código custom');
  } finally { s.cerrar(); }
});

test('exp en worker conserva precisión, fuente, aislamiento de caché y fallos sin decimales', async () => {
  const {s}=servicio(),argumento={n:-7n,d:3n};
  const trabajo={tipo:'encierro-exponencial',argumento,bitsAbsolutos:128};
  try {
    const r=terminado(await s.ejecutar(trabajo));
    assert.equal(r.valor.estado,'calculado');
    assert.equal(r.diagnostico.proveedor,'encerrarExponencial');
    assert.equal(r.diagnostico.verificador,'verificarEncierroExponencial');
    assert(api.verificarEncierroExponencial(argumento,r.valor.valor));
    assert.equal(typeof r.valor.valor.inferior.n,'bigint');
    const b=terminado(await s.ejecutar(trabajo));assert.equal(b.cache,true);
    b.valor.valor.inferior.n=999n;
    const c=terminado(await s.ejecutar(trabajo));
    assert(api.verificarEncierroExponencial(argumento,c.valor.valor));
    const distinto=terminado(await s.ejecutar({...trabajo,bitsAbsolutos:256}));
    assert.equal(distinto.cache,false);assert.equal(distinto.valor.valor.bitsAbsolutos,256);
    for(const bitsAbsolutos of [0,1025]) {
      const fallo=terminado(await s.ejecutar({...trabajo,bitsAbsolutos}));
      assert.equal(fallo.valor.estado,'entrada-invalida');assert.equal(fallo.cache,false);
    }
    const fallo=await s.ejecutar({...trabajo,presupuesto:{operaciones:0}});
    assert.equal(fallo.estado==='terminado'?fallo.valor.estado:fallo.estado,'presupuesto');
  }finally{s.cerrar();}
});

test('ln en worker mantiene precisión, fuente y caché sin convertir errores de dominio en números', async () => {
  const {s}=servicio(),argumento={n:7n,d:3n},trabajo={tipo:'encierro-logaritmo',argumento,bitsAbsolutos:256};
  try {
    const r=terminado(await s.ejecutar(trabajo));assert.equal(r.valor.estado,'calculado');
    assert.equal(r.diagnostico.proveedor,'encerrarLogaritmo');assert.equal(r.diagnostico.verificador,'verificarEncierroLogaritmo');
    assert(api.verificarEncierroLogaritmo(argumento,r.valor.valor));assert.equal(typeof r.valor.valor.inferior.n,'bigint');
    const copia=terminado(await s.ejecutar(trabajo));assert.equal(copia.cache,true);copia.valor.valor.inferior.n=999n;
    assert(api.verificarEncierroLogaritmo(argumento,terminado(await s.ejecutar(trabajo)).valor.valor));
    const otro=terminado(await s.ejecutar({...trabajo,bitsAbsolutos:128}));assert.equal(otro.cache,false);
    for(const argumento of [{n:0n,d:1n},{n:-1n,d:1n}]) {
      const fallo=terminado(await s.ejecutar({...trabajo,argumento}));
      assert.equal(fallo.valor.estado,'no-soportado');assert.equal(fallo.cache,false);
    }
    const alto=terminado(await s.ejecutar({...trabajo,bitsAbsolutos:1024,presupuesto:{bits:8192,operaciones:2000000}}));
    assert.equal(alto.valor.estado,'calculado');assert(api.verificarEncierroLogaritmo(argumento,alto.valor.valor,{presupuesto:{bits:8192}}));
    const fallo=await s.ejecutar({...trabajo,presupuesto:{operaciones:0}});
    assert.equal(fallo.estado==='terminado'?fallo.valor.estado:fallo.estado,'presupuesto');
  }finally{s.cerrar();}
});

test('evaluación real compuesta en worker verifica fuente, dominio, precisión final y caché',async()=>{
  const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
  const peticion={dominio:'real',expresion:leer('exp(pi)+log(pi,2)'),bitsAbsolutos:128};
  const trabajo={tipo:'evaluacion-real',peticion};
  try {
    const r=terminado(await s.ejecutar(trabajo));assert.equal(r.valor.estado,'calculado');
    assert.equal(r.diagnostico.proveedor,'encerrarExpresionReal');assert.equal(r.diagnostico.verificador,'verificarEvaluacionReal');
    assert(api.verificarEvaluacionReal(peticion,r.valor.valor));assert.equal(typeof r.valor.valor.inferior.n,'bigint');
    const copia=terminado(await s.ejecutar(trabajo));assert.equal(copia.cache,true);copia.valor.valor.inferior.n=999n;
    assert(api.verificarEvaluacionReal(peticion,terminado(await s.ejecutar(trabajo)).valor.valor));
    for(const cambio of [{bitsAbsolutos:64},{expresion:leer('exp(pi)+log(pi,3)')}]) {
      const otro=terminado(await s.ejecutar({...trabajo,peticion:{...peticion,...cambio}}));
      assert.equal(otro.valor.estado,'calculado');assert.equal(otro.cache,false);
    }
    for(const expresion of [leer('ln(-pi)'),leer('log(2,1)'),leer('0*ln(-1)')]) {
      const fallo=terminado(await s.ejecutar({...trabajo,peticion:{...peticion,expresion}}));
      assert.equal(fallo.valor.estado,'no-soportado');assert.equal(fallo.cache,false);
    }
    // Accuracy test with an explicit budget; this is not a 250-ms timing claim.
    const opciones={presupuesto:{bits:8192,operaciones:2000000,milisegundos:plazoSeguridad(1500)}};
    const alto=terminado(await s.ejecutar({...trabajo,peticion:{...peticion,bitsAbsolutos:1024},...opciones}));
    assert.equal(alto.valor.estado,'calculado');
    assert(api.verificarEvaluacionReal({...peticion,bitsAbsolutos:1024},alto.valor.valor,opciones));
    const fallo=await s.ejecutar({...trabajo,presupuesto:{operaciones:0}});
    assert.equal(fallo.estado==='terminado'?fallo.valor.estado:fallo.estado,'presupuesto');
  }finally{s.cerrar();}
});


test('encierros algebraicos en worker conservan raíz seleccionada, precisión y caché aislada',async()=>{
  const {s}=servicio();
  const peticion={tipo:'aislada',raiz:{polinomio:[{n:-2n,d:1n},{n:0n,d:1n},{n:1n,d:1n}],a:{n:1n,d:1n},b:{n:2n,d:1n}}};
  const trabajo={tipo:'encierro-algebraico',peticion,bitsAbsolutos:128};
  try {
    const r=terminado(await s.ejecutar(trabajo));assert.equal(r.valor.estado,'calculado');
    assert.equal(r.diagnostico.verificador,'verificarEncierroNumeroAlgebraico');
    assert(api.verificarEncierroNumeroAlgebraico(peticion,r.valor.valor));
    assert.equal(typeof r.valor.valor.inferior.n,'bigint');
    const copia=terminado(await s.ejecutar(trabajo));assert.equal(copia.cache,true);copia.valor.valor.inferior.n=999n;
    assert(api.verificarEncierroNumeroAlgebraico(peticion,terminado(await s.ejecutar(trabajo)).valor.valor));
    const negativa={...peticion,raiz:{...peticion.raiz,a:{n:-2n,d:1n},b:{n:-1n,d:1n}}};
    const otro=terminado(await s.ejecutar({...trabajo,peticion:negativa}));assert.equal(otro.cache,false);
    assert(otro.valor.valor.superior.n<0n);assert(api.verificarEncierroNumeroAlgebraico(negativa,otro.valor.valor));
    const opts={presupuesto:{bits:8192,operaciones:2000000,milisegundos:plazoSeguridad(1500)}};
    const alto=terminado(await s.ejecutar({...trabajo,peticion:{tipo:'radical',radicando:{n:2n,d:1n},indice:5},bitsAbsolutos:1024,...opts}));
    assert.equal(alto.valor.estado,'calculado');assert(api.verificarEncierroNumeroAlgebraico({tipo:'radical',radicando:{n:2n,d:1n},indice:5},alto.valor.valor,opts));
    const invalido=terminado(await s.ejecutar({...trabajo,peticion:{tipo:'radical',radicando:{n:-2n,d:1n},indice:2}}));
    assert.equal(invalido.valor.estado,'entrada-invalida');assert.equal(invalido.cache,false);
    const fallo=await s.ejecutar({...trabajo,presupuesto:{operaciones:0}});
    assert.equal(fallo.estado==='terminado'?fallo.valor.estado:fallo.estado,'presupuesto');
  }finally{s.cerrar();}
});


test('trigonometría certificada en worker conserva componentes, signo, fuente y precisión',async()=>{
 const {s}=servicio(),argumento={n:7n,d:3n},trabajo={tipo:'encierro-trigonometrico',argumento,bitsAbsolutos:128};
 try {
  const r=terminado(await s.ejecutar(trabajo));assert.equal(r.valor.estado,'calculado');
  assert.equal(r.diagnostico.verificador,'verificarEncierroSenoCoseno');
  assert(api.verificarEncierroSenoCoseno(argumento,r.valor.valor));assert.equal(typeof r.valor.valor.seno.inferior.n,'bigint');
  const copia=terminado(await s.ejecutar(trabajo));assert.equal(copia.cache,true);copia.valor.valor.seno.inferior.n=999n;
  assert(api.verificarEncierroSenoCoseno(argumento,terminado(await s.ejecutar(trabajo)).valor.valor));
  const negativo={n:-7n,d:3n},otro=terminado(await s.ejecutar({...trabajo,argumento:negativo}));
  assert.equal(otro.cache,false);assert(otro.valor.valor.seno.superior.n<0n);
  const opts={presupuesto:{bits:8192,operaciones:2000000,milisegundos:plazoSeguridad(1500)}};
  const alto=terminado(await s.ejecutar({...trabajo,bitsAbsolutos:1024,...opts}));
  assert.equal(alto.valor.estado,'calculado');assert(api.verificarEncierroSenoCoseno(argumento,alto.valor.valor,opts));
  const peticion={dominio:'real',expresion:api.leerEntradaSimbolica('sin(ln(2))+cos(sqrt(2))','matematico').expresion,bitsAbsolutos:128};
  const compuesto=terminado(await s.ejecutar({tipo:'evaluacion-real',peticion}));assert.equal(compuesto.valor.estado,'calculado');
  assert(api.verificarEvaluacionReal(peticion,compuesto.valor.valor));
  const polo=terminado(await s.ejecutar({tipo:'evaluacion-real',peticion:{...peticion,expresion:api.leerEntradaSimbolica('0*tan(pi/2)','matematico').expresion}}));
  assert.equal(polo.valor.estado,'no-soportado');assert.equal(polo.cache,false);
  const fallo=await s.ejecutar({...trabajo,presupuesto:{operaciones:0}});
  assert.equal(fallo.estado==='terminado'?fallo.valor.estado:fallo.estado,'presupuesto');
 }finally{s.cerrar();}
});


test('arcotangente certificada en worker comprueba fuente, cache, precisión y estados',async()=>{
 const {s}=servicio(),argumento={n:7n,d:3n},trabajo={tipo:'encierro-arcotangente',argumento,bitsAbsolutos:128};
 try {
  const r=terminado(await s.ejecutar(trabajo));assert.equal(r.valor.estado,'calculado');
  assert.equal(r.diagnostico.verificador,'verificarEncierroArcotangente');
  assert(api.verificarEncierroArcotangente(argumento,r.valor.valor));assert.equal(typeof r.valor.valor.inferior.n,'bigint');
  const copia=terminado(await s.ejecutar(trabajo));assert.equal(copia.cache,true);copia.valor.valor.inferior.n=999n;
  assert(api.verificarEncierroArcotangente(argumento,terminado(await s.ejecutar(trabajo)).valor.valor));
  const negativo={n:-7n,d:3n},otro=terminado(await s.ejecutar({...trabajo,argumento:negativo}));
  assert.equal(otro.cache,false);assert(otro.valor.valor.superior.n<0n);
  const opts={presupuesto:{bits:8192,operaciones:2000000,milisegundos:plazoSeguridad(1500)}};
  const alto=terminado(await s.ejecutar({...trabajo,bitsAbsolutos:1024,...opts}));
  assert.equal(alto.valor.estado,'calculado');assert(api.verificarEncierroArcotangente(argumento,alto.valor.valor,opts));
  const fallo=await s.ejecutar({...trabajo,presupuesto:{operaciones:0}});
  assert.equal(fallo.estado==='terminado'?fallo.valor.estado:fallo.estado,'presupuesto');
 }finally{s.cerrar();}
});
test('inversas e hiperbólicas en worker conservan ramas, dominios y evidencia composicional',async()=>{
 const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
 try {
  for(const fuente of ['atan(sqrt(2))','acot(-2)','asin(1)','acos(-1)','asec(-2)','acsc(-2)',
    'sinh(ln(2))','cosh(sqrt(2))','tanh(-pi)','sech(pi)','csch(-1/3)','coth(-1/3)',
    'asinh(-sqrt(2))','acosh(2)','atanh(-1/2)']) {
   const peticion={dominio:'real',expresion:leer(fuente),bitsAbsolutos:128},trabajo={tipo:'evaluacion-real',peticion};
   const r=terminado(await s.ejecutar(trabajo));assert.equal(r.valor.estado,'calculado',fuente);
   assert(api.verificarEvaluacionReal(peticion,r.valor.valor),fuente);assert.equal(r.cache,false);
   assert.equal(terminado(await s.ejecutar(trabajo)).cache,true);
  }
  for(const fuente of ['asin(2)','asec(1/2)','acosh(0)','atanh(1)','csch(0)','0*atanh(1)','coth(0)^0']) {
   const r=terminado(await s.ejecutar({tipo:'evaluacion-real',peticion:{dominio:'real',expresion:leer(fuente),bitsAbsolutos:128}}));
   assert.equal(r.valor.estado,'no-soportado',fuente);assert.equal(r.cache,false);
  }
 }finally{s.cerrar();}
});


test('worker conserva precisión relativa y mixta, incluso en cero y cancelación extrema',async()=>{
 const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
 const opciones={presupuesto:{bits:8192,operaciones:2000000,milisegundos:plazoSeguridad(1500)}};
 try {
  for(const [fuente,precision] of [['pi',{bitsRelativos:128}],['0',{bitsRelativos:1024}],
   ['pi-pi',{bitsAbsolutos:64,bitsRelativos:64}],['exp(2^-1000)-1',{bitsRelativos:1024}]]) {
   const peticion={dominio:'real',expresion:leer(fuente),...precision},trabajo={tipo:'evaluacion-real',peticion,...opciones};
   const r=terminado(await s.ejecutar(trabajo));assert.equal(r.valor.estado,'calculado',fuente);assert.equal(r.cache,false);
   assert(api.verificarEvaluacionReal(peticion,r.valor.valor,opciones));
   assert.equal(r.valor.valor.bitsAbsolutos,precision.bitsAbsolutos);assert.equal(r.valor.valor.bitsRelativos,precision.bitsRelativos);
   assert.equal(terminado(await s.ejecutar(trabajo)).cache,true);
  }
  const peticion={dominio:'real',expresion:leer('pi'),bitsRelativos:64},trabajo={tipo:'evaluacion-real',peticion,...opciones};
  const r=terminado(await s.ejecutar(trabajo));assert.equal(r.valor.estado,'calculado');
  assert.equal(api.verificarEvaluacionReal(peticion,{...r.valor.valor,inferior:{n:3n,d:1n},superior:{n:4n,d:1n}},opciones),false);
  for(const precision of [{bitsRelativos:65},{bitsAbsolutos:64},{bitsAbsolutos:64,bitsRelativos:64}]) {
   const p={dominio:'real',expresion:peticion.expresion,...precision};
   const otro=terminado(await s.ejecutar({...trabajo,peticion:p}));assert.equal(otro.cache,false);assert.equal(otro.valor.estado,'calculado');
   assert(api.verificarEvaluacionReal(p,otro.valor.valor,opciones));
  }
 }finally{s.cerrar();}
});

test('worker sustituye valores cerrados sin contaminar caché ni borrar restricciones de dominio',async()=>{
 const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
 const peticion={dominio:'real',expresion:leer('sin(x)+y'),bitsRelativos:128,
  sustituciones:[{simbolo:'x',valor:leer('pi/2')},{simbolo:'y',valor:leer('2/3')}]};
 const trabajo={tipo:'evaluacion-real',peticion};
 try {
  const r=terminado(await s.ejecutar(trabajo));assert.equal(r.valor.estado,'calculado');
  assert.deepEqual(r.valor.valor.inferior,{n:5n,d:3n});assert.deepEqual(r.valor.valor.superior,{n:5n,d:3n});
  const copia=terminado(await s.ejecutar(trabajo));assert.equal(copia.cache,true);copia.valor.valor.inferior.n=999n;
  assert(api.verificarEvaluacionReal(peticion,terminado(await s.ejecutar(trabajo)).valor.valor));
  const cambio={...peticion,sustituciones:[peticion.sustituciones[0],{simbolo:'y',valor:leer('3/4')}]};
  assert.equal(api.verificarEvaluacionReal(cambio,r.valor.valor),false);
  const otro=terminado(await s.ejecutar({...trabajo,peticion:cambio}));assert.equal(otro.cache,false);
  assert.equal(otro.valor.estado,'calculado');assert.deepEqual(otro.valor.valor.inferior,{n:7n,d:4n});
  for(const p of [
   {...peticion,expresion:leer('0*x'),sustituciones:[{simbolo:'x',valor:leer('ln(-1)')}]},
   {...peticion,expresion:leer('x'),sustituciones:[{simbolo:'x',valor:leer('y')},{simbolo:'y',valor:leer('1')}]},
   {...peticion,expresion:leer('z')},
  ]) for(let i=0;i<2;i++) {
   const fallo=terminado(await s.ejecutar({...trabajo,peticion:p}));assert.equal(fallo.valor.estado,'no-soportado');assert.equal(fallo.cache,false);
  }
 }finally{s.cerrar();}
});


test('worker complejo comprueba ambas coordenadas y separa rama, precisión y sustituciones',async()=>{
 const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
 const peticion={dominio:'complejo',rama:'principal',norma:'maximo',expresion:leer('ln(z)'),bitsAbsolutos:64,sustituciones:[{simbolo:'z',valor:leer('-1+i/10')}]};
 const trabajo={tipo:'evaluacion-compleja',peticion,presupuesto:{bits:8192,operaciones:2000000,milisegundos:plazoSeguridad(1500)}};
 try{
  const r=terminado(await s.ejecutar(trabajo));assert.equal(r.valor.estado,'calculado');assert.equal(r.cache,false);
  assert.equal(r.diagnostico.proveedor,'encerrarExpresionCompleja');assert.equal(r.diagnostico.verificador,'verificarEvaluacionCompleja');
  assert.equal(typeof r.valor.valor.imaginaria.inferior.n,'bigint');assert(api.verificarEvaluacionCompleja(peticion,r.valor.valor,trabajo));
  const copia=terminado(await s.ejecutar(trabajo));assert.equal(copia.cache,true);copia.valor.valor.imaginaria.inferior.n=999n;
  assert(api.verificarEvaluacionCompleja(peticion,terminado(await s.ejecutar(trabajo)).valor.valor,trabajo));
  for(const cambio of [{bitsAbsolutos:128},{sustituciones:[{simbolo:'z',valor:leer('-1-i/10')}]},{expresion:leer('sqrt(z)')}]){
   const otro=terminado(await s.ejecutar({...trabajo,peticion:{...peticion,...cambio}}));assert.equal(otro.cache,false);assert.equal(otro.valor.estado,'calculado');
  }
  for(const cambio of [{rama:'otra'},{norma:'euclidea'},{dominio:'real'}]){
   const otro=terminado(await s.ejecutar({...trabajo,peticion:{...peticion,...cambio}}));assert.equal(otro.cache,false);assert.equal(otro.valor.estado,'entrada-invalida');
  }
  for(const fuente of ['0*ln(0)','tan(pi/2)','atan2(i,1)']){
   const otro=terminado(await s.ejecutar({...trabajo,peticion:{...peticion,expresion:leer(fuente)}}));assert.equal(otro.cache,false);assert.equal(otro.valor.estado,'no-soportado');
  }
  const alto=terminado(await s.ejecutar({...trabajo,peticion:{...peticion,expresion:leer('ln(1+i)'),bitsAbsolutos:1024}}));assert.equal(alto.valor.estado,'calculado');
  const real=terminado(await s.ejecutar({tipo:'evaluacion-real',peticion:{dominio:'real',expresion:leer('sqrt(-1)'),bitsAbsolutos:64}}));assert.equal(real.valor.estado,'no-soportado');
 }finally{s.cerrar();}
});

test('worker atan2 conserva orden de argumentos, cortes y origen indefinido',async()=>{
 const {s}=servicio(),leer=t=>api.leerEntradaSimbolica(t,'matematico').expresion;
 try{
  for(const fuente of ['atan2(1,2)','atan2(2,1)','atan2(1,-1)','atan2(-1,-1)']){
   const peticion={dominio:'real',expresion:leer(fuente),bitsAbsolutos:64},trabajo={tipo:'evaluacion-real',peticion};
   const r=terminado(await s.ejecutar(trabajo));assert.equal(r.cache,false);assert.equal(r.valor.estado,'calculado');assert(api.verificarEvaluacionReal(peticion,r.valor.valor));assert.equal(terminado(await s.ejecutar(trabajo)).cache,true);
  }
  const r=terminado(await s.ejecutar({tipo:'evaluacion-real',peticion:{dominio:'real',expresion:leer('0*atan2(0,0)'),bitsAbsolutos:64}}));assert.equal(r.valor.estado,'no-soportado');
 }finally{s.cerrar();}
});
