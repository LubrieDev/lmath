const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/real-evaluation-api.cjs');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs'),herramientas=['tools/diferencialEvaluacionRealCAS.cjs','tools/verificarEvaluacionReal.py'],fuentesIniciales=huellasFuentesCAS(herramientas);
const b=buildSync({stdin:{contents:'export {encerrarExpresionReal,verificarEvaluacionReal,leerEntradaSimbolica,consultarRelacionSupuestos,literal} from "./src/CAS/api";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const api=m.exports;
const opciones={presupuesto:{bits:8192,operaciones:2000000,milisegundos:10000}};
const peticion=(s,bitsAbsolutos)=>({dominio:'real',expresion:api.leerEntradaSimbolica(s,'matematico').expresion,bitsAbsolutos});
const expresiones=['9007199254740993+2','(2/3)^-3','(-2)^3','(-2)^4','exp(0)','ln(1)','pi','tau','e',
  'pi^2','1/pi','(pi-4)^2','pi*exp(1)','exp(1)^-3','exp(pi)','ln(pi)','ln(ln(3))',
  'log(pi,2)','log(pi,1/2)','log(2,pi)','log(2,exp(1))','e^ln(3)',
  'abs(pi-22/7)','abs(ln(2)-1)','abs(exp(ln(2))-2)','(exp(ln(2))-2)^2',
  'exp(2^-100)-1','(exp(2^-100)-1)*2^100','1/(exp(2^-100)-1)',
  'log(2,1+2^-100)','1/ln(1+2^-100)','ln(exp(2^-100)-1)',
  'sqrt(2)','cbrt(-2)','nthRoot(2,5)','nthRoot(1/7,5)','sqrt(pi)','sqrt(ln(2))',
  'ln(sqrt(2))','exp(cbrt(-2))','phi','1/(sqrt(2)-1)','sqrt(abs(exp(ln(2))-2))',
  '1/(sqrt(1+2^-100)-1)','log(2,sqrt(1+2^-100))','nthRoot(-pi,3)',
  'sin(1)','cos(1)','tan(1)','cot(1)','sec(1)','csc(1)',
  'sin(sqrt(2))','cos(ln(2))','tan(pi/4)','sin(exp(1))','ln(sin(1))','sqrt(cos(1))','sin(cos(1))',
  'tan(pi/2-2^-100)','cot(2^-100)','sec(pi/2-2^-100)','csc(2^-100)',
  'sin(2^100)','cos(2^100)','sin(2^-100)','sin(pi/2)','cos(pi)','tan(pi)',
  'tan(pi/2+2^-100)','sec(pi/2+2^-100)','cot(-2^-100)','csc(-2^-100)',
  'sin(pi/2+exp(ln(2))-2)','cos(exp(ln(2))-2)',
  'atan(1/3)','atan(1/2)','atan(3/4)','atan(1)','atan(2)','atan(-2)','atan(2^1000)','atan(2^-1000)',
  'acot(-2)','acot(0)','acot(2)','acot(-2^-100)','acot(2^-100)',
  'asin(0)','acos(0)','asin(1/2)','acos(-1/2)','asec(-2)','acsc(-2)',
  'asin(1)','asin(-1)','acos(1)','acos(-1)','asec(1)','asec(-1)','acsc(1)','acsc(-1)',
  'atan(sqrt(2))','asin(sin(1))','acos(cos(1))','asin(1-2^-100)','acos(-1+2^-100)',
  'asin(-1+2^-100)','acos(1-2^-100)','asec(1+2^-100)','acsc(-1-2^-100)',
  'sinh(ln(2))','cosh(sqrt(2))','tanh(-pi)','sech(pi)','csch(-1/3)','coth(-1/3)',
  'asinh(-sqrt(2))','acosh(2)','atanh(-1/2)',
  'sinh(0)','cosh(0)','tanh(0)','sech(0)','asinh(0)','atanh(0)','acosh(1)',
  'sinh(2^-100)','tanh(2^-100)','csch(2^-100)','coth(2^-100)','asinh(2^-100)',
  'acosh(1+2^-100)','atanh(1-2^-100)','atanh(-1+2^-100)','tanh(100)','sech(100)',
  'cosh(exp(ln(2))-2)','sech(exp(ln(2))-2)',
  'atan(asinh(sqrt(2)))','asinh(atan(pi))','acosh(cosh(1))','atanh(tanh(-1/3))'];
for(let n=1;n<=12;n++)for(const s of [`exp(ln(${n}/7))`,`ln(exp(${n}/7))`,
  `log(pi,${n+2}/7+1)`,`abs(ln(${n}/7)-1/3)`])expresiones.push(s);
for(const y of [-3,0,3])for(const x of [-2,0,2])if(x||y)expresiones.push(`atan2(${y},${x})`);
for(const signo of [-1,1])for(const fuente of [
 `atan2(${signo}*2^-1000,-1)`,`atan2(${signo}*2^-300,exp(1))`,
 `atan2(${signo}*sqrt(2),-ln(2))`,`sin(atan2(${signo}*sqrt(2),-ln(2)))`])expresiones.push(fuente);
const casos=[];
for(const s of expresiones)for(const bits of [1,64,256,1024]) {
  const p=peticion(s,bits),r=api.encerrarExpresionReal(p,opciones);
  assert.equal(r.estado,'calculado',`${s},${bits}: ${r.motivo}`);
  assert(api.verificarEvaluacionReal(p,r.valor,opciones),'independent source-bound certificate');casos.push({fuente:s,peticion:p,valor:r.valor});
}
for(const bits of [1,64,256,1024])for(const [a,b] of [[1n,2n],[-2n,-1n]]) {
  const expresion=api.literal({clase:'algebraico',valor:{polinomio:[{n:-2n,d:1n},{n:0n,d:1n},{n:1n,d:1n}],a:{n:a,d:1n},b:{n:b,d:1n}}});
  const p={dominio:'real',expresion,bitsAbsolutos:bits},r=api.encerrarExpresionReal(p,opciones);
  assert.equal(r.estado,'calculado');assert(api.verificarEvaluacionReal(p,r.valor,opciones));
  casos.push({fuente:'selected algebraic sqrt2 branch '+a,peticion:p,valor:r.valor});
}
// Relative accuracy is checked on the whole original expression, not its leaves.
const adicionales=[];
for(const fuente of ['pi','2^500*pi','2^-500*pi','exp(2^-1000)-1','atan(2^-1000)','asinh(2^-300)','sin(pi)','0'])for(const bitsRelativos of [1,64,256,1024])
 adicionales.push({fuente,peticion:{dominio:'real',expresion:peticion(fuente,64).expresion,bitsRelativos}});
for(const bits of [1,64,256,1024])for(const fuente of ['pi-pi','2^500*pi','exp(2^-1000)-1'])
 adicionales.push({fuente,peticion:{dominio:'real',expresion:peticion(fuente,64).expresion,bitsAbsolutos:bits,bitsRelativos:bits}});
for(const bitsRelativos of [1,64,256,1024])for(const [fuente,bindings] of [
 ['atan(x)+ln(y)+z^n',[['x','sqrt(2)'],['y','pi'],['z','3/2'],['n','2']]],
 ['sin(x)+y',[['x','pi/2'],['y','2/3']]],
 ['acosh(x)+atanh(y)',[['x','1+2^-100'],['y','-1/2']]],
 ['exp(x)-1',[['x','2^-1000']]],
 ['csch(x)+asinh(y)',[['x','-1/3'],['y','sqrt(2)']]],
 ['atan2(y,x)',[['y','2^-300'],['x','exp(1)']]],
]) adicionales.push({fuente,peticion:{dominio:'real',expresion:peticion(fuente,64).expresion,bitsRelativos,
 sustituciones:bindings.map(([simbolo,fuente])=>({simbolo,valor:peticion(fuente,64).expresion}))}});
for(const c of adicionales) {
 const r=api.encerrarExpresionReal(c.peticion,opciones);assert.equal(r.estado,'calculado',`${c.fuente}: ${r.motivo}`);
 assert(api.verificarEvaluacionReal(c.peticion,r.valor,opciones));casos.push({...c,valor:r.valor});
}
// These offers numerically contain the value, but must fail the exact final-width rule.
const falso=(fuente,precision,mutar)=>{
 const p={dominio:'real',expresion:peticion(fuente,64).expresion,...precision};
 const r=api.encerrarExpresionReal(p,opciones);assert.equal(r.estado,'calculado');
 const valor=mutar(structuredClone(r.valor));assert.equal(api.verificarEvaluacionReal(p,valor,opciones),false);
 return {fuente,peticion:p,valor};
};
const falsificados=[falso('pi',{bitsRelativos:64},v=>({...v,inferior:{n:3n,d:1n},superior:{n:4n,d:1n}}))];
const cero=api.encerrarExpresionReal(peticion('pi-pi',64),opciones);assert.equal(cero.estado,'calculado');
const relativaCero={dominio:'real',expresion:peticion('pi-pi',64).expresion,bitsRelativos:64};
const {bitsAbsolutos:_omitido,...ofertaCero}=cero.valor;ofertaCero.bitsRelativos=64;
assert.equal(api.verificarEvaluacionReal(relativaCero,ofertaCero,opciones),false);
falsificados.push({fuente:'pi-pi: absolute evidence offered as relative-only',peticion:relativaCero,valor:ofertaCero});
const ordinario=api.encerrarExpresionReal(peticion('pi',64),opciones);assert.equal(ordinario.estado,'calculado');
const demasiadoFino={...ordinario.valor,bitsAbsolutos:256},solicitudFina=peticion('pi',256);
assert.equal(api.verificarEvaluacionReal(solicitudFina,demasiadoFino,opciones),false);
falsificados.push({fuente:'pi: 64-bit evidence offered as 256 bits',peticion:solicitudFina,valor:demasiadoFino});
const comparaciones=[],contexto={uso:'presentar',variable:'x',supuestos:[]};
for(const argumento of ['pi','1/2','2','3/2','ln(3)','sqrt(2)','sqrt(pi)','sin(1)','cos(1)'])for(const coef of [-3,-1,'-2/3','1/2',1,2])for(const offset of [-2,0,3])for(const rhs of [-1,0,2]) {
  const fuente=`${coef}*ln(${argumento})+(${offset})`,izquierda=peticion(fuente,64).expresion,derecha=peticion(String(rhs),64).expresion;
  const dictamen=api.consultarRelacionSupuestos(izquierda,'<',derecha,contexto,{...opciones,reloj:()=>0});
  comparaciones.push({tipo:'comparacion',fuente,izquierda,derecha,dictamen});
}
const p=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarEvaluacionReal.py'],{cwd:raiz,
  input:JSON.stringify([...casos,...comparaciones,...falsificados],(_k,v)=>typeof v==='bigint'?v.toString():v),encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024});
if(p.error||p.status!==0)throw new Error(p.error?.message??p.stderr);
const referencia=JSON.parse(p.stdout);assert.equal(referencia.mpmath,'1.3.0');assert.equal(referencia.results.length,casos.length+comparaciones.length+falsificados.length);
referencia.results.slice(0,casos.length).forEach((v,i)=>assert(v.insideOrExactAtOraclePrecision&&v.stableAbsolute2000Bits&&v.finalWidthCertified,`reference ${i}: ${casos[i].fuente}, ${casos[i].peticion.bitsAbsolutos}`));
referencia.results.slice(casos.length,casos.length+comparaciones.length).forEach((v,i)=>{
  assert(v.stableNonzeroSign&&v.stableAbsolute2000Bits,`nonzero oracle sign ${i}`);
  assert.equal(comparaciones[i].dictamen,v.signo<0?'demostrado':'refutado',`comparison ${comparaciones[i].fuente} < source RHS`);
});
referencia.results.slice(casos.length+comparaciones.length).forEach((v,i)=>{
 assert(v.insideOrExactAtOraclePrecision&&v.stableAbsolute2000Bits,`numerical agreement alone ${i}`);
 assert.equal(v.finalWidthCertified,false,`false precision offer ${i}`);
});
const tiempos=[];
for(const fuente of ['exp(pi)+ln(2)','log(pi,exp(1))','1/(exp(2^-100)-1)','sqrt(pi)','ln(sqrt(2))','sin(ln(2))','tan(pi/2-2^-100)','atan(sqrt(2))','asin(1-2^-100)','asinh(sqrt(2))','csch(2^-100)'])for(const bits of [64,256,1024]) {
  const p=peticion(fuente,bits),muestras=[];let operaciones=0,bitsMaximos=0,celdas=0;
  for(let i=0;i<20;i++) {
    const t=performance.now(),r=api.encerrarExpresionReal(p,opciones),duracion=performance.now()-t;
    assert.equal(r.estado,'calculado');if(i>=5)muestras.push(duracion);
    ({operaciones,bitsMaximos,celdas}=r.estadisticas);
  }
  muestras.sort((a,b)=>a-b);tiempos.push({fuente,bits,muestras:muestras.length,p50ms:muestras[Math.floor(muestras.length*.5)],p95ms:muestras[Math.ceil(muestras.length*.95)-1],operaciones,bitsMaximos,celdas});
}
for(const [fuente,precision,sustituciones] of [
 ['2^-500*pi',{bitsRelativos:1024},undefined],
 ['exp(2^-1000)-1',{bitsRelativos:1024},undefined],
 ['pi-pi',{bitsAbsolutos:64,bitsRelativos:64},undefined],
 ['atan(x)+ln(y)',{bitsRelativos:256},[['x','sqrt(2)'],['y','pi']]],
]) {
 const p={dominio:'real',expresion:peticion(fuente,64).expresion,...precision,
 ...(sustituciones?{sustituciones:sustituciones.map(([simbolo,f])=>({simbolo,valor:peticion(f,64).expresion}))}:{})};
 const muestras=[];let estadisticas;
 for(let i=0;i<20;i++) {const t=performance.now(),r=api.encerrarExpresionReal(p,opciones);assert.equal(r.estado,'calculado');
  if(i>=5)muestras.push(performance.now()-t);estadisticas=r.estadisticas;}
 muestras.sort((a,b)=>a-b);tiempos.push({fuente,...precision,sustituciones:p.sustituciones?.map(v=>v.simbolo),muestras:muestras.length,
  p50ms:muestras[7],p95ms:muestras[14],operaciones:estadisticas.operaciones,bitsMaximos:estadisticas.bitsMaximos,celdas:estadisticas.celdas});
}
assert.deepEqual(huellasFuentesCAS(herramientas),fuentesIniciales,'Reference sources changed during the run');
const informe={fecha:new Date().toISOString(),estado:'PASS',casos:casos.length,expresiones:expresiones.length,comparaciones:comparaciones.length,precisionesFalsificadas:falsificados.length,casosNuevos:adicionales.length,precisionBits:[1,64,256,1024],
  referencia:{proveedor:`mpmath ${referencia.mpmath}`,bits:referencia.referenceBits,alcance:'Independent source-AST numerical regression. Singleton rationals use an oracle rounding tolerance, not an enclosure claim from mpmath; kernel arithmetic and independent tree replay supply proof. Fraction separately checks the final absolute OR relative width, including three numerically agreeing false precision offers and closed simultaneous substitution values.'},
  rendimiento:{plataforma:`${process.platform}/${process.arch}`,node:process.version,alcance:'Warm module/proof caches; full admission, adaptive generation and independent tree replay, including transcendental leaf checks. No full-expression result cache. Excludes worker startup/transport, DOM, GPU/mobile and allocations. Celdas counts resource reservations, not heap bytes.',tiempos},
  bundleReferenciaBytes:b.outputFiles[0].contents.length,alcanceBundle:'Isolated evaluator, checked comparison consumer and notation reader, including shared exact machinery; not incremental production cost.',
  fuentes:fuentesIniciales};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'real-evaluation-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
