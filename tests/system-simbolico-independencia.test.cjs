const {test}=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),path=require('node:path'),{buildSync}=require('esbuild');
const b=buildSync({stdin:{contents:'export {resolverParejaAfinTexto,verificarParejaAfinTexto} from "./src/CAS/api";',resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,metafile:true,platform:'node',format:'cjs'});
const m=new Module('affine-system-own',module);m.require=id=>{throw Error('Unexpected runtime import '+id);};m._compile(b.outputFiles[0].text,path.resolve('tmp/affine-system-own-memory.cjs'));const api=m.exports;
test('affine symbolic adapter emits no MathJS, Obsidian or host and executes with external imports blocked',()=>{
 const emitted=Object.keys(Object.values(b.metafile.outputs)[0].inputs);assert(!emitted.some(f=>/mathjs|obsidian|src\/host\//.test(f)));
 const r=api.resolverParejaAfinTexto('y=log(x,10)','y=3',{reloj:()=>0});assert.equal(r.estado,'calculado');assert.equal(r.valor.puntos[0].x.n,1000n);assert(api.verificarParejaAfinTexto('y=log(x,10)','y=3',r.valor,{reloj:()=>0}));
});
test('symbolic adapter keeps typed failure/cancellation and rejects altered mathematical evidence',()=>{
 assert.equal(api.resolverParejaAfinTexto('y=ln(x)','y=0',{cancelado:()=>true}).estado,'cancelado');
 assert.equal(api.resolverParejaAfinTexto('y=ln(x)','y=0',{presupuesto:{operaciones:0}}).estado,'presupuesto');
 const r=api.resolverParejaAfinTexto('y=log(x,2)','y=3',{reloj:()=>0});assert.equal(r.estado,'calculado');
 assert(!api.verificarParejaAfinTexto('y=log(x,2)','y=3',{...r.valor,puntos:[]},{reloj:()=>0}));
 assert.throws(()=>api.resolverParejaAfinTexto('y=ln(x)','y=0',{cancelado:()=>{throw Error('caller');}}),/caller/);
});
