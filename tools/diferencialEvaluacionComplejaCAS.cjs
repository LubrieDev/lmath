const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/complex-evaluation-api.cjs');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs'),herramientas=['tools/diferencialEvaluacionComplejaCAS.cjs','tools/verificarEvaluacionCompleja.py'],fuentesIniciales=huellasFuentesCAS(herramientas);
const b=buildSync({stdin:{contents:'export {encerrarExpresionCompleja,verificarEvaluacionCompleja,presentarEvaluacionCompleja,leerEntradaSimbolica,literal} from "./src/CAS/api";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const api=m.exports;
const opciones={presupuesto:{bits:8192,operaciones:2000000,milisegundos:10000}};
const leer=s=>{const e=api.leerEntradaSimbolica(s,'matematico');assert(e,s);return e.expresion;};
const pedir=(fuente,precision={bitsAbsolutos:64})=>({dominio:'complejo',rama:'principal',norma:'maximo',expresion:leer(fuente),...precision});
const casos=[],guardar=(fuente,peticion)=>{
 const r=api.encerrarExpresionCompleja(peticion,opciones);assert.equal(r.estado,'calculado',`${fuente}: ${r.motivo}`);
 assert(api.verificarEvaluacionCompleja(peticion,r.valor,opciones),fuente);
 const presentacion=api.presentarEvaluacionCompleja(peticion,r.valor,{...opciones,decimales:18});assert.equal(presentacion.estado,'presentada',fuente);
 casos.push({fuente,peticion,valor:r.valor,presentacion});return r.valor;
};
const fuentes=['0','i','i^2','(1+i)/(1-i)','sqrt(-1)','sqrt(3+4*i)','sqrt(-3-4*i)',
 'abs(3+4*i)','exp(i*pi)+1','exp(-i*pi/2)','sin(pi)','cos(pi/2)','sinh(i*pi/2)',
 'ln(-1)','ln(-2)','ln(i)','ln(-i)','sqrt(-2)','cbrt(-8)','nthRoot(-2+i,5)',
 '(1+i)^(2-i)','(-1)^(1/3)','log(-2,2+i)','exp(ln(1+i))',
 'exp(i*2^-300)-1','1/(exp(i*2^-100)-1)','sqrt(-1+i*2^-300)',
 'sqrt(-1-i*2^-300)','ln(-1+i*2^-300)','ln(-1-i*2^-300)',
 'atan2(1,-1)','atan2(-1,-1)','atan2(0,-1)'];
const funciones=['exp','sin','cos','tan','cot','sec','csc','asin','acos','atan','acot','asec','acsc',
 'sinh','cosh','tanh','sech','csch','coth','asinh','acosh','atanh'];
for(const f of funciones)for(const z of ['1+2*i','-1-2*i'])fuentes.push(`${f}(${z})`);
// Exact cut values and both lateral approaches are separate reference cases.
for(const [f,z] of [['asin','2'],['asin','-2'],['acos','2'],['atan','2*i'],['atan','-2*i'],
 ['asinh','2*i'],['asinh','-2*i'],['acosh','-2'],['atanh','2'],['atanh','-2']])
 for(const offset of ['','+2^-200*(1+i)','-2^-200*(1+i)'])fuentes.push(`${f}(${z}${offset})`);
for(const fuente of fuentes)for(const bitsAbsolutos of [1,64,256,1024])guardar(fuente,pedir(fuente,{bitsAbsolutos}));
for(const bitsRelativos of [1,64,256,1024])for(const fuente of ['0','exp(i*pi)+1','i*2^-300*pi','2^300*(1+i*pi)','exp(i*2^-300)-1'])
 guardar(fuente,pedir(fuente,{bitsRelativos}));
for(const bits of [1,64,256,1024])for(const fuente of ['ln(1+i)','exp(i*2^-300)-1'])
 guardar(fuente,pedir(fuente,{bitsAbsolutos:bits,bitsRelativos:bits}));
for(const bitsRelativos of [64,256,1024])guardar('closed simultaneous values',{
 ...pedir('ln(z)+sqrt(w)+u^n',{bitsRelativos}),sustituciones:[['z','-1-i*2^-200'],['w','3+4*i'],['u','1+i'],['n','2']].map(([simbolo,v])=>({simbolo,valor:leer(v)}))});
for(const bitsAbsolutos of [64,1024])guardar('source-selected real algebraic leaf',{
 dominio:'complejo',rama:'principal',norma:'maximo',bitsAbsolutos,
 expresion:api.literal({clase:'algebraico',valor:{polinomio:[{n:-2n,d:1n},{n:0n,d:1n},{n:1n,d:1n}],a:{n:-2n,d:1n},b:{n:-1n,d:1n}}})});
const falsos=[];
const base=casos.find(c=>c.fuente==='ln(i)'&&c.peticion.bitsAbsolutos===64);
for(const [nombre,modificar] of [
 ['wide maximum norm',c=>{c.valor.real={inferior:{n:-1n,d:1n},superior:{n:1n,d:1n}};}],
 ['invented final precision',c=>{c.peticion.bitsAbsolutos=1024;c.valor.bitsAbsolutos=1024;}],
 ['relative scale cannot use maximum upper endpoint',c=>{delete c.peticion.bitsAbsolutos;delete c.valor.bitsAbsolutos;c.peticion.bitsRelativos=64;c.valor.bitsRelativos=64;c.valor.real={inferior:{n:-1n,d:1n},superior:{n:1n,d:1n}};}],
]){
 const c=structuredClone(base);delete c.presentacion;c.fuente=nombre;modificar(c);
 assert.equal(api.verificarEvaluacionCompleja(c.peticion,c.valor,opciones),false,nombre);falsos.push(c);
}
let alterados=0;
for(const mutate of [c=>{c.valor.imaginaria=c.valor.real;},c=>{c.peticion.expresion=leer('ln(-i)');},
 c=>{c.valor.rama='otra';},c=>{c.valor.certificado.hijos=[];},c=>{c.valor.certificado.testigos[0].valor.bitsAbsolutos=1;}]){
 const c=structuredClone(base);mutate(c);assert.equal(api.verificarEvaluacionCompleja(c.peticion,c.valor,opciones),false);alterados++;
}
const indefinidas=['ln(0)','0*ln(0)','ln(0)^0','0^0','0^-1','0^(1/3)','1/(i-i)','log(2,1)',
 'atan(i)','atan(-i)','atanh(1)','atanh(-1)','asec(0)','acsc(0)','tan(pi/2)','sec(3*pi/2)',
 'cot(pi)','csc(0)','tanh(i*pi/2)','csch(0)','atan2(0,0)','atan2(i,1)'];
for(const s of indefinidas)assert.equal(api.encerrarExpresionCompleja(pedir(s),opciones).estado,'no-soportado',s);
assert.equal(api.encerrarExpresionCompleja(pedir('ln(1+i)'),{cancelado:()=>true}).estado,'cancelado');
assert.equal(api.encerrarExpresionCompleja(pedir('ln(1+i)'),{presupuesto:{operaciones:1}}).estado,'presupuesto');
const json=v=>JSON.stringify(v,(_k,v)=>typeof v==='bigint'?v.toString():v);
const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarEvaluacionCompleja.py'],{cwd:raiz,input:json([...casos,...falsos]),encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024});
if(py.error||py.status!==0)throw new Error(py.error?.message??py.stderr);
const ref=JSON.parse(py.stdout);assert.equal(ref.mpmath,'1.3.0');assert.equal(ref.sympy,'1.14.0');assert.equal(ref.results.length,casos.length+falsos.length);
ref.results.forEach((v,i)=>{
 const c=[...casos,...falsos][i];assert(v.insideOrExactAtOraclePrecision&&v.stableAbsolute2000Bits,`source reference ${i}: ${c.fuente} ${json(c.peticion)}`);
 assert.equal(v.finalWidthCertified,i<casos.length,`final width ${i}: ${c.fuente}`);assert(v.presentationCertified,`directed presentation ${i}`);
});
assert.deepEqual(huellasFuentesCAS(herramientas),fuentesIniciales,'Reference sources changed during the run');
const informe={fecha:new Date().toISOString(),estado:'PASS',casos:casos.length,expresiones:fuentes.length,precisionBits:[1,64,256,1024],precisionesFalsificadas:falsos.length,certificadosAlterados:alterados,dominiosRechazados:indefinidas.length,
 referencia:{proveedor:`mpmath ${ref.mpmath}, SymPy ${ref.sympy}`,bits:ref.referenceBits,alcance:'Original source-AST principal complex numerical regression, not proof. Exact cut values and lateral approaches. Python Fraction independently checks final maximum-norm absolute OR relative width and actual presentation text. Singleton agreement uses an explicit 2^-2000 oracle tolerance. Kernel replay supplies enclosure evidence. No host, mobile or root-completeness claim.'},
 fuentes:fuentesIniciales};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'complex-evaluation-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
