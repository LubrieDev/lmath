const {buildSync}=require('esbuild'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/definite-benchmark-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api"; export {evaluarArea,cuerpoAreaLatexExacto} from "./src/host/analysis/areaIntegral";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.filename=archivo;m.paths=module.paths;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const casos=[['pi-medio','1/(x^2+1)','0','\\infty'],['pi-entero','1/(x^2+1)','-\\infty','\\infty'],
  ['cuadratica-repetida','1/(x^2+1)^2','-\\infty','\\infty'],['logaritmos-y-raiz','1/(x^2-2)','2','\\infty'],
  ['hermite-cubica','-(3*x^2+1)/(x^3+x+1)^2','0','\\infty'],['hueco-removible','x/x/(1+x^2)','-1','1'],
  ['coeficiente-grande','9007199254740993*x','0','1'],['logaritmo-cubico','(3*x^2+1)/(x^3+x+1)','0','1']];
const resultados=[];let indice=0;const soloCache=process.argv.includes('--cache-only');
const medir=(nombre,ruta,ejecutar)=>{const frio=ejecutar();ejecutar();ejecutar();const ms=Array.from({length:7},ejecutar).map(x=>x.ms).sort((a,b)=>a-b);
  resultados.push({nombre,ruta,frioMs:frio.ms,p50Ms:ms[3],p95Ms:ms[6],...frio.datos});};
const leer=s=>{const r=a.leerEntradaSimbolica(s,'matematico');assert(r);return r.expresion;};
const extremo=s=>s.includes('infty')?{tipo:'infinito',signo:s.startsWith('-')?-1:1}:{tipo:'finito',valor:a.racionales.rac(BigInt(s))};
for(const [nombre,texto,inferior,superior] of casos){
  if(soloCache){const s=`\\int_{${inferior}}^{${superior}} ${1000+(++indice)}*(${texto}) \\,dx`;
    medir(nombre,'panel-valor-cache',()=>{const inicio=performance.now(),r=a.evaluarArea(s),latex=a.cuerpoAreaLatexExacto(s),ms=performance.now()-inicio;
      assert.equal(r?.tipo,'valor',nombre);assert.equal(latex.conector,'=');assert(latex.cuerpo);return{ms,datos:{caracteresLatex:latex.cuerpo.length}};});continue;}
  const peticion={expresion:leer(texto),variable:'x',inferior:extremo(inferior),superior:extremo(superior)},motor=new a.MotorTrabajosSimbolicos({entradas:0,bytes:0});
  medir(nombre,'ejecutor-sin-cache',()=>{const inicio=performance.now(),r=motor.ejecutar({tipo:'integral-definida-racional',peticion,presupuesto:{milisegundos:2000}},2000),ms=performance.now()-inicio;
    assert.equal(r.estado,'terminado');assert.equal(r.cache,false);assert.equal(r.valor.estado,'calculado',`${nombre}: ${r.valor.motivo}`);assert.equal(r.valor.valor.tipo,'valor');
    assert(a.verificarIntegralDefinidaRacional(peticion,r.valor.valor,{reloj:()=>0}));return{ms,datos:{bytesDatos:r.bytesDatos}};});
  medir(nombre,'texto-y-latex-verificados',()=>{const inicio=performance.now(),r=a.integralDefinidaRacionalTexto(texto,inferior,superior),ms=performance.now()-inicio;
    assert.equal(r.estado,'calculado',`${nombre}: ${r.motivo}`);assert.equal(r.valor.tipo,'valor');return{ms,datos:{operaciones:r.estadisticas.operaciones,celdas:r.estadisticas.celdas}};});
  medir(nombre,'panel-valor-fuente-distinta',()=>{const s=`\\int_{${inferior}}^{${superior}} ${++indice}*(${texto}) \\,dx`,inicio=performance.now(),r=a.evaluarArea(s),latex=a.cuerpoAreaLatexExacto(s),ms=performance.now()-inicio;
    assert.equal(r?.tipo,'valor',nombre);assert.equal(latex.conector,'=');assert(latex.cuerpo);return{ms,datos:{caracteresLatex:latex.cuerpo.length}};});
}
const informe={fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,repeticiones:7,calentamientos:2,resultados,
  alcance:soloCache?'Ocho integrandos en la ruta real de valor con la misma fuente. Primera muestra sin caché y calentamientos/repeticiones que reutilizan las cachés privadas verificadas. No mide cambios de parámetros ni garantiza tiempo para fuentes nuevas. Ejecutar sin pruebas, builds, navegador u otros benchmarks.':'Ocho integrandos mediante ejecutor sin caché (convergencia, primitiva/continuidad, extremos, comprobación y clonación), adaptador de texto con prueba y lectura de ambas presentaciones, y panel real de valor con fuente distinta para omitir cachés privadas. Comprobación adicional fuera del reloj. No mide Obsidian ni asignaciones por operación. Ejecutar sin pruebas, builds, navegador u otros benchmarks.'};
const salida=`tmp/cas-expansion/definite-${soloCache?'cache-':''}performance.json`;
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(raiz,salida),JSON.stringify(informe,null,2)+'\n');console.table(resultados);console.log(salida);
