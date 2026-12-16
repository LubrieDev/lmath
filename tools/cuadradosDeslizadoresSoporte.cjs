const path = require('node:path'), Module = require('node:module'), {buildSync} = require('esbuild');
const raiz = path.resolve(__dirname, '..');
function api() {
  const b = buildSync({stdin:{contents:`export {leerEntradaSimbolica,normalizar,iguales,simplificarElementalTexto,verificarTrayectoria,integrarCuadradoAfinTexto,verificarPrimitivaCuadradoAfin,derivarCuadradoAfin,derivarCuadradoAfinTexto,verificarDerivadaCuadradoAfin,expresionExactaTexto} from "./src/CAS/api";
    export {simplificarEcuaciones,simplificarBloqueLatex} from "./src/algebra/simplificar";
    export {derivarExpr,derivarEcuacion} from "./src/solver/derivar";
    export {extraerIntegral} from "./src/CAS/api";
    export {calcularCASHost} from "./src/host/cas/calcular";`,resolveDir:raiz,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false});
  const m=new Module(path.join(raiz,'tmp/cas-sliders/api.cjs'),module);m.paths=module.paths;m._compile(b.outputFiles[0].text,m.id);return m.exports;
}
function muestras(n=64) {
  const casos=[['3','0','1'],['-2','3','1'],['0','-3','1'],['0','0','1'],['2','-1','-2'],['3','1','0'],['0.25','-0.5','1.2']];
  let estado=20261014;
  const aleatorio=()=>{estado=(Math.imul(estado,1664525)+1013904223)>>>0;return estado;};
  while(casos.length<n)casos.push(Array.from({length:3},()=>((aleatorio()%1801-900)/100).toFixed(2)));
  return casos;
}
function fuente(a,b,c='1',potencia=1) { const u=potencia===1?'x':`x^${potencia}`;return `(${c})*sqrt((${a})^2*(${u})^2+2*(${a})*(${b})*(${u})+(${b})^2)`; }
const json=v=>JSON.stringify(v,(_k,v)=>typeof v==='bigint'?String(v):v);
module.exports={api,muestras,fuente,json,raiz};
