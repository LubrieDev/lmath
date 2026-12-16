const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const {buildSync}=require('esbuild'),{spawnSync}=require('node:child_process'),{huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),herramientas=['tools/diferencialEvaluacionIntegralRaicesCAS.cjs','tools/verificarEvaluacionIntegralRaices.py','tools/verificarRaicesComplejas.py','tools/verificarEvaluacionCompleja.py'];
const fuentes=huellasFuentesCAS(herramientas),archivo=path.join(raiz,'tmp/cas-expansion/root-sum-numeric-reference.json');
const b=buildSync({stdin:{contents:"export * from './src/CAS/api';",resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const api=m.exports;
const leer=s=>api.leerEntradaSimbolica(s,'matematico').expresion,q=n=>({n:BigInt(n),d:1n}),fin=n=>({tipo:'finito',valor:q(n)}),inf=signo=>({tipo:'infinito',signo});
const opciones={presupuesto:{bits:8192,operaciones:2000000,celdas:2000000,milisegundos:10000}},integrales=[],rangos=[],rangosNoSoportados=[];
function guardar(fuente,inferior,superior,precision={bitsAbsolutos:64},acondicionada=false){
 const peticion={dominio:'real',complejo:{dominio:'complejo',rama:'principal',norma:'maximo'},integral:{expresion:leer(fuente),variable:'x',inferior,superior},...precision};
 const r=api.evaluarIntegralRaices(peticion,opciones);assert.equal(r.estado,'calculado',`${fuente}: ${r.motivo}`);assert(api.verificarEvaluacionIntegralRaices(peticion,r.valor,opciones));
 const vista=r.valor.tipo==='valor'?api.presentarEvaluacionIntegralRaices(peticion,r.valor,opciones):null;
 if(vista)assert.equal(vista.estado,'calculado',vista.motivo);
 integrales.push({fuente,peticion,valor:r.valor,...(vista?{presentacion:vista.valor}:{}),...acondicionada?{referenceBits:[4352,4608],comparisonBits:2000}:{}});
}
for(const bitsAbsolutos of [1,32,64,128,256,512,1024])guardar('1/(x^2+1)',fin(0),fin(1),{bitsAbsolutos});
for(const bitsRelativos of [32,128,512])guardar('1/(x^2+1)',fin(0),fin(1),{bitsRelativos});
for(const e of [40,80,200]){
 guardar(`1/(x^2+3*2^-${e})`,fin(0),fin(1),{bitsAbsolutos:32},true);
 guardar(`1/(x^2+3*2^-${e})`,inf(-1),inf(1),{bitsAbsolutos:32},true);
 guardar(`1/(x^2-3*2^-${e})`,fin(0),fin(1),{bitsAbsolutos:32},true);
}
for(const f of ['x','1/x^2','1/(x+2)','1/(x^3+2)','(x+2)/(x^3+2)','1/(x^4+1)','x^2/(x^4+1)','1/(x^5+x+2)','1/(x^2+1)^2','1/((x+2)*(x^2+1))','(x-1)/((x-1)*(x^3+2))']){
 guardar(f,fin(0),fin(2));guardar(f,fin(2),fin(0));
}
for(const f of ['1/(x^4+1)','1/(x^6+1)','x/(x^4+1)','1/((x+2)^2+1)','1/(x^2+1)^2']){
 guardar(f,inf(-1),inf(1));guardar(f,fin(0),inf(1));guardar(f,inf(-1),fin(1));guardar(f,inf(1),inf(-1));
}
for(const f of ['1/x','1/x^2','x/(x^2+1)','1/(x-1)'])guardar(f,fin(-2),fin(2));
guardar('1/x',inf(-1),inf(1));guardar('x/(x^2+1)',inf(-1),inf(1));
for(let j=1;j<=12;j++)guardar(`(x+${j})/(x^3+${j}*x+${j+1})`,fin(0),fin(1));
const I=(a,b)=>({inferior:q(a),superior:q(b)});
for(const [real,imaginaria] of [[I(1,2),I(1,2)],[I(-2,-1),I(1,2)],[I(-2,-1),I(-2,-1)],[I(1,2),I(-2,-1)]]){
 for(const f of ['z^3','1/z','exp(z)','ln(z)','sqrt(z)','sin(z)','cos(z)','sinh(z)','atan(z)','asinh(z)']){
  const peticion={dominio:'complejo',rama:'principal',norma:'maximo',expresion:leer(f),variable:'z',intervalo:{real,imaginaria},bitsTrabajo:64};
  const r=api.encerrarEnIntervaloComplejo(peticion,opciones);
  // A conservative rectangle extension may reject a branch even when each
  // point is defined; that is explicit unsupported, never a false enclosure.
  if(r.estado==='no-soportado'){rangosNoSoportados.push({fuente:f,intervalo:peticion.intervalo,motivo:r.motivo});continue;}
  assert.equal(r.estado,'calculado',`${f}: ${r.motivo}`);assert(api.verificarEvaluacionIntervaloComplejo(peticion,r.valor,opciones));rangos.push({peticion,valor:r.valor});
 }
}
const base=integrales.find(c=>c.fuente==='1/(x^4+1)'&&c.peticion.integral.inferior.tipo==='infinito');let alterados=0;
for(const mutate of [c=>c.valor.contribuciones.pop(),c=>c.valor.raices.raices.pop(),c=>c.valor.inferior=q(99),c=>c.valor.bitsAbsolutos=1,
 c=>c.valor.contribuciones.find(c=>c.tipo==='semiplano-superior').fase=null,c=>c.valor.integral.valor.logaritmos.fase=q(0),
 c=>c.valor.integral.convergencia.convencion='valor-principal',c=>c.peticion.integral.expresion=leer('1/(x^4+2)'),c=>c.peticion.complejo.rama='otra']){
 const c=structuredClone(base);mutate(c);assert.equal(api.verificarEvaluacionIntegralRaices(c.peticion,c.valor,opciones),false);alterados++;
}
const json=v=>JSON.stringify(v,(_k,v)=>typeof v==='bigint'?v.toString():v);
const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarEvaluacionIntegralRaices.py'],{cwd:raiz,input:json({integrales,rangos}),encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
if(py.error||py.status!==0)throw new Error(py.error?.message??py.stderr);
const referencia=JSON.parse(py.stdout);assert.equal(referencia.sympy,'1.14.0');assert.equal(referencia.mpmath,'1.3.0');assert.equal(referencia.integrals.length,integrales.length);assert.equal(referencia.ranges.length,rangos.length);
assert.deepEqual(huellasFuentesCAS(herramientas),fuentes,'Fuentes modificadas durante la referencia');
const informe={fecha:new Date().toISOString(),estado:'PASS',integrales:integrales.length,rangos:rangos.length,rangosNoSoportados,muestras:referencia.ranges.reduce((s,c)=>s+c.samples,0),certificadosAlterados:alterados,fuentes,referencia,
 alcance:'Direct original-integrand SymPy/mpmath reference at two higher precisions; independent exact Fraction root-disk replay and final widths. Complex rectangle grids supplement whole-range kernel certificates. Node only; no native visual/mobile or timing claim.'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(archivo,json(informe)+'\n');console.log(json({...informe,fuentes:undefined,referencia:undefined}));
