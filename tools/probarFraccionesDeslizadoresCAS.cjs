/* Real slider gestures; exact ARIA decimals feed the independent reference. */
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),{buildSync}=require('esbuild');
const nativo=require('./probarObsidianCAS.cjs'),aislado=require('./validarCASAislado.cjs');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),carpeta=path.join(raiz,'tmp/cas-adversarial');
const herramientas=['tools/probarFraccionesDeslizadoresCAS.cjs','tools/verificarFraccionesAnidadasCAS.py','tools/probarObsidianCAS.cjs','tools/validarCASAislado.cjs'];
const graph='a/(b+1/(c+x))+a/(b+2/(c+x))',integrando='(a/(b+1/c)+c/(b+1/a))*x^2';
const fixtures=[{id:'slider-fracciones-anidadas',modo:'graph',fuente:'y='+graph+'\na=2\nb=3\nc=4'},
 {id:'slider-fracciones-integral',modo:'integral',fuente:'\\int_{-2}^{1}'+integrando+'dx\na=2\nb=3\nc=4'}];
const json=v=>JSON.stringify(v,(_k,v)=>typeof v==='bigint'?String(v):v);
async function ejecutar(){
 fs.mkdirSync(carpeta,{recursive:true});const fuentes=huellasFuentesCAS(herramientas),observaciones=[];
 const b=buildSync({stdin:{contents:`export {leerEntradaSimbolica,normalizar,iguales,simplificarRacionalTexto,extraerIntegral} from './src/CAS/api';`,resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
 const m=new Module(path.join(carpeta,'native-api.cjs'),module);m.paths=module.paths;m._compile(b.outputFiles[0].text,m.id);const a=m.exports;
 const ast=t=>{const e=a.leerEntradaSimbolica(t,'lmath');assert(e,'Readable displayed scalar: '+t);return e.expresion;};
 const sustituir=(e,valores)=>{
  if(e&&typeof e==='object'){
   if(e.clase==='simbolo'&&valores[e.nombre]!==undefined)return ast(valores[e.nombre]);
   if(Array.isArray(e))return e.map(h=>sustituir(h,valores));
   return Object.fromEntries(Object.entries(e).map(([k,v])=>[k,sustituir(v,valores)]));
  }return e;
 };
 const n=Number(process.env.LMATH_FRACTION_SLIDERS??32);assert(Number.isInteger(n)&&n>0&&n<=128);
 let semilla=20261014;const aleatorio=()=>{semilla=(Math.imul(semilla,1664525)+1013904223)>>>0;return ((semilla%890+10)/100).toFixed(2);};
 const muestras=Array.from({length:n},()=>[aleatorio(),aleatorio(),aleatorio()]);
 for(const c of fixtures)nativo.casos.push(c);
 await aislado.ejecutar('build');
 await aislado.ejecutar('native',{alCaso:async({caso,evaluar,enviar,pulsar,snapshot,esperarEstado,carpeta:sesion})=>{
  if(!caso.id.startsWith('slider-fracciones-'))return;
  if(caso.modo==='integral'){await pulsar('Evaluated antiderivative');await pulsar('Antiderivative');}
  for(let k=0;k<muestras.length;k++){
   await pulsar('Parameter sliders');
   for(let j=0;j<3;j++){
    const r=await evaluar(`(()=>{const e=__nativeCAS.leaf.view.containerEl.querySelectorAll('[role="slider"]')[${j}],r=e.getBoundingClientRect();return {left:r.left,y:r.y+r.height/2,width:r.width,lado:parseFloat(getComputedStyle(e).getPropertyValue('--lmath-slider-manija')),min:Number(e.getAttribute('aria-valuemin')),max:Number(e.getAttribute('aria-valuemax'))};})()`);
    assert(r.width>0&&r.lado>0);const margen=Math.max(2,Math.round((r.lado+4)*3/22));
    const u=Math.max(0,Math.min(1,(Number(muestras[k][j])-r.min)/(r.max-r.min)));
    const punto={x:r.left+margen+r.lado/2+u*(r.width-r.lado-2*margen),y:r.y};
    await enviar('Input.dispatchMouseEvent',{type:'mouseMoved',...punto});
    await enviar('Input.dispatchMouseEvent',{type:'mousePressed',...punto,button:'left',buttons:1,clickCount:1});
    await enviar('Input.dispatchMouseEvent',{type:'mouseReleased',...punto,button:'left',buttons:0,clickCount:1});
   }
   const valores=await evaluar(`Array.from(__nativeCAS.leaf.view.containerEl.querySelectorAll('[role="slider"]'),e=>e.getAttribute('aria-valuenow'))`);
   assert.equal(valores.length,3);const parametros=Object.fromEntries(['a','b','c'].map((v,j)=>[v,valores[j]]));
   const plantilla=caso.modo==='graph'?graph:integrando;
   const fuente=plantilla.replace(/\b[abc]\b/g,v=>'('+parametros[v]+')');
   const row={id:caso.id+'-'+k,familia:caso.modo==='graph'?'barras-grafica':'barras-integral',fuente,parametros,deseados:muestras[k],original:ast(fuente),puntos:[],estadoRacional:'not-run',estadoSimplificadorRacional:'not-run'};
   await pulsar('Parameter sliders');
   if(caso.modo==='graph'){
    await evaluar('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    const actual=await snapshot();assert.equal(actual.erroresMath,0);const math=actual.math.find(v=>/^(?:y|f\(x\))=/.test(v));assert(math,JSON.stringify(actual.math));
    row.math=math;row.panel=sustituir(ast(math.slice(math.indexOf('=')+1)),parametros);
    row.curva=await evaluar(`(()=>{let hash=2166136261,pixeles=0;for(const e of __nativeCAS.leaf.view.containerEl.querySelectorAll('.lmath-grafica canvas')){const d=e.getContext('2d').getImageData(0,0,e.width,e.height).data;for(let i=0;i<d.length;i+=4)if(d[i+3]&&d[i+2]>170&&d[i+1]>80&&d[i+1]<210&&d[i]<130&&d[i+2]-d[i]>60){hash=Math.imul(hash^(i/4),16777619)>>>0;pixeles++;}}return {hash,pixeles};})()`);
   }else{
    const esperado=a.simplificarRacionalTexto('3*('+fuente.replace(/\*x\^2$/,'')+')',{reloj:()=>0});assert.equal(esperado.estado,'verificada');
    const coincide=math=>{const t=math.slice(math.lastIndexOf('=')+1).trim(),e=a.leerEntradaSimbolica(t,'lmath');return math.includes('=')&&e&&a.iguales(a.normalizar(e.expresion),a.normalizar(esperado.expresion));};
    const actual=await esperarEstado(v=>!v.ocupado&&!v.erroresMath&&(v.math.some(coincide)||v.texto.includes('The calculation exceeded its limit.')),'Actualizar fracción con valores ARIA '+JSON.stringify(valores));
    const math=actual.math.find(coincide);
    if(!math){const trabajo=await evaluar('__nativeWorkerJobs().at(-1)');assert.equal(trabajo.estado,'presupuesto');
     const it=a.extraerIntegral(trabajo.source);assert(it&&a.iguales(a.normalizar(ast(it.integrando)),a.normalizar(row.original)),'Budget belongs to the observed ARIA parameters');
     row.estado='presupuesto';row.motivo=trabajo.motivo;row.math=actual.math;assert(row.math.every(v=>!/[=≈]/.test(v)&&!v.includes('\\approx')));}
    else{assert(!math.includes('\\approx'));row.math=math;const inicio=math.indexOf('\\left['),fin=math.lastIndexOf('\\right]');assert(inicio>=0&&fin>inicio);row.primitiva=ast(math.slice(inicio+6,fin));row.valor=ast(math.slice(math.lastIndexOf('=')+1));row.panel=ast(fuente);}
   }
   observaciones.push(row);fs.writeFileSync(path.join(carpeta,'native-fractions-partial.json'),json({observaciones}));
   if(k===0||k===muestras.length-1)await fs.promises.writeFile(path.join(sesion,caso.id+'-'+k+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
  }
  if(caso.modo==='graph')assert(new Set(observaciones.filter(r=>r.familia==='barras-grafica').map(r=>r.curva.hash)).size>=Math.min(3,n),'Curve responds to real sliders');
 }});
 const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarFraccionesAnidadasCAS.py'],{cwd:raiz,input:json({semilla:20261014,casos:observaciones}),encoding:'utf8',timeout:60000,maxBuffer:8*1024*1024});
 if(py.error||py.status!==0)throw new Error(py.error?.message??py.stderr);const referencia=JSON.parse(py.stdout);assert.equal(referencia.estado,'PASS',JSON.stringify(referencia.fallos));
 assert.deepEqual(huellasFuentesCAS(herramientas),fuentes);const browser=JSON.parse(fs.readFileSync(path.join(raiz,'tmp/cas-conditioning/native-browser.json')));
 const informe={fecha:new Date().toISOString(),estado:'PASS',fuentes,referencia,observaciones,sesion:browser.carpeta,bundleSha256:browser.bundleSha256,harnessSha256:browser.harnessSha256,
  alcance:'Real pointer slider gestures and observed exact ARIA decimals; original graph MathJax with parameters substituted only in the independent oracle; curve pixel changes are responsiveness evidence, not geometry proof. Actual integral Barrow and exact values independently checked. Obsidian Windows, not mobile.'};
 fs.writeFileSync(path.join(carpeta,'native-fractions.json'),json(informe));console.log(json({estado:informe.estado,referencia,sesion:informe.sesion}));
}
if(require.main===module)ejecutar().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={ejecutar};
