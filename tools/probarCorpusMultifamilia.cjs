const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),crypto=require('node:crypto');
const {build}=require('esbuild');
const root=path.resolve(__dirname,'..'),destination=path.resolve(root,process.argv[2]||`tmp/corpus-multifamilia-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
if(!destination.startsWith(path.join(root,'tmp')+path.sep)||fs.existsSync(destination))throw Error('Select a new report under tmp/');
(async()=>{
 const b=await build({absWorkingDir:root,stdin:{contents:'export * from "./tests/referencia/corpus-multifamilia"; export {leerEntradaSimbolica,extraerIntegral} from "./src/CAS/api";',resolveDir:root,loader:'ts'},bundle:true,write:false,metafile:true,platform:'node',format:'cjs',plugins:[{name:'block-reserved',setup(b){b.onLoad({filter:/[\\/]3d[\\/]/i},()=>{throw Error('Reserved source blocked');});}}]});
 const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex');
 const sources=Object.keys(b.metafile.inputs).filter(f=>!f.startsWith('node_modules/')&&!f.startsWith('<')).map(file=>({file,sha256:hash(file)}));
 const m=new Module(path.join(root,'tests/memory-multifamily.cjs'),module);m.paths=module.paths;m._compile(b.outputFiles[0].text,m.id);
 const seed=Number(process.env.LMATH_CORPUS_SEED??20261017),count=Number(process.env.LMATH_CORPUS_SAMPLES??32),rows=[];
 const tree=s=>{const p=m.exports.leerEntradaSimbolica(s,'lmath');if(!p)throw Error('Unreadable observed expression: '+s);return p.expresion;};
 for(const c of m.exports.generarCorpusMultifamilia(seed,count)){
  const row=m.exports.observarCasoGenerado(c),o=row.observado;
  if(row.estado!=='parcial'){
   if(c.familia==='simplificacion')o.printed={original:tree(c.fuente),text:tree(o.texto),latex:tree(o.latex)};
   if(c.familia==='derivada'&&o.texto)o.printed={text:tree(o.texto),latex:tree(o.latex.split('=')[1])};
   if(c.familia==='integral'&&o.integral?.estado==='terminado'){
    const v=o.integral.vista,it=m.exports.extraerIntegral(v.operador),F=v.resultado?.match(/\\left\[([\s\S]*?)\\right\]/)?.[1];
    o.printed={operator:it?tree(it.integrandoDisplay):null,value:v.cuerpo?tree(v.cuerpo):null,primitive:F?tree(F):null};
   }
  }rows.push(row);
 }
 const byFamily={};for(const r of rows){const group=byFamily[r.caso.familia]??={casos:0,ok:0,fallo:0,parcial:0,comprobaciones:0,capas:{}};group.casos++;group[r.estado]++;group.comprobaciones+=r.comprobaciones;for(const e of r.errores)group.capas[e.capa]=(group.capas[e.capa]||0)+1;}
 for(const i of sources)if(hash(i.file)!==i.sha256)throw Error('Source changed during corpus: '+i.file);
 const report={dateUTC:new Date().toISOString(),seed,countPerGeneratedFamily:count,scope:'RAM execution of actual scalar/implicit/system/derivative/integral/vector consumers; seeded generation reuses the existing independent rational test model and separately derived formulas. Integral clocks controlled for semantics; other routes retain wall-clock budgets. Partial outcomes counted separately. No installed build, native UI/mobile, universal completeness or 3D coverage.',sources,byFamily,rows};
 fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,JSON.stringify(report,(_k,v)=>typeof v==='bigint'?String(v):typeof v==='number'&&!Number.isFinite(v)?String(v):v,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({report:path.relative(root,destination),seed,byFamily},null,2));if(rows.some(r=>r.estado==='fallo'))process.exitCode=1;
 if(process.argv.includes('--independiente')){
  const ref=destination.replace(/\.json$/,'')+'.reference.json';if(fs.existsSync(ref))throw Error('Reference output already exists');
  const run=require('node:child_process').spawnSync(process.env.LMATH_PYTHON||'python',['-B','tests/referencia/corpus-multifamilia.py'],{cwd:root,env:{...process.env,PYTHONDONTWRITEBYTECODE:'1',PYTHONPATH:process.env.PYTHONPATH||path.join(root,'tmp/e17/python')},input:JSON.stringify(report,(_k,v)=>typeof v==='bigint'?String(v):typeof v==='number'&&!Number.isFinite(v)?String(v):v),encoding:'utf8',maxBuffer:8*1024*1024});
  if(run.status)throw Error(run.error?.message||run.stderr);fs.writeFileSync(ref,run.stdout,{flag:'wx'});const result=JSON.parse(run.stdout);console.log(JSON.stringify(result));if(result.failures.length)process.exitCode=1;
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
