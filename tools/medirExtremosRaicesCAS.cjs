const {buildSync}=require('esbuild'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),carpeta=path.join(raiz,'tmp/cas-expansion'),archivo=path.join(carpeta,'root-endpoints-performance-api.cjs');
const entry='export * from "./src/CAS/api"; export {evaluarArea,cuerpoAreaLatexExacto} from "./src/host/analysis/areaIntegral";';
const b=buildSync({stdin:{contents:entry,resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.filename=archivo;m.paths=module.paths;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const casos=[['quintica-finita','1/(x^5+1)','0','1'],['quintica-cola','1/(x^5+1)','0','Infinity'],
  ['cuartica-completa','1/(x^4+1)','-Infinity','Infinity'],['cubica-repetida','1/(x^3+x+1)^2','0','1'],
  ['cuartica-repetida','(x+2)/(x^4+x+1)^2','0','1'],['agujero-original','1/(x^5+1)+0/(x-1/2)','0','1'],
  ['coeficiente-grande','9007199254740993/(x^5+1)','0','1'],['cola-negativa','1/(x^4+1)','-Infinity','0']];
const leer=s=>a.leerEntradaSimbolica(s,'matematico').expresion,q=s=>a.racionales.rac(BigInt(s));
const punto=s=>s==='Infinity'||s==='-Infinity'?{tipo:'infinito',signo:s==='Infinity'?1:-1}:{tipo:'finito',valor:q(s)};
const resultados=[],opt={presupuesto:{milisegundos:2000}};let unico=0;
function medir(nombre,ruta,ejecutar){
  const frio=ejecutar();ejecutar();ejecutar();const muestras=Array.from({length:7},ejecutar),ts=muestras.map(r=>r.ms).sort((a,b)=>a-b);
  resultados.push({nombre,ruta,frioMs:frio.ms,p50Ms:ts[3],p95Ms:ts[6],...frio.datos});
}
for(const [nombre,texto,lo,hi] of casos){
  const s={expresion:leer(texto),variable:'x',inferior:punto(lo),superior:punto(hi)},motor=new a.MotorTrabajosSimbolicos({entradas:0,bytes:0});
  medir(nombre,'trabajo-verificado',()=>{
    const inicio=performance.now(),r=motor.ejecutar({tipo:'integral-definida-raices',peticion:s,...opt},2000),ms=performance.now()-inicio;
    assert.equal(r.estado,'terminado');assert.equal(r.cache,false);assert.equal(r.valor.estado,'calculado');assert.equal(r.valor.valor.tipo,'valor');
    assert(a.verificarIntegralDefinidaRaices(s,r.valor.valor,{reloj:()=>0}));
    return {ms,datos:{bytesDatos:r.bytesDatos,contadoresGeneracion:r.valor.estadisticas}};
  });
  medir(nombre,'texto-exacto-compartido',()=>{
    const inicio=performance.now(),r=a.integralDefinidaExactaTexto(texto,lo,hi,opt),ms=performance.now()-inicio;
    assert.equal(r.estado,'calculado');assert.equal(r.valor.tipo,'valor');assert.equal(r.valor.representacion,'raices');
    assert(a.verificarIntegralDefinidaRaices(s,r.valor.integral,{reloj:()=>0}));
    return {ms,datos:{caracteresLatex:r.valor.latex.length,contadoresSesion:r.estadisticas}};
  });
  medir(nombre,'panel-2D',()=>{
    const fuente=`${++unico+1}*(${texto})`,source=`\\int_{${lo.replace('Infinity','\\infty')}}^{${hi.replace('Infinity','\\infty')}} ${fuente} \\,dx`;
    const inicio=performance.now(),area=a.evaluarArea(source),panel=a.cuerpoAreaLatexExacto(source),ms=performance.now()-inicio;
    assert.equal(panel.conector,'=');assert(panel.cuerpo?.includes('\\sum_'));assert(!area||area.tipo==='valor');
    if(area?.tipo==='valor')assert.equal(area.aproximada,true);
    const peticion={...s,expresion:leer(fuente)},r=a.integralDefinidaRaices(peticion,{reloj:()=>0});assert.equal(r.estado,'calculado');
    assert(a.verificarIntegralDefinidaRaices(peticion,r.valor,{reloj:()=>0}));
    const vista=a.presentarIntegralDefinidaRaices(peticion,r.valor,{reloj:()=>0});assert.equal(vista.estado,'calculado');assert.equal(panel.cuerpo,vista.valor.latex);
    return {ms,datos:{caracteresLatex:panel.cuerpo.length,proyeccionNumerica:area?.tipo==='valor'}};
  });
}
const informe={fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,
  repeticiones:7,calentamientos:2,resultados,memoriaFinalProceso:process.memoryUsage(),
  alcance:'Ocho familias y tres rutas: trabajo sin caché con generación, prueba y clonación; texto exacto con intento escalar y fallback de raíces en una sola sesión; funciones reales del panel 2D con fuente nueva por muestra, valor simbólico exacto y cuadratura finita cuando existe. Preparación/compilación y una prueba adicional fuera del reloj. Contadores del trabajo son sólo generación, los del texto cubren toda la sesión. El texto/panel conserva su techo de 250 ms; sólo el trabajo medido usa plazo 2000 ms. Excluye renderizado TeX/DOM, Obsidian, complejos numéricos y asignaciones por operación. Ejecutar sin otros tests/builds/mediciones.'};
fs.mkdirSync(carpeta,{recursive:true});fs.writeFileSync(path.join(carpeta,'root-endpoints-performance.json'),JSON.stringify(informe,null,2)+'\n');
console.table(resultados.map(({contadoresGeneracion,contadoresSesion,...r})=>r));console.log('tmp/cas-expansion/root-endpoints-performance.json');
