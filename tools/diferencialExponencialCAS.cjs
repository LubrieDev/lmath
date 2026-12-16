const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/exponential-api.cjs');
const b=buildSync({stdin:{contents:'export {encerrarExponencial,verificarEncierroExponencial,racionales} from "./src/CAS/api";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const api=m.exports;
const opciones={presupuesto:{bits:8192,operaciones:2000000,milisegundos:10000}};
const q=(n,d=1n)=>api.racionales.rac(BigInt(n),BigInt(d));
const argumentos=[q(0),q(1),q(-1),q(512),q(-512),q(256),q(-256),q(100),q(-100),q(1,1n<<100n),q(-1,1n<<100n)];
for(let n=-20;n<=20;n++)argumentos.push(q(n,7));
for(const k of [1n,2n,4n,8n,16n])for(const delta of [-1n,0n,1n])argumentos.push(q(k*1000n+delta,2000n));
const casos=[];
for(const argumento of argumentos)for(const bits of [1,64,256,1024]) {
  const r=api.encerrarExponencial(argumento,bits,opciones);
  assert.equal(r.estado,'calculado',`${argumento.n}/${argumento.d},${bits}: ${r.motivo}`);
  assert(api.verificarEncierroExponencial(argumento,r.valor,opciones),'independent certificate');
  casos.push(r.valor);
}
const p=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarExponencial.py'],{cwd:raiz,
  input:JSON.stringify(casos,(_k,v)=>typeof v==='bigint'?v.toString():v),encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024});
if(p.error||p.status!==0)throw new Error(p.error?.message??p.stderr);
const referencia=JSON.parse(p.stdout);assert.equal(referencia.mpmath,'1.3.0');assert.equal(referencia.results.length,casos.length);
referencia.results.forEach((v,i)=>{assert(v.insideAtBothPrecisions&&v.stableAbsolute2000Bits,`reference ${i}`);});
const tiempos=[];
for(const bits of [64,256,1024]) {
  const muestras=[];let operaciones=0,bitsMaximos=0;
  for(let i=0;i<25;i++) {
    const t=performance.now(),r=api.encerrarExponencial(q(7,3),bits,opciones),duracion=performance.now()-t;
    assert.equal(r.estado,'calculado');if(i>=5)muestras.push(duracion);
    operaciones=r.estadisticas.operaciones;bitsMaximos=r.estadisticas.bitsMaximos;
  }
  muestras.sort((a,b)=>a-b);tiempos.push({bits,muestras:muestras.length,p50ms:muestras[Math.floor(muestras.length*.5)],p95ms:muestras[Math.ceil(muestras.length*.95)-1],operaciones,bitsMaximos});
}
const informe={fecha:new Date().toISOString(),estado:'PASS',casos:casos.length,argumentos:argumentos.length,precisionBits:[1,64,256,1024],
  referencia:{proveedor:`mpmath ${referencia.mpmath}`,bits:referencia.referenceBits,alcance:'Numerical regression evidence; mathematical enclosure comes from independent Horner/remainder certificate checking.'},
  rendimiento:{plataforma:`${process.platform}/${process.arch}`,node:process.version,alcance:'Warm synchronous provider with its independent checker; excludes worker startup, DOM, GPU and mobile. Heap allocations not measured.',tiempos},
  bundleProveedorBytes:b.outputFiles[0].contents.length,
  fuentes:Object.fromEntries(['src/CAS/numeros/cotasExponencial.ts','src/CAS/numeros/compararElementales.ts','tools/verificarExponencial.py'].map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz,f))).digest('hex')]))};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'exponential-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
