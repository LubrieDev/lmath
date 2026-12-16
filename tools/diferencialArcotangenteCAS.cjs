const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const raiz=path.resolve(__dirname,'..');
const b=buildSync({stdin:{contents:'export {encerrarArcotangente,verificarEncierroArcotangente} from "./src/CAS/api";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module('arctangent-reference',module);m.paths=module.paths;m.filename=path.join(raiz,'tmp/arctangent-reference.cjs');m._compile(b.outputFiles[0].text,m.filename);const api=m.exports;
const opts={presupuesto:{bits:8192,operaciones:2000000,milisegundos:10000}};
function q(n,d=1n){let a=n<0n?-n:n,b=d;while(b)[a,b]=[b,a%b];return {n:n/a,d:d/a};}
const argumentos=[q(0n),q(1n,3n),q(-7n,2n),q(355n,226n),q(355n,113n),q(1n<<100n),q(1n<<1000n),q((1n<<1000n)+1n,3n),q(1n,1n<<100n),q(1n,1n<<1000n)];
argumentos.push(q(1n,2n),q(-1n,2n),q(1n),q(-1n),q(3n,4n),q(-3n,4n),q((1n<<100n)-1n,1n<<101n),q((1n<<100n)+1n,1n<<101n));
for(let j=1n;j<=32n;j++)argumentos.push(q(j*37n-521n,j*7n+1n),q(521n-j*37n,j*7n+1n));
const casos=[];
for(const argumento of argumentos)for(const bits of [1,64,256,1024]) {
 const r=api.encerrarArcotangente(argumento,bits,opts);assert.equal(r.estado,'calculado',`angle ${argumento.n}/${argumento.d},${bits}: ${r.motivo}`);
 assert(api.verificarEncierroArcotangente(argumento,r.valor,opts),'independent Horner source check');casos.push({argumento,valor:r.valor});
}
const original=casos.find(c=>c.argumento.n===1n&&c.argumento.d===3n&&c.valor.bitsAbsolutos===64),v=original.valor;
const falsos=[{argumento:original.argumento,valor:{...v,inferior:q(0n),superior:q(0n)}},
 {argumento:original.argumento,valor:{...v,inferior:v.superior,superior:v.inferior}},
 {argumento:q(4n,3n),valor:v},{argumento:original.argumento,valor:{...v,bitsAbsolutos:1024}}];
for(const c of falsos)assert(!api.verificarEncierroArcotangente(c.argumento,c.valor,opts),'kernel rejects forged enclosure');
const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarArcotangente.py'],{cwd:raiz,input:JSON.stringify([...casos,...falsos],(_k,v)=>typeof v==='bigint'?String(v):v),encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024});
if(py.error||py.status!==0)throw new Error(py.error?.message??py.stderr);
const reference=JSON.parse(py.stdout);assert.equal(reference.mpmath,'1.3.0');assert.equal(reference.results.length,casos.length+falsos.length);
reference.results.forEach((v,i)=>{assert(v.stableAbsolute2000Bits,`stable reference ${i}`);assert.equal(v.correct,i<casos.length,`numerical reference ${i}`);});
const tiempos=[];
for(const argumento of [q(1n,3n),q(1n<<100n)])for(const bits of [64,256,1024]) {
 const muestras=[];let estadisticas;
 for(let i=0;i<20;i++){const t=performance.now(),r=api.encerrarArcotangente(argumento,bits,opts),ms=performance.now()-t;assert.equal(r.estado,'calculado');if(i>=5)muestras.push(ms);estadisticas=r.estadisticas;}
 muestras.sort((a,b)=>a-b);tiempos.push({argumento,bits,muestras:15,p50ms:muestras[7],p95ms:muestras[14],...estadisticas});
}
const informe={fecha:new Date().toISOString(),estado:'PASS',casos:casos.length,argumentos:argumentos.length,certificadosFalsosRechazados:falsos.length,precisionBits:[1,64,256,1024],referencia:{proveedor:'mpmath '+reference.mpmath,bits:reference.referenceBits,alcance:'Independent rational-input arctangent numerical regression at two much higher precisions, plus exact Fraction width checks and false bounds. Finite source-bound kernel replay supplies proof, not mpmath agreement.'},rendimiento:{plataforma:`${process.platform}/${process.arch}`,node:process.version,alcance:'Warm module; full admission, reciprocal/angle-addition reduction, adaptive generation and independent finer Horner/remainder check. No arctangent result cache. Excludes worker transport, DOM, GPU/mobile and allocations; cells are reservations, not heap bytes.',tiempos},bundleReferenciaBytes:b.outputFiles[0].contents.length,fuentes:Object.fromEntries(['src/CAS/numeros/cotasArcotangente.ts','tools/verificarArcotangente.py','tools/diferencialArcotangenteCAS.cjs'].map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz,f))).digest('hex')]))};
fs.mkdirSync(path.join(raiz,'tmp/cas-expansion'),{recursive:true});const output=JSON.stringify(informe,(_k,v)=>typeof v==='bigint'?String(v):v,2)+'\n';fs.writeFileSync(path.join(raiz,'tmp/cas-expansion/arctangent-reference.json'),output);console.log(output);
