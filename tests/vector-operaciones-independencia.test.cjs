const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),Module=require('node:module');
const { plazoSeguridad } = require('./plazoSeguridad.cjs');
const {buildSync}=require('esbuild'),root=path.resolve(__dirname,'..');
const b=buildSync({absWorkingDir:root,stdin:{contents:'export {resolverOperacionesVectoriales,LIMITES_OPERACIONES_VECTOR} from "./src/vector/operacionesVector";',resolveDir:root,loader:'ts'},
  bundle:true,write:false,metafile:true,platform:'node',format:'cjs'});
const m=new Module('vector-independent',module);
m.require=id=>{throw Error('Unexpected external runtime dependency: '+id);};
m._compile(b.outputFiles[0].text,path.join(root,'tmp/vector-independent-memory.cjs'));
const api=m.exports;
require('./vector-bases-independencia.test.cjs');
const definitions=[{indice:0,nombre:'u',genero:'vector',par:{x:'1/3',y:'9007199254740993',valor:null}},
  {indice:1,nombre:'v',genero:'vector',par:{x:'2/3',y:'-9007199254740992',valor:null}}];

test('vector operations emit no MathJS/Obsidian and execute without external require',()=>{
  const output=Object.values(b.metafile.outputs)[0];
  assert.deepEqual(Object.entries(output.inputs).filter(([file,v])=>/node_modules\/(mathjs|obsidian)\//.test(file)&&v.bytesInOutput>0),[]);
  const r=api.resolverOperacionesVectoriales(definitions,[{indice:2,texto:'u+v'}],{reloj:()=>0});
  assert.deepEqual(r.incidencias,[]);assert.deepEqual(r.operaciones.get(2).par.valor,[1,1]);
});
test('resource failure and cancellation remain inspectable without invented coordinates',()=>{
  assert.equal(api.LIMITES_OPERACIONES_VECTOR.milisegundos,plazoSeguridad(24));
  for(const [options,status]of [[{presupuesto:{operaciones:0}},'presupuesto'],[{cancelado:()=>true},'cancelado'],[{presupuesto:{milisegundos:Infinity}},'entrada-invalida']]){
    const r=api.resolverOperacionesVectoriales(definitions,[{indice:2,texto:'u+v'}],options);
    assert.equal(r.operaciones.size,0);assert.deepEqual(r.incidencias,[{indice:2,motivo:status}]);
  }
  let t=0;
  const r=api.resolverOperacionesVectoriales(definitions,[{indice:2,texto:'u+v'}],{reloj:()=>t+=1000});
  assert.equal(r.operaciones.size,0);assert.equal(r.incidencias[0].motivo,'presupuesto');
});
test('a failing caller callback escapes instead of being disguised as missing syntax',()=>{
  assert.throws(()=>api.resolverOperacionesVectoriales(definitions,[{indice:2,texto:'u+v'}],{cancelado:()=>{throw Error('caller failure');}}),/caller failure/);
});
test('unknown commands cannot impersonate internal vector-reference names',()=>{
  const r=api.resolverOperacionesVectoriales(definitions,[{indice:2,texto:String.raw`\LMATHVECTORREFA+u`}],{reloj:()=>0});
  assert.equal(r.operaciones.size,0);assert.equal(r.incidencias.length,1);
});

test('rational projections and perpendicular components execute through the own resolver',()=>{
  const defs=[{indice:0,nombre:'u',genero:'vector',par:{x:'3',y:'4',valor:null}},
    {indice:1,nombre:'v',genero:'vector',par:{x:'1',y:'1',valor:null}}];
  const r=api.resolverOperacionesVectoriales(defs,[{indice:2,texto:'proj(u,v)'},{indice:3,texto:'perp(u,v)'}],{reloj:()=>0});
  assert.deepEqual(r.incidencias,[]);assert.deepEqual(r.operaciones.get(2).par.racionalesExactas,[{n:7n,d:2n},{n:7n,d:2n}]);
  assert.deepEqual(r.operaciones.get(3).par.racionalesExactas,[{n:-1n,d:2n},{n:1n,d:2n}]);
});

test('projection rejection, caller budgets and cancellation cannot produce false coordinates',()=>{
  const defs=[{indice:0,nombre:'u',genero:'vector',par:{x:'3',y:'4',valor:null}},
    {indice:1,nombre:'v',genero:'vector',par:{x:'0',y:'0',valor:null}}];
  const query=[{indice:2,texto:'proj(u,v)'}],zero=api.resolverOperacionesVectoriales(defs,query,{reloj:()=>0});
  assert.equal(zero.operaciones.size,0);assert.deepEqual(zero.incidencias,[{indice:2,motivo:'fuera-de-dominio'}]);
  for(const [opts,status]of [[{presupuesto:{operaciones:0}},'presupuesto'],[{cancelado:()=>true},'cancelado']]){
    const r=api.resolverOperacionesVectoriales(defs,query,{reloj:()=>0,...opts});assert.equal(r.operaciones.size,0);assert.equal(r.incidencias[0].motivo,status);
  }
  let ticks=0;
  const capped=api.resolverOperacionesVectoriales(defs,query,{presupuesto:{milisegundos:5000},reloj:()=>++ticks<4?0:plazoSeguridad(24)});
  assert.equal(capped.operaciones.size,0);assert.equal(capped.incidencias[0].motivo,'presupuesto','a larger caller request cannot raise the child safety deadline');
});

test('basis coordinates use the own solver without a world-vector result or external runtime',()=>{
  const defs=[['u','8','13'],['v','1','2'],['w','3','5']].map(([nombre,x,y],indice)=>({indice,nombre,genero:'vector',par:{x,y,valor:null}}));
  const r=api.resolverOperacionesVectoriales(defs,[{indice:3,texto:'coords(u,(v,w))'}],{reloj:()=>0});
  assert.deepEqual(r.incidencias,[]);assert.equal(r.operaciones.size,0);assert.equal(r.coordenadas.size,1);
  assert.deepEqual(r.coordenadas.get(3).par.racionalesExactas,[{n:-1n,d:1n},{n:3n,d:1n}]);
  assert.equal(r.coordenadas.get(3).resolucion.tipo,'unica');
});

test('basis coordinate failures respect shared cancellation and the child safety deadline',()=>{
  const defs=[['u','8','13'],['v','1','2'],['w','3','5']].map(([nombre,x,y],indice)=>({indice,nombre,genero:'vector',par:{x,y,valor:null}}));
  const query=[{indice:3,texto:'coords(u,(v,w))'}];
  for(const [options,status]of [[{presupuesto:{operaciones:0}},'presupuesto'],[{cancelado:()=>true},'cancelado'],[{presupuesto:{milisegundos:Infinity}},'entrada-invalida']]){
    const r=api.resolverOperacionesVectoriales(defs,query,options);assert.equal(r.coordenadas.size,0);assert.deepEqual(r.incidencias,[{indice:3,motivo:status}]);
  }
  let ticks=0;const r=api.resolverOperacionesVectoriales(defs,query,{presupuesto:{milisegundos:5000},reloj:()=>++ticks<4?0:plazoSeguridad(24)});
  assert.equal(r.coordenadas.size,0);assert.equal(r.incidencias[0].motivo,'presupuesto');
});
