const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {spawnSync}=require('node:child_process'),{buildSync}=require('esbuild'),{huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/root-sum-numeric-performance-api.cjs');
const casos=[{fuente:'1/(x^3+2)',bits:32},{fuente:'1/(x^4+1)',bits:32,infinita:true},
 {fuente:'1/(x^2+3*2^-80)',bits:32},
 {fuente:'1/(x^5+x+2)',bits:128,research:true},{fuente:'1/(x^2+1)',bits:1024,research:true},
 {fuente:'\\int_{-\\infty}^{\\infty}1/(x^4+1)dx',host:true},
 {fuente:'\\int_0^1 1/(x^5+x+1)dx',host:true,esperado:'no-soportado'}];
function sample(api,c){
 const q=n=>({n:BigInt(n),d:1n}),fin=n=>({tipo:'finito',valor:q(n)}),inf=signo=>({tipo:'infinito',signo});
 const peticion=c.host?null:{dominio:'real',complejo:{dominio:'complejo',rama:'principal',norma:'maximo'},bitsAbsolutos:c.bits,
  integral:{expresion:api.leerEntradaSimbolica(c.fuente,'matematico').expresion,variable:'x',inferior:c.infinita?inf(-1):fin(0),superior:c.infinita?inf(1):fin(1)}};
 const opciones=c.research?{presupuesto:{bits:8192,operaciones:2000000,celdas:2000000,milisegundos:10000}}:{};
 const inicio=performance.now(),v=c.host?api.calcularCASHost({tipo:'integral-panel',source:c.fuente}):api.evaluarIntegralRaices(peticion,opciones),ms=performance.now()-inicio;
 if(c.host){assert.equal(v.estado,'terminado',v.motivo);const n=v.vista.proyeccionRaices;assert.equal(n.estado,c.esperado??'calculado');
  return {ms,estado:n.estado,...(n.estado==='calculado'?{intervalo:n.presentacion.texto}:{motivo:n.motivo})};}
 assert.equal(v.estado,'calculado',v.motivo);return {ms,estado:v.estado,estadisticas:v.estadisticas};
}
if(process.argv[2]==='--cold')console.log(JSON.stringify(sample(require(archivo),casos[Number(process.argv[3])])));
else{
 const herramientas=['tools/medirEvaluacionIntegralRaicesCAS.cjs'],fuentes=huellasFuentesCAS(herramientas);fs.mkdirSync(path.dirname(archivo),{recursive:true});
 buildSync({stdin:{contents:'export {evaluarIntegralRaices,leerEntradaSimbolica} from "./src/CAS/api";export {calcularCASHost} from "./src/host/cas/calcular";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:archivo});
 const api=require(archivo),resultados=[];
 for(let i=0;i<casos.length;i++){
  const c=casos[i],child=spawnSync(process.execPath,[__filename,'--cold',String(i)],{cwd:raiz,encoding:'utf8',timeout:30000});assert.equal(child.status,0,child.stderr);
  const frio=JSON.parse(child.stdout);for(let k=0;k<3;k++)sample(api,c);
  const warm=Array.from({length:15},()=>sample(api,c)),ms=warm.map(v=>v.ms).sort((a,b)=>a-b);
  resultados.push({...c,presupuesto:c.research?'research':'unchanged-production',frioMs:frio.ms,p50Ms:ms[7],p95Ms:ms[14],estado:frio.estado,
   ...(frio.motivo?{motivo:frio.motivo}:{}),estadisticas:warm.at(-1).estadisticas});
 }
 assert.deepEqual(huellasFuentesCAS(herramientas),fuentes);
 const informe={fecha:new Date().toISOString(),estado:'PASS',node:process.version,plataforma:`${process.platform}/${process.arch}`,cpu:os.cpus()[0]?.model,
  calentamientos:3,repeticiones:15,fuentes,resultados,
  alcance:'Sequential desktop Node: kernel rows include generation and full independent source/convergence/root/range replay, exclude AST parse. Host rows include the whole direct host function, text/legacy presentation and warm caches, without worker transport or DOM. One cold calculation in a fresh process excludes startup/module load. Production retains per-provider 200000 operations/250 ms and host global 2000 ms; research is explicit 2000000 operations/8192 bits/10000 ms. The degree-five host row is outside productive admission and retains its original adaptive estimate; no new projection is attempted. No native Obsidian/mobile/heap measurement.'};
 fs.writeFileSync(path.join(path.dirname(archivo),'root-sum-numeric-performance.json'),JSON.stringify(informe,null,2)+'\n');console.table(resultados);
}
