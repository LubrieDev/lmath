const {buildSync}=require('esbuild'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/elementary-production-api.cjs');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs'),herramientas=['tools/medirElementalesCAS.cjs'],fuentesIniciales=huellasFuentesCAS(herramientas);
const entry='export * from "./src/CAS/api"; export {simplificarEcuaciones,simplificarBloqueLatex} from "./src/algebra/simplificar";';
const b=buildSync({stdin:{contents:entry,resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const contexto={uso:'presentar',variable:'x',supuestos:[]};
const normal=s=>{const e=a.leerEntradaSimbolica(s,'lmath');assert(e,s);const n=a.normalizarEstructural(e.expresion,contexto,{reloj:()=>0});assert.equal(n.estado,'normalizado',s);return n.expresion;};
const casos=[
 ['pitagorica','sin(x)^2+cos(x)^2','1'],['hiperbolica','cosh(x)^2-sinh(x)^2','1'],
 ['composicion-con-agujero','ln(exp(1/x))','1/x'],['modulo-de-cuadrado','abs(x^2)','x^2'],
 ['paridad-hiperbolica','cosh(-x)','cosh(x)'],['notable-no-racional','acos(0)','pi/2'],
 ['angulo-negativo','sin(-30*pi/180)','sin(-pi/6)'],
 ['coeficiente-fuera-de-double','9007199254740993*cosh(-x)','9007199254740993*cosh(x)'],
 ['inversa-total-con-agujero','asinh(sinh(1/x))','1/x'],
 ['inversa-hiperbolica-total','atanh(tanh(x))','x'],
 ['inversa-par-con-dos-signos','acosh(cosh(x))','abs(x)'],
 ['signo-certificado-inversa','abs(atan(sqrt(2))-9/10)','atan(sqrt(2))-9/10'],
 ['signo-certificado-hiperbolica-inversa','abs(asinh(1)-4/5)','asinh(1)-4/5'],
 ['signo-certificado-hiperbolica','abs(tanh(1)-3/4)','tanh(1)-3/4'],
 ['signo-certificado-atan2','abs(atan2(1,-1)-2)','atan2(1,-1)-2'],
 ['signo-certificado-atan2-negativo','abs(atan2(-1,-1)+2)','-(atan2(-1,-1)+2)'],
];
const resultados=casos.map(([nombre,entrada,esperado])=>{
 const referencia=normal(esperado),original=normal(entrada);let conservadas=0,medidas=0;
 const ejecutar=()=>{
   const t=performance.now(),texto=a.simplificarEcuaciones([entrada])[0],latex=a.simplificarBloqueLatex([entrada]),ms=performance.now()-t;
   const obtenido=normal(texto);medidas++;
   if(!a.iguales(obtenido,referencia)){assert(a.iguales(obtenido,original),`${nombre}: ${texto}`);conservadas++;}
   assert(latex.length>0);if(nombre==='coeficiente-fuera-de-double')assert(latex.includes('9007199254740993'));
   return {ms,caracteresTexto:texto.length,caracteresLatex:latex.length};
 };
 const frio=ejecutar();for(let i=0;i<2;i++)ejecutar();const tiempos=Array.from({length:7},ejecutar).map(r=>r.ms).sort((a,b)=>a-b);
 if(nombre.startsWith('signo-certificado-'))assert(conservadas<medidas,`${nombre}: no transformed production sample`);
 return {nombre,frioMs:frio.ms,p50Ms:tiempos[3],p95Ms:tiempos[6],medidas,conservadas,caracteresTexto:frio.caracteresTexto,caracteresLatex:frio.caracteresLatex};
});
assert.deepEqual(huellasFuentesCAS(herramientas),fuentesIniciales,'Productive measured sources changed during the run');
const informe={fuentes:fuentesIniciales,fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,repeticiones:7,calentamientos:2,
 frioAlcance:'Primera llamada de cada familia en el mismo módulo cargado; las familias previas pueden haber calentado pruebas/JIT. No es tiempo frío de proceso.',
 alcance:'Dos llamadas productivas por muestra, texto y bloque LaTeX, incluyendo generación, prueba de trayectoria, formato y relectura exacta. Comprobaciones de salida fuera del tiempo. Se registran conservaciones por presupuesto; caché privada de 32 cotas verificadas para signos calentada entre llamadas. No mide asignaciones ni el host Obsidian.',resultados};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'elementary-production-performance.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
