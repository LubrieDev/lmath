const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/elementary-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api"; export {generarCandidatos} from "./src/CAS/transformar/registro"; export {LIMITES_SIMBOLICOS} from "./src/CAS/transformar/estructura";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const leer=t=>{const e=a.leerEntradaSimbolica(t,'matematico');assert(e,t);return e.expresion;};
const muestras=['-3','-2','-1','-1/2','-1/7','0','1/7','1/2','1','2','3'];
const casos=[];
const agregar=(original,ley,signo)=>{
  const e=leer(original),contexto={uso:ley==='logaritmo-cuadrado'?'expandir':'presentar',variable:'x',supuestos:signo?[{simbolo:'x',propiedad:signo}]:[]};
  const reglas=a.TRANSFORMACIONES_GENERALES.filter(t=>t.ley===ley);
  let origen=e,propuesta=[...a.generarCandidatos(origen,contexto,a.LIMITES_SIMBOLICOS,reglas,()=>true)][0];
  if(!propuesta) {
    const n=a.normalizarEstructural(e,contexto,{reloj:()=>0});assert.equal(n.estado,'normalizado');origen=n.expresion;
    propuesta=[...a.generarCandidatos(origen,contexto,a.LIMITES_SIMBOLICOS,reglas,()=>true)][0];
  }
  assert(propuesta,`${original}: ${ley}`);assert.equal(a.verificarCandidato(origen,propuesta,contexto).estado,'demostrada',original);
  casos.push({original,resultado:a.expresionExactaTexto(propuesta.resultado),ley,signo,muestras});
};
for(let k=1;k<=6;k++) {
  const u=`${k}/(${k+1}*x)`;
  for(const f of ['sin','cos','tan','cot','sec','csc','sinh','cosh','tanh','sech','csch','coth','asinh','atan','cbrt','asin','atanh','acsc','abs'])agregar(`${f}(-(${u}))`,'paridad-funcion');
  for(const original of [`abs(abs(${u}))`,`abs(-(${u}))`,`abs(${u})^2`])agregar(original,'modulo-algebra');
  agregar(`${k}*sin(x)^2+${k}*cos(x)^2+1/x`,'pitagorica');
  agregar(`${k}*cosh(x)^2-${k}*sinh(x)^2+1/x`,'hiperbolica');
  for(const base of ['e','2','10'])agregar(`log((${u})^2,${base})`,'logaritmo-cuadrado');
  agregar(`ln(exp(${u}))`,'composicion-exp-log');
  agregar(`ln(e^(${u}))`,'composicion-exp-log');
  agregar(`exp(ln(${k}*x))`,'composicion-exp-log','positivo');
  agregar(`sqrt(${k}*x)^2`,'cuadrado-raiz','noNegativo');
}
for(const original of ['sin(1/x)^2+cos(1/x)^2','cosh(1/x)^2-sinh(1/x)^2'])agregar(original,original.startsWith('sin')?'pitagorica':'hiperbolica','positivo');
// Rational x samples now land exactly on pi-based trigonometric poles too.
for(const f of ['tan','cot','sec','csc'])agregar(`${f}(-pi*x/2)`,'paridad-funcion');
for(const f of ['sin','cos','tan','sec','asin','acos','atan','sinh','cosh','tanh','sech','asinh','atanh','exp','expm1','sqrt','cbrt','abs'])agregar(`${f}(0)`,'valor-notable');
for(const original of ['log(1,2)','log(2,2)','log(1,10)','log(e,e)'])agregar(original,'valor-notable');
for(const original of ['abs(atan(sqrt(2))-9/10)','abs(9/10-atan(sqrt(2)))',
 'abs(3*atan(sqrt(2))-27/10)','abs(-3*atan(sqrt(2))+27/10)',
 'abs(atan(2)-1)','abs(atan(-2)+1)','abs(atan(1)-1)','abs(atan(2)-2)'])agregar(original,'modulo-signo');
// Deliberately forged proposals test the independent checker's sensitivity.
const falsos=[
 ['sin(1/x)^2+cos(1/x)^2','1'],['cosh(1/x)^2-sinh(1/x)^2','1'],
 ['log(x^2,e)','2*log(x,e)'],['log(x^2,2)','2*log(abs(x),e)'],
 ['exp(log(x,e))','x'],['sqrt(x)^2','x'],['acos(0)','0'],['0*atanh(x)','0'],
 ['log(1,1)','0'],['9007199254740993*cosh(x)','9007199254740992*cosh(x)'],
];
const entrada=[...casos,...falsos.map(([original,resultado])=>({original,resultado,muestras}))];
const p=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarIdentidadesElementales.py'],{cwd:raiz,input:JSON.stringify(entrada),encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024});
if(p.error||p.status!==0)throw new Error(p.error?.message??p.stderr);
const r=JSON.parse(p.stdout);assert.equal(r.sympy,'1.14.0');assert.equal(r.resultados.length,entrada.length);
const porLey={};let muestrasDominio=0;
r.resultados.forEach((v,i)=>{
 const c=entrada[i];muestrasDominio+=v.muestrasExactasDominio;
 if(i<casos.length){assert.equal(v.valorSimbolicoDemostrado,true,JSON.stringify(c));assert.deepEqual(v.contraejemplos,[],JSON.stringify(c));porLey[c.ley]=(porLey[c.ley]??0)+1;}
 else assert(v.contraejemplos.length>0,`Falsificación no detectada: ${JSON.stringify(c)}`);
});
const informe={fecha:new Date().toISOString(),referencia:'SymPy 1.14.0',identidades:casos.length,falsificacionesRechazadas:falsos.length,muestrasDominio,porLey,
 alcance:'Pruebas simbólicas independientes de valor bajo supuestos reales declarados; dominio contrastado en muestras racionales exactas con evaluación del árbol original. Las muestras no prueban el dominio universal.',estado:'PASS'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'elementary-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
