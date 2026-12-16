/* Sequential desktop Node measurements. One fresh child per operation/input;
 * first-call excludes compilation/loading; warm p50/p95 retain conservations. */
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),os=require('node:os');
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),{buildSync}=require('esbuild');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..');
const casos=[
 ['continua','1/((8/5)+1/((17/14)+1/((8/5)+(17/14))))'],
 ['suma-finita','1/(8+1/(5+1/17))-1/(8+2/(5+2/17))+1/(8+3/(5+3/17))'],
 ['decimal-y-polo','(0.863602938426705*x+17/12)/(x+15/9)'],
 ['huecos-intermedios','1/(1+1/(1+1/x))'],
];
if(process.argv[2]==='--child'){
 const [,fuente]=casos[Number(process.argv[3])],consumidor=process.argv[4];
 const b=buildSync({stdin:{contents:`export {simplificarRacionalTexto,leerEntradaSimbolica} from './src/CAS/api';
  export {simplificarEcuaciones,simplificarBloqueLatex} from './src/algebra/simplificar';`,resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
 const m=new Module(path.join(raiz,'tmp/cas-adversarial/bench.cjs'),module);m.paths=module.paths;m._compile(b.outputFiles[0].text,m.id);const a=m.exports;
 const tiempos=[],estados=[];
 for(let i=0;i<25;i++){
  const inicio=performance.now();
  const r=consumidor==='api'?a.simplificarRacionalTexto(fuente):consumidor==='panel-texto'?a.simplificarEcuaciones([fuente])[0]:a.simplificarBloqueLatex([fuente]);
  const ms=performance.now()-inicio;
  // Verification lies outside the measured operation, with a private fixed
  // reference clock. Timing uses default real clocks and unchanged limits.
  let texto,estado;
  if(typeof r==='string'){texto=r.replace(/^f\(x\)=/,'');estado=consumidor==='panel-latex'?'presentacion':r===fuente?'sin-cambio-textual':'texto-cambiado';}
  else{estado=r.estado;texto=r.estado==='verificada'?r.texto:fuente;}
  const original=a.simplificarRacionalTexto(fuente,{reloj:()=>0});assert.equal(original.estado,'verificada');
  const comprobado=a.simplificarRacionalTexto(fuente,{reloj:()=>0},()=>texto);assert.equal(comprobado.estado,'verificada');
  // Formatter acceptance certifies the actual output, including every hole.
  assert.equal(comprobado.texto,texto,'Published benchmark output must pass the exact checker');
  tiempos.push(ms);estados.push(estado);
 }
 const calientes=tiempos.slice(4).sort((a,b)=>a-b);
 console.log(JSON.stringify({consumidor,caso:casos[Number(process.argv[3])][0],frioMs:tiempos[0],estadoFrio:estados[0],
  calentamientos:3,muestras:21,p50Ms:calientes[10],p95Ms:calientes[19],conservadasCalientes:estados.slice(4).filter(e=>e==='conservada').length,
  sinCambioTextualCalientes:estados.slice(4).filter(e=>e==='sin-cambio-textual').length}));
}else{
 const herramientas=['tools/medirFraccionesAnidadasCAS.cjs'],fuentes=huellasFuentesCAS(herramientas),resultados=[];
 for(let i=0;i<casos.length;i++)for(const consumidor of ['api','panel-texto','panel-latex']){
  const r=spawnSync(process.execPath,[__filename,'--child',String(i),consumidor],{cwd:raiz,encoding:'utf8',timeout:60000,maxBuffer:1024*1024});
  if(r.error||r.status!==0)throw new Error(r.error?.message??r.stderr);resultados.push(JSON.parse(r.stdout));
 }
 assert.deepEqual(huellasFuentesCAS(herramientas),fuentes,'Sources changed during sequential measurements');
 const informe={fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,resultados,fuentes,
  alcance:'Fresh process per operation/input; first operation excludes compilation/loading. Three warmups, 21 warm samples, p50/p95; real default clocks, 24-ms rational adapter unchanged. Exact output check outside timing. Typed conservation is counted for the API; panel APIs expose no internal budget state, so unchanged text is a separate formatting observation. Panel text/LaTeX are separate operations; excludes worker transport/native paint/mobile and startup.'};
 fs.mkdirSync(path.join(raiz,'tmp/cas-adversarial'),{recursive:true});fs.writeFileSync(path.join(raiz,'tmp/cas-adversarial/performance.json'),JSON.stringify(informe,null,2)+'\n');
 console.log(JSON.stringify({...informe,fuentes:Object.keys(fuentes).length},null,2));
}
