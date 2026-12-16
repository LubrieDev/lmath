const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/definite-reference-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api"; export {cuerpoAreaLatexExacto} from "./src/host/analysis/areaIntegral"; export {integralPrimitivaLatex} from "./src/solver/integral";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const opt={reloj:()=>0,presupuesto:{operaciones:2000000,celdas:2000000}},casos=[];
const leer=s=>{const r=a.leerEntradaSimbolica(s,'matematico');assert(r,s);return r.expresion;};
const texto=v=>v==='oo'?'\\infty':v==='-oo'?'-\\infty':v;
const punto=v=>v==='oo'||v==='-oo'?{tipo:'infinito',signo:v==='oo'?1:-1}:{tipo:'finito',valor:a.racionales.rac(BigInt(v))};
function caso(original,inferior='0',superior='1',consumidor='kernel'){
  const s={expresion:leer(original),variable:'x',inferior:punto(inferior),superior:punto(superior)},r=a.integralDefinidaRacional(s,opt);
  assert.equal(r.estado,'calculado',`${original}: ${r.motivo}`);assert.equal(r.valor.tipo,'valor',original);assert(a.verificarIntegralDefinidaRacional(s,r.valor,opt));
  let valor=a.expresionExactaTexto(r.valor.valor),primitiva;
  if(consumidor==='texto'){const t=a.integralDefinidaRacionalTexto(original,texto(inferior),texto(superior),opt);assert.equal(t.estado,'calculado',original);assert.equal(t.valor.tipo,'valor');valor=t.valor.texto;}
  if(consumidor==='panel'){const t=a.cuerpoAreaLatexExacto(`\\int_{${texto(inferior)}}^{${texto(superior)}} ${original} \\,dx`);assert.equal(t.conector,'=');assert(t.cuerpo,original);valor=a.expresionExactaTexto(leer(t.cuerpo));}
  if(consumidor==='primitiva-texto'){const t=a.primitivaIntegralDefinidaRacionalTexto(original,texto(inferior),texto(superior),opt);
    assert.equal(t.estado,'calculado',`${original}: ${t.motivo}`);assert.equal(t.valor.tipo,'primitiva');primitiva=t.valor.texto;}
  if(consumidor==='barrow'){const t=a.integralPrimitivaLatex(`\\int_{${texto(inferior)}}^{${texto(superior)}} ${original.replace(/\bx\b/g,'t')} \\,dt`);
    assert(t,original);assert(t.startsWith('\\lim_{\\substack{'));assert(!/\bx\b/.test(t));
    const invertido=r.valor.convergencia.orientacion<0;
    const extremo=(v,signo)=>texto(v)+(v.includes('oo')?'':`^{${signo}}`);
    assert(t.includes(`\\beta\\to ${extremo(superior,invertido?'+':'-')}\\\\\\alpha\\to ${extremo(inferior,invertido?'-':'+')}`),t);
    const cuerpo=t.slice(t.indexOf('\\left[')+6,t.lastIndexOf('\\right]')).replace(/\bt\b/g,'x');primitiva=a.expresionExactaTexto(leer(cuerpo));}
  casos.push({original,inferior,superior,valor,consumidor,...(primitiva?{primitiva}:{})});
}
for(let k=1;k<=8;k++){
  caso(`1/(x^2+${k*k})`,'-oo','oo');caso(`1/(x^2+${k*k})`,'0','oo');caso(`1/(x^2+${k*k})`,String(-k),String(k));
  caso(`1/(x^2+${k*k})^2`,'-oo','oo');caso(`1/(x^2+${k*k})^2`,'0','1');
  caso(`1/(x^2-${k*k})`,String(k+1),'oo');caso(`1/(x^2-${k+1})`,String(k+2),'oo');
  caso(`-(3*x^2+1)/(x^3+x+${k})^2`,'0','oo');caso(`(3*x^2+1)/(x^3+x+${k})`);
}
for(const [s,lo,hi] of [['1/(x^2+1)^3','-oo','oo'],['2*x^3/(x^4+1)-2*x/(x^2+1)','0','oo'],
 ['-(4*x^3+1)/(x^4+x+1)^2','0','oo'],['x/x/(1+x^2)','-1','1'],['0/x','-oo','oo'],
 ['9007199254740993*x','0','1'],['(3*x^2+1)/(x^3+x+1)+1/(x^2+1)','0','1']])caso(s,lo,hi);
