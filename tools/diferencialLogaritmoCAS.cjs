const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/logarithm-api.cjs');
const b=buildSync({stdin:{contents:'export {encerrarLogaritmo,verificarEncierroLogaritmo,racionales} from "./src/CAS/api";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const api=m.exports;
const opciones={presupuesto:{bits:8192,operaciones:2000000,milisegundos:10000}};
const q=(n,d=1n)=>api.racionales.rac(BigInt(n),BigInt(d));
const argumentos=[q(1),q(2),q(1,2),q(1,1n<<4096n),q(1n<<4096n),q((1n<<4096n)+1n,3)];
for(let n=1;n<=40;n++)argumentos.push(q(n,7));
for(const k of [1n,2n,4n,8n,16n,256n])for(const delta of [-1n,0n,1n])argumentos.push(q(k*1000n+delta,1000n));
for(const bits of [10n,50n,100n,300n,1000n])for(const signo of [-1n,1n])argumentos.push(q((1n<<bits)+signo,1n<<bits));
const casos=[];
for(const argumento of argumentos)for(const bits of [1,64,256,1024]) {
  const r=api.encerrarLogaritmo(argumento,bits,opciones);
  assert.equal(r.estado,'calculado',`${argumento.n}/${argumento.d},${bits}: ${r.motivo}`);
  assert(api.verificarEncierroLogaritmo(argumento,r.valor,opciones),'independent certificate');casos.push(r.valor);
}
const p=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarLogaritmo.py'],{cwd:raiz,
  input:JSON.stringify(casos,(_k,v)=>typeof v==='bigint'?v.toString():v),encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024});
if(p.error||p.status!==0)throw new Error(p.error?.message??p.stderr);
const referencia=JSON.parse(p.stdout);assert.equal(referencia.mpmath,'1.3.0');assert.equal(referencia.results.length,casos.length);
referencia.results.forEach((v,i)=>assert(v.insideAtBothPrecisions&&v.stableAbsolute2000Bits,`reference ${i}`));
const tiempos=[];
for(const bits of [64,256,1024])for(const modo of ["generation-and-check","cached-proof"]) {
  const muestras=[];let operaciones=0,bitsMaximos=0;
  for(let i=0;i<25;i++) {
    const argumento=modo==="cached-proof"?q(7,3):q(7000000n+BigInt(i),3000000n);
    const t=performance.now(),r=api.encerrarLogaritmo(argumento,bits,opciones),duracion=performance.now()-t;
    assert.equal(r.estado,'calculado');if(i>=5)muestras.push(duracion);
    operaciones=r.estadisticas.operaciones;bitsMaximos=r.estadisticas.bitsMaximos;
  }
  muestras.sort((a,b)=>a-b);tiempos.push({bits,modo,muestras:muestras.length,p50ms:muestras[Math.floor(muestras.length*.5)],p95ms:muestras[Math.ceil(muestras.length*.95)-1],operaciones,bitsMaximos});
}
const informe={fecha:new Date().toISOString(),estado:'PASS',casos:casos.length,argumentos:argumentos.length,precisionBits:[1,64,256,1024],
  referencia:{proveedor:`mpmath ${referencia.mpmath}`,bits:referencia.referenceBits,alcance:'Independent numerical regression; finite Horner/remainder certificate supplies enclosure evidence.'},
  rendimiento:{plataforma:`${process.platform}/${process.arch}`,node:process.version,alcance:'Separate uncached generation/checking near 7/3 and warm proof-cache lookup at 7/3. Source admission/endpoints remain resource-checked; excludes worker startup, DOM, GPU/mobile and allocations.',tiempos},
  bundleReferenciaBytes:b.outputFiles[0].contents.length,alcanceBundle:'Isolated facade exports including rational helper namespace and shared exact machinery; not incremental production cost.',
  fuentes:Object.fromEntries(['src/CAS/numeros/cotasLogaritmo.ts','src/CAS/numeros/compararElementales.ts','src/CAS/consumidores/elementalTexto.ts','tools/verificarLogaritmo.py'].map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz,f))).digest('hex')]))};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'logarithm-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
