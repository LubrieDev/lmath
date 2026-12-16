const {buildSync}=require('esbuild'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),carpeta=path.join(raiz,'tmp/cas-expansion'),archivo=path.join(carpeta,'root-sum-performance-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api"; export {RecursosExactos} from "./src/CAS/transformar/exactos/recursos";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.filename=archivo;m.paths=module.paths;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const casos=[['quintica','1/(x^5+1)'],['quintica-irreducible','1/(x^5-x+1)'],['cubica-repetida','1/(x^3+x+1)^2'],
  ['cuartica-repetida','(x+2)/(x^4+x+1)^2'],['mixta','x^3+7/3+1/(x^2+1)^2'],['agujero-original','1/(x^5+1)+0/(x-2)'],
  ['coeficiente-grande','9007199254740993/(x^5+1)'],['grado-doce','1/(x^12+1)']];
const resultados=[],opt={presupuesto:{milisegundos:2000}};
function medir(nombre,ruta,ejecutar){
  const frio=ejecutar();ejecutar();ejecutar();const muestras=Array.from({length:7},ejecutar),ts=muestras.map(r=>r.ms).sort((a,b)=>a-b);
  resultados.push({nombre,ruta,frioMs:frio.ms,p50Ms:ts[3],p95Ms:ts[6],...frio.datos});
}
for(const [nombre,texto] of casos){
  const e=a.leerEntradaSimbolica(texto,'matematico').expresion,motor=new a.MotorTrabajosSimbolicos({entradas:0,bytes:0});
  medir(nombre,'trabajo-verificado',()=>{
    const inicio=performance.now(),r=motor.ejecutar({tipo:'integral-racional-raices',expresion:e,variable:'x',...opt},2000),ms=performance.now()-inicio;
    assert.equal(r.estado,'terminado');assert.equal(r.cache,false);assert.equal(r.valor.estado,'calculado');
    assert(a.verificarPrimitivaRacionalRaices(e,'x',r.valor.valor,{reloj:()=>0}));
    return {ms,datos:{bytesDatos:r.bytesDatos,contadoresGeneracion:r.valor.estadisticas}};
  });
  medir(nombre,'generacion-prueba-presentacion',()=>{
    const recursos=new a.RecursosExactos(opt),inicio=performance.now(),r=a.integrarRacionalRaices(e,'x',{recursos});assert.equal(r.estado,'calculado');
    const presentacion=a.presentarPrimitivaRacionalRaices(e,'x',r.valor,{recursos});assert.equal(presentacion.estado,'calculado');const ms=performance.now()-inicio;
    assert(a.verificarPrimitivaRacionalRaices(e,'x',r.valor,{reloj:()=>0}));
    return {ms,datos:{caracteresLatex:presentacion.valor.latex.length+presentacion.valor.dominioLatex.length,contadoresSesion:recursos.estadisticas}};
  });
}
const informe={fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,
  repeticiones:7,calentamientos:2,resultados,memoriaFinalProceso:process.memoryUsage(),
  alcance:'Ocho integrandos y dos rutas: trabajo sin caché con generación, prueba y clonación; generación y presentación verificada con una sola sesión de recursos. Comprobación adicional fuera del reloj. Compilación y lectura excluidas. Contadores del trabajo son sólo generación; los de presentación incluyen toda la sesión. Memoria final del proceso no mide asignaciones por operación. Sin evaluación numérica compleja, consumidor 2D u Obsidian. Ejecutar aislado de pruebas, builds y otras mediciones.'};
fs.mkdirSync(carpeta,{recursive:true});fs.writeFileSync(path.join(carpeta,'root-sum-performance.json'),JSON.stringify(informe,null,2)+'\n');
console.table(resultados.map(({contadoresGeneracion,contadoresSesion,...r})=>r));console.log('tmp/cas-expansion/root-sum-performance.json');
