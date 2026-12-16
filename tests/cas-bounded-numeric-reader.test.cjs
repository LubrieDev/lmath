const {test}=require('node:test');const assert=require('node:assert/strict');const path=require('node:path'),Module=require('node:module');const {buildSync}=require('esbuild');
const { plazoSeguridad } = require('./plazoSeguridad.cjs');
const root=path.resolve(__dirname,'..');
const bundle=buildSync({absWorkingDir:root,stdin:{contents:'export * from "./src/CAS/api";',resolveDir:root,loader:'ts'},bundle:true,write:false,metafile:true,platform:'node',format:'cjs'});
const m=new Module(path.join(root,'tests/memory-bounded-reader.cjs'),module);m.paths=module.paths;m.require=id=>{throw Error('External dependency: '+id);};m._compile(bundle.outputFiles[0].text,m.id);const api=m.exports;
const read=(s,o={})=>api.leerProgramaNumericoAcotado(s,{reloj:()=>0,...o});
const shared=()=>api.ejecutarConRecursos({reloj:()=>0,presupuesto:{bits:4096,nodos:2048,profundidad:64}},r=>r).valor;

test('P4: bounded reader reuses own IR and nullable compatibility',()=>{
 for(const s of ['-0','1e16+(x-1e16)','x/-1','(-32)^(1/5)','0^1e-1000','2^(1e16+1-1e16)','atan2(y,x)','dom(x,y)','x^y','1/(1/0)']){
  const r=read(s);assert.equal(r.estado,'calculado',s);assert.deepEqual(r.valor,api.leerProgramaNumerico(s),s);assert.ok(r.estadisticas.operaciones>0);assert.ok(r.estadisticas.celdas>0);
 }
 assert.equal(Object.is(api.compilarProgramaReal(read('-0').valor,[])(),-0),true);
 assert.equal(bundle.metafile.inputs['node_modules/mathjs/lib/cjs/defaultInstance.js'],undefined);assert.doesNotMatch(bundle.outputFiles[0].text,/require\(["'](?:mathjs|obsidian)["']\)/);
});
test('P4: grammar rejection, invalid syntax and literal bounds stay distinct',()=>{
 for(const s of ['2x','phi(x)','[1,2]','x mod 0','Infinity','NaN','2^pi','2^(2^4096)'])assert.equal(read(s).estado,'no-soportado',s);
 for(const s of ['', '1+', 'sin()', '(1+2'])assert.equal(read(s).estado,'entrada-invalida',s);
 // The existing exact-rational exponent provider conservatively returns
 // no-soportado for undefined/nonrational operands; it is not a domain prover.
 assert.equal(read('(1/2)^(1/0)').estado,'no-soportado');
 for(const s of ['1'.repeat(4097),'('.repeat(49)+'1'+')'.repeat(49),'1e-4097'])assert.equal(read(s).estado,'presupuesto',s.slice(0,30));
 assert.equal(api.leerProgramaNumerico('[1,2]'),null);
});
test('P4: cancellation and all resource counters stop before unsupported fallback',()=>{
 assert.equal(read('[1,2]',{cancelado:()=>true}).estado,'cancelado');
 for(const presupuesto of [{operaciones:0},{celdas:0},{nodos:0},{profundidad:0},{milisegundos:0}])assert.equal(read('1+2',{presupuesto}).estado,'presupuesto',JSON.stringify(presupuesto));
 let calls=0;assert.equal(read('1+2+3+4',{cancelado:()=>++calls>5}).estado,'cancelado');assert.ok(calls>5);
});
test('P4: validated larger requests never raise the reader safety deadline',()=>{
 let tick=0;const r=api.leerProgramaNumericoAcotado('1+2+3+4+5',{reloj:()=>(tick+=100),presupuesto:{milisegundos:10000,bits:8192}});assert.equal(r.estado,'presupuesto');assert.equal(r.motivo,'tiempo');
 assert.equal(read('0^1e-2000',{presupuesto:{bits:8192}}).estado,'presupuesto');
 for(const milisegundos of [NaN,Infinity,-1,0.5,10001])assert.equal(read('1',{presupuesto:{milisegundos}}).estado,'entrada-invalida');
});
test('P4: shared counters, parent cancellation and failed sessions are not reset',()=>{
 const parent=shared(),a=read('1+2',{recursos:parent,reloj:undefined}),b=read('3+4',{recursos:parent,reloj:undefined});assert.equal(a.estado,'calculado');assert.equal(b.estado,'calculado');assert.ok(b.estadisticas.operaciones>a.estadisticas.operaciones);assert.ok(b.estadisticas.celdas>a.estadisticas.celdas);
 const small=api.ejecutarConRecursos({reloj:()=>0,presupuesto:{operaciones:2}},r=>r).valor;
 assert.equal(read('1+2',{recursos:small,reloj:undefined}).estado,'presupuesto');assert.equal(read('1',{recursos:small,reloj:undefined}).estado,'presupuesto');
 const cancelled=api.ejecutarConRecursos({reloj:()=>0},r=>{r.paso(0);return r;}).valor;let flag=true;
 assert.equal(read('1',{recursos:cancelled,reloj:undefined,cancelado:()=>flag}).estado,'cancelado');flag=false;assert.equal(read('1',{recursos:cancelled,reloj:undefined}).estado,'cancelado');
});
test('P4: deadline checked after parsing and failures retain consumed statistics',()=>{
 let total=0;const baseline=api.leerProgramaNumericoAcotado('1+2',{reloj:()=>{total++;return 0;}});assert.equal(baseline.estado,'calculado');
 let calls=0;const r=api.leerProgramaNumericoAcotado('1+2',{reloj:()=>++calls<total?0:plazoSeguridad(24)});assert.equal(r.estado,'presupuesto');assert.deepEqual(r.estadisticas,baseline.estadisticas);
 assert.equal(read('1',{reloj:()=>NaN}).estado,'entrada-invalida');
 let clock=0;assert.equal(read('1+2',{reloj:()=>--clock}).estado,'entrada-invalida');
 const p=shared();assert.equal(read('1',{recursos:p,reloj:()=>0}).estado,'entrada-invalida');
});
test('P4: unexpected caller errors escape without becoming unsupported',()=>{
 const sentinel=new Error('caller callback');assert.throws(()=>read('1',{cancelado:()=>{throw sentinel;}}),e=>e===sentinel);
});