for(const [s,lo,hi] of [['1/(x^2+1)','0','oo'],['1/(x^2+1)^2','-oo','oo'],['1/(x^2-2)','2','oo'],
 ['-(3*x^2+1)/(x^3+x+1)^2','0','oo'],['9007199254740993*x','0','1'],['x/x','0','1']]){
  caso(s,lo,hi,'texto');caso(s,lo,hi,'panel');
}
for(const [s,lo,hi] of [['1/(x^2+1)','0','oo'],['1/(x^2+1)^2','-oo','oo'],['1/(x^2-2)','2','oo'],
 ['-(3*x^2+1)/(x^3+x+1)^2','0','oo'],['x/x','0','1'],['x/x','1','0']]){
  caso(s,lo,hi,'primitiva-texto');caso(s,lo,hi,'barrow');
}
const falsos=casos.slice(0,12).flatMap(c=>[{...c,valor:`(${c.valor})+1`,falsificacion:'valor'},
  {...c,valor:`(${c.valor})+0*sqrt(-1)`,falsificacion:'dominio'}]);
falsos.push({original:'1/x',inferior:'-1',superior:'1',valor:'0',falsificacion:'valor-principal'},
  {original:'x/(x^2+1)',inferior:'-oo',superior:'oo',valor:'0',falsificacion:'valor-principal'},
  {original:'x/x/(x^2+1)',inferior:'-1',superior:'1',valor:'pi/2',primitiva:'atan(x)+0/x',falsificacion:'extension-no-definida'},
  {original:'x/x/(x^2+1)',inferior:'-1',superior:'1',valor:'pi/2',primitiva:'atan(x)+0*log(abs(x))',falsificacion:'extension-no-definida'});
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'definite-reference-input.json'),JSON.stringify([...casos,...falsos],null,2)+'\n');
const p=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarIntegralesDefinidasCAS.py'],{cwd:raiz,input:JSON.stringify([...casos,...falsos]),encoding:'utf8',timeout:180000,maxBuffer:12*1024*1024});
if(p.error||p.status!==0)throw new Error(p.error?.message??p.stderr);const r=JSON.parse(p.stdout);assert.equal(r.sympy,'1.14.0');assert.equal(r.resultados.length,casos.length+falsos.length);
r.resultados.forEach((v,i)=>assert.equal(v.correcta,i<casos.length,JSON.stringify({caso:[...casos,...falsos][i],referencia:v})));
const informe={fecha:new Date().toISOString(),referencia:'SymPy 1.14.0',casos:casos.length,casosTexto:casos.filter(c=>c.consumidor==='texto').length,casosProductivos:casos.filter(c=>c.consumidor==='panel').length,
  casosPrimitivaTexto:casos.filter(c=>c.consumidor==='primitiva-texto').length,casosBarrow:casos.filter(c=>c.consumidor==='barrow').length,
  falsificacionesRechazadas:falsos.length,alcance:'Convergencia ordinaria contrastada por raíces y grados exactos; dominio de la constante propuesta recorrido antes de cancelar; valor comparado con integración definida simbólica independiente sobre la extensión racional. Las primitivas de texto y Barrow se diferencian y evalúan con límites independientes; se exige continuidad y definida original en cada hueco del intervalo, antes de cancelar. Incluye infinitos separados, raíces cuadráticas, cancelación logarítmica, polos repetidos, Hermite de grado alto, agujeros y coeficientes mayores que double. Sin valor principal.',estado:'PASS'};
fs.writeFileSync(path.join(path.dirname(archivo),'definite-reference-details.json'),JSON.stringify({casos:[...casos,...falsos],referencia:r},null,2)+'\n');fs.writeFileSync(path.join(path.dirname(archivo),'definite-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
