const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const {buildSync}=require('esbuild'),{spawnSync}=require('node:child_process');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),herramientas=['tools/diferencialRaicesRealesCAS.cjs','tools/verificarRaicesReales.py'];
const fuentes=huellasFuentesCAS(herramientas),archivo=path.join(raiz,'tmp/cas-expansion/real-roots-reference.cjs');
const b=buildSync({stdin:{contents:"export * from './src/CAS/api';",resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const api=m.exports;
const leer=s=>api.leerEntradaSimbolica(s,'matematico').expresion,q=n=>{const [a,b='1']=String(n).split('/');return {n:BigInt(a),d:BigInt(b)};};
const opciones={presupuesto:{bits:8192,operaciones:2000000,milisegundos:10000}},casos=[],rangos=[];
function guardar(fuente,familia,a,b,precision,parametro){
 const peticion={dominio:'real',expresion:leer(fuente),variable:'x',intervalo:{inferior:q(a),superior:q(b)},...precision};
 const r=api.resolverRaicesReales(peticion,opciones);assert.equal(r.estado,'calculado',`${fuente}: ${r.motivo}`);
 assert(api.verificarRaicesReales(peticion,r.valor,opciones),fuente);
 const p=api.presentarRaicesReales(peticion,r.valor,opciones);assert.equal(p.estado,'calculado',`${fuente}: ${p.motivo}`);
 casos.push({fuente,familia,parametro,peticion,valor:r.valor,presentacion:p.valor});
}
for(const bitsAbsolutos of [1,32,128,256]) {
 for(const fuente of ['x^2-2','(x^2-2)^2','x^2*(x-1)^3','(x-1)^2/(x-1)','(x-1)^2/(x+1)',
  '(x-1)*(x-1-2^-80)','1/x','0/x','x-x','0/(x^2-2)','(x^2-1)/(x-1)-x-1'])guardar(fuente,'racional',-2,2,{bitsAbsolutos});
 for(const a of ['1/2','2','3'])guardar(`exp(x)-${a}`,'exp',-2,2,{bitsAbsolutos},a);
 for(const a of ['0','1','-1'])guardar(`ln(x)-(${a})`,'ln',1,4,{bitsAbsolutos},a);
 for(const a of ['0','1/2','-1/2'])guardar(`sin(x)-(${a})`,'sin',-1,1,{bitsAbsolutos},a);
 guardar('cos(x)-x','cos-fijo',0,1,{bitsAbsolutos});
 guardar('(exp(x)-2)*(exp(x)-3)','producto-exp',0,2,{bitsAbsolutos});
 guardar('sin(x)','sin-periodico',-4,4,{bitsAbsolutos});
}
for(const bits of [512,1024])guardar('exp(x)-2','exp',0,1,{bitsAbsolutos:bits},'2');
for(const bitsRelativos of [32,128,256])for(const fuente of ['x-2^-300','x','(x-1)^2'])guardar(fuente,'racional',-1,2,{bitsRelativos});
guardar('sin(x)^2','parcial-tangente',-1,1,{bitsAbsolutos:32});
guardar('sin(x)^2+sin(x)^4','parcial-tangente',-1,1,{bitsAbsolutos:32});
for(const bitsAbsolutos of [1,32,128,1024]) {
 for(const [a,b,m] of [['1','0',1],['-1','0',2],['2/3','1/5',3],['-3/2','-2/7',4]])for(const fn of ['sin','cos'])
  guardar(`-7/11*${fn}((${a})*x+(${b}))^${m}`,'periodica-afin',-5,5,{bitsAbsolutos});
}
guardar('sin(37*x+1/7)^3','periodica-afin',-5,5,{bitsAbsolutos:128});
guardar('sin(x+1/3)^4','periodica-afin','-1/3','-1/3',{bitsRelativos:128});
guardar('0*sin(x)','ceros-total','1/3','2/3',{bitsAbsolutos:32});
guardar('0*sqrt(x-1/3)','ceros-parcial','1/3','2/3',{bitsAbsolutos:32});
for(let k=1;k<=24;k++)guardar(`(x-${k}/7)^2*(x+${k}/11)^3/(x-${k}/7)`, 'racional',-5,5,{bitsAbsolutos:64});
for(const fuente of ['x','x^2','x^3','exp(x)','sin(x)','cos(x)','atan(x)','sinh(x)','cosh(x)','tanh(x)','atan2(x,1)','abs(x)']) {
 const peticion={dominio:'real',expresion:leer(fuente),variable:'x',intervalo:{inferior:q(-1),superior:q(1)},bitsTrabajo:64};
 const r=api.encerrarEnIntervaloReal(peticion,opciones);assert.equal(r.estado,'calculado',fuente);assert(api.verificarEvaluacionIntervaloReal(peticion,r.valor,opciones));rangos.push({fuente,peticion,valor:r.valor});
}
const base=casos.find(c=>c.fuente==='exp(x)-2'&&c.peticion.bitsAbsolutos===32);let rechazados=0;
for(const mutate of [
 c=>c.peticion.expresion=leer('exp(x)-3'),c=>c.valor.regiones=[],c=>c.valor.raices=[],
 c=>c.valor.regiones[0].intervalo.inferior=q(1),c=>c.valor.regiones[0].prueba.pendiente.superior=q(-1),
 c=>c.valor.regiones[0].prueba.izquierda.inferior=q(1),c=>c.valor.regiones[0].contracciones[0].siguiente={inferior:q(0),superior:q(0)},
 c=>{c.peticion.bitsAbsolutos=1024;},c=>c.valor.regiones[0].multiplicidad=2,c=>c.valor.regiones[0].residual.inferior=q(1),
 c=>delete c.valor.diferencial,c=>delete c.valor.regiones[0].prueba,
]) {const c=structuredClone(base);mutate(c);assert.equal(api.verificarRaicesReales(c.peticion,c.valor,opciones),false);rechazados++;}
const periodica=casos.find(c=>c.fuente==='-7/11*sin((1)*x+(0))^1'&&c.peticion.bitsAbsolutos===32);
assert(periodica&&periodica.valor.metodo==='periodica-elemental');
for(const mutate of [c=>c.valor.primero++,c=>c.valor.indices[1]++,c=>{c.valor.indices.pop();c.valor.raices.pop();},
 c=>c.valor.multiplicidad=2,c=>c.valor.funcion='cos',c=>c.valor.anterior={inferior:q(-5),superior:q(-5)},
 c=>c.valor.posterior={inferior:q(5),superior:q(5)},c=>c.valor.pi.inferior=q(3),c=>c.peticion.expresion=leer('sin(x+1/3)')]) {
 const c=structuredClone(periodica);mutate(c);assert.equal(api.verificarRaicesReales(c.peticion,c.valor,opciones),false);rechazados++;
}
const json=v=>JSON.stringify(v,(_k,v)=>typeof v==='bigint'?v.toString():v);
const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarRaicesReales.py'],{cwd:raiz,input:json({casos,rangos}),encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024});
if(py.error||py.status!==0)throw new Error(py.error?.message??py.stderr);
const ref=JSON.parse(py.stdout);assert.equal(ref.sympy,'1.14.0');assert.equal(ref.mpmath,'1.3.0');
assert.equal(ref.results.length,casos.length);for(const r of ref.results)assert(r.sound&&r.stable2000Bits&&r.precision&&r.directedText);
assert.deepEqual(huellasFuentesCAS(herramientas),fuentes,'Sources changed during reference execution');
const informe={fecha:new Date().toISOString(),estado:'PASS',casos:casos.length,rangos:rangos.length,comparacionesDeRango:ref.rangeComparisons,certificadosAlterados:rechazados,
 precisionBits:[1,32,64,128,256,512,1024],referencia:ref,fuentes,alcance:'Exact rational multiplicities/domain holes and two high-precision independent transcendental references. Range samples are regression evidence; source-bound replay proves inclusion and root existence/completeness.'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(raiz,'tmp/cas-expansion/real-roots-reference.json'),json(informe)+'\n');console.log(json({...informe,referencia:undefined,fuentes:undefined}));
