const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/convergence-reference-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api"; export {evaluarArea} from "./src/host/analysis/areaIntegral";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const opt={reloj:()=>0,presupuesto:{operaciones:2000000,celdas:2000000}},casos=[];
function caso(original,inferior='-2',superior='3',host=false){
  const texto=v=>v==='oo'?'\\infty':v==='-oo'?'-\\infty':v;
  const r=a.convergenciaRacionalTexto(original,texto(inferior),texto(superior),opt);assert.equal(r.estado,'calculado',`${original}: ${r.motivo}`);
  const c=r.valor,propuesta={tipo:c.tipo,absoluta:c.absoluta,orientacion:c.orientacion,ordenDecaimiento:c.ordenDecaimiento,
    polosEnIntervalo:c.polosEnIntervalo.length,removiblesEnIntervalo:c.removiblesEnIntervalo.length,polosGlobales:c.polos.length,removiblesGlobales:c.removibles.length};
  const item={original,inferior,superior,propuesta};
  if(host){const v=a.evaluarArea(`\\int_{${texto(inferior)}}^{${texto(superior)}} ${original} \\,dx`);item.host=true;
    if(c.tipo==='divergente')assert(v?.tipo==='etiqueta'&&v.etiqueta==='Integral divergente',original);
    else {assert.equal(v?.tipo,'valor',original);item.hostValor=v.valor;}}
  casos.push(item);
}
for(let k=1;k<=12;k++){
  for(const s of [`1/(x^2+${k})`,`x/(x^2+${k})`,`1/(x-${k}/7)^2`,`(x-${k}/7)/(x-${k}/7)`]){
    caso(s);caso(s,'-oo','oo');caso(s,'3','-2');
  }
}
for(const s of ['0/x','x^0','0/(x^3-2)','(x^2-2)/((x^2-2)*(x^2+1))','(x-1/4)/((x-1/4)*(x-3/4)^2)',
  '1/((1000000000000*x-1)*(1000000000000*x-2))','1/(x^5+1)','(x^3+x+1)/((x^3+x+1)*(x^4+x+1))']){
  caso(s,'0','1');caso(s,'-oo','oo');
}
for(const [s,lo,hi] of [['x/x','0','1'],['x/x','1','0'],['(x-1/2)/(x-1/2)/(1+x^2)','0','1'],['0/x','-oo','oo'],
  ['1/(x-1/3)^2','0','1'],['x/(x^2+1)','0','oo']])caso(s,lo,hi,true);
caso('1/(x-9007199254740993)','9007199254740992','9007199254740994');
caso('1/x','0','1');caso('1/(x-1)','0','1');caso('x','2','2');
const falsos=casos.slice(0,12).flatMap(c=>[{...c,propuesta:{...c.propuesta,tipo:c.propuesta.tipo==='divergente'?'propia':'divergente'}},
  {...c,propuesta:{...c.propuesta,polosGlobales:c.propuesta.polosGlobales+1}}]);
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'convergence-reference-input.json'),JSON.stringify([...casos,...falsos],null,2)+'\n');
const p=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarConvergenciaCAS.py'],{cwd:raiz,input:JSON.stringify([...casos,...falsos]),encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
if(p.error||p.status!==0)throw new Error(p.error?.message??p.stderr);const r=JSON.parse(p.stdout);assert.equal(r.sympy,'1.14.0');assert.equal(r.resultados.length,casos.length+falsos.length);
r.resultados.forEach((v,i)=>{assert.equal(v.correcta,i<casos.length,JSON.stringify({caso:[...casos,...falsos][i],referencia:v}));assert.notEqual(v.hostValorCorrecto,false);});
const informe={fecha:new Date().toISOString(),referencia:'SymPy 1.14.0',casos:casos.length,casosProductivos:casos.filter(c=>c.host).length,valoresProductivos:casos.filter(c=>c.hostValor!==undefined).length,
  falsificacionesRechazadas:falsos.length,alcance:'Dominio extraído del árbol Python antes de cancelar; fracción reducida, raíces reales globales y dentro del intervalo cerrado mediante Poly.count_roots; grados y orientación exactos. Polos pares, agujeros, raíces algebraicas próximas, enteros mayores que double e infinitos con signo. Sin valor principal. Valores finitos del panel contrastados con integración simbólica.',estado:'PASS'};
fs.writeFileSync(path.join(path.dirname(archivo),'convergence-reference-details.json'),JSON.stringify({casos:[...casos,...falsos],referencia:r},null,2)+'\n');fs.writeFileSync(path.join(path.dirname(archivo),'convergence-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
