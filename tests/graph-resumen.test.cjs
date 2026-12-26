// Actual graph information button with DOM/Obsidian rendering doubles; no
// browser/pixel claim. Mathematical jobs and structured worker states retained.
const {test,before}=require('node:test'),assert=require('node:assert/strict'),{build}=require('esbuild'),{runInNewContext}=require('node:vm');
let code;
before(async()=>{const b=await build({stdin:{contents:'export {montarBotonInfo} from "./src/host/info/botones";export {calcularCASHost} from "./src/host/cas/calcular";export {fijarIdioma} from "./src/i18n";',resolveDir:process.cwd(),loader:'ts'},bundle:true,loader:{'.woff2':'dataurl'},write:false,platform:'node',format:'cjs',external:['obsidian'],plugins:[{name:'graph-information-double',setup(b){
 b.onLoad({filter:/[\\/]3d[\\/]/i},()=>{throw Error('Reserved working source refused');});
 b.onLoad({filter:/host[\\/]ui[\\/]controles\.ts$/},()=>({loader:'js',contents:'export const ponerTooltip=()=>{};export const montarIcono=()=>{};export const montarEtiquetaMath=()=>{};export const pintarLineaPanel=(_plugin,e,s)=>{e.texto=s;};'}));
 }}]});code=b.outputFiles[0].text;});
class Element{
 constructor(){this.children=[];this.style={};this.listeners=new Map();}
 createDiv(){const e=new Element();this.children.push(e);return e;}
 setCssStyles(s){Object.assign(this.style,s);}
 toggleClass(){}
 addEventListener(k,f){this.listeners.set(k,f);}
 empty(){this.children=[];}
 click(){this.listeners.get('click')?.({stopPropagation(){}});}
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
function setup(source='pm(log(x,e))',available=true){
 const children=[],requests=[],pending=[];let current=source,closed=0,canceled=0;
 class Child{constructor(){this.disposers=[];}register(f){this.disposers.push(f);}close(){this.disposers.splice(0).forEach(f=>f());}}
 const module={exports:{}};runInNewContext(code,{module,exports:module.exports,performance,console,require:id=>{assert.equal(id,'obsidian');return{MarkdownRenderChild:Child};}});
 const api=module.exports;api.fijarIdioma('es');const wrap=new Element(),session={ejecutar(job){requests.push(job);const d=deferred();pending.push(d);return d.promise;},cancelar(){canceled++;},cerrar(){closed++;}};
 const plugin=available?{crearSesionCAS:()=>session}:{},ctx={sourcePath:'graph.md',addChild:c=>children.push(c)},motor={plugin};
 const refresh=api.montarBotonInfo(motor,wrap,()=>current,ctx,22,{registrar(){},alAbrir(){}}),button=wrap.children[0],popover=wrap.children[1];popover.style.display='none';
 return{api,button,popover,requests,pending,refresh,change:s=>current=s,texts:()=>popover.children.map(e=>e.texto),close:()=>children.forEach(c=>c.close()),closed:()=>closed,canceled:()=>canceled,
  settle:async()=>{for(let i=0;i<5;i++)await Promise.resolve();},answer(i=0,result){pending[i].resolve(result??api.calcularCASHost(requests[i],2000,{reloj:()=>0}));}};
}
const operational=/Comprobando|certificar|sin certificar|quedan regiones|Calculando|precisión necesaria|superó su límite/;
test('graph: reported ±ln(x) restores compact exact roots without operational sentences',async()=>{
 const h=setup();assert.equal(h.requests.length,0,'proof starts lazily');h.button.click();assert.equal(h.requests.length,1);assert(!operational.test(h.texts().join(' ')));
 h.answer();await h.settle();assert.equal(h.texts().length,3);assert.equal(h.texts()[1],'Raíces: $1$');assert.equal(h.texts()[2],'No hay vértices');
});
for(const estado of ['no-soportado','presupuesto','cancelado','obsoleto','error','entrada-invalida','precision'])
test('graph: '+estado+' retains sampled candidates without operational UI or global proof',async()=>{
 const h=setup();h.button.click();h.answer(0,{estado,motivo:'fixture'});await h.settle();const ls=h.texts().join(' ');assert(!operational.test(ls));assert.match(ls,/Raíces \(aprox\.\): \$1\$/);assert(!ls.includes('No hay raíces'));
});
test('graph: partial proof preserves candidates and does not enumerate technical witness data',async()=>{
 const h=setup('log(abs(x),e)');h.button.click();h.answer(0,{estado:'terminado',tipo:'raices-panel',source:'log(abs(x),e)',vista:{intervalo:'[-10,10]',completitud:'parcial',raices:[],intervalosDeCeros:[],regionesNoResueltas:4}});await h.settle();
 const ls=h.texts().join(' ');assert.match(ls,/-1/);assert.match(ls,/aprox/);assert(!operational.test(ls));
});
test('graph: source changes discard stale roots and unload closes the owned session',async()=>{
 const h=setup('x-1');h.button.click();h.change('x-2');h.refresh();assert.equal(h.requests.length,2);h.answer(1);await h.settle();assert(h.texts().includes('Raíces: $2$'));
 h.answer(0);await h.settle();assert(h.texts().includes('Raíces: $2$'));assert(!h.texts().includes('Raíces: $1$'));h.close();assert.equal(h.closed(),1);assert(h.canceled()>0);
});
test('graph: no worker or an empty partial search cannot claim global root absence',async()=>{
 const h=setup('x-20',false);h.button.click();assert(!h.texts().join(' ').includes('No hay raíces'));assert(!operational.test(h.texts().join(' ')));assert.equal(h.requests.length,0);
});
test('graph: all sign branches contribute intercepts and numerical fallback roots',async()=>{
 const h=setup('pm(x)-1');h.button.click();const ls=h.texts().join(' ');assert.match(ls,/-1/);assert.match(ls,/1/);h.answer();await h.settle();assert(h.texts().includes('Raíces: $-1,\\ 1$'));
 const e=setup('pm(exp(x))');e.button.click();e.answer();await e.settle();assert.equal(e.texts().filter(s=>s.startsWith('Intersección')).length,2);
});
