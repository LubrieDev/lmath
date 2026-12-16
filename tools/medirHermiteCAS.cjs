const { buildSync } = require('esbuild');
const Module = require('node:module'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
const raiz = path.resolve(__dirname, '..'), archivo = path.join(raiz, 'tmp/cas-expansion/hermite-api.cjs');
const entry = 'export * from "./src/CAS/api"; export {integrarExpr} from "./src/solver/integrar"; export {integralPrimitivaLatex} from "./src/solver/integral";';
const b = buildSync({stdin:{contents:entry,resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m = new Module(archivo,module); m.filename=archivo; m.paths=module.paths; m._compile(b.outputFiles[0].text,archivo); const a=m.exports;
const leer = s => { const r=a.leerEntradaSimbolica(s,'matematico'); assert(r,s); return r.expresion; };
const casos = [
  ['cubica-doble','-(3*x^2+1)/(x^3+x+1)^2'],
  ['cuartica-doble','-(4*x^3+1)/(x^4+x+1)^2'],
  ['cubica-cuadruple','-3*(3*x^2+1)/(x^3+x+1)^4'],
  ['numerador-lineal','(2*(x^3+x+1)-(2*x+1)*(3*x^2+1))/(x^3+x+1)^2'],
  ['coeficiente-grande','-9007199254740993*(3*x^2+1)/(x^3+x+1)^2'],
  ['parte-polinomica','x^2+1/3-(3*x^2+1)/(x^3+x+1)^2'],
  ['logaritmo-cubico','(3*x^2+1)/(x^3+x+1)'],
  ['logaritmo-y-atan','(3*x^2+1)/(x^3+x+1)+1/(x^2+1)'],
  ['logaritmo-coeficiente-grande','9007199254740993*(3*x^2+1)/(x^3+x+1)'],
];
const resultados=[];
let indice=0;
const resumir = (nombre,ruta,ejecutar) => {
  const frio=ejecutar(); ejecutar(); ejecutar();
  const muestras=Array.from({length:7},ejecutar), tiempos=muestras.map(r=>r.ms).sort((a,b)=>a-b);
  resultados.push({nombre,ruta,frioMs:frio.ms,p50Ms:tiempos[3],p95Ms:tiempos[6],...frio.datos});
};
for(const [nombre,texto] of casos) {
  const e=leer(texto), motor=new a.MotorTrabajosSimbolicos({entradas:0,bytes:0});
  for(const tipo of ['hermite-racional','integral-racional'])resumir(nombre,tipo,()=>{
    const inicio=performance.now(),r=motor.ejecutar({tipo,expresion:e,variable:'x',presupuesto:{milisegundos:2000}},2000),ms=performance.now()-inicio;
    assert.equal(r.estado,'terminado'); assert.equal(r.cache,false); assert.equal(r.valor.estado,'calculado');
    const verificar=tipo==='hermite-racional'?a.verificarReduccionHermiteRacional:a.verificarPrimitivaRacional;
    assert(verificar(e,...(tipo==='hermite-racional'?['x',r.valor.valor]:[r.valor.valor]),{reloj:()=>0}));
    return {ms,datos:{bytesDatos:r.bytesDatos}};
  });
  resumir(nombre,'panel-2D',()=>{
    // Distinct exact coefficients prevent the private primitive cache from
    // turning the first interval into a cache measurement.
    const fuente=`${++indice+1}*(${texto})`;
    const inicio=performance.now(),primitiva=a.integrarExpr(fuente),latex=a.integralPrimitivaLatex(`\\int_{0}^{1} ${fuente} \\,dx`),ms=performance.now()-inicio;
    assert(primitiva&&latex,nombre);
    const original=leer(fuente),g=a.integrarRacional(original,'x',{reloj:()=>0}); assert.equal(g.estado,'calculado');
    assert(['hermite-racional','hermite-logaritmica-racional'].includes(g.valor.metodo));
    assert(a.verificarPrimitivaRacional(original,{...g.valor,primitiva:leer(primitiva)},{reloj:()=>0}));
    assert.equal(a.intervaloHermiteTextoValido(fuente,'0','1',{reloj:()=>0}).valor,true);
    return {ms,datos:{caracteresTexto:primitiva.length,caracteresLatex:latex.length}};
  });
}
const informe={fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,
  repeticiones:7,calentamientos:2,resultados,memoriaFinalProceso:process.memoryUsage(),
  alcance:'Nueve integrandos, incluidas primitivas logarítmicas: reducción y primitiva mediante ejecutor sin caché (generación, comprobación y clonación), y ruta pública integrarExpr+Barrow con fuente distinta por muestra (admisión, comprobación, texto/LaTeX y prueba Sturm del intervalo). Comprobación adicional fuera del reloj. Preparación de entradas y compilación excluidas. No mide Obsidian ni asignaciones por operación. Ejecutar sin otras pruebas o builds en paralelo.'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'hermite-performance.json'),JSON.stringify(informe,null,2)+'\n');
console.table(resultados); console.log('tmp/cas-expansion/hermite-performance.json');
