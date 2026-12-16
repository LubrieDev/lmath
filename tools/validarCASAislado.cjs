// Reuse the production build/native/audit tools without writing the shared main.js
// or their shared report pointers. Intended for concurrent repository sessions.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {build}=require('esbuild'),{opciones,resumir}=require('./build.cjs');
const {construirWorkerHost}=require('./workerHostCAS.cjs'),{huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),destino=path.resolve(raiz,process.env.LMATH_CAS_ISOLATED_DIR??'tmp/cas-conditioning');
if(!destino.startsWith(path.join(raiz,'tmp')+path.sep))throw new Error('Isolated output must remain under repository tmp/');
const archivo=nombre=>path.join(destino,nombre),hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const leer=nombre=>JSON.parse(fs.readFileSync(archivo(nombre),'utf8'));
const guardar=(nombre,v)=>fs.writeFileSync(archivo(nombre),JSON.stringify(v,null,2)+'\n');
async function ejecutar(modo,opcionesNativas={}){
 fs.mkdirSync(destino,{recursive:true});
 if(modo==='build'){
  const fuentes=huellasFuentesCAS(['tools/validarCASAislado.cjs','tools/build.cjs','tools/workerHostCAS.cjs','tools/probarObsidianCAS.cjs','manifest.json','styles.css']);
  const mainAntes=hash(path.join(raiz,'main.js')),worker=await construirWorkerHost();
  const resultado=await build({...opciones,write:false,metafile:true,define:{__LMATH_WORKER__:JSON.stringify(worker.outputFiles[0].text)}});
  assert.deepEqual(huellasFuentesCAS(['tools/validarCASAislado.cjs','tools/build.cjs','tools/workerHostCAS.cjs','tools/probarObsidianCAS.cjs','manifest.json','styles.css']),fuentes,'Sources changed during isolated build');
  const bytes=resultado.outputFiles.find(f=>path.basename(f.path)==='main.js').contents;
  fs.writeFileSync(archivo('main.js'),bytes);fs.writeFileSync(archivo('host-worker.js'),worker.outputFiles[0].contents);
  const resumen=resumir(resultado.metafile,bytes);resumen.worker=resumir(worker.metafile,worker.outputFiles[0].contents,'src/host/cas/worker.ts');
  guardar('summary.json',{...resumen,fecha:new Date().toISOString(),fuentes,bundlePath:archivo('main.js'),mainCompartidoAntes:mainAntes,mainCompartidoDespues:hash(path.join(raiz,'main.js'))});
  console.log(JSON.stringify({estado:'PASS',bundle:archivo('main.js'),sha256:resumen.sha256,bytes:resumen.bytes}));return;
 }
 const b=leer('summary.json');for(const [f,h]of Object.entries(b.fuentes))assert.equal(hash(path.join(raiz,f)),h,'Stale isolated build: '+f);
 assert.equal(hash(archivo('main.js')),b.sha256);
 if(modo==='native'){
  const copiar=fs.promises.copyFile,escribir=fs.promises.writeFile,mainAntes=hash(path.join(raiz,'main.js'));
  fs.promises.copyFile=async(origen,dest,...args)=>{
   const fuente=path.resolve(origen)===path.join(raiz,'main.js')?archivo('main.js'):origen;
   await copiar(fuente,dest,...args);
   if(['manifest.json','styles.css'].includes(path.basename(origen)))assert.equal(hash(dest),b.fuentes[path.basename(origen)],'Copied native resource changed');
  };
  fs.promises.writeFile=(dest,...args)=>escribir(path.resolve(dest)===path.join(raiz,'tmp/native/browser.json')?archivo('native-browser.json'):dest,...args);
  try{await require('./probarObsidianCAS.cjs').ejecutar(opcionesNativas);}
  finally{fs.promises.copyFile=copiar;fs.promises.writeFile=escribir;}
  const n=leer('native-browser.json');assert.equal(n.bundleSha256,b.sha256);assert.equal(n.estado,'PASS');
  guardar('native-isolation.json',{fecha:new Date().toISOString(),bundlePath:archivo('main.js'),mainCompartidoAntes:mainAntes,mainCompartidoDespues:hash(path.join(raiz,'main.js')),escriturasMainCompartido:0});return;
 }
 if(modo==='audit'){
  const leerArchivo=fs.readFileSync,escribirArchivo=fs.writeFileSync;
  const rutas=new Map([[path.join(raiz,'main.js'),archivo('main.js')],
   [path.join(raiz,'tmp/native/browser.json'),archivo('native-browser.json')],
   [path.join(raiz,'tmp/bundle/summary.json'),archivo('summary.json')]]);
  fs.readFileSync=(p,...args)=>leerArchivo(typeof p==='string'?(rutas.get(path.resolve(p))??p):p,...args);
  fs.writeFileSync=(p,...args)=>escribirArchivo(typeof p==='string'&&path.resolve(p)===path.join(raiz,'tmp/cas-expansion/numeric-evidence-audit.json')?archivo('evidence-audit.json'):p,...args);
  try{require('./auditarEvidenciasNumericasCAS.cjs');}
  finally{fs.readFileSync=leerArchivo;fs.writeFileSync=escribirArchivo;}
  const r=leer('evidence-audit.json');guardar('evidence-audit.json',{...r,bundlePath:archivo('main.js'),mainCompartidoActual:hash(path.join(raiz,'main.js')),
   aislamiento:leer('native-isolation.json'),alcance:'Full source/reference/native/analyzed identity audit of the isolated CAS candidate bundle. The production main.js and shared report pointers were not written. Existing native and performance scope limits still apply; no 3D files or commands are part of this workflow.'});return;
 }
 throw new Error('Uso: node tools/validarCASAislado.cjs build|native|audit');
}
if(require.main===module)ejecutar(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={ejecutar};
