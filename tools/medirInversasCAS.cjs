const {buildSync}=require('esbuild'),Module=require('node:module'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..'),archivo=path.join(raiz,'tmp/cas-expansion/inverse-performance-api.cjs');
const b=buildSync({absWorkingDir:raiz,entryPoints:['src/CAS/api.ts'],bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const a=m.exports;
const leer=s=>{const r=a.leerEntradaSimbolica(s,'matematico');assert(r,s);return r.expresion;};
const base={uso:'presentar',variable:'x',supuestos:[]};
const cmp=(op,t)=>({tipo:'comparacion',izquierda:leer('x'),operador:op,derecha:leer(t)});
const intervalo=(lo,hi,cerrado=true)=>({tipo:'y',condiciones:[cmp(cerrado?'>=':'>',lo),cmp(cerrado?'<=':'<',hi)]});
const exterior={tipo:'o',condiciones:[cmp('<=','-1'),cmp('>=','1')]};
const casos=[
 ['asin-rama-cerrada','asin(sin(x))','x',intervalo('-pi/2','pi/2')],
 ['atan-rama-abierta','atan(tan(x))','x',intervalo('-pi/2','pi/2',false)],
 ['acot-rama-continua','acot(cot(x))','x',intervalo('0','pi',false)],
 ['asec-rama-con-hueco','asec(sec(x))','x',{tipo:'o',condiciones:[{tipo:'y',condiciones:[cmp('>=','0'),cmp('<','pi/2')]},{tipo:'y',condiciones:[cmp('>','pi/2'),cmp('<=','pi')]}]}],
 ['sec-dominio-disjunto','sec(asec(x))','x',exterior],
 ['acosh-argumento-parcial','acosh(cosh(1/x))','abs(1/x)'],
 ['asin-sin-contexto-conservada','asin(sin(x))','asin(sin(x))'],
];
const pruebas=casos.map(([nombre,texto,esperado,condiciones])=>{
 const contexto=condiciones?{...base,condiciones}:base,expresion=leer(texto),n=a.normalizarEstructural(leer(esperado),contexto,{reloj:()=>0});assert.equal(n.estado,'normalizado');
 const motor=new a.MotorTrabajosSimbolicos({entradas:0,bytes:0});
 return {nombre,alcance:'Executor sin caché: generación, prueba de trayectoria y structuredClone',ejecutar:()=>{
  const t=performance.now(),r=motor.ejecutar({tipo:'buscar',expresion,contexto},2000),ms=performance.now()-t;
  assert.equal(r.estado,'terminado',nombre);assert.equal(r.valor.parada,'agotado',nombre);assert(a.iguales(r.valor.expresion,n.expresion),nombre);
  return {ms,bytesDatos:r.bytesDatos};
 }};
});
for(const bits of [64,128,256])pruebas.push({nombre:`pi-${bits}-bits`,alcance:'API: encierro dirigido, prueba racional independiente y structuredClone',ejecutar:()=>{
 const t=performance.now(),r=a.encerrarPi(bits);assert.equal(r.estado,'calculado');assert(a.verificarEncierroPi(r.valor));
 const copia=structuredClone(r.valor),ms=performance.now()-t;assert.deepEqual(copia,r.valor);return {ms,bytesDatos:null};
}});
const resultados=pruebas.map(({nombre,alcance,ejecutar})=>{
 const frio=ejecutar();for(let i=0;i<2;i++)ejecutar();const tiempos=Array.from({length:7},ejecutar).map(r=>r.ms).sort((x,y)=>x-y);
 return {nombre,alcance,frioMs:frio.ms,p50Ms:tiempos[3],p95Ms:tiempos[6],bytesDatos:frio.bytesDatos};
});
const informe={fecha:new Date().toISOString(),node:process.version,plataforma:process.platform,cpu:os.cpus()[0]?.model,cache:false,repeticiones:7,calentamientos:2,
 alcance:'Siete composiciones y tres precisiones de pi. Las comprobaciones de resultado del executor quedan fuera del tiempo; para pi se incluye el verificador. No mide asignaciones ni el host Obsidian.',resultados};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(path.dirname(archivo),'inverse-performance.json'),JSON.stringify(informe,null,2)+'\n');console.table(resultados);
