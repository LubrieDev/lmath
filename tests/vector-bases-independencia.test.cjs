// Fault injection is confined to an in-memory test bundle. The actual linear
// verifier is retained; no production hooks or altered source files are needed.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const { plazoSeguridad } = require('./plazoSeguridad.cjs');
const {build}=require('esbuild'),root=path.resolve(__dirname,'..');
const defs=[['u','8','13'],['v','1','2'],['w','3','5']].map(([nombre,x,y],indice)=>({indice,nombre,genero:'vector',par:{x,y,valor:null}}));
for(const [kind,alteration]of [
 ['particular','return {...s,particular:[{n:0n,d:1n},s.particular[1]]};'],
 ['reduced-matrix','return {...s,certificado:{...s.certificado,reducida:[[...s.certificado.reducida[0].map(()=>({n:0n,d:1n}))],...s.certificado.reducida.slice(1)]}};'],
 ['pivots','return {...s,certificado:{...s.certificado,pivotes:[1,0]}};'],
 ['throw','throw new Error("injected provider bug");'],
 ['late-cancellation','linearFaultReached=true; return s;'],
 ['late-budget','linearFaultReached=true; return s;'],
])test('basis consumer rejects altered linear provider: '+kind,async()=>{
 const b=await build({absWorkingDir:root,stdin:{contents:'export {resolverOperacionesVectoriales} from "./src/vector/operacionesVector"; export {linearFaultReached} from "./src/CAS/algebra/lineal";',resolveDir:root,loader:'ts'},bundle:true,write:false,metafile:true,platform:'node',format:'cjs',plugins:[{name:'linear-test-fault',setup(b){
  b.onLoad({filter:/[\\/]3d[\\/]/i},()=>{throw Error('Reserved source refused');});
  b.onLoad({filter:/CAS[\\/]algebra[\\/]lineal\.ts$/},args=>{
   const source=fs.readFileSync(args.path,'utf8'),signature='export function resolverLinealExacto(';
   assert.equal(source.split(signature).length,2,'exactly one existing provider');
   return{loader:'ts',contents:source.replace(signature,'function resolverLinealOriginal(')+`\nexport let linearFaultReached=false; export function resolverLinealExacto(...args: Parameters<typeof resolverLinealOriginal>): ReturnType<typeof resolverLinealOriginal> { const s=resolverLinealOriginal(...args); if(s.estado!=="demostrada"||s.tipo!=="unica")return s; ${alteration} }`};
  });
 }}]});
 const output=Object.values(b.metafile.outputs)[0];assert.deepEqual(Object.entries(output.inputs).filter(([f,v])=>/node_modules\/(mathjs|obsidian)\//.test(f)&&v.bytesInOutput>0),[]);
 const m=new Module('basis-fault-'+kind,module);m.require=id=>{throw Error('Unexpected runtime dependency '+id);};m._compile(b.outputFiles[0].text,path.join(root,'tmp/basis-fault-memory.cjs'));
 const options=kind==='late-cancellation'?{reloj:()=>0,cancelado:()=>m.exports.linearFaultReached}
  :kind==='late-budget'?{reloj:()=>m.exports.linearFaultReached?plazoSeguridad(24):0}:{reloj:()=>0};
 const run=()=>m.exports.resolverOperacionesVectoriales(defs,[{indice:3,texto:'coords(u,(v,w))'}],options);
 if(kind==='throw'){assert.throws(run,/injected provider bug/);return;}
 const r=run();assert.equal(r.coordenadas.size,0);assert.equal(r.operaciones.size,0);
 const motivo=kind==='late-cancellation'?'cancelado':kind==='late-budget'?'presupuesto':'verificacion-fallida';
 assert.deepEqual(r.incidencias,[{indice:3,motivo}]);
});
