// UI ownership/placement doubles. These do not validate browser layout or MathJax.
const {test,before}=require('node:test');
const assert=require('node:assert/strict');
const {build}=require('esbuild');
const Module=require('node:module');
const path=require('node:path');
let code;
before(async()=>{
 const stubs={
  scrollerLatex:'export const crearScrollerLatex=()=>({panelLatex:h.panel,zona:h.zone,renderLatex:async x=>{h.formulas.push(x);}});',
  reparto:'export const alCambiarReparto=()=>{};',
  menu:'export const crearMenuDesplegable=()=>({barra:h.panel.createDiv(),menu:h.panel.createDiv(),caja:h.panel.createDiv(),itemEstilo:()=>{}});export const cerrarMenuAlPulsarFuera=()=>{};',
  estilos:'export const estiloBotonPanel=()=>{};export const estiloBotonOpciones=()=>{};',
  controles:'export const ponerTooltip=()=>{};export const crearBotonOpciones=el=>el.createDiv();export const iconoBotonOpciones=()=>{};export const montarEtiquetaMath=()=>{};export const montarIcono=()=>{};',
  deslizador:'export const montarCajaMandos=()=>null;',
 };
 const b=await build({stdin:{contents:[
  'export {montarPanelDerivada,montarPanelIntegral,montarPanelVistas} from "./src/host/ui/paneles";',
  'export {clasificarBloque} from "./src/host/analysis/clasificacion";',
  'export {calcularCASHost} from "./src/host/cas/calcular";',
 ].join('\n'),resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs',external:['obsidian'],plugins:[{name:'ui-placement-doubles',setup(b){
  b.onLoad({filter:/host[\\/]ui[\\/](scrollerLatex|reparto|menu|estilos|controles|deslizador)\.ts$/},args=>({contents:'const h=globalThis.__integralPanelTest;'+stubs[path.basename(args.path,'.ts')],loader:'js'}));
 }}]});code=b.outputFiles[0].text;
});
class Element {
 constructor(){this.children=[];this.style={};this.attributes={};this.textContent='';this.listeners=new Map();}
 createDiv(options={}){const e=new Element();e.cls=options.cls;e.textContent=options.text??'';this.children.push(e);return e;}
 setAttribute(k,v){this.attributes[k]=v;}
 setCssStyles(s){Object.assign(this.style,s);}
 addEventListener(k,f){this.listeners.set(k,f);}
}
function setup(execute){
 const h={panel:new Element(),zone:new Element(),formulas:[],disposers:[]};
 const previous=globalThis.__integralPanelTest;globalThis.__integralPanelTest=h;
 try {const m=new Module(path.resolve('tests/memory-integral-panel.cjs'),module);m.paths=module.paths;m.require=id=>{assert.equal(id,'obsidian');return {MarkdownRenderChild:class{}};};m._compile(code,m.id);h.api=m.exports;}
 finally {if(previous===undefined)delete globalThis.__integralPanelTest;else globalThis.__integralPanelTest=previous;}
 h.motor={plugin:{crearSesionCAS:()=>({ejecutar:execute,cancelar(){},cerrar(){}})}};
 h.mount=source=>h.api.montarPanelIntegral(h.motor,new Element(),source,{},
  {register:f=>h.disposers.push(f)},{estrecho:false,ladoChip:22});
 h.close=()=>h.disposers.forEach(f=>f());return h;
}
function noMessages(h){
 const inspect=e=>{assert.notEqual(e.cls,'lmath-estado-calculo');assert.doesNotMatch(e.textContent,/Calculando|No se pudo completar|superó su límite|precisión necesaria/);e.children.forEach(inspect);};inspect(h.panel);
}

test('integral: errores de precisión, presupuesto y transporte no crean texto encima del LaTeX',async()=>{
 for(const estado of ['precision','presupuesto','cancelado','obsoleto','error','entrada-invalida','no-soportado']){
  const h=setup(async()=>({estado,motivo:'fixture'}));
  try{await h.mount(String.raw`\int_0^1 exp(-x^2)dx`);noMessages(h);assert(h.formulas.length>0);assert(h.formulas.flat().every(s=>typeof s==='string'&&s.includes('int')));}
  finally{h.close();}
 }
});

test('integral: invalidar y recalcular no crea el aviso Calculando sobre la fórmula',async()=>{
 let resolve,calls=0;
 const h=setup(async()=>++calls===1?{estado:'precision',motivo:'fixture'}:new Promise(r=>{resolve=r;}));
 try{
  const refresh=await h.mount(String.raw`\int_0^1 exp(-x^2)dx`);
  refresh.invalidar();noMessages(h);assert.equal(h.panel.attributes['aria-busy'],'true');
  const pending=refresh();await Promise.resolve();noMessages(h);
  resolve({estado:'presupuesto',motivo:'fixture'});await pending;
  noMessages(h);assert.equal(h.panel.attributes['aria-busy'],'false');
 }finally{h.close();}
});

