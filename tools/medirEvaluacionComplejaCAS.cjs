const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {spawnSync}=require('node:child_process'),{buildSync}=require('esbuild');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/numeric-performance-api.cjs');
const casos=[
 ['real','atan2(1,-1)',{bitsAbsolutos:64}],
 ['real','atan2(-2^-1000,-1)',{bitsAbsolutos:1024}],
 ['real','atan2(2^-300,exp(1))',{bitsRelativos:256}],
 ['complejo','ln(-1-i*2^-300)',{bitsAbsolutos:64}],
 ['complejo','sqrt(-1-i*2^-300)',{bitsAbsolutos:256}],
 ['complejo','(1+i)^(2-i)',{bitsAbsolutos:64}],
 ['complejo','asin(1+2*i)',{bitsAbsolutos:64}],
 ['complejo','atanh(2)',{bitsAbsolutos:256}],
 ['complejo','exp(i*2^-300)-1',{bitsRelativos:256}],
 ['complejo','i*2^-300*pi',{bitsRelativos:1024}],
 ['complejo','ln(1+i)',{bitsAbsolutos:1024}],
 ['complejo','ln(z)+sqrt(w)',{bitsRelativos:256},[['z','-1-i*2^-200'],['w','3+4*i']]],
];
const presupuesto={bits:8192,operaciones:2000000,milisegundos:10000};
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const files=()=>huellasFuentesCAS(['tools/medirEvaluacionComplejaCAS.cjs']);
function preparar(api,[dominio,fuente,precision,values]){
 const leer=s=>{const r=api.leerEntradaSimbolica(s,'matematico');assert(r,s);return r.expresion;};
 const p={dominio,expresion:leer(fuente),...precision,...(dominio==='complejo'?{rama:'principal',norma:'maximo'}:{}),
 ...(values?{sustituciones:values.map(([simbolo,v])=>({simbolo,valor:leer(v)}))}:{})};
 return {p,evaluar:dominio==='real'?api.encerrarExpresionReal:api.encerrarExpresionCompleja};
}
function sample(api,caso,presentar=false){
 const {p,evaluar}=preparar(api,caso),r=new api.RecursosExactos({presupuesto});
 const inicio=performance.now(),v=evaluar(p,{recursos:r});
 let display;if(presentar&&v.estado==='calculado')display=api.presentarEvaluacionCompleja(p,v.valor,{recursos:r,decimales:18});
 const ms=performance.now()-inicio;
 assert.equal(v.estado,'calculado',`${caso[1]}: ${v.motivo}`);if(presentar)assert.equal(display.estado,'presentada',display.motivo);
 return {ms,estadisticas:{...r.estadisticas},bitsTrabajo:v.valor.bitsTrabajo};
}
if(process.argv[2]==='--cold'){
 const api=require(archivo),i=Number(process.argv[3]);
 console.log(JSON.stringify(sample(api,casos[i],process.argv[4]==='presentation')));
}else{
 fs.mkdirSync(path.dirname(archivo),{recursive:true});const antes=files();
 buildSync({stdin:{contents:'export {encerrarExpresionReal,encerrarExpresionCompleja,presentarEvaluacionCompleja,leerEntradaSimbolica} from "./src/CAS/api"; export {RecursosExactos} from "./src/CAS/transformar/exactos/recursos";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:archivo});
 const api=require(archivo),resultados=[];
 for(let i=0;i<casos.length;i++)for(const presentar of casos[i][0]==='complejo'?[false,true]:[false]){
  const child=spawnSync(process.execPath,[__filename,'--cold',String(i),presentar?'presentation':'evaluation'],{cwd:raiz,encoding:'utf8',timeout:30000});
  assert.equal(child.status,0,child.stderr);const frio=JSON.parse(child.stdout);
  for(let k=0;k<3;k++)sample(api,casos[i],presentar);
  const warm=Array.from({length:15},()=>sample(api,casos[i],presentar)),ms=warm.map(v=>v.ms).sort((a,b)=>a-b);
  resultados.push({dominio:casos[i][0],fuente:casos[i][1],precision:casos[i][2],sustituciones:casos[i][3],presentacion:presentar,
   frioMs:frio.ms,p50Ms:ms[7],p95Ms:ms[14],estadisticas:warm.at(-1).estadisticas,bitsTrabajo:warm.at(-1).bitsTrabajo});
 }
 assert.deepEqual(files(),antes,'Measured sources changed during sequential benchmark');
 const informe={fecha:new Date().toISOString(),estado:'PASS',node:process.version,plataforma:`${process.platform}/${process.arch}`,cpu:os.cpus()[0]?.model,
  presupuesto,calentamientos:3,repeticiones:15,
  alcance:'Sequential desktop Node. Cold = first numerical call in a fresh child process; process startup, module load and parsing excluded. Warm = in-process proof caches/JIT. Full admission, adaptive generation and independent tree replay included; presentation rows add a second replay plus directed decimal text/LaTeX, sharing the same session. No whole-expression result cache. Excludes worker transport/startup, DOM/MathJax, mobile/GPU and heap allocation bytes. Celdas means resource reservations. Explicit research budgets do not change any production deadline.',
  fuentes:antes,resultados};
 fs.writeFileSync(path.join(path.dirname(archivo),'complex-evaluation-performance.json'),JSON.stringify(informe,null,2)+'\n');console.table(resultados.map(({fuente,dominio,precision,presentacion,frioMs,p50Ms,p95Ms})=>({dominio,fuente,precision:JSON.stringify(precision),presentacion,frioMs,p50Ms,p95Ms})));
}
