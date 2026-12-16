const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),Module=require('node:module'),{buildSync}=require('esbuild');
const root=path.resolve(__dirname,'..'),b=buildSync({absWorkingDir:root,stdin:{contents:'export {resolverRaicesTexto,reducirCerosElementales,verificarCerosElementales,leerEntradaSimbolica} from "./src/CAS/api";',resolveDir:root,loader:'ts'},bundle:true,write:false,metafile:true,platform:'node',format:'cjs'});
const m=new Module('own-graph-roots',module);m.require=id=>{throw Error('Unexpected external runtime import '+id);};m._compile(b.outputFiles[0].text,path.join(root,'tmp/own-graph-roots-memory.cjs'));const api=m.exports;
test('graph root preparation, exact forms and elementary reductions emit no MathJS or host code',()=>{
 const inputs=Object.entries(Object.values(b.metafile.outputs)[0].inputs).filter(([f,v])=>v.bytesInOutput>0&&(/node_modules\/(mathjs|obsidian)\//.test(f)||f.startsWith('src/host/')));assert.deepEqual(inputs,[]);
 for(const [s,expected]of [['log(x,e)',['1']],['sqrt(x)-1',['1']],['abs(x)',['0']],['x^2-1',['-1','1']],['x-20',['20']]]){const r=api.resolverRaicesTexto(s,{reloj:()=>0});assert.equal(r.estado,'calculado');assert.deepEqual(r.valor.resumenGlobal,{tipo:'finito',valores:expected,ordenRacional:expected.map(n=>[n,'1'])});assert.doesNotThrow(()=>JSON.stringify(r.valor));}
 for(const s of ['tan(x)','sin(x)^2+sin(x)^4']){const r=api.resolverRaicesTexto(s,{reloj:()=>0});assert.equal(r.estado,'calculado');assert.equal(r.valor.resumenGlobal.tipo,'periodico');}
});
test('graph root preparation keeps resource failures and callback exceptions distinct',()=>{
 for(const [options,status]of [[{presupuesto:{operaciones:0}},'presupuesto'],[{cancelado:()=>true},'cancelado'],[{presupuesto:{milisegundos:Infinity}},'entrada-invalida']]){const r=api.resolverRaicesTexto('log(x,e)',options);assert.equal(r.estado,status);}
 assert.throws(()=>api.resolverRaicesTexto('log(x,e)',{cancelado:()=>{throw Error('caller failure');}}),/caller failure/);
 const e=api.leerEntradaSimbolica('sqrt(x)-1','lmath').expresion,v=api.reducirCerosElementales(e,{reloj:()=>0});assert.equal(v.estado,'calculado');assert.equal(api.verificarCerosElementales(e,v.valor,{presupuesto:{operaciones:0}}),false);
});
