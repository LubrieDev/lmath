const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {spawnSync}=require('node:child_process'),{buildSync}=require('esbuild');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/cold-sign-production-api.cjs');
const casos=['abs(atan(sqrt(2))-9/10)','abs(asinh(1)-4/5)','abs(atan2(1,-1)-2)',
 'abs(acoth(2)-1/2)','abs(asech(1/2)-1)','abs(acsch(-1)+4/5)'];
function sample(api,s){
 const inicio=performance.now(),texto=api.simplificarEcuaciones([s])[0],latex=api.simplificarBloqueLatex([s]),ms=performance.now()-inicio;
 return {ms,conservadaTexto:texto.includes('abs'),conservadaLatex:latex.includes('\\left|')||latex.includes('\\lvert')||latex.includes('abs')};
}
if(process.argv[2]==='--cold')console.log(JSON.stringify(sample(require(archivo),casos[Number(process.argv[3])])));
else {
 const herramientas=['tools/medirSignosFriosCAS.cjs'],fuentes=huellasFuentesCAS(herramientas);fs.mkdirSync(path.dirname(archivo),{recursive:true});
 buildSync({stdin:{contents:'export {simplificarEcuaciones,simplificarBloqueLatex} from "./src/algebra/simplificar";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:archivo});
 const api=require(archivo),resultados=[];
 for(let i=0;i<casos.length;i++){
  const cold=[];for(let k=0;k<5;k++){
   const child=spawnSync(process.execPath,[__filename,'--cold',String(i)],{cwd:raiz,encoding:'utf8',timeout:30000});assert.equal(child.status,0,child.stderr);cold.push(JSON.parse(child.stdout));
  }
  for(let k=0;k<3;k++)sample(api,casos[i]);const warm=Array.from({length:15},()=>sample(api,casos[i])),ms=warm.map(v=>v.ms).sort((a,b)=>a-b);
  assert(warm.some(v=>!v.conservadaTexto&&!v.conservadaLatex),'no successful production sample');
  resultados.push({fuente:casos[i],frio:cold,p50Ms:ms[7],p95Ms:ms[14],conservacionesCalientes:warm.filter(v=>v.conservadaTexto||v.conservadaLatex).length});
 }
 assert.deepEqual(huellasFuentesCAS(herramientas),fuentes);
 const informe={fecha:new Date().toISOString(),estado:'PASS',node:process.version,plataforma:`${process.platform}/${process.arch}`,cpu:os.cpus()[0]?.model,
  procesosFriosPorCaso:5,calentamientos:3,repeticiones:15,fuentes,resultados,
  alcance:'Sequential desktop Node, five separate fresh-process first productive calls per family; process startup and module loading excluded. Each call includes actual simplificarEcuaciones plus simplificarBloqueLatex, source admission, proof, formatting and re-reading. Warm p50/p95 after three warmups and fifteen samples. Both consumers retain their 24-ms cooperative limits; conservations are reported rather than discarded. Node measurements are not native Obsidian rendering, mobile or heap-allocation evidence.'};
 fs.writeFileSync(path.join(path.dirname(archivo),'cold-sign-production-performance.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify({...informe,fuentes:undefined},null,2));
}
