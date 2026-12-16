import {describe,test,igual,assert} from "../runner";
import {encerrarExpresionReal,verificarEvaluacionReal,leerEntradaSimbolica,entero,simbolo,aplicacion,suma as sumAST,
 type PeticionEvaluacionReal,type EvaluacionReal,type PrecisionEvaluacionReal,type OpcionesExactas} from "../../src/CAS/api";
import {rac,comparar,suma,negado,producto} from "../../src/math/racional";
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const opts:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
const pedir=(s:string,precision:PrecisionEvaluacionReal,bindings:readonly (readonly [string,string])[]=[]):PeticionEvaluacionReal=>
 ({dominio:"real",expresion:leer(s),...precision,sustituciones:bindings.map(([simbolo,s])=>({simbolo,valor:leer(s)}))});
function calcular(p:PeticionEvaluacionReal){const r=encerrarExpresionReal(p,opts);if(r.estado!=="calculado")throw new Error(`${r.estado}: ${r.motivo}`);assert(verificarEvaluacionReal(p,r.valor,opts),"original problem and bindings replay");return r.valor;}
function relativa(v:EvaluacionReal,bits:number):boolean {
 const w=suma(v.superior,negado(v.inferior)),m=v.inferior.n>0n?v.inferior:v.superior.n<0n?negado(v.superior):rac(0n);
 return !w.n||(m.n>0n&&comparar(w,producto(m,rac(1n,1n<<BigInt(bits))))<=0);
}
describe("Precisión relativa/mixta y sustitución real comprobada",()=>{
 test("magnitudes diminutas alcanzan precisión final sin duplicar innecesariamente el trabajo",()=>{
  const p=pedir("2^-500*pi",{bitsRelativos:1024}),r=encerrarExpresionReal(p,{reloj:()=>0,presupuesto:{bits:8192,operaciones:400000}});
  assert(r.estado==="calculado",r.estado==="calculado"?"":r.motivo);
  if(r.estado!=="calculado")throw new Error(r.motivo);
  assert(relativa(r.valor,1024)&&verificarEvaluacionReal(p,r.valor,opts),"precisión final y replay completos bajo el presupuesto original");
 });
 test("precisión relativa se cumple en el resultado final de magnitudes grandes, diminutas y con cancelación",()=>{
  for(const bitsRelativos of [1,64,256,1024])for(const s of ["pi","-sqrt(2)","2^300*pi","2^-300*pi","exp(2^-100)-1","atan(2^-100)"]){
   const v=calcular(pedir(s,{bitsRelativos}));assert(relativa(v,bitsRelativos),s);igual(v.bitsAbsolutos,undefined);igual(v.bitsRelativos,bitsRelativos);
  }
 });
 test("cero exacto admite precisión relativa sin crear precisión inexistente para un solape",()=>{
  for(const s of ["0","sin(pi)","atan(0)","1/7-1/7"]) {
   const v=calcular(pedir(s,{bitsRelativos:1024}));igual(v.inferior.n,0n);igual(v.superior.n,0n);
  }
  igual(encerrarExpresionReal(pedir("pi-pi",{bitsRelativos:64}),{reloj:()=>0,presupuesto:{bits:8192,operaciones:30000}}).estado,"presupuesto");
  const v=calcular(pedir("pi-pi",{bitsAbsolutos:64,bitsRelativos:64}));assert(v.inferior.n<0n&&v.superior.n>0n,"mixed tolerance, not equality");
 });
 test("precisión mixta usa la tolerancia máxima declarada y conserva ambos campos",()=>{
  const p=pedir("pi-pi",{bitsAbsolutos:32,bitsRelativos:64}),v=calcular(p);
  assert(!relativa(v,64),"zero-overlapping interval has no relative proof");
  assert(comparar(suma(v.superior,negado(v.inferior)),rac(1n,1n<<32n))<=0,"absolute branch");
  const puro={dominio:"real" as const,expresion:p.expresion,bitsRelativos:64};
  const {bitsAbsolutos:_,...sinAbsoluta}=v;assert(!verificarEvaluacionReal(puro,{...sinAbsoluta,bitsRelativos:64},opts),"no silent absolute fallback in relative-only requests");
  const q=pedir("2^300*pi",{bitsAbsolutos:1024,bitsRelativos:1}),w=calcular(q);assert(relativa(w,1),"relative branch");
  assert(comparar(suma(w.superior,negado(w.inferior)),rac(1n,1n<<1024n))>0,"mixed does not falsely promise both tolerances");
 });
 test("sustitución simultánea admite valores racionales, algebraicos y transcendentes",()=>{
  for(const precision of [{bitsAbsolutos:128},{bitsRelativos:128},{bitsAbsolutos:128,bitsRelativos:64}]) {
   const p=pedir("atan(x)+ln(y)+z^n",precision,[["x","sqrt(2)"],["y","pi"],["z","3/2"],["n","2"]]);calcular(p);
  }
  const p=pedir("sin(x)+y",{bitsRelativos:128},[["x","pi/2"],["y","2/3"]]),v=calcular(p);
  igual(comparar(v.inferior,rac(5n,3n)),0);igual(comparar(v.superior,rac(5n,3n)),0);
 });
 test("símbolos libres y valores dependientes no se interpretan implícitamente",()=>{
  for(const p of [pedir("x+1",{bitsAbsolutos:64}),pedir("x+y",{bitsRelativos:64},[["x","1"]]),
   pedir("x",{bitsRelativos:64},[["x","y"],["y","1"]]),pedir("x",{bitsAbsolutos:64},[["x","x"]])])
   igual(encerrarExpresionReal(p,opts).estado,"no-soportado");
  const unused=pedir("1",{bitsRelativos:64},[["unused","ln(-1)"]]);igual(calcular(unused).inferior.n,1n,"unused binding is not an operand");
 });
 test("huecos, polos y ramas inválidas en valores referenciados sobreviven a cero y a potencia cero",()=>{
  for(const [s,val] of [["0*x","ln(-1)"],["x^0","tan(pi/2)"],["1/x","0"],["asin(x)","2"],["acosh(x)","1/2"],["atanh(x)","1"]])
   igual(encerrarExpresionReal(pedir(s,{bitsRelativos:64},[["x",val]]),opts).estado,"no-soportado",s);
 });
 test("precisiones ausentes o inválidas y sustituciones ambiguas se rechazan",()=>{
  for(const bits of [0,1025,NaN,1.5])for(const key of ["bitsAbsolutos","bitsRelativos"])
   igual(encerrarExpresionReal({dominio:"real",expresion:entero(1),[key]:bits} as unknown as PeticionEvaluacionReal,opts).estado,"entrada-invalida");
  igual(encerrarExpresionReal({dominio:"real",expresion:entero(1)} as PeticionEvaluacionReal,opts).estado,"entrada-invalida");
  for(const bindings of [[["x","1"],["x","2"]],[["pi","1"]],[["x.y","1"]]] as const)
   igual(encerrarExpresionReal(pedir("1",{bitsRelativos:64},bindings),opts).estado,"entrada-invalida");
  const p=pedir("1",{bitsRelativos:64});igual(encerrarExpresionReal({...p,sustituciones:null as never},opts).estado,"entrada-invalida");
 });
 test("certificados se ligan a la fuente, los valores sustituidos y ambas precisiones",()=>{
  const p=pedir("ln(x)",{bitsRelativos:64},[["x","2"]]),v=calcular(p);
  assert(!verificarEvaluacionReal({...p,sustituciones:[{simbolo:"x",valor:entero(3)}]},v,opts),"binding changed");
  assert(!verificarEvaluacionReal({...p,expresion:leer("ln(x)+1")},v,opts),"source changed");
  for(const falso of [{...v,bitsRelativos:128},{...v,bitsAbsolutos:64},{...v,inferior:rac(0n),superior:rac(0n)}])
   assert(!verificarEvaluacionReal(p,falso,opts),"forged accuracy or enclosure");
 });
 test("expansión de valores compartidos consume el presupuesto de nodos y profundidad combinado",()=>{
  let valor=entero(1) as ReturnType<typeof leer>;for(let i=0;i<12;i++)valor=aplicacion("sin",[valor]);
  const p:PeticionEvaluacionReal={dominio:"real",expresion:sumAST(Array.from({length:12},()=>simbolo("x"))),bitsRelativos:64,sustituciones:[{simbolo:"x",valor}]};
  igual(encerrarExpresionReal(p,{...opts,presupuesto:{nodos:48,bits:8192}}).estado,"presupuesto","DAG expansion");
  let expresion=simbolo("x") as ReturnType<typeof leer>;for(let i=0;i<8;i++)expresion=aplicacion("sin",[expresion]);
  igual(encerrarExpresionReal({...p,expresion},{...opts,presupuesto:{profundidad:16,bits:8192}}).estado,"presupuesto","combined depth");
 });
 test("cancelación y contadores se comparten entre sustitución, cálculo y comprobación",()=>{
  const p=pedir("asin(x)+atan(y)",{bitsRelativos:256},[["x","1/2"],["y","sqrt(2)"]]);
  igual(encerrarExpresionReal(p,{cancelado:()=>true}).estado,"cancelado");
  for(const presupuesto of [{operaciones:0},{celdas:0},{bits:16}])igual(encerrarExpresionReal(p,{...opts,presupuesto}).estado,"presupuesto");
  let pasos=0;igual(encerrarExpresionReal(p,{...opts,cancelado:()=>++pasos>150}).estado,"cancelado");
 });
});
