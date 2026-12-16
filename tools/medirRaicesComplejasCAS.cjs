const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {spawnSync}=require('node:child_process'),{buildSync}=require('esbuild');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/complex-roots-performance-api.cjs');
const casos=[['x^2+1',32,false],['x^3-x+1',32,false],['(x^2+1)^2*(x-1)^3',32,false],
 ['x^5-x-1',128,true],['x^3-x+1',1024,true],['x^16+1',32,true],
 ['x^2+3*2^-400',64,false],['(x-1)^2+3*2^-400',64,false],['x^2-2^400*x+1',64,false],
 ['x^2+3*2^-1200',1024,true,true]];
function sample(api,c){
 const peticion={dominio:'complejo',rama:'principal',norma:'maximo',expresion:api.leerEntradaSimbolica(c[0],'matematico').expresion,variable:'x',...(c[3]?{bitsRelativos:c[1]}:{bitsAbsolutos:c[1]})};
 const presupuesto=c[2]?{bits:8192,operaciones:2000000,celdas:2000000,milisegundos:10000}:undefined;
 const r=new api.RecursosExactos({presupuesto}),inicio=performance.now();
 const v=api.resolverRaicesComplejas(peticion,{recursos:r});assert.equal(v.estado,'calculado',`${c[0]}: ${v.motivo}`);
 const ms=performance.now()-inicio;
 return {ms,estadisticas:{...r.estadisticas},raices:v.valor.raices.length};
}
if(process.argv[2]==='--cold')console.log(JSON.stringify(sample(require(archivo),casos[Number(process.argv[3])])));
else {
 const herramientas=['tools/medirRaicesComplejasCAS.cjs'],fuentes=huellasFuentesCAS(herramientas);fs.mkdirSync(path.dirname(archivo),{recursive:true});
 buildSync({stdin:{contents:'export {resolverRaicesComplejas,leerEntradaSimbolica} from "./src/CAS/api";export {RecursosExactos} from "./src/CAS/transformar/exactos/recursos";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:archivo});
 const api=require(archivo),resultados=[];
 for(let i=0;i<casos.length;i++){
  const c=casos[i],child=spawnSync(process.execPath,[__filename,'--cold',String(i)],{cwd:raiz,encoding:'utf8',timeout:30000});assert.equal(child.status,0,child.stderr);
  const cold=JSON.parse(child.stdout);for(let k=0;k<3;k++)sample(api,c);
  const warm=Array.from({length:15},()=>sample(api,c)),ms=warm.map(v=>v.ms).sort((a,b)=>a-b);
  resultados.push({fuente:c[0],bits:c[1],precision:c[3]?'relativa':'absoluta',presupuesto:c[2]?'research':'unchanged-production',frioMs:cold.ms,p50Ms:ms[7],p95Ms:ms[14],estadisticas:warm.at(-1).estadisticas,raices:cold.raices});
 }
 assert.deepEqual(huellasFuentesCAS(herramientas),fuentes);
 const informe={fecha:new Date().toISOString(),estado:'PASS',node:process.version,plataforma:`${process.platform}/${process.arch}`,cpu:os.cpus()[0]?.model,
  calentamientos:3,repeticiones:15,fuentes,resultados,
  alcance:'Sequential desktop Node kernel generation plus independent complete-source/factor/disk replay. Cold means first calculation in a fresh process, excludes startup/module loading and AST parsing. Warm p50/p95 after three warmups and fifteen samples. Production rows retain 200000 operations/2048 bits/250 ms; research rows explicitly use 2000000 operations/8192 bits/10000 ms. No worker transport, DOM, native Obsidian, mobile or heap allocation measurement. Reservations are not heap allocations.'};
 fs.writeFileSync(path.join(path.dirname(archivo),'complex-roots-performance.json'),JSON.stringify(informe,null,2)+'\n');console.table(resultados);
}
