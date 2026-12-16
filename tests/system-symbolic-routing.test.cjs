const {test,before}=require('node:test'),assert=require('node:assert/strict'),{build}=require('esbuild'),{runInNewContext}=require('node:vm');
let code;
before(async()=>{
 const r=await build({stdin:{contents:'export {resolverBloque} from "./src/CAS/api-legado";',resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'no-numerical-scan',setup(b){
 b.onLoad({filter:/[\\/]3d[\\/]/i},()=>{throw Error('Reserved scope refused');});
 b.onLoad({filter:/math[\\/]numerico\.ts$/},()=>({loader:'js',contents:'export const DOMINIO_X={min:-100,max:100};export const resolverNumerico=()=>{throw Error("NUMERICAL_SCAN");};'}));
 }}]});code=r.outputFiles[0].text;
});
function solver(){const module={exports:{}};runInNewContext(code,{module,exports:module.exports,performance:{now:()=>0},console,require});return module.exports.resolverBloque;}
for(const equations of [
 ['x^3=2','y=x','y^3=2'],['x^5-x-1=0','y=x'],['y=e^x-1','y=ln(x)+1','y=x'],['y=exp(x)','y=x'],
 ['y=log(x,10)','y=3'],['y=abs(x)','y=200'],['y=abs(x)','y=1e-10'],['y=exp(x)','y=-1'],['y=sec(x)','y=0'],
 ['y=sqrt((x^2-1)/(x-1))','y=0'],['|y|=x','y=x-2'],['y=sin(x)','y=x','x=0'],['y=log(x,10)','y=3','x=1000']
])test('symbolic paths never scan: '+equations.join('; '),()=>{
 const r=solver()(equations);assert.equal(r.tipo,'puntos');assert.equal(r.aproximado,false);assert.equal(r.parcial,false);assert.equal(r.exploradas.length,0);
});
test('unresolved equation still reaches the numerical fallback',()=>assert.throws(()=>solver()(['y=sin(x)','y=x/2']),/NUMERICAL_SCAN/));
