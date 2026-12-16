const {buildSync}=require('esbuild'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),carpeta=path.join(raiz,'tmp/cas-expansion'),archivo=path.join(carpeta,'root-barrow-performance-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api"; export {integralPrimitivaLatex} from "./src/solver/integral";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.filename=archivo;m.paths=module.paths;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const casos=[['quintica-general','1/(x^5-x+1)','0','1'],['quintica-cola','1/(x^5+1)','0','Infinity'],
  ['cuartica-completa','1/(x^4+1)','-Infinity','Infinity'],['cubica-repetida','1/(x^3+x+1)^2','0','1'],
  ['cubica-repetida-cola','1/(x^3+x+1)^2','0','Infinity'],['agujero-original','1/(x^4+x+1)+0/(x-1/2)','0','1'],
  ['agujero-invertido','1/(x^4+x+1)+0/(x-1/2)','1','0'],['coeficiente-grande','9007199254740993/(x^5-x+1)','0','1']];
const resultados=[];let unico=0;
function comprobar(texto,lo,hi){
  const r=a.primitivaIntegralDefinidaExactaTexto(texto,lo,hi,{reloj:()=>0});
  assert.equal(r.estado,'calculado');assert.equal(r.valor.tipo,'primitiva');assert.equal(r.valor.representacion,'raices');
  const s={expresion:a.leerEntradaSimbolica(texto,'matematico').expresion,variable:'x',
    inferior:r.valor.integral.convergencia.inferior,superior:r.valor.integral.convergencia.superior};
  assert(a.verificarIntegralDefinidaRaices(s,r.valor.integral,{reloj:()=>0}));return r;
}
function medir(nombre,ruta,ejecutar){
  const frio=ejecutar();ejecutar();ejecutar();const muestras=Array.from({length:7},ejecutar),ts=muestras.map(r=>r.ms).sort((a,b)=>a-b);
  resultados.push({nombre,ruta,frioMs:frio.ms,p50Ms:ts[3],p95Ms:ts[6],...frio.datos});
}
for(const [nombre,texto,lo,hi] of casos){
  medir(nombre,'primitiva-definida-exacta',()=>{
    const inicio=performance.now(),r=a.primitivaIntegralDefinidaExactaTexto(texto,lo,hi),ms=performance.now()-inicio;
    assert.equal(r.estado,'calculado');assert.equal(r.valor.tipo,'primitiva');assert.equal(r.valor.representacion,'raices');
    const verificada=comprobar(texto,lo,hi);assert.equal(r.valor.latex,verificada.valor.latex);
    return {ms,datos:{caracteresLatex:r.valor.latex.length,contadoresSesion:r.estadisticas}};
  });
  medir(nombre,'barrow-2D',()=>{
    const fuente=`${++unico+1}*(${texto})`,bound=t=>t.replace('Infinity','\\infty');
    const source=`\\int_{${bound(lo)}}^{${bound(hi)}} ${fuente} \\,dx`;
    const inicio=performance.now(),latex=a.integralPrimitivaLatex(source),ms=performance.now()-inicio;
    assert(latex?.includes('\\sum_'));const r=comprobar(fuente,lo,hi);assert(latex.includes(r.valor.latex));
    const impropia=r.valor.integral.convergencia.tipo==='impropia-convergente';
    assert.equal(latex.startsWith('\\lim_'),impropia);
    return {ms,datos:{caracteresLatex:latex.length,impropia}};
  });
}
const informe={fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,
  repeticiones:7,calentamientos:2,resultados,memoriaFinalProceso:process.memoryUsage(),
  alcance:'Ocho familias y dos rutas: primitiva definida exacta con intento escalar, suma de raíces y prueba completa en una sesión; función productiva de Barrow 2D incluyendo clasificación e intento histórico. Fuente nueva por muestra en Barrow evita su caché. Prueba independiente y comparación con la primitiva comprobada fuera del reloj. Ambos mantienen límites productivos de 250 ms. Excluye valor del área, DOM/MathJax/Obsidian/GPU y asignaciones por operación; la memoria final no mide fugas. Ejecutar sin otros tests/builds/mediciones.',estado:'PASS'};
fs.mkdirSync(carpeta,{recursive:true});fs.writeFileSync(path.join(carpeta,'root-barrow-performance.json'),JSON.stringify(informe,null,2)+'\n');
console.table(resultados.map(({contadoresSesion,...r})=>r));console.log('tmp/cas-expansion/root-barrow-performance.json');
