const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),herramientas=['tools/diferencialInversasHiperbolicasCAS.cjs','tools/verificarInversasHiperbolicas.py','tools/verificarEvaluacionCompleja.py'];
const fuentes=huellasFuentesCAS(herramientas),archivo=path.join(raiz,'tmp/cas-expansion/reciprocal-hyperbolic-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api";export {compilarNativo} from "./src/algebra/compilador";export {compilarExpresion} from "./src/algebra/evaluador";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const leer=s=>{const r=a.leerEntradaSimbolica(s,'matematico');assert(r,s);return r.expresion;};
const opt={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000,celdas:2000000}};
const casos=[];
for(const fuente of ['acoth(2)','acoth(-2)','asech(1/2)','asech(1)','acsch(2)','acsch(-2)',
 'acoth(1+2^-200)','acoth(-1-2^-200)','acoth(2^200)','asech(2^-200)',
 'asech(1-2^-200)','acsch(2^-200)','acsch(-2^-200)','acsch(2^200)',
 'acoth(exp(2))','asech(exp(-2))','acsch(sqrt(2))','acsch(ln(2))'])
 for(const bits of [1,64,256,1024]) {
  const peticion={dominio:'real',expresion:leer(fuente),bitsAbsolutos:bits},r=a.encerrarExpresionReal(peticion,opt);
  assert.equal(r.estado,'calculado',fuente+': '+r.motivo);assert(a.verificarEvaluacionReal(peticion,r.valor,opt));casos.push({fuente,peticion,valor:r.valor});
 }
for(const fuente of ['acoth(2^200)','asech(1-2^-200)','acsch(-2^-200)','asech(1)'])for(const bitsRelativos of [64,256]){
 const peticion={dominio:'real',expresion:leer(fuente),bitsRelativos},r=a.encerrarExpresionReal(peticion,opt);
 assert.equal(r.estado,'calculado',fuente+': '+r.motivo);assert(a.verificarEvaluacionReal(peticion,r.valor,opt));casos.push({fuente,peticion,valor:r.valor});
}
for(const f of ['acoth','asech','acsch']) {
 const peticion={dominio:'real',expresion:leer(`${f}(x)`),bitsRelativos:128,
  sustituciones:[{simbolo:'x',valor:leer(f==='acoth'?'-3/2':'1/3')}]};
 const r=a.encerrarExpresionReal(peticion,opt);assert.equal(r.estado,'calculado');assert(a.verificarEvaluacionReal(peticion,r.valor,opt));casos.push({fuente:f+' substitution',peticion,valor:r.valor});
}
let falsificaciones=0;
for(const c of [0,1,4,5,8,9,16,17].map(i=>casos[i])) {
 const alterada=structuredClone(c.valor);alterada.inferior.n+=1n;
 assert.equal(a.verificarEvaluacionReal(c.peticion,alterada,opt),false);falsificaciones++;
 assert.equal(a.verificarEvaluacionReal({...c.peticion,expresion:leer('acsch(7)')},c.valor,opt),false);falsificaciones++;
}
// Exact binary64 rationalization: decimal printing would lose subnormal bits.
function doble(x){if(!Number.isFinite(x))return null;const v=new DataView(new ArrayBuffer(8));v.setFloat64(0,x);const h=v.getBigUint64(0),e=Number((h>>52n)&2047n),p=e?e-1023-52:-1074;
 let n=(h&((1n<<52n)-1n))+(e?1n<<52n:0n),d=1n;if(h>>63n)n=-n;if(p<0)d<<=BigInt(-p);else n<<=BigInt(p);return a.racionales.rac(n,d);}
const nativos=[],simbolicos=[];
for(const f of ['acoth','asech','acsch']){
 const alt=a.compilarExpresion(`${f}(x)`),nat=a.compilarNativo(`${f}(x)`,['x'],([x])=>alt({x}));assert(nat);
 for(const x of [-Number.MAX_VALUE,-3,-1-Number.EPSILON,-1,-.5,-Number.MIN_VALUE,-0,0,Number.MIN_VALUE,2**-1022,2**-200,.25,.5,1-Number.EPSILON/2,1,1+Number.EPSILON,2,3,Number.MAX_VALUE,NaN,Infinity,-Infinity]){
  const valores=[nat(x),alt({x}),a.fichaDe(f).evaluar([x])];assert(valores.every(v=>typeof v==='number'));
  nativos.push({funcion:f,x:doble(x),entrada:String(x),valores:valores.map(v=>({q:doble(v),nan:Number.isNaN(v)}))});
 }
 const ficha=a.fichaDe(f),x=a.simbolo('x');simbolicos.push({funcion:f,derivada:ficha.derivada([x],0),primitiva:ficha.primitiva([x])});
}
const json=v=>JSON.stringify(v,(_k,v)=>typeof v==='bigint'?String(v):v);
const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarInversasHiperbolicas.py'],{cwd:raiz,input:json({casos,nativos,simbolicos}),encoding:'utf8',timeout:180000,maxBuffer:1024*1024});
if(py.error||py.status!==0)throw new Error(py.error?.message??py.stderr);const r=JSON.parse(py.stdout);assert.equal(r.estado,'PASS');
assert.deepEqual(huellasFuentesCAS(herramientas),fuentes);
const informe={fecha:new Date().toISOString(),...r,falsificaciones,fuentes,alcance:'Real-only reciprocal inverses. Independent mpmath source-AST values at two precisions, Fraction final widths, exact binary64 inputs and relative/ulp tolerances, and SymPy derivative/primitive identities on every connected real component. Numerical comparisons supplement source-bound certificate replay; no complex admission or mobile performance claim.'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'reciprocal-hyperbolic-reference.json'),json(informe)+'\n');console.log(json({...informe,fuentes:undefined}));
