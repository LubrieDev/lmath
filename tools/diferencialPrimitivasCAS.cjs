const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/primitive-reference-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api"; export {integrarExpr} from "./src/solver/integrar";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const leer=s=>{const r=a.leerEntradaSimbolica(s,'matematico');assert(r,s);return r.expresion;};
const opt={reloj:()=>0,presupuesto:{operaciones:2000000,celdas:2000000,nodos:2048}},casos=[];
function caso(original,propuesta,consumidor='kernel') {
  const e=leer(original),r=a.integrarRacional(e,'x',opt);assert.equal(r.estado,'calculado',original);
  const F=propuesta??a.expresionExactaTexto(r.valor.primitiva);
  assert(a.verificarPrimitivaRacional(e,{...r.valor,primitiva:leer(F)},opt),original);
  casos.push({original,primitiva:F,consumidor});
}
for(let k=1;k<=10;k++)for(const s of [`(${k}*x+${k+2})/(x^2+${k}*x+${k*k+1})`,`1/(x^2+${k})^2`,`1/(x^2-${k+1})`])caso(s);
for(let k=1;k<=12;k++)for(const s of [`${k}*(3*x^2+1)/(x^3+x+${k})`,`(4*x^3+1)/(x^4+x+${k})`,`(3*x^2+1)/(x^3+x+${k})-(3*x^2+1)/(x^3+x+${k})^2`])caso(s);
for(const s of ['(3*x^2+1)/(x^3+x+1)+1/(x^2+1)','(4*x^3+1)/(x^4+x+1)+1/(x^2-2)',
 'x^3+2/3+(3*x^2+1)/(x^3+x+1)-2/(x-2)^3','9007199254740993*(3*x^2+1)/(x^3+x+1)',
 '-9007199254740993*(3*x^2+1)/(x^3+x+1)^2','-(3*x^2+1)/(x^3+x+1)^2','-(4*x^3+1)/(x^4+x+1)^2',
 '-3*(3*x^2+1)/(x^3+x+1)^4','(x-1)/(x^2-1)','0/x'])caso(s);
for(const [s,F] of [['1/x','ln(abs(3*x))+7'],['2*x/(x^2+1)','ln(x^2+1)-11'],['(2*x+1)/(x^2+x+1)','ln(x^2+x+1)'],
 ['1/(x^2+1)','atan(x)+9'],['1/(x^2-2)','ln(abs((x-sqrt(2))/(x+sqrt(2))))/(2*sqrt(2))+3']])caso(s,F,'propuesta-manual');
for(const s of ['(3*x^2+1)/(x^3+x+1)','(4*x^3+1)/(x^4+x+1)','(3*x^2+1)/(x^3+x+1)-(3*x^2+1)/(x^3+x+1)^2',
 '9007199254740993*(3*x^2+1)/(x^3+x+1)','(3*x^2+1)/(x^3+x+1)+1/(x^2+1)','-(3*x^2+1)/(x^3+x+1)^2']) {
  const F=a.integrarExpr(s);assert(F,s);caso(s,F,'2D-productivo');
}
const falsos=casos.slice(0,12).map(c=>({...c,primitiva:`(${c.primitiva})+x`,falsificacion:'valor'}));
falsos.push(...casos.slice(0,12).map(c=>({...c,primitiva:`(${c.primitiva})+0/(x-7)`,falsificacion:'dominio'})));
fs.mkdirSync(path.dirname(archivo),{recursive:true});
fs.writeFileSync(path.join(path.dirname(archivo),'primitive-reference-input.json'),JSON.stringify([...casos,...falsos],null,2)+'\n');
const p=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarPrimitivasCAS.py'],{cwd:raiz,input:JSON.stringify([...casos,...falsos]),encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
if(p.error||p.status!==0)throw new Error(p.error?.message??p.stderr);const r=JSON.parse(p.stdout);assert.equal(r.sympy,'1.14.0');assert.equal(r.resultados.length,casos.length+falsos.length);
let puntosExactos=0;
r.resultados.forEach((v,i)=>{if(i<casos.length){assert(v.simbolica,JSON.stringify({caso:casos[i],referencia:v}));assert.deepEqual(v.contraejemplos,[],JSON.stringify(casos[i]));assert(v.puntosExactos>0);puntosExactos+=v.puntosExactos;}
  else if(falsos[i-casos.length].falsificacion==='valor')assert(!v.simbolica&&v.contraejemplos.length>0,'valor falso no detectado');
  else assert(v.simbolica&&v.contraejemplos.some(x=>x.motivo==='dominio'),'agujero nuevo no detectado');});
const informe={fecha:new Date().toISOString(),referencia:'SymPy 1.14.0',casos:casos.length,casosProductivos:casos.filter(c=>c.consumidor==='2D-productivo').length,puntosExactos,falsificacionesRechazadas:falsos.length,
  alcance:'Diferenciación simbólica independiente de primitivas propuestas; log(abs(u)) se diferencia localmente como log(u) bajo u!=0. Dominio contrastado por recorrido del texto original sin evaluar y muestras racionales exactas, separado del valor. Incluye agujeros cancelados; muestras no prueban dominio universal.',estado:'PASS'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'primitive-reference-details.json'),JSON.stringify({casos:[...casos,...falsos],referencia:r},null,2)+'\n');fs.writeFileSync(path.join(path.dirname(archivo),'primitive-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
