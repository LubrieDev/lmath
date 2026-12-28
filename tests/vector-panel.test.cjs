// Real selector/menu/scroller with controlled Obsidian/DOM doubles. No pixel/UI claim.
const {test,before}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {build}=require('esbuild'),{runInNewContext}=require('node:vm');
let code;
before(async()=>{
 const b=await build({stdin:{contents:'export {montarPanelVector} from "./src/host/ui/panelVector"; export {procesarVector} from "./src/host/blocks/vector"; export {montarBotonFormula} from "./src/host/ui/botonFormula"; export {parsearBloqueVector,dibujoDeBloque} from "./src/vector/bloqueVector"; export {bloqueVectorALatex,etiquetaEntradaALatex} from "./src/vector/latexVector"; export {avisarCambioDeReparto,ALTO_PANEL,ALTO_TARJETA} from "./src/host/ui/reparto"; export {fijarIdioma,t} from "./src/i18n";',resolveDir:process.cwd(),loader:'ts'},bundle:true,loader:{'.woff2':'dataurl'},write:false,platform:'node',format:'cjs',external:['obsidian'],plugins:[{name:'vector-controls-double',setup(b){
  b.onLoad({filter:/[\\/]3d[\\/]/i},()=>{throw Error('Reserved source refused');});
  b.onLoad({filter:/host[\\/]ui[\\/]controles\.ts$/},()=>({loader:'js',contents:'export const ponerTooltip=(e,s)=>{e.tooltip=s;}; export const ponerEtiquetaAccesible=(e,s)=>{e.setAttribute("aria-label",s);}; export const montarEtiquetaMath=(p,e,tex)=>{e.tex=tex;}; export const montarIcono=(e,icon)=>{e.icon=icon;}; export const iconoBotonOpciones=(e,open,title)=>{e.dataset.icono=open?"cerrar":"menu";e.tooltip=title;}; export const crearBotonOpciones=(bar,title)=>{const e=bar.createDiv();iconoBotonOpciones(e,false,title);return e;};'}));
 }}]});code=b.outputFiles[0].text;
});
class Element {
 constructor(){this.children=[];this.style={};this.attributes={};this.dataset={};this.listeners=new Map();this.clientWidth=900;this.clientHeight=100;this.scrollWidth=900;this.scrollHeight=100;this.scrollLeft=0;this.scrollTop=0;}
 createDiv(opts={}){return this.createEl('div',opts);}
 createEl(tag,opts={}){const e=new Element();e.tag=tag;e.cls=opts.cls;e.textContent=opts.text??'';e.parentElement=this;this.children.push(e);return e;}
 get firstElementChild(){return this.children[0]??null;}
 get childNodes(){return this.children;}
 get ownerDocument(){return{createElement:()=>new Element()};}
 getContext(){return null;}
 setAttribute(k,v){this.attributes[k]=v;}
 setAttr(k,v){this.attributes[k]=v;}
 setCssStyles(s){Object.assign(this.style,s);}
 toggleClass(c,si){this.clases??=new Set();if(si)this.clases.add(c);else this.clases.delete(c);}
 setCssProps(p){Object.assign(this.style,p);}
 empty(){this.children=[];}
 replaceChildren(...nodes){this.children=nodes;}
 contains(target){return this===target||this.children.some(e=>e.contains(target));}
 focus(){this.focused=true;}
 addEventListener(k,f){if(!this.listeners.has(k))this.listeners.set(k,new Set());this.listeners.get(k).add(f);}
 removeEventListener(k,f){this.listeners.get(k)?.delete(f);}
 emit(k,extra={}){const ev={key:'',target:this,preventDefault(){this.prevented=true;},stopPropagation(){},...extra};for(const f of this.listeners.get(k)??[])f(ev);return ev;}
}
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return{promise,resolve};};
function setup(){
 const window=new Element(),document=new Element(),frames=new Map(),observers=[],children=[],renders=[];let serial=0,delay=null;
 window.requestAnimationFrame=fn=>{frames.set(++serial,fn);return serial;};window.cancelAnimationFrame=id=>frames.delete(id);
 window.getComputedStyle=()=>({fontSize:'16px'});window.setTimeout=()=>++serial;window.clearTimeout=()=>{};
 class ResizeObserver {constructor(fn){this.fn=fn;this.active=true;observers.push(this);}observe(el){this.el=el;}disconnect(){this.active=false;}}
 class Child {constructor(){this.disposers=[];}register(fn){this.disposers.push(fn);}close(){this.disposers.splice(0).forEach(fn=>fn());}}
 const module={exports:{}};
 runInNewContext(code,{module,exports:module.exports,window,document,ResizeObserver,performance,console,require:id=>{assert.equal(id,'obsidian');return{MarkdownRenderChild:Child,Modal:class{},Platform:{isMobile:false},MarkdownRenderer:{render:async(_app,tex,area)=>{renders.push(tex);area.text=tex;area.createDiv().scrollHeight=20;if(delay?.tex===tex){const pending=delay;delay=null;await pending.promise;}}}};}});
 const api=module.exports;api.fijarIdioma('es');
 const container=new Element(),cleanup=new Child(),ctx={sourcePath:'vector-test.md',addChild:child=>children.push(child)},reparto={estrecho:false,abierto:false,panel:null,ladoChip:22,alto:api.ALTO_PANEL,panelCompleto:true},motor={plugin:{app:{loadLocalStorage:()=>null,saveLocalStorage(){}}},registrarRecarga(){},obtenerAjustes:()=>({})};
 const flush=()=>{for(const fn of [...frames.values()])fn();frames.clear();};
 const all=(e=container)=>[e,...e.children.flatMap(x=>all(x))];
 const h={api,window,document,frames,observers,container,cleanup,ctx,reparto,motor,renders,all,
  async mount(source){this.block=api.parsearBloqueVector(source,{reloj:()=>0});this.original=api.bloqueVectorALatex(this.block);await api.montarPanelVector(motor,container,ctx,cleanup,reparto,this.block);await this.settle();},
  async settle(){for(let i=0;i<8;i++)await Promise.resolve();flush();},
  cards(){return reparto.panel.children[0].children.map(frame=>frame.children[0].text);},
  primary(){return all().find(e=>e.attributes.role==='button'&&e.tex);},
  options(){return all().find(e=>e.dataset.icono);},
  items(){return all().filter(e=>e.attributes.role==='menuitemradio');},
  menu(){return all().find(e=>e.attributes.role==='menu');},
  async click(el){assert(el,'missing control');el.emit('click');await this.settle();},
  async narrow(value){reparto.estrecho=value;api.avisarCambioDeReparto(reparto);await this.settle();},
  delay(tex){const d=deferred();delay={tex,...d};return d;},
  destroy(){cleanup.close();children.forEach(c=>c.close());},
  active(){return observers.filter(o=>o.active).length;},
 };return h;
}
const withHarness=fn=>async()=>{const h=setup();try{await fn(h);}finally{h.destroy();}};
const unbox=s=>'$$'+s+'$$';

