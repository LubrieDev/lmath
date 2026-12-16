const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {spawnSync}=require('node:child_process'),{buildSync}=require('esbuild');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/roots-performance-api.cjs');
const casos=[
 ['kernel','exp(x)-2',0,1,32],['kernel','cos(x)-x',0,1,64],['kernel','exp(x)-2',0,1,1024],
 ['kernel','(x^2-2)^2',-2,2,128],['kernel','(x-1)*(x-1-2^-80)',0,2,128],
 ['texto','exp(x)-2'],['texto','cos(x)-x'],['texto','(x-1)^2'],['texto','0/(x^2-2)'],
 ['texto','sin(x)'],['texto','cos(x)'],['texto','sin(x)^2'],
 ['host','exp(x)-2'],['host','(x-1)^2'],
];
function sample(api,c){
 const p=c[0]==='kernel'?{dominio:'real',expresion:api.leerEntradaSimbolica(c[1],'matematico').expresion,variable:'x',intervalo:{inferior:{n:BigInt(c[2]),d:1n},superior:{n:BigInt(c[3]),d:1n}},bitsAbsolutos:c[4]}:null;
 const presupuesto=c[0]==='kernel'?{bits:8192,operaciones:2000000,milisegundos:10000}:undefined;
 const r=new api.RecursosExactos({presupuesto}),inicio=performance.now();
 const v=p?api.resolverRaicesReales(p,{recursos:r}):c[0]==='texto'?api.resolverRaicesTexto(c[1],{recursos:r}):api.calcularCASHost({tipo:'raices-panel',source:c[1]},2000,{recursos:r});
 const ms=performance.now()-inicio;assert.equal(v.estado,c[0]==='host'?'terminado':'calculado',`${c[1]}: ${v.motivo}`);
 const valor=v.valor??v.vista;assert.equal(valor.completitud,'completa-en-intervalo');
 return {ms,estadisticas:{...r.estadisticas},completitud:valor.completitud};
}
if(process.argv[2]==='--cold')console.log(JSON.stringify(sample(require(archivo),casos[Number(process.argv[3])])));
else {
 const fuentes=huellasFuentesCAS(['tools/medirRaicesRealesCAS.cjs']);fs.mkdirSync(path.dirname(archivo),{recursive:true});
 buildSync({stdin:{contents:'export {resolverRaicesReales,resolverRaicesTexto,leerEntradaSimbolica} from "./src/CAS/api";export {calcularCASHost} from "./src/host/cas/calcular";export {RecursosExactos} from "./src/CAS/transformar/exactos/recursos";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:archivo});
 const api=require(archivo),resultados=[];
 for(let i=0;i<casos.length;i++) {
  const c=casos[i],child=spawnSync(process.execPath,[__filename,'--cold',String(i)],{cwd:raiz,encoding:'utf8',timeout:30000});assert.equal(child.status,0,child.stderr);
  const cold=JSON.parse(child.stdout);for(let k=0;k<3;k++)sample(api,c);
  const warm=Array.from({length:15},()=>sample(api,c)),ms=warm.map(v=>v.ms).sort((a,b)=>a-b);
  resultados.push({ruta:c[0],fuente:c[1],bits:c[4]??32,frioMs:cold.ms,p50Ms:ms[7],p95Ms:ms[14],estadisticas:warm.at(-1).estadisticas});
 }
 assert.deepEqual(huellasFuentesCAS(['tools/medirRaicesRealesCAS.cjs']),fuentes);
 const informe={fecha:new Date().toISOString(),estado:'PASS',node:process.version,plataforma:`${process.platform}/${process.arch}`,cpu:os.cpus()[0]?.model,
  calentamientos:3,repeticiones:15,fuentes,resultados,
  alcance:'Sequential desktop Node. Cold = first calculation in a fresh process, excluding startup/module loading and kernel parsing. Kernel includes generation, differential/domain proof, source replay, Newton contraction and final coverage/width checking. Text includes parsing and separately checked outward presentation under unchanged default 200000-operation/250-ms resources. Host includes actual host calculation and formatting, but not worker startup/transport or DOM/MathJax. 1024-bit kernel row uses explicit research limits 8192 bits/2000000 operations/10000 ms; no production deadline changed. Reservations are not heap allocations; no mobile evidence.'};
 fs.writeFileSync(path.join(path.dirname(archivo),'real-roots-performance.json'),JSON.stringify(informe,null,2)+'\n');console.table(resultados);
}
