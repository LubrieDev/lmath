/* Adversarial finite corpus. Node supplies actual consumer outputs; Python
 * independently checks exact values and original (pre-cancellation) domains. */
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),{buildSync}=require('esbuild');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),carpeta=path.join(raiz,'tmp/cas-adversarial');
const herramientas=['tools/diferencialFraccionesAnidadasCAS.cjs','tools/verificarFraccionesAnidadasCAS.py'];
const inicial=huellasFuentesCAS(herramientas),semilla=Number(process.env.LMATH_FRACTION_SEED??20261014);
let estado=semilla>>>0;
const entero=(min,max)=>{estado=(Math.imul(estado,1664525)+1013904223)>>>0;return min+estado%(max-min+1);};
const b=buildSync({stdin:{contents:`export {leerEntradaSimbolica,presentarRacionalTexto,simplificarRacionalTexto} from './src/CAS/api';
 export {simplificarEcuaciones,simplificarBloqueLatex} from './src/algebra/simplificar';`,resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(path.join(carpeta,'api.cjs'),module);m.paths=module.paths;m._compile(b.outputFiles[0].text,m.id);const api=m.exports;
const ast=t=>{const e=api.leerEntradaSimbolica(t,'lmath');assert(e,'Unreadable consumer output: '+t);return e.expresion;};
const casos=[];
const anadir=(familia,fuente,puntos=[])=>casos.push({id:casos.length,familia,fuente,puntos});
for(const s of ['1/(1+1/(1+1/x))','1/(1/x)','1/(x-1)-1/(x-1)','(x^2-1)/(x-1)',
 '0/0','0*(1/0)','(x-x)^0','(x/x)^0','0/(x-1)','sqrt(x^2)/x',
 '(9007199254740993*x+1)/(x+2)','(0.123456789012345*x+0.2)/(x+0.3)',
 '(0.123456789012345*x+0.2)/0.3','1/(sqrt(2)+1)','sqrt(2)/3+sqrt(2)/7',
 '(sqrt(x))^2','sqrt(x)*sqrt(x)','sqrt(x^2)-x','(x^2)^(1/2)','x^(1/2)+x^(3/2)',
 '1/(x-sqrt(2))-1/(x-sqrt(2))','0/(x-sqrt(2))'])anadir('regresiones',s,['sqrt(2)','-sqrt(2)']);
for(const n of [8,16,32]){
 anadir('estres-fuera-de-admision',Array.from({length:n},(_,j)=>`1/(${j+2}+1/(${j+3}+1/${j+5}))`).join('+'));
 anadir('estres-fuera-de-admision',Array.from({length:n},(_,j)=>`1/((x+${j+1})*(x+${j+2}))`).join('+'));
}
let profunda='2';for(let i=0;i<24;i++)profunda=`1/(2+${profunda})`;
anadir('estres-fuera-de-admision',profunda);
for(const s of ['(x^2-2)/(x^2-2)','1/(1/(x^2-2))','1/(1/(x^5-x-1))','0/(1/(x^2-2))',
 'sqrt((x^2-2)^2)/(x^2-2)','x^(2/3)+x^(-1/3)','(0.000000000000000000000000000001*x+1)/(x+0.000000000000000000000000000001)',
 '(1.000000000000000000000000000001/(x+1)-1/(x+1))'])anadir('fronteras-exactas',s,['sqrt(2)','-sqrt(2)']);
for(const s of ['0/(x-y)','0/(x+y)','(x-y)^0','(x-y)/(x-y)','1/(x-y)-1/(x-y)',
 '(x^2-y^2)/(x-y)','(x*y-y^2)/(x-y)','y/(x-y)-y/(x-y)'])anadir('fronteras-diagonales',s);
const n=Number(process.env.LMATH_FRACTION_SAMPLES??64);assert(Number.isInteger(n)&&n>0&&n<=512);
for(let i=0;i<n;i++){
 const a=entero(1,17),b=entero(1,19),c=entero(1,23),d=entero(1,29),k=entero(-7,7);
 const q=`(${a}/${b})`,r=`(${c}/${d})`,u=`(x-(${k}))`;
 anadir('fracciones-constantes',`1/(${q}+1/(${r}+1/(${q}+${r})))`);
 let suma=[];for(let j=1;j<=3+i%5;j++)suma.push(`(${j%2?1:-1})/(${a}+${j}/(${b}+${j}/${c}))`);
 anadir('sumas-finitas-anidadas',suma.join('+'));
 anadir('telescopicas',Array.from({length:3+i%3},(_,j)=>`1/((x+${a+j})*(x+${a+j+1}))`).join('+'),Array.from({length:5},(_,j)=>String(-a-j)));
 anadir('reciprocos-y-huecos',`1/(1/(${u}))+${q}/(${u})-${q}/(${u})`,[String(k)]);
 anadir('cocientes-anidados',`(${q}/${u}+${r}/(x+${a}))/(${q}/${u}-${r}/(x+${a}))`,[String(k),String(-a)]);
 anadir('polos-y-cancelacion',`(${u}^2-${q}^2)/(${u}-${q})`,[`${k}+${q}`]);
 const decimal=`0.${String(entero(100000000,999999999))}${String(entero(100000,999999))}`;
 anadir('decimales-exactos',`(${decimal}*x+${q})/(x+${r})`,[`-${r}`]);
 anadir('racionales-grandes',`((9007199254740993+${i})*x+${a})/(${b}*x+${c})`,[`-${c}/${b}`]);
 anadir('irracionales-constantes',`(${q}/(sqrt(${a})+${r})+${r}/(sqrt(${c})+${q}))`);
 anadir('radicales-y-signos',`sqrt((${q}*x-${r})^2)/(${u})+sqrt(x^2)/(${a}+x^2)`,[String(k),`${r}/${q}`]);
 anadir('radicales-parciales',`(sqrt(${u})/(${q}+sqrt(${u})))-sqrt(${u})/(sqrt(${u})+${q})`,[String(k)]);
 anadir('exponentes-fraccionarios',`x^(-${1+i%3}/2)+${q}*x^(1+1/2)-${r}*sqrt(x)`,['0']);
 anadir('variables-distintas',`${q}/(x+${a})+${r}/(y+${b})+1/((x+${a})*(y+${b}))`);
 anadir('parametros-y-huecos-anidados',`y/(${a}+1/(${b}+x))+y/(${a}+2/(${b}+x))`,[String(-b)]);
}
const json=v=>JSON.stringify(v,(_k,v)=>typeof v==='bigint'?String(v):v);
fs.mkdirSync(carpeta,{recursive:true});
for(const c of casos){
 fs.writeFileSync(path.join(carpeta,'current-case.json'),json({id:c.id,familia:c.familia,fuente:c.fuente,fase:'texto'}));
 c.original=ast(c.fuente);
 c.texto=api.simplificarEcuaciones([c.fuente])[0];c.panel=ast(c.texto);
 fs.writeFileSync(path.join(carpeta,'current-case.json'),json({id:c.id,familia:c.familia,fuente:c.fuente,fase:'latex'}));
 c.latex=api.simplificarBloqueLatex([c.fuente]);c.presentado=ast(c.latex.replace(/^f\(x\)=/,'').replace(/=0$/,''));
 c.segundo=api.simplificarEcuaciones([c.texto])[0];c.repetido=ast(c.segundo);
 fs.writeFileSync(path.join(carpeta,'current-case.json'),json({id:c.id,familia:c.familia,fuente:c.fuente,fase:'api'}));
 const exacto=api.presentarRacionalTexto(c.fuente,{reloj:()=>0});c.estadoRacional=exacto.estado;
 if(exacto.estado==='verificada'){c.racional=ast(exacto.texto);c.racionalLatex=ast(exacto.latex);}
 const simplificado=api.simplificarRacionalTexto(c.fuente,{reloj:()=>0});c.estadoSimplificadorRacional=simplificado.estado;
 if(simplificado.estado==='verificada'){c.simplificadorRacional=ast(simplificado.texto);c.simplificadorRacionalLatex=ast(simplificado.latex);}
}
fs.mkdirSync(carpeta,{recursive:true});fs.writeFileSync(path.join(carpeta,'inputs.json'),json({semilla,casos}));
const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarFraccionesAnidadasCAS.py'],{
 cwd:raiz,input:json({semilla,casos}),encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
if(py.error||py.status!==0)throw new Error(py.error?.message??py.stderr);
assert.deepEqual(huellasFuentesCAS(herramientas),inicial,'Sources changed during reference');
const referencia=JSON.parse(py.stdout),informe={fecha:new Date().toISOString(),...referencia,fuentes:inicial};
fs.writeFileSync(path.join(carpeta,'reference.json'),JSON.stringify(informe,null,2)+'\n');
console.log(JSON.stringify({...referencia,fuentes:Object.keys(inicial).length},null,2));
assert.equal(referencia.estado,'PASS','Independent counterexamples: tmp/cas-adversarial/reference.json');
