const { buildSync } = require('esbuild');
const Module = require('node:module');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const assert = require('node:assert/strict');
const raiz = path.resolve(__dirname, '..');
const archivo = path.join(raiz, 'tmp/cas-expansion/fglm-api.cjs');
const bundle = buildSync({ absWorkingDir: raiz, entryPoints: ['src/CAS/api.ts'], bundle: true,
  platform: 'node', format: 'cjs', write: false });
const modulo = new Module(archivo, module); modulo.filename = archivo; modulo.paths = module.paths;
modulo._compile(bundle.outputFiles[0].text, archivo); const api = modulo.exports;
const leer = s => { const r = api.leerEntradaSimbolica(s, 'matematico'); assert(r, s); return r.expresion; };
const casos = [
  {nombre:'dos-variables',variables:['x','y'],ecuaciones:['x^2-y','x*y-1']},
  {nombre:'circulo-parabola',variables:['x','y'],ecuaciones:['x^2+y^2-1','x-y^2']},
  {nombre:'superficies-3D',variables:['x','y','z'],ecuaciones:['x^2+y^2+z^2-9','z-x/2','y-1']},
  {nombre:'multiplicidad-cuatro',variables:['x','y'],ecuaciones:['x-y','(y-1)^4']},
  {nombre:'ciclico-tres',variables:['x','y','z'],ecuaciones:['x+y+z','x*y+x*z+y*z','x*y*z-1']},
  {nombre:'cociente-dimension-32',variables:['x','y','z'],ecuaciones:['x^4','y^4','z^2']},
];
const presupuesto = {operaciones:2000000,celdas:2000000,milisegundos:2000};
const resultados = [];
for (const c of casos) {
  const f = api.extraerPolinomiosMultivariantes(c.ecuaciones.map(leer),c.variables);
  assert.equal(f.estado,'calculado');
  for (const metodo of ['lex-directo','grevlex-fglm']) {
    const motor = new api.MotorTrabajosSimbolicos({entradas:0,bytes:0});
    const trabajo = {tipo:'groebner',polinomios:f.valor,variables:c.variables,orden:'lex',presupuesto,
      ...(metodo==='grevlex-fglm'?{ordenInicial:'grevlex'}:{})};
    const ejecutar = () => {
      const inicio = performance.now(),r = motor.ejecutar(trabajo,2000),ms = performance.now()-inicio;
      assert.equal(r.estado,'terminado'); assert.equal(r.tipo,'groebner'); assert.equal(r.cache,false);
      assert.equal(r.valor.estado,'calculado'); assert.equal(r.valor.valor.orden,'lex');
      assert.equal(r.diagnostico.verificador,'verificarGroebner');
      return {ms,bytesDatos:r.bytesDatos,base:r.valor.valor.base.length};
    };
    const frio = ejecutar(); for(let i=0;i<2;i++)ejecutar();
    const muestras = Array.from({length:7},ejecutar).map(r=>r.ms).sort((a,b)=>a-b);
    resultados.push({nombre:c.nombre,metodo,frioMs:frio.ms,p50Ms:muestras[3],p95Ms:muestras[6],bytesDatos:frio.bytesDatos,elementosBase:frio.base});
  }
}
const informe = {fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,
  cpu:os.cpus()[0]?.model,repeticiones:7,calentamientos:2,cache:false,resultados,
  memoriaFinalProceso:process.memoryUsage(),
  alcance:'Seis ideales, lex directo frente al pipeline completo grevlex+FGLM. Generación, admisión de la base inicial, conversión, prueba final y structured clone comparten sesión y reloj. Preparación de entradas y aserciones fuera del reloj. Memoria final es instantánea del proceso.'};
fs.mkdirSync(path.join(raiz,'tmp/cas-expansion'),{recursive:true});
fs.writeFileSync(path.join(raiz,'tmp/cas-expansion/fglm-performance.json'),JSON.stringify(informe,null,2)+'\n');
console.table(resultados);console.log('tmp/cas-expansion/fglm-performance.json');
