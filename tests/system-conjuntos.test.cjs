// Actual _system information consumer; DOM/rendering doubles, not native pixels.
const {test,before}=require('node:test'),assert=require('node:assert/strict'),{build}=require('esbuild'),{runInNewContext}=require('node:vm');
let code;
before(async()=>{const b=await build({stdin:{contents:'export {montarInfoSistema} from "./src/host/info/plano";export {fijarIdioma} from "./src/i18n";',resolveDir:process.cwd(),loader:'ts'},bundle:true,loader:{'.woff2':'dataurl'},write:false,platform:'node',format:'cjs',external:['obsidian'],plugins:[{name:'system-information-double',setup(b){
 b.onLoad({filter:/[\\/]3d[\\/]/i},()=>{throw Error('Reserved scope refused');});
 b.onLoad({filter:/host[\\/]ui[\\/]controles\.ts$/},()=>({loader:'js',contents:'export const ponerTooltip=()=>{};export const montarIcono=()=>{};export const montarEtiquetaMath=()=>{};export const pintarLineaPanel=()=>{};export const pintarMathEnLinea=(_p,e,tex,_s,_l,fallback)=>{e.tex=tex;e.text=fallback;};'}));
 }}]});code=b.outputFiles[0].text;});
class Element{
 constructor(){this.children=[];this.style={};this.listeners=new Map();}
 createDiv(opts={}){const e=new Element();e.text=opts.text??'';this.children.push(e);return e;}
 setCssStyles(s){Object.assign(this.style,s);}
 toggleClass(){}
 setAttr(k,v){this.attributes??={};this.attributes[k]=v;}
 addEventListener(k,f){this.listeners.set(k,f);}
 empty(){this.children=[];}
 click(){this.listeners.get('click')?.({stopPropagation(){}});}
}
function setup(ecs,idioma='es',plugin={}){
 const module={exports:{}};runInNewContext(code,{module,exports:module.exports,performance,console,require:id=>{assert.equal(id,'obsidian');return{};}});
 module.exports.fijarIdioma(idioma);const wrap=new Element();let value=1;const limpiezas=[];
 const refresh=module.exports.montarInfoSistema(plugin,wrap,22,16,{registrar(){},alAbrir(){}},ecs,s=>s.replaceAll('A',String(value)),{sourcePath:'system.md'},{register:f=>limpiezas.push(f)});
 const button=wrap.children[0],pop=wrap.children[1];pop.style.display='none';button.click();
 return{refresh,pop,limpiar:()=>limpiezas.forEach(f=>f()),setValue:v=>value=v,texts:()=>pop.children.map(c=>c.text),math:()=>pop.children.filter(c=>c.tex).map(c=>c.tex)};
}
test('system: reported triple is globally impossible by the exponential tangent proof',()=>{
 const h=setup(['y=e^{x}-1',String.raw`y=\ln{x}+1`,'y=x']);
 assert.deepEqual(h.texts(),['Las curvas no se cortan.']);assert.deepEqual(h.math(),[]);
});
test('system: exact incompatible triple has no fake approximate disclaimer',()=>{
 const h=setup(['y=0','x=0','x+y=1']);assert.deepEqual(h.texts(),['Las curvas no se cortan.']);assert.deepEqual(h.math(),[]);
});
test('system: repeat of a curve with a third constraint displays one point, no overlap',()=>{
 const h=setup(['y=x','y=x','y=0']);assert.equal(h.texts()[0],'Solución:');assert.equal(h.pop.children.length,2);assert.deepEqual(h.math(),[String.raw`\left(0,\ 0\right)`]);
});
test('system: quadratic membership stays exact with both real solutions and no invented interval',()=>{
 const h=setup(['x^2=2','y=x','y^2=2']);assert.equal(h.texts()[0],'Soluciones (2):');assert.equal(h.math().length,2);assert(!h.texts().some(s=>s.startsWith('Buscadas')));
});
test('system: genuinely numerical candidates retain an approximate heading and searched interval',()=>{
 const h=setup(['y=exp(x)','y=2','y=2']);assert.equal(h.texts()[0],'≈ Solución:');assert.equal(h.math().length,1);assert(h.texts().some(s=>s.startsWith('Buscadas')));
});
test('system: correlated cubic membership remains exact without a search interval',()=>{
 const h=setup(['x^3=2','y=x','y^3=2']);assert.equal(h.texts()[0],'Solución:');assert.equal(h.math().length,1);assert(h.math()[0].includes('sqrt[3]'));assert(!h.texts().some(s=>s.startsWith('Buscadas')));
});
test('system: live parameter refresh rechecks every constraint',()=>{
 const h=setup(['x=1','y=1','x+y=A']);assert.deepEqual(h.texts(),['Las curvas no se cortan.']);h.setValue(2);h.refresh();assert.equal(h.texts()[0],'Solución:');h.setValue(3);h.refresh();assert.deepEqual(h.texts(),['Las curvas no se cortan.']);
});
for(const language of ['en','es','pt','de','zh-CN','hi','ru','id','ja','ko','fr','ar','it','tr'])test('system: localized globally-proved empty result '+language,()=>{
 const h=setup(['y=e^{x}-1',String.raw`y=\ln{x}+1`,'y=x'],language);assert.equal(h.texts().length,1);assert(h.texts().every(s=>typeof s==='string'&&s.length>0));assert(!h.texts().join(' ').includes('undefined'));
});

