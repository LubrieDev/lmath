const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),carpeta=path.join(raiz,'tmp/cas-expansion'),archivo=path.join(carpeta,'root-sum-reference-api.cjs');
const b=buildSync({stdin:{contents:'export * from "./src/CAS/api";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.filename=archivo;m.paths=module.paths;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const opt={reloj:()=>0},casos=[],leer=s=>{const r=a.leerEntradaSimbolica(s,'matematico');assert(r,s);return r.expresion;};
const serializar=v=>JSON.parse(JSON.stringify(v,(_,q)=>q&&typeof q.n==='bigint'&&typeof q.d==='bigint'?a.racionales.aTexto(q):q));
function certificado(v){
  const p=xs=>xs.map(s=>{const [n,d='1']=s.split('/');return a.racionales.rac(BigInt(n),BigInt(d));}),h=v.hermite;
  return {...v,hermite:{...h,polinomio:p(h.polinomio),racional:{numerador:p(h.racional.numerador),denominador:p(h.racional.denominador)},
    resto:{numerador:p(h.resto.numerador),denominador:p(h.resto.denominador)},exclusiones:h.exclusiones.map(p)},
    logaritmos:v.logaritmos===null?null:{residuos:p(v.logaritmos.residuos),cociente:p(v.logaritmos.cociente)}};
}
function caso(original){
  const e=leer(original),r=a.integrarRacionalRaices(e,'x',opt);assert.equal(r.estado,'calculado',`${original}: ${r.motivo}`);
  assert(a.verificarPrimitivaRacionalRaices(e,'x',r.valor,opt));const p=a.presentarPrimitivaRacionalRaices(e,'x',r.valor,opt);assert.equal(p.estado,'calculado');
  casos.push({original,admitido:true,propuesta:serializar(r.valor)});
}
for(let k=1;k<=8;k++){
  caso(`(${k}*x+1)/(x^3+x+${k})`);
  caso(`(x^2+${k})/(x^4+x+${k})^2`);
  caso(`1/(x^5+x+${k})+0/(x-${k})`);
  caso(`x^2+${k}/3+1/((x^2+1)^2*(x-${k})^3)`);
}
for(const s of ['1/(x^5+1)','1/(x^5-x+1)','1/(x^12+1)','1/(x^7+x+1)',
  '9007199254740993/(x^5+1)','1/((x^2-2)*(x^3+x+1))','1/(x^2-1)',
  '-(3*x^2+1)/(x^3+x+1)^2','7/3','0','0/x','x^0','(x-1)/(x-1)'])caso(s);
for(const original of ['sin(x)','1/(x+y)','1/(x-x)','0*(1/(x-x))','(x-x)^0']){
  const r=a.integrarRacionalRaices(leer(original),'x',opt);assert.notEqual(r.estado,'calculado');casos.push({original,admitido:false});
}
// A different valid residue representative must pass both implementations.
const original='1/(x^5+1)',r=a.integrarRacionalRaices(leer(original),'x',opt);assert.equal(r.estado,'calculado');
const v=structuredClone(r.valor),S=v.hermite.resto.denominador;
v.logaritmos.residuos=S.map((q,i)=>a.racionales.suma(q,v.logaritmos.residuos[i]??a.racionales.CERO));
v.logaritmos.cociente=[a.racionales.rac(-1n),a.racionales.CERO,a.racionales.CERO,a.racionales.CERO,a.racionales.rac(5n)];
assert(a.verificarPrimitivaRacionalRaices(leer(original),'x',v,opt));casos.push({original,admitido:true,propuesta:serializar(v)});
const falsos=[];
for(const c of casos.filter(c=>c.admitido&&c.propuesta.logaritmos).slice(0,8)){
  for(const cambiar of [p=>p.logaritmos.residuos=['999'],p=>p.logaritmos.cociente=['999'],p=>p.logaritmos=null,
    p=>p.hermite.polinomio=['0','999'],p=>p.hermite.exclusiones=[],p=>p.hermite.variable='y']){
    const f=structuredClone(c);cambiar(f.propuesta);
    assert.equal(a.verificarPrimitivaRacionalRaices(leer(f.original),'x',certificado(f.propuesta),opt),false,'el checker nativo debe rechazar también la falsificación');
    falsos.push(f);
  }
}
const todos=[...casos,...falsos];fs.mkdirSync(carpeta,{recursive:true});fs.writeFileSync(path.join(carpeta,'root-sum-reference-input.json'),JSON.stringify(todos,null,2)+'\n');
const p=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarIntegracionRaicesCAS.py'],{cwd:raiz,input:JSON.stringify(todos),encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024});
if(p.error||p.status!==0)throw new Error(p.error?.message??p.stderr);const ref=JSON.parse(p.stdout);assert.equal(ref.sympy,'1.14.0');assert.equal(ref.resultados.length,todos.length);
ref.resultados.forEach((v,i)=>assert.equal(v.correcta,i<casos.length,JSON.stringify({caso:todos[i],referencia:v})));
const informe={fecha:new Date().toISOString(),referencia:'SymPy 1.14.0',casos:casos.length,falsificacionesRechazadas:falsos.length,
  alcance:'Admisión y agujeros originales independientes antes de simplificar; identidad Hermite, resto libre de cuadrados y derivada completa mediante RootSum racional de todas las raíces complejas. Incluye otro representante válido módulo S. Sin raíces numéricas ni comparación por muestreo.',estado:'PASS'};
fs.writeFileSync(path.join(carpeta,'root-sum-reference-details.json'),JSON.stringify({casos:todos,referencia:ref},null,2)+'\n');
fs.writeFileSync(path.join(carpeta,'root-sum-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
