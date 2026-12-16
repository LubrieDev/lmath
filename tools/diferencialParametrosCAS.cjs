const {buildSync}=require('esbuild'),Module=require('node:module'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const raiz=path.resolve(__dirname,'..');
const fuentes=['src/math/raizReal.ts','src/algebra/compilador.ts','src/algebra/evaluador.ts','src/CAS/transformar/exactos/proveedores.ts','src/CAS/consumidores/racionalPresentacion.ts','src/CAS/consumidores/elementalTexto.ts','src/CAS/registro/catalogo.ts','src/CAS/consumidores/racionalTexto.ts','src/solver/integral.ts','src/engine/parsing/parametros.ts','tools/verificarParametrosExactos.py','tools/diferencialParametrosCAS.cjs'];
const huellas=()=>Object.fromEntries(fuentes.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz,f))).digest('hex')]));
const inicial=huellas();
const b=buildSync({stdin:{contents:'export {leerEntradaSimbolica} from "./src/CAS/api";export {normalizarEntrada} from "./src/algebra/parser";export {compilarFuncion,compilarExpresion} from "./src/algebra/evaluador";export {integralOperadorLatex,integralPrimitivaLatex,extraerIntegral} from "./src/solver/integral";export {separarParametros,sustituirParametros} from "./src/engine/parsing/parametros";export {insertarProductoImplicito} from "./src/engine/parsing/productoImplicito";export {cuerpoAreaLatexExacto} from "./src/host/analysis/areaIntegral";',resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
const m=new Module('parameter-reference',module);m.paths=module.paths;m.filename=path.join(raiz,'tmp/parameter-reference.cjs');m._compile(b.outputFiles[0].text,m.filename);const api=m.exports;
const json=v=>JSON.stringify(v,(_k,v)=>typeof v==='bigint'?String(v):v);
const ast=t=>{const r=api.leerEntradaSimbolica(t,'matematico');assert(r,'Displayed expression is readable: '+t);return r.expresion;};
const plantilla=String.raw`\int_{a}^{b}\frac{c(1-d)}{(b^{1-d}-a^{1-d})x^{d}}`;
const fuente=p=>{const entrada=api.separarParametros(plantilla+'\n'+['a','b','c','d'].map((k,i)=>k+'='+p[i]).join('\n'));return api.sustituirParametros(entrada.source,entrada.parametros);};
const muestras=[['3.39','3.84','3','4'],['3.40','3.84','3','4'],['3.39','3.85','3','4'],['3.39','3.84','3.01','4'],['3.39','3.84','3','5'],['0.125','2.75','-1.2','-3'],['1.23','4.56','2.5','-1'],['1.11','2.22','0.3','0'],['1.5','2.25','-3','2'],['3.84','3.39','3','4'],['1.25','3.5','7.5','3'],['2.5','3.75','1.125','7'],['3.39','3.84','3','4']];
const ejecutar=p=>{const f=fuente(p),operador=api.integralOperadorLatex(f),primitiva=api.integralPrimitivaLatex(f),area=api.cuerpoAreaLatexExacto(f);assert(primitiva,'Primitive: '+f);assert.equal(area.conector,'=');const match=primitiva.match(/^\\left\[(.*)\\right\]_/);assert(match,'Barrow: '+primitiva);const it=api.extraerIntegral(operador);assert(it);return {parametros:p,operador:ast(it.integrando),primitiva:ast(match[1]),area:ast(area.cuerpo)};};
const tiempos=[];for(let i=0;i<10;i++){const inicio=performance.now();ejecutar(muestras[0]);tiempos.push(performance.now()-inicio);}
const integrales=muestras.map(ejecutar),raices=[];
for(const a of [2,-2.5,-3,-2,-1.5,-1,-.5,0,.5,1,1.5,2,2.5,3,-2.5,2]){
 const entrada=api.separarParametros(String.raw`\sqrt[a]{x^{a}}`+'\na='+a),f=api.insertarProductoImplicito(api.normalizarEntrada(api.sustituirParametros(entrada.source,entrada.parametros))),native=api.compilarFuncion(f,'x'),fallback=api.compilarExpresion(f);
 for(const x of [-4,-1,-.125,0,.125,1,4]){const limpiar=v=>Number.isFinite(v)?v:null;raices.push({a,x,nativa:limpiar(native(x)),respaldo:limpiar(fallback({x}))});}
}
const py=spawnSync(process.env.LMATH_PYTHON??'python',['tools/verificarParametrosExactos.py'],{cwd:raiz,input:json({integrales,raices}),encoding:'utf8',timeout:60000,maxBuffer:1024*1024});
if(py.error||py.status!==0)throw new Error(py.error?.message??py.stderr);const referencia=JSON.parse(py.stdout);assert.equal(referencia.estado,'PASS');assert.equal(referencia.sympy,'1.14.0');
const medidos=tiempos.slice(3).sort((a,b)=>a-b);assert.deepEqual(huellas(),inicial,'Source changed during reference/measurement');
const informe={fecha:new Date().toISOString(),...referencia,rendimiento:{node:process.version,plataforma:process.platform+'/'+process.arch,alcance:'Original parameter parsing/substitution, productive operator/primitive/area, and rereading all displayed forms; warm module and cold first productive call, two warmups, seven measured pairs. Default provider budgets. Excludes native paint, transport, mobile and allocations.',frioMs:tiempos[0],muestras:7,p50Ms:medidos[3],p95Ms:medidos[6]},fuentes:inicial};
fs.mkdirSync(path.join(raiz,'tmp/cas-expansion'),{recursive:true});const output=JSON.stringify(informe,null,2)+'\n';fs.writeFileSync(path.join(raiz,'tmp/cas-expansion/parameter-exact-reference.json'),output);console.log(output);