// UI text/TeX contract: deterministic mathematical clock, not a timing claim.
for(const [ecs,heading,tex]of [
 [['y=log(x,10)','y=3'],'Solución:',String.raw`\left(1000,\ 3\right)`],
 [['y=sqrt(x)','y=20'],'Solución:',String.raw`\left(400,\ 20\right)`],
 [['y=exp(x)','y=-1'],'Las curvas no se cortan.',null],
 [['y=sec(x)','y=0'],'Las curvas no se cortan.',null]
])test('system: symbolic result has no numerical footer '+ecs.join(';'),()=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'performance');
 try{Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>0}});
 const h=setup(ecs);assert.equal(h.texts()[0],heading);assert(!h.texts().some(s=>s.startsWith('Buscadas')));assert.deepEqual(h.math(),tex?[tex]:[]);
 }finally{Object.defineProperty(globalThis,'performance',descriptor);}
});

// Con worker: el cuadro no resuelve en el hilo principal. Dice «Calculando…», pinta la respuesta
// cuando llega y descarta la de una fuente que ya no es la actual.
test('system: with a worker the panel waits, paints the reply and ignores stale ones',async()=>{
 const pedidos=[];let cerrada=false;
 const plugin={crearSesionCAS:()=>({ejecutar:t=>new Promise(r=>pedidos.push({t,r})),cancelar(){},cerrar(){cerrada=true;}})};
 const h=setup(['x=1','y=1','x+y=A'],'es',plugin);
 assert.deepEqual(h.texts(),['Calculando…']);assert.equal(pedidos.length,1);
 assert.deepEqual({...pedidos[0].t},{tipo:'sistema-panel',source:'x=1\ny=1\nx+y=1'});
 h.setValue(2);h.refresh();assert.equal(pedidos.length,2);assert.deepEqual(h.texts(),['Calculando…']);
 const vacio={tipo:'puntos',puntos:[],aproximado:false,parcial:false,exploradas:[]};
 const diag={proveedor:'f',verificador:'f'};
 pedidos[0].r({estado:'terminado',tipo:'sistema-panel',source:pedidos[0].t.source,vista:vacio,diagnostico:diag});
 await new Promise(r=>setImmediate(r));assert.deepEqual(h.texts(),['Calculando…'],'respuesta obsoleta descartada');
 const punto={x:1,y:1,exactoX:null,exactoY:null};
 pedidos[1].r({estado:'terminado',tipo:'sistema-panel',source:pedidos[1].t.source,vista:{...vacio,puntos:[punto]},diagnostico:diag});
 await new Promise(r=>setImmediate(r));assert.equal(h.texts()[0],'Solución:');assert.equal(h.math().length,1);
 h.setValue(3);h.refresh();pedidos[2].r({estado:'presupuesto',motivo:'plazo'});
 await new Promise(r=>setImmediate(r));assert.deepEqual(h.texts(),['El cálculo superó su límite.']);
 h.limpiar();assert(cerrada);
});
