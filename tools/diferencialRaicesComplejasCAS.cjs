const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const {buildSync}=require('esbuild'),{spawnSync}=require('node:child_process');
const {huellasFuentesCAS}=require('./huellasFuentesCAS.cjs');
const raiz=path.resolve(__dirname,'..'),herramientas=['tools/diferencialRaicesComplejasCAS.cjs','tools/verificarRaicesComplejas.py'];
const fuentes=huellasFuentesCAS(herramientas),archivo=path.join(raiz,'tmp/cas-expansion/complex-roots-reference.cjs');
const b=buildSync({stdin:{contents:"export * from './src/CAS/api';",resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module(archivo,module);m.paths=module.paths;m.filename=archivo;m._compile(b.outputFiles[0].text,archivo);const api=m.exports;
const leer=s=>api.leerEntradaSimbolica(s,'matematico').expresion;
const opciones={presupuesto:{bits:8192,operaciones:2000000,celdas:2000000,milisegundos:10000}},casos=[];
function guardar(fuente,precision,acondicionada=false){
 const peticion={dominio:'complejo',rama:'principal',norma:'maximo',expresion:leer(fuente),variable:'x',...precision};
 const r=api.resolverRaicesComplejas(peticion,opciones);assert.equal(r.estado,'calculado',`${fuente}: ${r.motivo}`);
 assert(api.verificarRaicesComplejas(peticion,r.valor,opciones));
 const p=api.presentarRaicesComplejas(peticion,r.valor,opciones);assert.equal(p.estado,'calculado',p.motivo);
 for(let k=0;k<r.valor.raices.length;k++)for(const coord of ['real','imaginaria']){
  const a=p.valor.raices[k].cotas[coord],b=r.valor.raices[k][coord];
  assert(a.inferior.n*b.inferior.d<=b.inferior.n*a.inferior.d&&a.superior.n*b.superior.d>=b.superior.n*a.superior.d);
 }
 casos.push({fuente,peticion,valor:r.valor,presentacion:p.valor,...acondicionada?{referenceBits:[4352,4608],comparisonBits:2000}:{}});
}
for(const bitsAbsolutos of [1,32,64,128,256,512,1024])for(const f of ['x^2+1','x^3-x+1','(x^2+1)^2*(x-1/3)^3','x^3*(x^2+1)^2','x','7'])guardar(f,{bitsAbsolutos});
for(const bitsRelativos of [32,128,512])for(const f of ['x^2+1','x^3-x+1','x^4','x-2^-300'])guardar(f,{bitsRelativos});
for(const f of ['x^4+1','x^5-x-1','x^6+1','x^8-1','x^16+1','(x^2+1/7)*(x^2+2/11)','(x-1)^2*(x-1-2^-80)^3'])guardar(f,{bitsAbsolutos:32});
for(let j=1;j<=12;j++)guardar(`(x^2+${j}*x+${j*j+1})^2*(x-${j}/7)^3`,{bitsAbsolutos:64});
let seed=20261012;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%15-7;};
for(let j=0;j<24;j++){
 const grado=2+j%4,coef=Array.from({length:grado},rnd);
 const f=`x^${grado}`+coef.map((a,k)=>k?`+(${a})*x^${k}`:`+(${a})`).join('');
 guardar(f,{bitsAbsolutos:64});
}
const condicionadas=['x^2+3*2^-1200','x^2-3*2^-1200','(x-1)^2+3*2^-400','(x-1)^2-3*2^-400',
 '(x+3)^2+5*2^-1200','(x+3)^2-5*2^-1200','x^2-2^400*x+1','x^2+2^400*x+1'];
for(const f of condicionadas){
 for(const bitsAbsolutos of [1,64,256,1024])guardar(f,{bitsAbsolutos},true);
 for(const bitsRelativos of [64,1024])guardar(f,{bitsRelativos},true);
 guardar(f,{bitsAbsolutos:32,bitsRelativos:1024},true);
}
for(const f of ['-7/11*((x-1)^2+3*2^-400)^3','2^-1200*(x^2+2)^2','2^1200*(x^2-2)^2'])guardar(f,{bitsAbsolutos:128},true);
let certificadosAlterados=0;const base=casos.find(c=>c.fuente==='x^3-x+1'&&c.peticion.bitsAbsolutos===32),q=n=>({n:BigInt(n),d:1n});
for(const mutate of [c=>c.valor.raices=[],c=>c.valor.raices.pop(),c=>c.valor.raices.push(c.valor.raices[0]),
 c=>c.valor.raices[0].multiplicidad++,c=>c.valor.factorizacion.contenido=q(2),c=>c.valor.raices[0].radio=q(0),
 c=>c.valor.raices[0].bitsTrabajo=0,c=>c.peticion.bitsAbsolutos=1024,c=>c.peticion.expresion=leer('x^3-x-1'),
 c=>c.valor.raices[0]=structuredClone(c.valor.raices[1]),
 c=>{const a=c.valor.raices[0],r=a.radio;a.centro={real:q(5),imaginaria:q(5)};
  for(const coord of ['real','imaginaria'])a[coord]={inferior:{n:5n*r.d-r.n,d:r.d},superior:{n:5n*r.d+r.n,d:r.d}};},
]){const c=structuredClone(base);mutate(c);assert.equal(api.verificarRaicesComplejas(c.peticion,c.valor,opciones),false);certificadosAlterados++;}
const diminuta=casos.find(c=>c.fuente==='x^2+3*2^-1200'&&c.peticion.bitsAbsolutos===64);
for(const mutate of [c=>c.valor.raices.pop(),c=>c.valor.raices[0].radio=q(0),
 c=>c.peticion.expresion=leer('x^2+3*2^-1199'),c=>{delete c.peticion.bitsAbsolutos;c.peticion.bitsRelativos=1024;},
 c=>{const z=c.valor.raices[0];z.centro={real:q(0),imaginaria:q(0)};z.real={inferior:{n:-z.radio.n,d:z.radio.d},superior:z.radio};z.imaginaria=z.real;},
 c=>{c.valor.raices[1]=structuredClone(c.valor.raices[0]);},
]){const c=structuredClone(diminuta);mutate(c);assert.equal(api.verificarRaicesComplejas(c.peticion,c.valor,opciones),false);certificadosAlterados++;}
const json=v=>JSON.stringify(v,(_k,v)=>typeof v==='bigint'?v.toString():v);
const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarRaicesComplejas.py'],{cwd:raiz,input:json({casos}),encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024});
if(py.error||py.status!==0)throw new Error(py.error?.message??py.stderr);
const referencia=JSON.parse(py.stdout);assert.equal(referencia.sympy,'1.14.0');assert.equal(referencia.mpmath,'1.3.0');assert.equal(referencia.results.length,casos.length);
assert.deepEqual(huellasFuentesCAS(herramientas),fuentes,'Sources changed during reference execution');
const informe={fecha:new Date().toISOString(),estado:'PASS',casos:casos.length,certificadosAlterados,fuentes,referencia,
 casosCondicionados:casos.filter(c=>c.referenceBits).length,
 alcance:'Exact independent Fraction Rouché replay and SymPy source/factor/multiplicity reconstruction; two 1408/1536-bit mpmath root calculations for the original corpus and 4352/4608 bits for ill-conditioned quadratics, with separately declared 1200/2000-bit stability comparisons, final absolute/relative/mixed width and directed presentation. Numerical reference agreement does not prove the theorem or universal solver success.'};
fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(path.join(raiz,'tmp/cas-expansion/complex-roots-reference.json'),json(informe)+'\n');console.log(json({...informe,fuentes:undefined,referencia:undefined}));
