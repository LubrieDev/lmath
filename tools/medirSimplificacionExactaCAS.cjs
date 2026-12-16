const {buildSync}=require('esbuild'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/production-api.cjs');
const entry='export * from "./src/CAS/api"; export {simplificarEcuaciones,simplificarBloqueLatex} from "./src/algebra/simplificar";';
const b=buildSync({stdin:{contents:entry,resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const api=m.exports;
const casos=[
  ['cancelacion-coeficientes-fuera-de-double','9007199254740993*x-9007199254740992*x','x'],
  ['coeficiente-entero-de-30-cifras','123456789012345678901234567890*y-y','123456789012345678901234567889*y'],
  ['coeficientes-de-orden-1e-30','0.000000000000000000000000000001*x+0.000000000000000000000000000002*x','3*x/1000000000000000000000000000000'],
  ['suma-de-fracciones','x/2+x/3','5*x/6'],
  ['expansion-tres-variables','(x+y+z)^3','(x+y+z)^3'],
  ['polinomio-corazon-grado-6','(x^2+y^2-1)^3','(x^2+y^2-1)^3'],
];
const mapa=s=>{
  const leida=api.leerEntradaSimbolica(s,'lmath');assert(leida,s);
  const r=api.extraerPolinomiosMultivariantes([leida.expresion],['x','y','z','t'],{reloj:()=>0});assert.equal(r.estado,'calculado');return r.valor[0];
};
const resultados=casos.map(([nombre,entrada,esperado])=>{
  const referencia=mapa(esperado);
  const ejecutar=()=>{
    const t=performance.now(),texto=api.simplificarEcuaciones([entrada])[0],latex=api.simplificarBloqueLatex([entrada]),ms=performance.now()-t;
    // Correctness is checked after the clock stops. Each timed call includes
    // productive exact verification and any compatibility formatting it uses.
    assert.deepEqual(mapa(texto),referencia,nombre);assert(latex.length>0);
    if(nombre==='coeficiente-entero-de-30-cifras')assert(latex.includes('123456789012345678901234567889'));
    return {ms,caracteresTexto:texto.length,caracteresLatex:latex.length};
  };
  const frio=ejecutar();for(let i=0;i<2;i++)ejecutar();
  const tiempos=Array.from({length:7},ejecutar).map(r=>r.ms).sort((a,b)=>a-b);
  return {nombre,frioMs:frio.ms,p50Ms:tiempos[3],p95Ms:tiempos[6],caracteresTexto:frio.caracteresTexto,caracteresLatex:frio.caracteresLatex};
});
const informe={fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,repeticiones:7,calentamientos:2,
  alcance:'Dos llamadas productivas por muestra: texto y bloque LaTeX, incluyendo pruebas exactas y formato de compatibilidad; comprobación externa al tiempo. Sin caché del worker. No mide asignaciones por operación ni el host Obsidian.',resultados};
fs.mkdirSync(path.join(raiz,'tmp/cas-expansion'),{recursive:true});fs.writeFileSync(path.join(raiz,'tmp/cas-expansion/production-simplification-performance.json'),JSON.stringify(informe,null,2)+'\n');
console.log(JSON.stringify(informe,null,2));
