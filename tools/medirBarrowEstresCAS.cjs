/* Sequential fresh desktop Node processes. Compilation/loading is not timed. */
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const {buildSync}=require('esbuild'),{spawnSync}=require('node:child_process');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const root=path.resolve(__dirname,'..'),folder=path.join(root,'tmp/cas-stress');
const cases=[];
for(const source of [String.raw`\int_0^{0.0000000001} exp(x) dx`,String.raw`\int_0^{pi} (1+18/10^12)*sin(x) dx`,String.raw`\int_0^1 sin((1+18/10^12)*x) dx`,String.raw`\int_{1.5}^{3.5} 8.75/((3.5^3.5-1.5^3.5)*x^(-2.5)) dx`])
 for(const operation of ['area','operator','barrow'])cases.push({operation,source});
for(const [primitiva,integrando,inferior,superior,propuesta] of [
 ['-cos(x)','sin(x)','0','pi','2'],['exp(x)','exp(x)','0','1/10^10','0'],
 ['-(1+18/10^12)*cos(x)','(1+18/10^12)*sin(x)','0','pi','2'],
 ['40*x^(7/2)/(343*sqrt(14)-27*sqrt(6))','8.75/((3.5^3.5-1.5^3.5)*x^(-2.5))','1.5','3.5','5/2'],
 ['6/(x^(1/2)*(2*sqrt(6)-6*sqrt(2)))','-0.25/((6^(-0.5)-2^(-0.5))*x^1.5)','2','6','1/2'],
])cases.push({operation:'endpoint-proof',request:{primitiva,integrando,inferior,superior,propuesta}});
if(process.argv[2]==='child'){
 const c=cases[Number(process.argv[3])];assert(c);
 const code=buildSync({stdin:{contents:`export {verificarValorBarrowTexto} from './src/CAS/api';export {evaluarArea} from './src/host/analysis/areaIntegral';export {integralOperadorLatex,integralPrimitivaLatex} from './src/solver/integral';`,resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false}).outputFiles[0].text;
 const m=new Module(path.join(root,'tools/.barrow-bench.cjs'),module);m.paths=module.paths;m._compile(code,m.id);const api=m.exports;
 const call=()=>c.operation==='area'?api.evaluarArea(c.source):c.operation==='operator'?api.integralOperadorLatex(c.source):c.operation==='barrow'?api.integralPrimitivaLatex(c.source):api.verificarValorBarrowTexto(c.request);
 const state=r=>r===null?'unsupported':typeof r==='string'?'text':r.estado??r.tipo;
 let start=performance.now();const first=call(),cold=performance.now()-start,warm=[],states={};
 for(let i=0;i<3;i++)call();
 for(let i=0;i<21;i++){start=performance.now();const r=call();warm.push(performance.now()-start);const s=state(r);states[s]=(states[s]??0)+1;}
 warm.sort((a,b)=>a-b);
 console.log(JSON.stringify({...c,coldMs:cold,coldState:state(first),warmP50Ms:warm[10],warmP95Ms:warm[19],warmMinMs:warm[0],warmMaxMs:warm[20],warmStates:states}));
}else{
 const sources=huellasFuentesCAS(['tools/medirBarrowEstresCAS.cjs']),rows=[];
 for(let i=0;i<cases.length;i++){
  const child=spawnSync(process.execPath,[__filename,'child',String(i)],{cwd:root,encoding:'utf8',timeout:60000,maxBuffer:1024*1024});
  if(child.error||child.status!==0)throw Error(child.error?.message??child.stderr);
  rows.push(JSON.parse(child.stdout));
 }
 assert.deepEqual(huellasFuentesCAS(['tools/medirBarrowEstresCAS.cjs']),sources);
 fs.mkdirSync(folder,{recursive:true});
 const result={fecha:new Date().toISOString(),estado:'PASS',node:process.version,platform:process.platform,fuentes:sources,rows,
  scope:'Sequential desktop Node, one fresh process per operation/input; first operation excludes esbuild, module loading and parsing by the harness. Consumers include their own parsing and caches. Three warmups, 21 warm samples, nearest-rank p50/p95. No transport, painting, Obsidian lifecycle or mobile evidence; no universal latency gate.'};
 fs.writeFileSync(path.join(folder,'performance.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(rows,null,2));
}
