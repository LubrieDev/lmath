const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),herramientas=['tools/diferencialOrdenExponentesCAS.cjs','tools/verificarOrdenExponentes.py'];
const fuentes=huellasFuentesCAS(herramientas),archivo=path.join(raiz,'tmp/cas-expansion/exponent-order-api.cjs');
const b=buildSync({stdin:{contents:'export {normalizar,deMathjs,aMathjs} from "./src/CAS/api";export {parse} from "mathjs";export {formatearCanonico} from "./src/algebra/formato";export {ordenarPolinomioDescendente} from "./src/algebra/latex/ordenPolinomio";export {simplificarEcuaciones,simplificarBloqueLatex} from "./src/algebra/simplificar";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
let semilla=20261013;const rand=n=>{semilla=(Math.imul(1664525,semilla)+1013904223)>>>0;return semilla%n;};
const entradas=['3*x+x*sqrt(x)','x+x^3+x^2','2*x^2+5*x^4-x','x^(1/2)+x^2+x',
 'x^(-3/2)+x^(-1)+x^(-2)+1','x^(1+1/2)+x*sqrt(x)+2*x^(3/2)',
 'sqrt(x)+x*cbrt(x)+x^(-1/3)','-3*x-2*x^4+x^(2/3)',
 'x^2-2*sqrt(2*x)-x^pi','x^2+x^e+x^pi','x^(-pi)+x^(-2)+x^(-e)',
 'x^(pi-2)+x^(pi+1)+x^pi','sqrt(7*x)+x+x^sqrt(2)',
 'x^(pi/2)+x^2+x^(3/2)','x*x^pi+x^2+x^pi','-1000*x^e+x^pi-2*x^sqrt(2)'];
for(let i=0;i<160;i++){
 const ts=[];for(let k=0;k<5;k++){
  const p=rand(15)-7,d=rand(7)+1,c=rand(8)+2,rad=rand(7);
  const factor=rad===0?'x*sqrt(x)':rad===1?'cbrt(x)':`x^(${p}/${d})`;
  ts.push(`${rand(2)?'-':''}${c}*${factor}`);
 }entradas.push(ts.join('+'));
}
const casos=entradas.map((entrada,i)=>{
 const n=a.parse(entrada),e=a.deMathjs(n);assert(e);const normal=a.normalizar(e),vuelta=a.aMathjs(normal);assert(vuelta);
 const productivo=i<4||i>=8&&i<16?a.simplificarEcuaciones([entrada])[0]:undefined;
 if(i===0){const tex=a.simplificarBloqueLatex([entrada]);assert(tex.includes('\\sqrt')&&tex.indexOf('\\sqrt')<tex.indexOf('3x'),tex);}
 if(productivo)assert.equal(a.simplificarEcuaciones([productivo])[0],productivo,'production idempotence');
 return {entrada,texto:a.formatearCanonico(n),presentacion:a.ordenarPolinomioDescendente(n).toString(),normal:vuelta.toString(),productivo};
});
const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarOrdenExponentes.py'],{cwd:raiz,input:JSON.stringify(casos),encoding:'utf8',timeout:60000,maxBuffer:1024*1024});
if(py.error||py.status!==0)throw new Error(py.error?.message??py.stderr);const r=JSON.parse(py.stdout);assert.equal(r.estado,'PASS');
assert.deepEqual(huellasFuentesCAS(herramientas),fuentes);
const informe={fecha:new Date().toISOString(),...r,semilla:20261013,fuentes,alcance:'Independent Fraction exact exponents and SymPy positive-domain equality. Productive text/presentation must preserve signed term multiplicities, root calls and written exact exponent ASTs; kernel may apply its existing domain-safe normalization. Finite generated scope; unit/native suites separately cover undefined values, mixed variables, ties, source domains and typography.'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'exponent-order-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify({...informe,fuentes:undefined}));
