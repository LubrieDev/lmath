const {test,before}=require('node:test'),assert=require('node:assert/strict'),{build}=require('esbuild'),Module=require('node:module'),path=require('node:path');
let b,api;before(async()=>{b=await build({stdin:{contents:'export {resolverParejaAfinAlgebraicaTexto,verificarParejaAfinAlgebraicaTexto,proyectarPuntoAlgebraico,comprobarPuntoAlgebraico,expresionesPuntoAlgebraico,expresionExactaLatex,leerEntradaSimbolica,reducirCerosElementales,verificarCerosElementales} from "./src/CAS/api";',resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,metafile:true,platform:'node',format:'cjs',plugins:[{name:'reserved-scope',setup(b){b.onLoad({filter:/[\\/]3d[\\/]/i},()=>{throw Error('Reserved scope');});}}]});
const m=new Module('own-algebraic-points',module);m.require=id=>{throw Error('Unexpected external import '+id);};m._compile(b.outputFiles[0].text,path.resolve('tmp/own-algebraic-points-memory.cjs'));api=m.exports;});const o={reloj:()=>0};
test('algebraic transport and exact Root presentation execute with MathJS/Obsidian/host imports blocked',()=>{
 const emitted=Object.keys(Object.values(b.metafile.outputs)[0].inputs);assert(!emitted.some(f=>/mathjs|obsidian|src\/host\//i.test(f)));
 const r=api.resolverParejaAfinAlgebraicaTexto('x^5-x-1=0','y=x',o);assert.equal(r.estado,'calculado');assert(api.verificarParejaAfinAlgebraicaTexto('x^5-x-1=0','y=x',r.valor,o));
 const p=r.valor.puntos[0],q=api.proyectarPuntoAlgebraico(p,o);assert.equal(q.estado,'calculado');assert(q.valor.x>1&&q.valor.x<2);
 assert(api.expresionExactaLatex(api.expresionesPuntoAlgebraico(p)[0]).includes('operatorname{Root}'));
 const v=api.comprobarPuntoAlgebraico(api.leerEntradaSimbolica('y^5-y-1','lmath').expresion,p,o);assert.equal(v.estado,'calculado');assert.equal(v.valor,true);
});
test('global exponential tangent certificates are independently replayable without numerical evaluation',()=>{
 const e=api.leerEntradaSimbolica('exp(3*x-2)-1-(3*x-2)','lmath').expresion,r=api.reducirCerosElementales(e,o);assert.equal(r.estado,'calculado');assert(r.valor.pasos.some(p=>p.regla==='tangente-exponencial'));assert(api.verificarCerosElementales(e,r.valor,o));
 assert.equal(api.resolverParejaAfinAlgebraicaTexto('x^3=2','y=x',{cancelado:()=>true}).estado,'cancelado');
});
