const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/inverse-api.cjs');
const b=buildSync({absWorkingDir:raiz,entryPoints:['src/CAS/api.ts'],bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const leer=t=>{const r=a.leerEntradaSimbolica(t,'matematico');assert(r,t);return r.expresion;};
const base={uso:'presentar',variable:'x',supuestos:[]};
const cmp=(u,op,t)=>({tipo:'comparacion',izquierda:leer(u),operador:op,derecha:leer(t)});
const intervalo=(u,lo,hi,ca=true,cb=true)=>({tipo:'y',condiciones:[...(lo?[cmp(u,ca?'>=':'>',lo)]:[]),...(hi?[cmp(u,cb?'<=':'<',hi)]:[])]});
const exterior=u=>({tipo:'o',condiciones:[cmp(u,'<=','-1'),cmp(u,'>=','1')]});
const todos=['-3','-2','-1','-1/2','0','1/2','1','2','3'];
// This branch inventory is deliberately stated independently of core metadata.
const pares=[
 ['sin','asin',u=>intervalo(u,'-1','1'),['-1','-1/2','0','1/2','1']],
 ['asin','sin',u=>intervalo(u,'-pi/2','pi/2'),['-pi/2','-pi/3','-pi/6','0','pi/6','pi/3','pi/2']],
 ['cos','acos',u=>intervalo(u,'-1','1'),['-1','-1/2','0','1/2','1']],
 ['acos','cos',u=>intervalo(u,'0','pi'),['0','pi/6','pi/3','pi/2','2*pi/3','5*pi/6','pi']],
 ['tan','atan',null,todos],['atan','tan',u=>intervalo(u,'-pi/2','pi/2',false,false),['-pi/3','-pi/6','0','pi/6','pi/3']],
 ['cot','acot',null,todos],['acot','cot',u=>intervalo(u,'0','pi',false,false),['pi/6','pi/3','pi/2','2*pi/3','5*pi/6']],
 ['sec','asec',exterior,['-3','-2','-1','1','2','3']],
 ['asec','sec',u=>({tipo:'o',condiciones:[intervalo(u,'0','pi/2',true,false),intervalo(u,'pi/2','pi',false,true)]}),['0','pi/6','pi/3','2*pi/3','5*pi/6','pi']],
 ['csc','acsc',exterior,['-3','-2','-1','1','2','3']],
 ['acsc','csc',u=>({tipo:'o',condiciones:[intervalo(u,'-pi/2','0',true,false),intervalo(u,'0','pi/2',false,true)]}),['-pi/2','-pi/3','-pi/6','pi/6','pi/3','pi/2']],
 ['sinh','asinh',null,todos],['asinh','sinh',null,todos],['cosh','acosh',u=>intervalo(u,'1'),['1','3/2','2','3','4']],
 ['acosh','cosh',null,todos],['tanh','atanh',u=>intervalo(u,'-1','1',false,false),['-3/4','-1/2','0','1/2','3/4']],['atanh','tanh',null,todos],
];
const casos=[];
function agregar(original,contexto,muestras,esperado) {
 const e=leer(original),r=a.buscarTransformacion(e,contexto,{reloj:()=>0});assert.equal(r.parada,'agotado',original);assert(a.verificarTrayectoria(e,r,contexto));
 const n=a.normalizarEstructural(leer(esperado),contexto,{reloj:()=>0});assert.equal(n.estado,'normalizado');assert(a.iguales(r.expresion,n.expresion),original);
 casos.push({original,resultado:a.expresionExactaTexto(r.expresion),muestras});
}
for(let k=0;k<6;k++)for(const [f,g,condiciones,muestras] of pares) {
 const u=k?`x-${k}`:'x',contexto=condiciones?{...base,condiciones:condiciones(u)}:base;
 agregar(`${f}(${g}(${u}))`,contexto,muestras.map(t=>`(${t})+${k}`),f==='acosh'?`abs(${u})`:u);
}
for(const [f,g] of [['tan','atan'],['cot','acot'],['sinh','asinh'],['asinh','sinh'],['atanh','tanh'],['acosh','cosh']])
 agregar(`${f}(${g}(1/x))`,base,todos,f==='acosh'?'abs(1/x)':'1/x');
const falsos=[
 ['sin(asin(x))','x',['2']],['asin(sin(x))','x',['pi']],['acos(cos(x))','x',['-pi/2']],
 ['atan(tan(x))','x',['pi','pi/2']],['acot(cot(x))','x',['-pi/2','0']],
 ['sec(asec(x))','x',['0']],['asec(sec(x))','x',['-pi/3','pi/2']],
 ['csc(acsc(x))','x',['0']],['acsc(csc(x))','x',['pi','0']],
 ['cosh(acosh(x))','x',['0']],['acosh(cosh(x))','x',['-2']],['tanh(atanh(x))','x',['-1','1']],
 ['atanh(tanh(1/x))','1',['0']],['cot(acot(x))','0',['-2','1']],
];
const pi=[1,2,8,16,32,64,128,256,512,1024].map(bits=>{
 const opciones={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
 const r=a.encerrarPi(bits,opciones);assert.equal(r.estado,'calculado');assert(a.verificarEncierroPi(r.valor,opciones));
 return {bits,inferior:a.racionales.aTexto(r.valor.inferior),superior:a.racionales.aTexto(r.valor.superior)};
});
const entrada=[...casos,...falsos.map(([original,resultado,muestras])=>({original,resultado,muestras}))];
const p=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarInversasCAS.py'],{cwd:raiz,input:JSON.stringify({pi,casos:entrada}),encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024});
if(p.error||p.status!==0)throw new Error(p.error?.message??p.stderr);const r=JSON.parse(p.stdout);assert.equal(r.sympy,'1.14.0');assert.equal(r.resultados.length,entrada.length);assert(r.pi.every(Boolean));
let puntosExactos=0,puntos120Digitos=0;
r.resultados.forEach((v,i)=>{if(i<casos.length){assert.deepEqual(v.contraejemplos,[],JSON.stringify(entrada[i]));puntosExactos+=v.puntosExactos;puntos120Digitos+=v.puntos120Digitos;}else assert(v.contraejemplos.length>0,JSON.stringify(entrada[i]));});
const informe={fecha:new Date().toISOString(),referencia:'SymPy 1.14.0',casos:casos.length,puntosExactos,puntos120Digitos,encierrosPi:pi.length,falsificacionesRechazadas:falsos.length,
 alcance:'18 composiciones bajo ramas reales declaradas, traslaciones afines y argumentos parciales; comparaciones puntuales exactas o a 120 dígitos, no prueba universal por muestreo. Pi contrastado a 400 dígitos y con verificador racional independiente. acot usa la rama continua (0,pi).',estado:'PASS'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'inverse-reference.json'),JSON.stringify(informe,null,2)+'\n');console.log(JSON.stringify(informe,null,2));
