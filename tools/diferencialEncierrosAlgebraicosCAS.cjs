const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const raiz=path.resolve(__dirname,'..');
const b=buildSync({stdin:{contents:'export {encerrarNumeroAlgebraico,verificarEncierroNumeroAlgebraico} from "./src/CAS/api";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module('algebraic-reference',module);m.paths=module.paths;m.filename=path.join(raiz,'tmp/algebraic-reference.cjs');m._compile(b.outputFiles[0].text,m.filename);const api=m.exports;
const opts={presupuesto:{bits:8192,operaciones:2000000,milisegundos:10000}};
function q(n,d=1n){let a=n<0n?-n:n,b=d;while(b)[a,b]=[b,a%b];return {n:n/a,d:d/a};}
const casos=[],peticiones=[];
for(const k of [1,2,3,4,5,7])for(const [n,d] of [[0n,1n],[2n,1n],[1n,7n],[1n,1n<<80n]]) {
  peticiones.push({tipo:'radical',radicando:q(n,d),indice:k});
  if(k%2)peticiones.push({tipo:'radical',radicando:q(-n,d),indice:k});
}
const aislar=(coef,a,b)=>({tipo:'aislada',raiz:{polinomio:coef.map(n=>typeof n==='bigint'?q(n):n),a:q(a),b:q(b)}});
peticiones.push(aislar([-2n,0n,1n],1n,2n),aislar([-2n,0n,1n],-2n,-1n),
  aislar([-1n,-1n,0n,1n],1n,2n),aislar([-1n,-1n,0n,0n,0n,1n],1n,2n),
  aislar([4n,0n,-4n,0n,1n],1n,2n),aislar([0n,-1n,1n],0n,2n));
for(const bits of [20,50,100])for(const [n,d] of [[1n,1n],[-3n,7n],[5n,2n]]) {
  const eps=q(1n,1n<<BigInt(2*bits+1)),c=q(n,d),step=q(1n,1n<<BigInt(bits));
  const coef=[q(c.n*c.n*eps.d-eps.n*c.d*c.d,c.d*c.d*eps.d),q(-2n*c.n,c.d),q(1n)];
  const plus=q(c.n*step.d+step.n*c.d,c.d*step.d),minus=q(c.n*step.d-step.n*c.d,c.d*step.d);
  peticiones.push({tipo:'aislada',raiz:{polinomio:coef,a:c,b:plus}},{tipo:'aislada',raiz:{polinomio:coef,a:minus,b:c}});
}
for(const peticion of peticiones)for(const bits of [1,64,256,1024]) {
  const r=api.encerrarNumeroAlgebraico(peticion,bits,opts);
  assert.equal(r.estado,'calculado',JSON.stringify({peticion,bits,motivo:r.motivo},(_k,v)=>typeof v==='bigint'?String(v):v));
  assert(api.verificarEncierroNumeroAlgebraico(peticion,r.valor,opts),'independent source-bound checker');
  casos.push({peticion,valor:r.valor});
}
const original=casos.find(c=>c.peticion.tipo==='radical'&&c.peticion.indice===2&&c.peticion.radicando.n===2n&&c.valor.bitsAbsolutos===64);
const falsos=[
  {peticion:original.peticion,valor:{...original.valor,inferior:q(-2n),superior:q(-2n)}},
  {peticion:original.peticion,valor:{...original.valor,inferior:q(1n),superior:q(1n)}},
  {peticion:original.peticion,valor:{...original.valor,inferior:original.valor.superior,superior:original.valor.inferior}},
  {peticion:aislar([0n,-1n,1n],0n,2n),valor:{inferior:q(0n),superior:q(1n,2n),bitsAbsolutos:1}},
  {peticion:aislar([0n,-1n,1n],0n,2n),valor:{inferior:q(0n),superior:q(0n),bitsAbsolutos:64}},
];
for(const c of falsos)assert(!api.verificarEncierroNumeroAlgebraico(c.peticion,c.valor,opts),'kernel rejects forged source-bound enclosure');
const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarEncierrosAlgebraicos.py'],{cwd:raiz,input:JSON.stringify([...casos,...falsos],(_k,v)=>typeof v==='bigint'?String(v):v),encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024});
if(py.error||py.status!==0)throw new Error(py.error?.message??py.stderr);
const reference=JSON.parse(py.stdout);assert.equal(reference.sympy,'1.14.0');assert.equal(reference.results.length,casos.length+falsos.length);reference.results.forEach((v,i)=>assert.equal(v.correct,i<casos.length,`SymPy reference ${i}`));
const tiempos=[];
for(const peticion of [{tipo:'radical',radicando:q(2n),indice:2},aislar([-1n,-1n,0n,0n,0n,1n],1n,2n)])for(const bits of [64,256,1024]) {
  const muestras=[];let estadisticas;
  for(let i=0;i<20;i++) {const t=performance.now(),r=api.encerrarNumeroAlgebraico(peticion,bits,opts),ms=performance.now()-t;assert.equal(r.estado,'calculado');if(i>=5)muestras.push(ms);estadisticas=r.estadisticas;}
  muestras.sort((a,b)=>a-b);tiempos.push({peticion,bits,muestras:15,p50ms:muestras[7],p95ms:muestras[14],...estadisticas});
}
const informe={fecha:new Date().toISOString(),estado:'PASS',casos:casos.length,certificadosFalsosRechazados:falsos.length,peticiones:peticiones.length,precisionBits:[1,64,256,1024],referencia:{proveedor:'SymPy '+reference.sympy,alcance:'Independent exact rational widths, square-free Sturm counts on original (a,b] and final closed enclosure, or monotonic rational radical powers. No numerical sampling.'},rendimiento:{plataforma:`${process.platform}/${process.arch}`,node:process.version,alcance:'Warm module; full source admission, adaptive Newton/Sturm refinement and independent checking. No root result cache; excludes worker transport, DOM, GPU/mobile and allocations. Resource cells are reservations, not heap bytes.',tiempos},fuentes:Object.fromEntries(['src/CAS/numeros/cotasAlgebraico.ts','src/CAS/algebra/sistemaPolinomico.ts','tools/verificarEncierrosAlgebraicos.py','tools/diferencialEncierrosAlgebraicosCAS.cjs'].map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz,f))).digest('hex')]))};
fs.mkdirSync(path.join(raiz,'tmp/cas-expansion'),{recursive:true});const output=JSON.stringify(informe,(_k,v)=>typeof v==='bigint'?String(v):v,2)+'\n';fs.writeFileSync(path.join(raiz,'tmp/cas-expansion/algebraic-enclosure-reference.json'),output);console.log(output);