test('vector: una tarjeta y menú mantienen accesibles las cuatro entradas sin cambiar el dibujo',withHarness(async h=>{
 await h.mount('u=(1/3,2)\nv=(2/3,4)\nw=3u-2v\nu+v');
 const drawing=JSON.stringify(h.api.dibujoDeBloque(h.block),(_k,v)=>typeof v==='bigint'?String(v):v);
 assert.deepEqual(h.cards(),[unbox(h.original[0])]);assert.equal(h.primary().tex,String.raw`\vec{u}`);
 assert.equal(h.items().length,3);assert(!h.items().some(e=>e.tex.includes('matrix')));
 for(let i=0;i<3;i++){await h.click(h.options());assert.equal(h.menu().style.display,'flex');await h.click(h.items()[i]);assert.deepEqual(h.cards(),[unbox(h.original[i+1])]);assert.equal(h.menu().style.display,'none');assert.equal(h.items()[i].attributes['aria-checked'],'true');}
 await h.click(h.primary());assert.deepEqual(h.cards(),[unbox(h.original[0])]);assert.equal(h.primary().attributes['aria-pressed'],'true');
 assert.equal(JSON.stringify(h.api.dibujoDeBloque(h.block),(_k,v)=>typeof v==='bigint'?String(v):v),drawing);
 assert.match(h.reparto.panel.style.cssText,/height:281px/);assert.equal(h.reparto.alto,h.api.ALTO_PANEL);
}));
test('vector: un único vector lleva su nombre y el tamaño compartido, sin menú vacío',withHarness(async h=>{
 await h.mount('v=(-3,2)');assert.equal(h.primary().tex,String.raw`\vec{v}`);assert.equal(h.options(),undefined);assert.equal(h.cards().length,1);
 assert.equal(h.reparto.panel.children[0].children[0].style.height,h.api.ALTO_TARJETA+'px');
}));
test('vector: ambas solo para dos entradas; estrechar vuelve a la primera sin restauración automática',withHarness(async h=>{
 await h.mount('u=(1,2)\nv=(3,4)');assert.equal(h.cards().length,1);const both=h.items().find(e=>e.tex.includes('matrix'));assert(both);
 await h.click(h.options());await h.click(both);assert.deepEqual(h.cards(),Array.from(h.original,unbox));
 await h.narrow(true);assert.deepEqual(h.cards(),[unbox(h.original[0])]);assert.equal(both.style.display,'none');
 await h.click(both);assert.equal(h.cards().length,1);await h.narrow(false);assert.equal(both.style.display,'');assert.equal(h.cards().length,1);
 await h.click(h.items()[0]);await h.narrow(true);assert.deepEqual(h.cards(),[unbox(h.original[1])]);
}));
test('vector: puntos, AB, campos y líneas no dibujables conservan su propia notación',withHarness(async h=>{
 await h.mount('A=(1,2)\nB=(4,3)\nAB\nF(x,y)=(-y,x)\n\\nabla f');
 assert.equal(h.primary().tex,'A');assert.equal(h.items()[1].tex,String.raw`\overrightarrow{AB}`);assert.equal(h.items()[2].tex,String.raw`F\left(x,y\right)`);
 for(let i=0;i<h.items().length;i++){await h.click(h.items()[i]);assert.deepEqual(h.cards(),[unbox(h.original[i+1])]);}
}));
test('vector: bloque vacío conserva la plantilla sin opciones vacías',withHarness(async h=>{
 await h.mount('');assert.equal(h.primary().tex,String.raw`\vec{v}`);assert.equal(h.options(),undefined);assert.equal(h.cards().length,1);
}));
test('vector: cada línea duplicada tiene identidad seleccionable',withHarness(async h=>{
 await h.mount('u=(1,2)\nu=(1,2)\nu=(1,2)');assert.equal(h.items().length,2);await h.click(h.items()[1]);assert.equal(h.items()[1].attributes['aria-checked'],'true');assert.equal(h.primary().attributes['aria-pressed'],'false');
}));
test('vector: teclado, Escape y clic fuera usan el menú común',withHarness(async h=>{
 await h.mount('u=(1,2)\nv=(3,4)');h.options().emit('keydown',{key:'Enter'});await h.settle();assert.equal(h.menu().style.display,'flex');
 h.items()[0].emit('keydown',{key:' '});await h.settle();assert.deepEqual(h.cards(),[unbox(h.original[1])]);
 await h.click(h.options());h.reparto.panel.emit('keydown',{key:'Escape'});await h.settle();assert.equal(h.menu().style.display,'none');assert(h.options().focused);
 await h.click(h.options());h.document.emit('mousedown',{target:new Element()});await h.settle();assert.equal(h.menu().style.display,'none');
}));
test('vector: una selección posterior vence al render asíncrono anterior',withHarness(async h=>{
 await h.mount('u=(1,2)\nv=(3,4)\nw=(5,6)');const delayed=h.delay(unbox(h.original[1]));h.items()[0].emit('click');await h.settle();await h.click(h.items()[1]);delayed.resolve();await h.settle();assert.deepEqual(h.cards(),[unbox(h.original[2])]);assert.equal(h.items()[1].attributes['aria-checked'],'true');
}));
test('vector: descargar durante render libera observadores, frames y listener exterior',withHarness(async h=>{
 await h.mount('u=(1,2)\nv=(3,4)');const delayed=h.delay(unbox(h.original[1]));h.items()[0].emit('click');await h.settle();h.destroy();delayed.resolve();await h.settle();assert.equal(h.active(),0);assert.equal(h.frames.size,0);assert.equal(h.document.listeners.get('mousedown').size,0);assert.equal(h.window.listeners.get('resize').size,0);const n=h.renders.length;h.primary().emit('click');h.api.avisarCambioDeReparto(h.reparto);await h.settle();assert.equal(h.renders.length,n);
}));
test('vector: el montaje real del bloque usa altura estándar con cuatro entradas',withHarness(async h=>{
 await h.api.procesarVector(h.motor,'u=(1,2)\nv=(3,4)\nw=2u-v\nu+v',h.container,h.ctx);await h.settle();
 const outer=h.container.children[0],panel=outer.children.find(e=>e.cls==='lmath-latex'),plot=outer.children.find(e=>e.cls==='lmath-grafica');
 assert(panel);assert.match(panel.style.cssText,/height:281px/);assert.equal(plot.style.height,'281px');assert.equal(panel.children[0].children.length,1);assert.equal(h.items().length,3);
}));
test('vector: el botón estrecho admite su glifo y conserva f(x) como valor predeterminado',withHarness(async h=>{
 for(const [glyph,expected]of [[undefined,'f(x)'],[String.raw`\vec{v}`,String.raw`\vec{v}`]]){const wrap=new Element(),r={estrecho:true,abierto:false,ladoChip:22,panelCompleto:true};const sync=h.api.montarBotonFormula(h.motor.plugin,wrap,h.ctx,r,()=>{},glyph);assert.equal(wrap.children[0].tex,expected);r.abierto=true;sync();assert.equal(wrap.children[0].icon,'plane');r.abierto=false;sync();assert.equal(wrap.children[0].tex,expected);}
}));
test('vector: el selector tiene textos completos en los catorce idiomas',withHarness(async h=>{
 for(const lang of ['en','es','pt','de','zh-CN','hi','ru','id','ja','ko','fr','ar','it','tr']){h.api.fijarIdioma(lang);assert.equal(typeof h.api.t().vector.vistas.ambas,'string');assert(h.api.t().vector.vistas.ambas.length);assert(h.api.t().vector.vistas.opciones.length);}
}));
test('vector: proyección y perpendicular conservan sus tarjetas dentro del selector existente',withHarness(async h=>{
 await h.mount('u=(3,4)\nv=(1,1)\np=proj(u,v)\nq=perp(u,v)');
 assert.equal(h.items().length,3);assert.equal(h.cards().length,1);
 await h.click(h.items()[1]);assert.equal(h.items()[1].tex,String.raw`\vec{p}`);assert.deepEqual(h.cards(),[unbox(h.original[2])]);
 assert.match(h.cards()[0],/\\operatorname\{proj\}/);assert.match(h.cards()[0],/\\frac\{7\}\{2\}/);
 await h.click(h.items()[2]);assert.equal(h.items()[2].tex,String.raw`\vec{q}`);assert.deepEqual(h.cards(),[unbox(h.original[3])]);
 assert.match(h.cards()[0],/\\perp/);assert.equal(h.api.dibujoDeBloque(h.block).flechas.length,4);
}));
test('vector: listas largas siguen accesibles en el menú sin añadir tarjetas',withHarness(async h=>{
 await h.mount(Array.from({length:24},(_,i)=>`v${i}=(${i},1)`).join('\n'));
 assert.equal(h.items().length,23);assert.equal(h.cards().length,1);
 await h.click(h.items().at(-1));assert.deepEqual(h.cards(),[unbox(h.original.at(-1))]);
 assert.ok(h.menu().clases.has('lmath-menu-largo'));assert.equal(h.reparto.alto,h.api.ALTO_PANEL);
}));

