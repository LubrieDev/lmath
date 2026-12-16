/* Real Obsidian controls, MathJax and pointer gestures; independent oracle. */
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const {buildSync}=require('esbuild'),{spawnSync}=require('node:child_process');
const native=require('./probarObsidianCAS.cjs'),isolated=require('./validarCASAislado.cjs');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const root=path.resolve(__dirname,'..'),folder=path.join(root,'tmp/cas-stress');
const files=['tools/probarIntegralesEstresCAS.cjs','tools/verificarBarrowEstresCAS.py','tests/referencia/integrales-estres.ts','tools/probarObsidianCAS.cjs','tools/validarCASAislado.cjs'];
const json=v=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x);
async function ejecutar(){
 fs.mkdirSync(folder,{recursive:true});const sources=huellasFuentesCAS(files),rows=[];
 const code=buildSync({stdin:{contents:`export {leerEntradaSimbolica,extraerIntegral,verificarEquivalenciaReal} from './src/CAS/api';export * from './tests/referencia/integrales-estres';`,resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false}).outputFiles[0].text;
 const m=new Module(path.join(root,'tools/.native-stress.cjs'),module);m.paths=module.paths;m._compile(code,m.id);const api=m.exports;
 const ast=t=>{const r=api.leerEntradaSimbolica(t,'lmath');assert(r,'Unreadable captured expression: '+t);return r.expresion;};
 const same=(a,b)=>api.verificarEquivalenciaReal(a,b,{reloj:()=>0});
 const fixtures=[
  {id:'estres-area-pequena',modo:'integral',fuente:String.raw`\int_0^{0.0000000001} exp(x) dx`},
  {id:'estres-barrow-pendiente',modo:'integral',fuente:String.raw`\int_0^1 sin((1+18/10^12)*x) dx`},
  {id:'estres-dominio-original',modo:'integral',fuente:api.INTEGRAL_ESTRES_LOG_SIGNO},
  {id:'estres-real-valido',modo:'integral',fuente:'\\int_1^{1.0625} '+api.INTEGRANDO_ESTRES_REAL+' dx',stress:true},
  {id:'estres-slider-coeficiente',modo:'integral',fuente:String.raw`\int_0^{pi} (1+a/10^10)*sin(x) dx`+'\na=1'},
 ];
 const n=Number(process.env.LMATH_STRESS_SLIDERS??32);assert(Number.isInteger(n)&&n>0&&n<=128);
 let seed=20261015;const samples=Array.from({length:n},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return ((seed%1700-850)/100).toFixed(2);});
 native.casos.push(...fixtures);await isolated.ejecutar('build');
 await isolated.ejecutar('native',{alCaso:async({caso,evaluar,enviar,pulsar,snapshot,esperarEstado,carpeta})=>{
  if(!caso.id.startsWith('estres-'))return;
  if(!await evaluar(`!!__nativeCAS.leaf.view.containerEl.querySelector('.lmath-latex')?.offsetHeight`))await pulsar('Show the formula');
  const domain=caso.id==='estres-dominio-original';
  const verResultado=async()=>{
   await pulsar('Evaluated antiderivative');
   const enabled=await evaluar(`(()=>{const e=__nativeCAS.leaf.view.containerEl.querySelector('[aria-label="Antiderivative"]');return !!e&&getComputedStyle(e).pointerEvents!=='none';})()`);
   await pulsar(enabled?'Antiderivative':'Evaluated antiderivative');
   return enabled;
  };
  if(!domain)await verResultado();
  const slider=caso.id==='estres-slider-coeficiente',iterations=slider?n:1;
  for(let k=0;k<iterations;k++){
   let source=caso.fuente,parametro;
   if(slider){
    await pulsar('Parameter sliders');
    const r=await evaluar(`(()=>{const e=__nativeCAS.leaf.view.containerEl.querySelector('[role="slider"]'),r=e.getBoundingClientRect();return {left:r.left,y:r.y+r.height/2,width:r.width,lado:parseFloat(getComputedStyle(e).getPropertyValue('--lmath-slider-manija')),min:Number(e.getAttribute('aria-valuemin')),max:Number(e.getAttribute('aria-valuemax'))};})()`);
    assert(r.width>0&&r.lado>0);const margin=Math.max(2,Math.round((r.lado+4)*3/22)),u=Math.max(0,Math.min(1,(Number(samples[k])-r.min)/(r.max-r.min)));
    const point={x:r.left+margin+r.lado/2+u*(r.width-r.lado-2*margin),y:r.y};
    await enviar('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
    await enviar('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',buttons:1,clickCount:1});
    await enviar('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',buttons:0,clickCount:1});
    parametro=await evaluar(`__nativeCAS.leaf.view.containerEl.querySelector('[role="slider"]').getAttribute('aria-valuenow')`);
    source=String.raw`\int_0^{pi} (1+(${parametro})/10^10)*sin(x) dx`;
    await pulsar('Parameter sliders');
   }
   const it=api.extraerIntegral(source);assert(it,source);const original=ast(it.integrando);
   // A rounded value may look identical for every slider position. Wait for the
   // completed worker's source, not for a repeated string already in the DOM.
   const end=Date.now()+5000;let job,actual;
   while(Date.now()<end){
    job=await evaluar('__nativeWorkerJobs().at(-1)');actual=await snapshot();
    const j=job?.source&&api.extraerIntegral(job.source);
    if(j&&job.estado!=='pendiente'&&same(ast(j.integrando),original)&&!actual.ocupado)break;
    await new Promise(r=>setTimeout(r,80));
   }
   const jt=job?.source&&api.extraerIntegral(job.source);
   assert(jt&&same(ast(jt.integrando),original)&&job.estado!=='pendiente'&&!actual.ocupado,'Worker belongs to the observed source: '+json({source,job}));
   assert.equal(actual.erroresMath,0);
   const row={family:caso.id,source,native:true,stress:!!caso.stress,parametro,desired:slider?samples[k]:undefined,original,aAST:ast(it.a),bAST:ast(it.b),job,math:actual.math};
   if(caso.id==='estres-dominio-original'){
    assert.match(actual.textoPlano,/domain|dominio/i);assert.doesNotMatch(actual.texto,/time limit|exced|super[oó]/i);
    row.expected='domain';row.nativeDiagnostic=actual.textoPlano;row.body=null;
   }else if(['presupuesto','precision'].includes(job.estado)){
    assert(actual.math.every(t=>!t.includes('=')&&!t.includes('\\approx')));row.unresolved=job.estado;row.body=null;
   }else{
    actual=await esperarEstado(s=>!s.ocupado&&!s.erroresMath&&s.math.some(t=>t.includes('\\approx')||t.includes('=')),'Actual MathJax value');
    const math=actual.math.find(t=>t.includes('\\approx')||t.includes('=')),index=math.includes('\\approx')?math.lastIndexOf('\\approx'):math.lastIndexOf('=');
    row.panel={conector:math.includes('\\approx')?'\\approx':'='};row.body=ast(math.slice(index+(row.panel.conector==='='?1:7)));
    row.valueMath=math;const barrow=math.match(/\\left\[(.*)\\right\]_/);row.barrow=barrow?ast(barrow[1]):null;
    if(slider||caso.id==='estres-barrow-pendiente')assert(row.barrow,'Expected supported Barrow in actual MathJax');
   }
   if(!domain)await pulsar('Operator');
   const operator=await esperarEstado(s=>s.math.some(t=>t.includes('\\int'))&&!s.erroresMath,'Actual integral operator');
   const tex=operator.math.find(t=>t.includes('\\int')),op=api.extraerIntegral(tex);assert(op,tex);
   row.operator=ast(op.integrando);row.operatorA=ast(op.a);row.operatorB=ast(op.b);row.operatorTex=tex;
   rows.push(row);fs.writeFileSync(path.join(folder,'native-partial.json'),json({rows}));
   if(!domain)await verResultado();
   if(k===0||k===iterations-1)await fs.promises.writeFile(path.join(carpeta,caso.id+'-'+k+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
  }
  if(slider)assert(new Set(rows.filter(r=>r.family===caso.id).map(r=>r.parametro)).size>=Math.min(3,n),'Pointer gestures change observed ARIA values');
 }});
 const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarBarrowEstresCAS.py'],{cwd:root,input:json({seed:20261015,rows}),encoding:'utf8',timeout:60000,maxBuffer:8*1024*1024});
 if(py.error||py.status!==0)throw Error(py.error?.message??py.stderr);const reference=JSON.parse(py.stdout);assert.equal(reference.estado,'PASS',json(reference.failures));
 assert.deepEqual(huellasFuentesCAS(files),sources);
 const browser=JSON.parse(fs.readFileSync(path.join(root,'tmp/cas-conditioning/native-browser.json')));
 const result={fecha:new Date().toISOString(),estado:'PASS',reference,rows,fuentes:sources,session:browser.carpeta,bundleSha256:browser.bundleSha256,harnessSha256:browser.harnessSha256,
  scope:'Obsidian Windows with real MathJax, workers and pointer sliders; independent exact identities and numerical reference. Desktop evidence only.'};
 fs.writeFileSync(path.join(folder,'native.json'),json(result));fs.copyFileSync(path.join(root,'tmp/cas-conditioning/native-browser.json'),path.join(folder,'native-browser.json'));
 fs.copyFileSync(path.join(root,'tmp/cas-conditioning/main.js'),path.join(folder,'main.js'));
 console.log(json({estado:'PASS',reference,session:result.session}));
}
if(require.main===module)ejecutar().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={ejecutar};