test('panel compartido: acepta la configuración anterior sin mostrar sus textos',async()=>{
 const h=setup(async()=>({estado:'precision',motivo:'fixture'}));
 try{
  const refresh=await h.api.montarPanelVistas(h.motor,new Element(),{},
   {register:f=>h.disposers.push(f)},{estrecho:false,ladoChip:22},{
    operador:'x',resultado:'x',glifoOperador:'x',tooltipOperador:'x',tooltipOpciones:'x',opciones:[],
    estado:'No se alcanzó la precisión necesaria.',textoPendiente:'Calculando…',
    actualizar:()=>({operador:'x',resultado:'x'}),
   });
  noMessages(h);refresh.invalidar();noMessages(h);assert.equal(h.panel.attributes['aria-busy'],'true');
  await refresh();noMessages(h);assert.equal(h.panel.attributes['aria-busy'],'false');
 }finally{h.close();}
});

test('integral: rechazos con diagnóstico matemático mantienen la etiqueta en el plano',async()=>{
 for(const [e,esperada]of [['1/0','Indefinida'],['0/0','Indeterminada']]){
  const source=`\\int_0^1 ${e}dx`;let result;const h=setup(async()=>result);
  try{
   result=h.api.calcularCASHost({tipo:'integral-panel',source});assert.equal(result.estado,'entrada-invalida');
   await h.mount(source);noMessages(h);
   const etiqueta=h.api.clasificarBloque([e],{integral:true,derivada:false,sistema:false},source);
   assert.equal(etiqueta?.etiqueta,esperada);
   assert(h.formulas.flat().every(s=>s.includes('int')&&!s.includes(esperada)));
  }finally{h.close();}
 }
});

test('integral: polos trigonométricos en el borde o interior transmiten divergencia solo al plano',async()=>{
 for(const source of [String.raw`\int_{0}^{\pi/2}sec(x)\,dx`,String.raw`\int_0^{\pi}tan(x)dx`]){
 let result;
 const h=setup(async()=>result);
 try{
  // A real worker has a separate remote-owner map. Compute before this DOM
  // double registers ownership, rather than recursively calling its own host.
  result=h.api.calcularCASHost({tipo:'integral-panel',source},2000,{},
   {reloj:()=>0,presupuesto:{evaluaciones:0}});
  assert.equal(result.estado,'terminado');assert.equal(result.vista.area?.etiqueta,'Integral divergente');
  await h.mount(source);noMessages(h);
  const etiqueta=h.api.clasificarBloque([source.includes('tan')?'tan(x)':'sec(x)'],{integral:true,derivada:false,sistema:false},source);
  assert.equal(etiqueta?.etiqueta,'Integral divergente');
  assert(h.formulas.flat().every(s=>!s.includes('divergente')&&!s.includes('precisión')));
 }finally{h.close();}
 }
});

test('derivada: el operador no espera al cálculo y la derivada escrita llega después',async()=>{
 const pedidos=[],h=setup(trabajo=>new Promise(r=>pedidos.push({trabajo,r})));
 const montar=fuente=>h.api.montarPanelDerivada(h.motor,new Element(),fuente,{},{register:f=>h.disposers.push(f)},{estrecho:false,ladoChip:22});
 const hecho=({trabajo,r})=>r(h.api.calcularCASHost(trabajo)),ocio=()=>new Promise(r=>setTimeout(r,0));
 try{
  let k=2;const refrescar=await montar(()=>[`${k}*x^2`]);
  assert.equal(pedidos.length,1);assert.equal(pedidos[0].trabajo.tipo,'derivada-panel');
  assert.match(h.formulas.at(-1)[0],/frac\{d\}\{dx\}/);
  const antes=h.formulas.length;hecho(pedidos[0]);await ocio();
  assert(h.formulas.length>antes,'al llegar se refresca');
  k=5;await refrescar();assert.equal(pedidos.length,2);assert.match(h.formulas.at(-1)[0],/5/,'el operador cambia sin esperar');
  k=7;await refrescar();assert.equal(pedidos.length,3);
  const n=h.formulas.length;hecho(pedidos[1]);await ocio();assert.equal(h.formulas.length,n,'la respuesta vieja se descarta');
  hecho(pedidos[2]);await ocio();noMessages(h);
 }finally{h.close();}
});
test('derivada: sin hilo de cálculo se escribe en el sitio',async()=>{
 const h=setup(async()=>{throw new Error('no se usa');});h.motor.plugin={};
 try{await h.api.montarPanelDerivada(h.motor,new Element(),['x^3'],{},{register:f=>h.disposers.push(f)},{estrecho:false,ladoChip:22});assert.equal(h.formulas.length,1);}
 finally{h.close();}
});
