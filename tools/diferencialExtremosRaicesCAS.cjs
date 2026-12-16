const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),carpeta=path.join(raiz,'tmp/cas-expansion'),archivo=path.join(carpeta,'root-endpoints-reference-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api"; export {evaluarArea,cuerpoAreaLatexExacto} from "./src/host/analysis/areaIntegral"; export {integralPrimitivaLatex} from "./src/solver/integral";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.filename=archivo;m.paths=module.paths;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const opt={reloj:()=>0},casos=[],nativos=[],leer=s=>{const r=a.leerEntradaSimbolica(s,'matematico');assert(r,s);return r.expresion;};
const q=s=>{const [n,d='1']=String(s).split('/');return a.racionales.rac(BigInt(n),BigInt(d));};
const punto=s=>s==='Infinity'||s==='-Infinity'?{tipo:'infinito',signo:s==='Infinity'?1:-1}:{tipo:'finito',valor:q(s)};
const serializar=v=>JSON.parse(JSON.stringify(v,(_,q)=>q&&typeof q.n==='bigint'&&typeof q.d==='bigint'?a.racionales.aTexto(q):q));
function caso(original,inferior='0',superior='1',host=false){
  const s={expresion:leer(original),variable:'x',inferior:punto(inferior),superior:punto(superior)},r=a.integralDefinidaRaices(s,opt);
  assert.equal(r.estado,'calculado',`${original}: ${r.motivo}`);assert(a.verificarIntegralDefinidaRaices(s,r.valor,opt));
  const c={original,inferior:serializar(s.inferior),superior:serializar(s.superior),admitido:true,propuesta:serializar(r.valor)};
  if(r.valor.tipo==='valor'){const p=a.presentarIntegralDefinidaRaices(s,r.valor,opt);assert.equal(p.estado,'calculado');c.latex=p.valor.latex;}
  if(host){
    const bound=t=>t.replace('Infinity','\\infty'),variable=host==='t'?'t':'x';
    const fuente=`\\int_{${bound(inferior)}}^{${bound(superior)}} ${original.replace(/x/g,variable)} \\,d${variable}`;
    const area=a.evaluarArea(fuente),p=a.cuerpoAreaLatexExacto(fuente);assert.equal(p.conector,'=');
    assert.equal(p.cuerpo===null,r.valor.tipo==='divergente');
    c.host={fuente,latex:p.cuerpo,conector:p.conector,valorNumerico:area?.tipo==='valor'?area.valor:null,aproximada:area?.tipo==='valor'?area.aproximada:null};
    const barrow=a.integralPrimitivaLatex(fuente);
    if(barrow?.includes('\\sum_'))c.host={...c.host,variable,barrowRaices:barrow};
  }
  casos.push(c);nativos.push({s,v:r.valor});
}
for(let k=1;k<=4;k++){
  caso(`1/(x^${2*k}+1)`,'-Infinity','Infinity',k===2?'t':false);
  caso(`1/(x^${2*k}+1)`,'0','Infinity');
  caso(`1/(x^3+x+${k})^2`);caso(`1/(x^3+x+${k})^2`,'0','Infinity');
}
caso('1/(x^5+1)','0','1',true);caso('1/(x^5+1)','0','Infinity',true);caso('1/(x^5+1)','Infinity','0');
caso('1/(x^5-x+1)','0','1','t');caso('9007199254740993/(x^5+1)');caso('x/(x^4+1)','-1','1');
caso('1/(x^3+x+1)^2','0','Infinity','t');
caso('9007199254740993/(x^5-x+1)','0','1',true);
caso('1/((x^2+1)*(x^2+100000000020000000001/100000000000000000000))');
caso('1/((x+1/1000000)*(x^2+1))');caso('1/(x^5+1)+0/(x-1/2)','0','1',true);
caso('(x^2-2)/((x^2-2)*(x^4+1))','0','2');caso('x^3+2*x+1','-1','2');caso('0/x','-Infinity','Infinity');
caso('(x-1/2)/((x-1/2)*(x^4+x+1))','0','1',true);
caso('(x-1/2)/((x-1/2)*(x^4+x+1))','1','0','t');
caso('1/(x^5+1)','2','2');caso('1/(x^2-2)','-Infinity','-2');caso('1/(x^2-2)','2','Infinity');
for(const [s,l,u] of [['1/(x^5+1)','-2','0'],['1/(x^5+1)','-1','0'],['1/x','-1','1'],['x/(x^2+1)','-Infinity','Infinity'],['1/(x+1)','0','Infinity']])caso(s,l,u,s==='1/x');
for(const original of ['sin(x)','1/(x-x)','0*(1/(x-x))']){
  const s={expresion:leer(original),variable:'x',inferior:punto('0'),superior:punto('1')},r=a.integralDefinidaRaices(s,opt);
  assert.notEqual(r.estado,'calculado');casos.push({original,inferior:serializar(s.inferior),superior:serializar(s.superior),admitido:false});nativos.push(null);
}
const base=nativos.find(r=>r?.v.tipo==='valor'&&r.v.valor.logaritmos?.terminos.length===2),v=structuredClone(base.v),L=v.valor.logaritmos;
L.residuos=L.polinomio.map((q,i)=>a.racionales.suma(q,L.residuos[i]??a.racionales.CERO));
L.terminos=L.terminos.flatMap(t=>[{...t,coeficiente:a.racionales.producto(t.coeficiente,q('1/2'))},{...t,coeficiente:a.racionales.producto(t.coeficiente,q('1/2'))}]).reverse();
assert(a.verificarIntegralDefinidaRaices(base.s,v,opt));const p=a.presentarIntegralDefinidaRaices(base.s,v,opt);assert.equal(p.estado,'calculado');
const original=casos[nativos.indexOf(base)].original;casos.push({original,inferior:serializar(base.s.inferior),superior:serializar(base.s.superior),admitido:true,propuesta:serializar(v),latex:p.valor.latex});nativos.push({s:base.s,v});
const falsos=[];
for(let i=0;i<casos.length&&falsos.length<48;i++){
  const n=nativos[i];if(!n||n.v.tipo!=='valor'||!n.v.valor.logaritmos?.terminos.length)continue;
  for(const cambiar of [v=>v.valor.racional=q('999'),v=>v.valor.logaritmos.residuos=[q('999')],v=>v.valor.logaritmos=null,
    v=>v.valor.logaritmos.fase=q('999'),v=>v.valor.logaritmos.terminos=[],v=>v.inferior.racional=q('999')]){
    const v=structuredClone(n.v);cambiar(v);assert.equal(a.verificarIntegralDefinidaRaices(n.s,v,opt),false);
    falsos.push({...structuredClone(casos[i]),propuesta:serializar(v)});
  }
}
let alteracionesLatex=0,alteracionesPanel=0,alteracionesBarrow=0;
for(const c of casos.filter(c=>c.admitido&&c.latex?.includes('+2\\operatorname{Re}')).slice(0,4)){
  for(const cambiar of [s=>s.replace('+2\\operatorname{Re}','-2\\operatorname{Re}'),s=>s.replace('\\alpha\\in\\mathbb{R}','\\alpha\\in\\mathbb{C}')]){
    const f=structuredClone(c);f.latex=cambiar(f.latex);falsos.push(f);alteracionesLatex++;
  }
}
for(const c of casos.filter(c=>c.host&&c.propuesta.tipo==='valor').slice(0,3)){
  const f=structuredClone(c);f.host.latex=f.host.latex.replace('\\sum_','\\prod_');falsos.push(f);alteracionesPanel++;
}
for(const c of casos.filter(c=>c.host?.barrowRaices)){
  const cambios=[s=>s+'+1',s=>s.replace('+2\\operatorname{Re}','-2\\operatorname{Re}'),s=>s.replace('\\alpha\\in\\mathbb{R}','\\alpha\\in\\mathbb{C}')];
  if(c.host.barrowRaices.startsWith('\\lim_'))cambios.push(s=>s.replace('\\delta\\to','\\gamma\\to'));
  else cambios.push(s=>s.replace(/\\right\]_\{0\}\^\{1\}$/,'\\right]_{0}^{2}'));
  for(const cambiar of cambios){const f=structuredClone(c);f.host.barrowRaices=cambiar(f.host.barrowRaices);assert.notEqual(f.host.barrowRaices,c.host.barrowRaices);falsos.push(f);alteracionesBarrow++;}
}
const todos=[...casos,...falsos];fs.mkdirSync(carpeta,{recursive:true});fs.writeFileSync(path.join(carpeta,'root-endpoints-reference-input.json'),JSON.stringify(todos,null,2)+'\n');
const python=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarExtremosRaicesCAS.py'],{cwd:raiz,input:JSON.stringify(todos),encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
if(python.error||python.status!==0)throw new Error(python.error?.message??python.stderr);const ref=JSON.parse(python.stdout);assert.equal(ref.sympy,'1.14.0');assert.equal(ref.resultados.length,todos.length);
ref.resultados.forEach((r,i)=>assert.equal(r.correcta,i<casos.length,JSON.stringify({caso:todos[i],referencia:r})));
const informe={fecha:new Date().toISOString(),referencia:'SymPy 1.14.0 y mpmath',precisionDecimal:ref.precisionDecimal,casos:casos.length,casosPanel:casos.filter(c=>c.host).length,
  valoresPanel:casos.filter(c=>c.host&&c.propuesta.tipo==='valor').length,divergenciasPanel:casos.filter(c=>c.host&&c.propuesta.tipo==='divergente').length,
  falsificacionesCertificado:48,alteracionesLatexRechazadas:alteracionesLatex,alteracionesPanelRechazadas:alteracionesPanel,
  casosBarrow:casos.filter(c=>c.host?.barrowRaices).length,alteracionesBarrowRechazadas:alteracionesBarrow,
  alcance:'Admisión original y convergencia exacta independiente, cobertura de polos/agujeros, traza RootSum exacta, extremos y valores. Lectura independiente del LaTeX completo producido, incluidos paneles productivos con valores y divergencia. Raíces aproximadas a 90 dígitos con conteo real exacto; comparación con cuadratura independiente a 80 dígitos y tolerancia relativa 1e-45. Incluye raíces cercanas, ambos infinitos, orientación, agujeros y otro representante de residuos/pesos. No certifica intervalos numéricos ni renderizado nativo Obsidian.',estado:'PASS'};
fs.writeFileSync(path.join(carpeta,'root-endpoints-reference-details.json'),JSON.stringify({casos:todos,referencia:ref},null,2)+'\n');
fs.writeFileSync(path.join(carpeta,'root-endpoints-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
