const {buildSync}=require('esbuild'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/barrow-benchmark-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api"; export {integralPrimitivaLatex} from "./src/solver/integral";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.filename=archivo;m.paths=module.paths;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const casos=[['pi-medio','1/(x^2+1)','0','\\infty'],['pi-entero','1/(x^2+1)','-\\infty','\\infty'],
  ['cuadratica-repetida','1/(x^2+1)^2','-\\infty','\\infty'],['logaritmos-y-raiz','1/(x^2-2)','2','\\infty'],
  ['hermite-cubica','-(3*x^2+1)/(x^3+x+1)^2','0','\\infty'],['hueco-removible','x/x/(1+x^2)','-1','1'],
  ['coeficiente-grande','9007199254740993*x*x/x','0','1'],['logaritmo-cubico','x/x*(3*x^2+1)/(x^3+x+1)','0','1']];
const resultados=[];let indice=0;
const medir=(nombre,ruta,ejecutar)=>{const frio=ejecutar();ejecutar();ejecutar();const ms=Array.from({length:7},ejecutar).map(x=>x.ms).sort((a,b)=>a-b);
  resultados.push({nombre,ruta,frioMs:frio.ms,p50Ms:ms[3],p95Ms:ms[6],...frio.datos});};
const leer=s=>{const r=a.leerEntradaSimbolica(s,'matematico');assert(r,s);return r.expresion;};
const extremo=s=>s.includes('infty')?{tipo:'infinito',signo:s.startsWith('-')?-1:1}:{tipo:'finito',valor:a.racionales.rac(BigInt(s))};
const verificar=(texto,inferior,superior,latex)=>{
  const peticion={expresion:leer(texto),variable:'x',inferior:extremo(inferior),superior:extremo(superior)};
  const r=a.integralDefinidaRacional(peticion,{reloj:()=>0});assert.equal(r.estado,'calculado');assert.equal(r.valor.tipo,'valor');
  assert(a.verificarIntegralDefinidaRacional(peticion,{...r.valor,primitiva:{...r.valor.primitiva,primitiva:leer(latex)}},{reloj:()=>0}));
};
for(const [nombre,texto,inferior,superior] of casos){
  medir(nombre,'primitiva-texto-verificada',()=>{const inicio=performance.now(),r=a.primitivaIntegralDefinidaRacionalTexto(texto,inferior,superior),ms=performance.now()-inicio;
    assert.equal(r.estado,'calculado',`${nombre}: ${r.motivo}`);assert.equal(r.valor.tipo,'primitiva');verificar(texto,inferior,superior,r.valor.latex);
    return{ms,datos:{operaciones:r.estadisticas.operaciones,celdas:r.estadisticas.celdas}};});
  const panel=(fuente)=>{const s=`\\int_{${inferior}}^{${superior}} ${fuente} \\,dx`,inicio=performance.now(),latex=a.integralPrimitivaLatex(s),ms=performance.now()-inicio;
    assert(latex,nombre);assert(latex.startsWith('\\lim_{\\substack{'));
    verificar(fuente,inferior,superior,latex.slice(latex.indexOf('\\left[')+6,latex.lastIndexOf('\\right]')));
    return{ms,datos:{caracteresLatex:latex.length}};};
  medir(nombre,'panel-Barrow-fuente-distinta',()=>panel(`${++indice}*(${texto})`));
  const fija=`${10000+(++indice)}*(${texto})`;
  medir(nombre,'panel-Barrow-cache',()=>panel(fija));
}
const informe={fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,repeticiones:7,calentamientos:2,resultados,
  alcance:'Ocho integrandos impropios: adaptador exacto de primitiva sin caché, panel real con fuente distinta por muestra y panel con fuente fija y caché de presentación comprobada. Cada salida vuelve a pasar un certificado independiente completo fuera del reloj. El panel incluye su clasificación inicial de convergencia. No mide Obsidian, renderizado TeX ni asignaciones por operación. Ejecutar sin tests, builds, navegador u otros benchmarks concurrentes.'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(raiz,'tmp/cas-expansion/barrow-performance.json'),JSON.stringify(informe,null,2)+'\n');
console.table(resultados);console.log('tmp/cas-expansion/barrow-performance.json');
