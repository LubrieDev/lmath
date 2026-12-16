/* Exact independent source/operator/primitive/value checks, plus bounded stress. */
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const {buildSync}=require('esbuild'),{spawnSync}=require('node:child_process');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const root=path.resolve(__dirname,'..'),folder=path.join(root,'tmp/cas-stress');
const tools=['tools/diferencialBarrowEstresCAS.cjs','tools/verificarBarrowEstresCAS.py','tests/referencia/integrales-estres.ts'];
const json=v=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x);
fs.mkdirSync(folder,{recursive:true});const sources=huellasFuentesCAS(tools);
const code=buildSync({stdin:{contents:`export {leerEntradaSimbolica,extraerIntegral} from './src/CAS/api';
 export {integrarExpr} from './src/solver/integrar';export {integralOperadorLatex,integralPrimitivaLatex} from './src/solver/integral';
 export {evaluarArea,cuerpoAreaLatexExacto} from './src/host/analysis/areaIntegral';
 export * from './tests/referencia/integrales-estres';`,resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false}).outputFiles[0].text;
const m=new Module(path.join(root,'tools/.barrow-stress.cjs'),module);m.paths=module.paths;m._compile(code,m.id);const api=m.exports;
const ast=s=>{const e=api.leerEntradaSimbolica(s,'lmath');assert(e,'Unreadable actual output: '+s);return e.expresion;};
let seed=Number(process.env.LMATH_STRESS_SEED??20261015);const initialSeed=seed;
const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
const n=Number(process.env.LMATH_STRESS_SAMPLES??32),cases=[];assert(Number.isSafeInteger(n)&&n>0&&n<=128);
function add(family,e,a='0',b='1',extra={}){cases.push({family,e,a,b,...extra});}
for(let i=0;i<n;i++){
 const p=random(19)+1,q=random(23)+2,k=10+random(15),sign=random(2)?'+':'-';
 add('coeficiente-casi-entero',`(1${sign}${p}/10^${k})*sin(x)`,'0','pi');
 add('pendiente-racional',`sin((${p}/${q})*x)`);
 add('pendiente-casi-entera',`sin((1${sign}${p}/10^${k})*x)`);
 add('intervalo-pequeno-exp','exp(x)','0',`1/10^${k}`);
 add('intervalo-pequeno-cos','cos(x)','0',`1/10^${k}`);
 add('valor-pequeno',`exp(x)/10^${k}`);
 const coef=Array.from({length:3+random(5)},(_,j)=>`${j%2?'-':'+'}${random(9)+1}/(${q+j}+1/(${p+j}+1/${q}))`).join('').replace(/^\+/,'');
 add('suma-finita-anidada',`(${coef})*sin(x)`,'0','pi');
 add('decimal-escrito-largo',`(1.0000000000000000000${p})*sin(x)`,'0','pi',{allowUnsupportedPrimitive:true});
}
for(const count of [8,16,32]){
 const coef=Array.from({length:count},(_,j)=>`${j%2?'-':'+'}1/(${j+2}+1/(${j+3}+1/${j+4}))`).join('').slice(1);
 add('suma-brutal-'+count,`(${coef})*sin(x)`,'0','pi',{allowUnsupportedPrimitive:true});
}
add('limites-colapsados','exp(x)','1','1.000000000000000000000000000001',{expected:'precision'});
add('intervalo-nulo','exp(x)','1','1');
add('estres-original',null,'1','5',{source:api.INTEGRAL_ESTRES_LOG_SIGNO,expected:'domain'});
add('estres-real-corto',api.INTEGRANDO_ESTRES_REAL,'1','1.0625',{allowUnsupportedPrimitive:true,stress:true});
add('estres-real-largo',api.INTEGRANDO_ESTRES_REAL,'1','5',{allowUnsupportedPrimitive:true,stress:true});
const rows=[];
for(let i=0;i<cases.length;i++){
 const c=cases[i],source=c.source??`\\int_{${c.a}}^{${c.b}} ${c.e} dx`;
 fs.writeFileSync(path.join(folder,'current-reference.json'),json({i,family:c.family,source}));
 const it=api.extraerIntegral(source);assert(it,source);const original=ast(it.integrando);
 const operator=api.integralOperadorLatex(source),op=api.extraerIntegral(operator);assert(op,operator);
 const primitive=api.integrarExpr(it.integrando),barrow=api.integralPrimitivaLatex(source);
 const area=api.evaluarArea(source),panel=api.cuerpoAreaLatexExacto(source,area);
 const barrowMatch=barrow?.match(/^\\left\[(.*)\\right\]_/);
 rows.push({...c,source,original,operator:ast(op.integrando),operatorTex:operator,
  primitive:primitive?ast(primitive):null,barrow:barrowMatch?ast(barrowMatch[1]):null,
  aAST:ast(it.a),bAST:ast(it.b),operatorA:ast(op.a),operatorB:ast(op.b),area,panel,body:panel.cuerpo&&!panel.cuerpo.startsWith('\\text')?ast(panel.cuerpo):null});
}
fs.writeFileSync(path.join(folder,'inputs.json'),json({seed:initialSeed,rows}));
const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarBarrowEstresCAS.py'],{
 cwd:root,input:json({seed:initialSeed,rows}),encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
if(py.error||py.status!==0)throw Error(py.error?.message??py.stderr);
const reference=JSON.parse(py.stdout);
if(reference.estado!=='PASS')fs.writeFileSync(path.join(folder,'reference-failure.json'),JSON.stringify(reference,null,2)+'\n');
assert.equal(reference.estado,'PASS',json(reference.failures));
assert.deepEqual(huellasFuentesCAS(tools),sources);
const result={fecha:new Date().toISOString(),...reference,fuentes:sources};
fs.writeFileSync(path.join(folder,'reference.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({...result,fuentes:Object.keys(sources).length},null,2));