test('vector: coordenadas relativas usan el selector existente sin añadir flechas ni altura',withHarness(async h=>{
 await h.mount('u=(8,13)\nv=(1,2)\nw=(3,5)\nc=coords(u,(v,w))');
 assert.equal(h.items().length,3);assert.equal(h.cards().length,1);assert.equal(h.items()[2].tex,'c');
 await h.click(h.items()[2]);assert.deepEqual(h.cards(),[unbox(h.original[3])]);assert.match(h.cards()[0],/\\begin\{pmatrix\}-1\\\\3\\end\{pmatrix\}/);
 assert.equal(h.api.dibujoDeBloque(h.block).flechas.length,3);assert.equal(h.reparto.alto,h.api.ALTO_PANEL);
}));
test('vector: descargar durante el primer render evita montar un plano obsoleto',withHarness(async h=>{
 const formula=h.api.bloqueVectorALatex(h.api.parsearBloqueVector('v=(-3,2)'))[0],delayed=h.delay(unbox(formula));
 const pending=h.api.procesarVector(h.motor,'v=(-3,2)',h.container,h.ctx);await h.settle();h.destroy();delayed.resolve();await pending;await h.settle();
 assert(!h.all().some(e=>e.cls==='lmath-grafica'));assert.equal(h.active(),0);assert.equal(h.frames.size,0);
}));
