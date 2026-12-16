const {buildSync}=require('esbuild'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/convergence-benchmark-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api"; export {evaluarArea} from "./src/host/analysis/areaIntegral";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.filename=archivo;m.paths=module.paths;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const casos=[
  ['propia-cuartica','1/(x^4+x+1)','0','1','propia'],
  ['polo-doble-interior','1/(x-1/3)^2','0','1','divergente'],
  ['polo-algebraico','1/(x^3-1/2)','0','1','divergente'],
  ['hueco-interior','(x-1/2)/((x-1/2)*(1+x^2))','0','1','impropia-convergente'],
  ['colas-absolutas','1/(x^2+1)','-\\infty','\\infty','impropia-convergente'],
  ['colas-divergentes','x/(x^2+1)','-\\infty','\\infty','divergente'],
  ['dos-polos-proximos','1/((1000000000000*x-1)*(1000000000000*x-2))','0','1','divergente'],
  ['coeficiente-grande','1/(x-9007199254740993)','9007199254740992','9007199254740994','divergente'],
];
const resultados=[];let indice=0;
const medir=(nombre,ruta,ejecutar)=>{const frio=ejecutar();ejecutar();ejecutar();const ms=Array.from({length:7},ejecutar).map(x=>x.ms).sort((a,b)=>a-b);
  resultados.push({nombre,ruta,frioMs:frio.ms,p50Ms:ms[3],p95Ms:ms[6],...frio.datos});};
const leer=s=>{const r=a.leerEntradaSimbolica(s,'matematico');assert(r);return r.expresion;};
const extremo=s=>s.includes('infty')?{tipo:'infinito',signo:s.startsWith('-')?-1:1}:{tipo:'finito',valor:a.racionales.rac(BigInt(s))};
for(const [nombre,texto,inferior,superior,tipo] of casos){
  const peticion={expresion:leer(texto),variable:'x',inferior:extremo(inferior),superior:extremo(superior)},motor=new a.MotorTrabajosSimbolicos({entradas:0,bytes:0});
  medir(nombre,'ejecutor-sin-cache',()=>{const inicio=performance.now(),r=motor.ejecutar({tipo:'convergencia-racional',peticion,presupuesto:{milisegundos:2000}},2000),ms=performance.now()-inicio;
    assert.equal(r.estado,'terminado');assert.equal(r.cache,false);assert.equal(r.valor.estado,'calculado');assert.equal(r.valor.valor.tipo,tipo);
    assert(a.verificarConvergenciaRacional(peticion,r.valor.valor,{reloj:()=>0}));return{ms,datos:{bytesDatos:r.bytesDatos}};});
  medir(nombre,'texto-verificado',()=>{const inicio=performance.now(),r=a.convergenciaRacionalTexto(texto,inferior,superior),ms=performance.now()-inicio;
    assert.equal(r.estado,'calculado');assert.equal(r.valor.tipo,tipo);return{ms,datos:{operaciones:r.estadisticas.operaciones,celdas:r.estadisticas.celdas}};});
}
for(const [nombre,texto,inferior,superior,tipo] of casos.filter(c=>['polo-doble-interior','hueco-interior','colas-divergentes'].includes(c[0])))
  medir(nombre,'area-panel-fuente-distinta',()=>{const s=`\\int_{${inferior}}^{${superior}} ${++indice}*(${texto}) \\,dx`,inicio=performance.now(),r=a.evaluarArea(s),ms=performance.now()-inicio;
    if(tipo==='divergente')assert(r?.tipo==='etiqueta'&&r.etiqueta==='Integral divergente');else assert(r?.tipo==='valor'&&r.impropia&&r.aproximada===undefined);
    return{ms,datos:{resultado:r.tipo}};});
const informe={fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,repeticiones:7,calentamientos:2,resultados,
  alcance:'Ocho integrandos mediante ejecutor sin caché (generación, prueba y clonación) y adaptador de texto (admisión, generación y prueba). Tres rutas reales de área con coeficientes distintos para omitir la caché privada. Comprobaciones adicionales fuera del reloj. No mide Obsidian ni asignaciones por operación. Ejecutar sin otras pruebas, builds o benchmarks.'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'convergence-performance.json'),JSON.stringify(informe,null,2)+'\n');console.table(resultados);console.log('tmp/cas-expansion/convergence-performance.json');
