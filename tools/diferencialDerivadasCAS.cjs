const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/differential-reference-api.cjs');
const b=buildSync({absWorkingDir:raiz,stdin:{contents:'export * from "./src/CAS/api"; export {derivarExpr} from "./src/solver/derivar";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const leer=t=>{const r=a.leerEntradaSimbolica(t,'matematico');assert(r,t);return r.expresion;};
const opt={reloj:()=>0,presupuesto:{nodos:2048,operaciones:2000000,celdas:2000000,grado:128,bits:8192}};
const texto=a.expresionExactaTexto,casos=[];
const condiciones=cs=>cs.flatMap(c=>c.tipo==='y'?condiciones(c.partes):[{tipo:c.tipo,expr:texto(c.expr)}]);
function escalar(original,variable='x',orden=1){
 const e=leer(original),r=a.derivarGeneral(e,variable,orden,opt);assert.equal(r.estado,'calculado',original);assert(a.verificarDerivadaGeneral(e,variable,orden,r.valor,opt),original);
 casos.push({operacion:'derivada',originales:[original],variables:[variable],orden,resultados:[[texto(r.valor.derivada)]],condiciones:condiciones(r.valor.condiciones)});
}
for(let k=0;k<3;k++)for(const f of a.CATALOGO.values())if(f.derivada&&!['floor','ceil','round','fix'].includes(f.id)) {
 const u=k?`${k+1}*x+${k}`:'x';
 if(f.aridad===1)escalar(`${f.id}(${u})`);
 else {
  const s=f.id==='hypot'?`hypot(${u},y,z)`:f.id==='atan2'?`atan2(${u},y)`:`${f.id}(${u},y+2)`;
  escalar(s);escalar(s,'y');
 }
}
for(const s of ['exp(sin(x))*log(1+x^2,e)','x^x','log(x,2*x)','atan2(x,x^2+1)','nthRoot(x,2+x)','hypot(x,2*x)','0/x','sqrt(1+x^2)','abs(x)','sin(x)*exp(x)*(1+x^2)','gamma(y)*x','9007199254740993*x^2','x^0','cbrt(x)'])for(const n of [1,2])escalar(s,'x',n);
for(const s of ['sin(x)','exp(x)','x^12'])for(const n of [3,6,12])escalar(s,'x',n);
for(const s of ['x^(1/3)','x^(2/3)','x^(-1/3)','nthRoot(x,-3)','nthRoot(x^3,3)','nthRoot(x^5,5)',
 'cbrt(x^3)','nthRoot(x,1)','potenciaReal(x,floor(-1))','potenciaReal(x,ceil(-1/2))',
 'atan(sqrt(x+1)/(x^2+1))','acot(x^2)*sqrt(x)'])for(const n of [1,2])escalar(s,'x',n);
// Exercise the public 2D consumer, including its compatibility format proposal
// and guard transport. Re-check the actual published body before Python sees it.
const productivas=['x^x','atan(sqrt(x+1)/(x^2+1))','acot(x^2)*sqrt(x)','sqrt(x)/(x+1)',
 'sin(x)/cos(x)','x^2/x','(x^2-1)/(x-1)','x*log(x,e)','e^(3*x)','abs(x)','nthRoot(x^3,3)'];
for(const original of productivas){
 const e=a.leerEntradaSimbolica(original,'lmath').expresion,g=a.derivarGeneral(e,'x',1,opt),publicada=a.derivarExpr(original);
 assert.equal(g.estado,'calculado');assert(publicada,original);let d=a.leerEntradaSimbolica(publicada,'matematico').expresion;
 const condicionada=d;while(d.clase==='condicionado')d=d.cuerpo;
 assert(a.verificarDerivadaGeneral(e,'x',1,{...g.valor,derivada:d},opt),original);
 assert(a.verificarCondicionesDesdeDefinicionDiferencial(condicionada,g.valor.condiciones,opt),original);
 casos.push({operacion:'derivada',originales:[texto(e)],variables:['x'],orden:1,resultados:[[texto(d)]],condiciones:condiciones(g.valor.condiciones),consumidor:'2D-productivo'});
}
const vs=['x','y','z'];
for(const s of ['x^2+y^2+z^2','sin(x*y)+z','exp(x)+y^3','x*y+1/y'])for(const op of ['gradiente','hessiano']) {
 const e=leer(s),r=a[op==='gradiente'?'gradienteGeneral':'hessianoGeneral'](e,vs,opt);assert.equal(r.estado,'calculado');
 assert(a[op==='gradiente'?'verificarGradienteGeneral':'verificarHessianoGeneral'](e,vs,r.valor,opt));
 casos.push({operacion:op,originales:[s],variables:vs,resultados:r.valor.expresiones.map(f=>f.map(texto)),condiciones:condiciones(r.valor.condiciones)});
}
for(const ss of [['sin(x*y)','exp(z)+x'],['x*y','1/(1+z^2)'],['sqrt(1+x^2)','cos(y*z)','log(1+x^2+y^2,e)']]) {
 const es=ss.map(leer),r=a.jacobianoGeneral(es,vs,opt);assert.equal(r.estado,'calculado');assert(a.verificarJacobianoGeneral(es,vs,r.valor,opt));
 casos.push({operacion:'jacobiano',originales:ss,variables:vs,resultados:r.valor.expresiones.map(f=>f.map(texto)),condiciones:condiciones(r.valor.condiciones)});
}
for(const s of ['x^2+y^2-1','sin(x*y)+z','exp(x)+y^3','x*y+1/y'])for(const orden of [1,2]) {
 const e=leer(s),r=a.derivarImplicitaGeneral(e,'x','y',orden,opt);assert.equal(r.estado,'calculado');assert(a.verificarDerivadaImplicitaGeneral(e,'x','y',orden,r.valor,opt));
 casos.push({operacion:'implicita',originales:[s],variables:['x','y'],orden,resultados:[[texto(r.valor.primera),...(orden===2?[texto(r.valor.segunda)]:[])]],condiciones:condiciones(r.valor.condiciones)});
}
const falsos=casos.slice(0,12).map(c=>({...c,resultados:c.resultados.map((f,i)=>f.map((t,j)=>i===0&&j===0?`(${t})+1`:t))}));
const p=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarDiferencialesCAS.py'],{cwd:raiz,input:JSON.stringify([...casos,...falsos]),encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
if(p.error||p.status!==0)throw new Error(p.error?.message??p.stderr);const r=JSON.parse(p.stdout);assert.equal(r.sympy,'1.14.0');assert.equal(r.resultados.length,casos.length+falsos.length);
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'differential-reference-details.json'),JSON.stringify({casos:[...casos,...falsos],referencia:r},null,2)+'\n');
let identidades=0,puntosExactos=0,puntos120Digitos=0,puntosPorDefinicion=0;
r.resultados.forEach((v,i)=>{if(i<casos.length){assert(v.simbolica,JSON.stringify({caso:casos[i],referencia:v}));assert.deepEqual(v.contraejemplos,[],JSON.stringify(casos[i]));assert(v.puntosExactos+v.puntos120Digitos>0,JSON.stringify(casos[i]));identidades+=v.identidades;puntosExactos+=v.puntosExactos;puntos120Digitos+=v.puntos120Digitos;puntosPorDefinicion+=v.puntosPorDefinicion;}else assert(!v.simbolica&&v.contraejemplos.length>0,'falsificación no detectada');});
const informe={fecha:new Date().toISOString(),referencia:'SymPy 1.14.0',casos:casos.length,casosProductivos:productivas.length,identidades,puntosExactos,puntos120Digitos,puntosPorDefinicion,falsificacionesRechazadas:falsos.length,
 alcance:'Propuestas escalares, órdenes hasta 12, gradientes, jacobianos, hessianos e implícitas. Identidades simbólicas en una rama real positiva declarada; muestras exactas y a 120 dígitos verifican otras regiones bajo condiciones y original definido. Floor/ceil/round/fix se cubren por teoremas locales y evidencia numérica separada, no por diff global de escalones. Muestras no prueban dominio universal.',estado:'PASS'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'differential-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
