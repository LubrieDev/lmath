const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const {api,muestras,fuente,json,raiz}=require('./cuadradosDeslizadoresSoporte.cjs');
const nativo=require('./probarObsidianCAS.cjs'),aislado=require('./validarCASAislado.cjs');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const herramientas=['tools/probarDeslizadoresCAS.cjs','tools/cuadradosDeslizadoresSoporte.cjs','tools/verificarCuadradosDeslizadores.py','tools/probarObsidianCAS.cjs','tools/validarCASAislado.cjs'];
const carpeta=path.resolve(raiz,process.env.LMATH_CAS_SLIDER_DIR??'tmp/cas-sliders'),archivo=path.join(carpeta,'native-sliders.json');
if(!carpeta.startsWith(path.join(raiz,'tmp')+path.sep))throw new Error('Slider output must remain under repository tmp/');
const plantilla=(p=1)=>`sqrt(a^2*x^${2*p}+2*a*b*x^${p}+b^2)`;
const fixtures=[
  {id:'slider-cuadrado-afin',modo:'graph',fuente:'y='+plantilla()+'\na=3\nb=1'},
  {id:'slider-cuadrado-cuartico',modo:'graph',fuente:'y='+plantilla(2)+'\na=3\nb=1',potencia:2},
  {id:'slider-cuadrado-derivada',modo:'derivate',fuente:plantilla()+'\na=3\nb=1'},
  {id:'slider-cuadrado-integral',modo:'integral',fuente:'\\int_{-2}^{1}c*'+plantilla()+'dx\na=3\nb=1\nc=1'},
];
async function ejecutar(){
 fs.mkdirSync(carpeta,{recursive:true});
 const fuentes=huellasFuentesCAS(herramientas),a=api(),observaciones=[];
 for(const c of fixtures)nativo.casos.push(c);
 const guardar=()=>fs.writeFileSync(archivo,json({fecha:new Date().toISOString(),semilla:20261014,observaciones,
   alcance:'Barras reales de Obsidian Windows mediante puntero/teclado CDP, MathJax y workers reales. Corpus finito, no móvil.'}));
 const cuerpo=m=>m.slice(m.indexOf('=')+1).split('\\quad')[0].trim();
 const ast=s=>typeof s==='string'?a.leerEntradaSimbolica(s,'matematico')?.expresion:undefined;
 const sinCondicion=e=>e?.clase==='condicionado'?e.cuerpo:e;
 // This numeric probe ONLY synchronizes the display; it is not the oracle.
 // Every captured formula is subsequently checked by exact independent SymPy
 // identities on BOTH entire affine half-lines (and the primitive cusp).
 const numero=(e,x)=>{e=sinCondicion(e);switch(e?.clase){
  case 'literal':return Number(e.numero.valor.n)/Number(e.numero.valor.d);
  case 'simbolo':return e.nombre==='x'?x:NaN;
  case 'suma':return e.sumandos.reduce((s,h)=>s+numero(h,x),0);
  case 'producto':return e.factores.reduce((s,h)=>s*numero(h,x),1);
  case 'potencia':return numero(e.base,x)**numero(e.exponente,x);
  case 'aplicacion':{const v=e.args.map(h=>numero(h,x));return e.funcion==='sqrt'?Math.sqrt(v[0]):e.funcion==='abs'?Math.abs(v[0]):e.funcion==='sign'?Math.sign(v[0]):e.funcion==='potenciaReal'?v[0]**v[1]:NaN;}
  default:return NaN;
 }};
 await aislado.ejecutar('build');
 await aislado.ejecutar('native',{alCaso:async({caso,evaluar,enviar,pulsar,snapshot,esperarEstado,recorrerFormula,carpeta:sesion})=>{
  if(!caso.id.startsWith('slider-cuadrado-'))return;
  if(caso.modo==='derivate'){await pulsar('Evaluated derivative');await pulsar('Derivative');}
  if(caso.modo==='integral'){await pulsar('Evaluated antiderivative');await pulsar('Antiderivative');}
  const conjunto=muestras(Number(process.env.LMATH_SLIDER_SAMPLES||32));
  for(let k=0;k<conjunto.length;k++){
   const deseados=conjunto[k];await pulsar('Parameter sliders');
   const objetivos=[];
   for(let j=0;j<(caso.modo==='integral'?3:2);j++){
    const r=await evaluar(`(()=>{const e=__nativeCAS.leaf.view.containerEl.querySelectorAll('[role="slider"]')[${j}],r=e.getBoundingClientRect(),lado=parseFloat(getComputedStyle(e).getPropertyValue('--lmath-slider-manija'));
      return {left:r.left,y:r.y+r.height/2,width:r.width,lado,min:Number(e.getAttribute('aria-valuemin')),max:Number(e.getAttribute('aria-valuemax'))};})()`);
    const margen=Math.max(2,Math.round((r.lado+4)*3/22)),u=(Number(deseados[j])-r.min)/(r.max-r.min);
    assert(r.width>0&&r.lado>0,'Deslizador real visible');objetivos.push(Math.max(r.min,Math.min(r.max,Number(deseados[j]))));
    const punto={x:r.left+margen+r.lado/2+Math.max(0,Math.min(1,u))*(r.width-r.lado-2*margen),y:r.y};
    await enviar('Input.dispatchMouseEvent',{type:'mouseMoved',...punto});
    await enviar('Input.dispatchMouseEvent',{type:'mousePressed',...punto,button:'left',buttons:1,clickCount:1});
    await enviar('Input.dispatchMouseEvent',{type:'mouseReleased',...punto,button:'left',buttons:0,clickCount:1});
   }
   const valores=await evaluar(`Array.from(__nativeCAS.leaf.view.containerEl.querySelectorAll('[role="slider"]'),e=>e.getAttribute('aria-valuenow'))`);
   assert.equal(valores.length,caso.modo==='integral'?3:2);
   valores.forEach((v,j)=>assert(Math.abs(Number(v)-objetivos[j])<=0.03,'El puntero debe cambiar el valor ARIA solicitado'));
   const [u,v,c='1']=valores,source=fuente(u,v,c,caso.potencia||1);
   const esperado=caso.modo==='integral'?a.integrarCuadradoAfinTexto(source,['-2','1'],{reloj:()=>0}):null;
   if(esperado)assert.equal(esperado.estado,'verificada');
   const referencia=caso.modo==='integral'?ast(esperado.valorLatex):caso.modo==='graph'?ast(a.simplificarEcuaciones([source])[0]):null;
   if(caso.modo!=='derivate')assert(referencia,'Referencia para '+source);
   const coincide=m=>{
    const e=ast(cuerpo(m));if(!e)return false;
    if(caso.modo!=='derivate')return a.iguales(a.normalizar(sinCondicion(e)),a.normalizar(sinCondicion(referencia)));
    const pendiente=Number(u),offset=Number(v);
    return (pendiente?[-2,-1,1,2]:[0,1]).every(t=>{
     const x=pendiente?(t-offset)/pendiente:t,esperado=pendiente?pendiente*Math.sign(t):0,valor=numero(e,x);
     return Number.isFinite(valor)&&Math.abs(valor-esperado)<=1e-8*(1+Math.abs(esperado));
    });
   };
   await pulsar('Parameter sliders');
   if(caso.modo==='graph'){
    await evaluar('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    const actual=await snapshot();assert.equal(actual.erroresMath,0);
    assert(actual.math.some(m=>m.includes('a')&&m.includes('b')),'La fórmula conserva los nombres de parámetros');
    const curva=await evaluar(`(()=>{let hash=2166136261,pixeles=0;for(const e of __nativeCAS.leaf.view.containerEl.querySelectorAll('.lmath-grafica canvas')){
      const data=e.getContext('2d').getImageData(0,0,e.width,e.height).data;for(let i=0;i<data.length;i+=4)if(data[i+3]&&data[i+2]>170&&data[i+1]>80&&data[i+1]<210&&data[i]<130&&data[i+2]-data[i]>60){hash=Math.imul(hash^(i/4),16777619)>>>0;pixeles++;}}
      return {hash,pixeles};})()`);
    const panel=ast(a.simplificarEcuaciones([source])[0]);assert(panel);
    observaciones.push({id:caso.id+'-'+k,parametros:[u,v,c],potencia:caso.potencia||1,source,deseados,math:actual.math,panel,
      simplificado:!json(panel).includes('"funcion":"sqrt"'),curva,alcance:'MathJax simbólico preservado, cambios de curva observados; normalización CAS de los valores ARIA contrastada separadamente.'});guardar();
    if(k===0||k===conjunto.length-1)await fs.promises.writeFile(path.join(sesion,caso.id+'-'+k+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
    continue;
   }
   const presupuesto=s=>caso.modo==='integral'&&!s.ocupado&&s.texto.includes('The calculation exceeded its limit.');
   const actual=await esperarEstado(s=>!s.ocupado&&!s.erroresMath&&(s.math.some(coincide)||presupuesto(s)),'Actualizar fórmula con parámetros '+json(valores));
   if(presupuesto(actual)){
    const trabajo=await evaluar('__nativeWorkerJobs().at(-1)');
    assert.equal(trabajo.estado,'presupuesto','El diagnóstico visible debe proceder de un fallo tipado');
    const it=a.extraerIntegral(trabajo.source);assert(it,'Fuente del worker disponible');
    assert(a.iguales(a.normalizar(ast(it.integrando)),a.normalizar(ast(source))),'Presupuesto ligado a los parámetros actuales');
    assert(actual.math.every(m=>!m.includes('=')&&!m.includes('\\approx')),'No publicar valor ni aproximación tras agotar presupuesto');
    observaciones.push({id:caso.id+'-'+k,parametros:[u,v,c],source,deseados,estado:'presupuesto',motivo:trabajo.motivo,
      math:actual.math,alcance:'Conservación tipada sin valor publicado; no se reintenta ni se cuenta como simplificación calculada.'});guardar();continue;
   }
   const math=actual.math.find(coincide);
   const row={id:caso.id+'-'+k,parametros:[u,v,c],potencia:caso.potencia||1,source,math,deseados,simplificado:!math.includes('\\sqrt')};
   if(caso.modo==='integral'){
    assert(!math.includes('\\approx'),'Valor exacto sin cuadratura');
    const inicio=math.indexOf('\\left['),fin=math.lastIndexOf('\\right]');
    assert(inicio>=0&&fin>inicio,'Primitiva interna visible: '+json({source,math,valores}));
    row.panel=ast(fuente(u,v,c));row.primitiva=ast(math.slice(inicio+6,fin));row.valor=esperado.valor;
    assert(row.primitiva,'Primitiva de MathJax legible');
   }else if(caso.modo==='derivate') {
    row.panel=ast(source);row.derivada=ast(cuerpo(math));
    assert(!math.includes('\\sqrt'),'Derivada afín simplificada sin radical expandido');
    if(Number(u)) {assert(math.includes('\\ne'),'Cúspide excluida en MathJax');row.exclusion=ast(math.slice(math.lastIndexOf('\\ne')+3));assert(row.exclusion);}
   }
   else row.panel=ast(cuerpo(math));
   observaciones.push(row);guardar();
   if(k===0||k===conjunto.length-1)await fs.promises.writeFile(path.join(sesion,caso.id+'-'+k+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
   if(k===conjunto.length-1){
    const ancho=await evaluar(`(()=>{const e=[...__nativeCAS.leaf.view.containerEl.querySelectorAll('.lmath-latex .lmath-latex')].find(e=>e.offsetHeight&&e.querySelector('mjx-container[display="true"]'));return e?e.scrollWidth-e.clientWidth:0;})()`);
    if(ancho>3){row.desplazamiento=await recorrerFormula();guardar();
     await fs.promises.writeFile(path.join(sesion,caso.id+'-'+k+'-end.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));}
   }
  }
  if(caso.modo==='graph')assert(new Set(observaciones.filter(r=>r.id.startsWith(caso.id+'-')).map(r=>r.curva.hash)).size>=Math.min(3,conjunto.length),'Las curvas deben responder a las barras');
 }});
 const py=spawnSync(process.env.LMATH_PYTHON||'python',['tools/verificarCuadradosDeslizadores.py'],{cwd:raiz,input:json({casos:observaciones}),encoding:'utf8',maxBuffer:8*1024*1024});
 assert(!py.error&&py.status===0,py.error?.message??py.stderr);
 const referencia=JSON.parse(py.stdout);const b=JSON.parse(fs.readFileSync(path.join(path.resolve(raiz,process.env.LMATH_CAS_ISOLATED_DIR??'tmp/cas-conditioning'),'native-browser.json')));
 assert.deepEqual(huellasFuentesCAS(herramientas),fuentes,'Fuentes cambiadas durante la prueba nativa');
 fs.writeFileSync(archivo,json({fecha:new Date().toISOString(),estado:'PASS',fuentes,semilla:20261014,bundleSha256:b.bundleSha256,harnessSha256:b.harnessSha256,
   sesion:b.carpeta,referencia,observaciones,alcance:'Puntero real sobre sliders, valores ARIA observados, MathJax y workers de Obsidian Windows. Referencia independiente sobre los valores observados; no prueba móvil ni tasa universal.'}));
 console.log(json({estado:'PASS',observaciones:observaciones.length,referencia}));
}
if(require.main===module)ejecutar().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={ejecutar};
