import {describe,test,igual,assert} from "../runner";
import {encerrarArcotangente,verificarEncierroArcotangente,encerrarExpresionReal,verificarEvaluacionReal,
 leerEntradaSimbolica,consultarRelacionSupuestos,simplificarElementalTexto,verificarTrayectoria,
 type PeticionEvaluacionReal,type OpcionesExactas} from "../../src/CAS/api";
import {rac,comparar,suma,negado} from "../../src/math/racional";
const opts:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const pedir=(s:string,bits=64):PeticionEvaluacionReal=>({dominio:"real",expresion:leer(s),bitsAbsolutos:bits});
function calcular(s:string,bits=64){const p=pedir(s,bits),r=encerrarExpresionReal(p,opts);if(r.estado!=="calculado")throw new Error(`${s},${bits}: ${r.estado}: ${r.motivo}`);assert(verificarEvaluacionReal(p,r.valor,opts),"source replay");return r.valor;}
describe("Cotas reales de inversas e hiperbólicas",()=>{
 test("comparar atan por monotonía conserva orientación, límites y dominio",()=>{
  const ctx={uso:"presentar" as const,variable:"x",supuestos:[]};
  for(const [a,op,b] of [["atan(sqrt(2))",">","9/10"],["9/10","<","atan(sqrt(2))"],
   ["3*atan(sqrt(2))-27/10",">","0"],["-3*atan(sqrt(2))+27/10","<","0"],
   ["atan(2)",">","1"],["atan(-2)","<","-1"],["atan(2)","<","2"],["atan(-2)",">","-2"],
   ["atan(0)","=","0"]] as const)
   igual(consultarRelacionSupuestos(leer(a),op,leer(b),ctx,opts),"demostrado",`${a}${op}${b}`);
  igual(consultarRelacionSupuestos(leer("0*ln(-1)+atan(sqrt(2))"),">",leer("9/10"),ctx,opts),"desconocido","la monotonía no elimina un operando indefinido");
 });
 test("arcotangente racional cumple anchura y paridad con reducción, inverso y extremos grandes",()=>{
  for(const q of [rac(0n),rac(1n,3n),rac(1n,2n),rac(3n,4n),rac(1n),rac(2n),rac(1n<<1000n),rac(1n,1n<<1000n)])for(const bits of [1,64,256,1024]) {
   const r=encerrarArcotangente(q,bits,opts),v=encerrarArcotangente(negado(q),bits,opts);
   if(r.estado!=="calculado"||v.estado!=="calculado")throw new Error(r.estado!=="calculado"?r.motivo:v.estado);
   assert(verificarEncierroArcotangente(q,r.valor,opts),"independent Horner check");
   assert(comparar(suma(r.valor.superior,negado(r.valor.inferior)),rac(1n,1n<<BigInt(bits)))<=0,"width");
   igual(comparar(r.valor.inferior,negado(v.valor.superior)),0);igual(comparar(r.valor.superior,negado(v.valor.inferior)),0);
  }
 });
 test("atan cero exacto es inmutable y no requiere fabricar una tolerancia gigante",()=>{
  const r=encerrarArcotangente(rac(0n),1024,opts);if(r.estado!=="calculado")throw new Error(r.motivo);
  igual(r.valor.inferior.n,0n);igual(r.valor.superior.n,0n);
  assert(Object.isFrozen(r.valor.inferior)&&Object.isFrozen(r.valor.certificado),"frozen evidence");
  assert(verificarEncierroArcotangente(rac(0n),r.valor,{reloj:()=>0,presupuesto:{bits:16}}),"exact zero low budget");
 });
 test("fuente, serie, pi, reducción, anchura y precisión falsificados se rechazan",()=>{
  const q=rac(7n,3n),r=encerrarArcotangente(q,64,opts);if(r.estado!=="calculado")throw new Error(r.motivo);const v=r.valor,c=v.certificado;
  for(const falso of [{...v,bitsAbsolutos:1024},{...v,inferior:rac(0n),superior:rac(0n)},
   {...v,certificado:{...c,terminos:0}},{...v,certificado:{...c,reciproco:!c.reciproco}},
   {...v,certificado:{...c,desplazado:!c.desplazado}},{...v,certificado:{...c,pi:undefined}},
   {...v,certificado:{...c,pi:{inferior:rac(3n),superior:rac(3n),bitsAbsolutos:64}}},
   {...v,certificado:{...c,bitsTrabajo:NaN}},{...v,inferior:v.superior,superior:v.inferior}])
   assert(!verificarEncierroArcotangente(q,falso,opts),"forgery rejected");
  assert(!verificarEncierroArcotangente(rac(8n,3n),v,opts),"different source");
 });
 test("precisión, presupuestos y cancelación conservan estados tipados",()=>{
  for(const bits of [0,1025,NaN,1.5])igual(encerrarArcotangente(rac(1n),bits,opts).estado,"entrada-invalida");
  for(const presupuesto of [{bits:16},{operaciones:0},{celdas:0}])igual(encerrarArcotangente(rac(1n),64,{...opts,presupuesto}).estado,"presupuesto");
  igual(encerrarArcotangente(rac(1n),64,{cancelado:()=>true}).estado,"cancelado");
  let pasos=0;igual(encerrarArcotangente(rac(3n,4n),1024,{...opts,cancelado:()=>++pasos>100}).estado,"cancelado");
 });
 test("las seis inversas circulares componen argumentos racionales, algebraicos y transcendentes",()=>{
  for(const bits of [64,256,1024])for(const s of ["atan(1/3)","atan(2^100)","acot(-2)","asin(1/2)","acos(-1/2)","asec(-2)","acsc(-2)",
    "asin(1)","asin(-1)","acos(1)","acos(-1)","asec(1)","asec(-1)","acsc(1)","acsc(-1)",
    "atan(sqrt(2))","asin(sin(1))","acos(cos(1))","asin(1-2^-100)","acos(-1+2^-100)"])calcular(s,bits);
 });
 test("ramas principales conservan signos y acot es continua a través de cero",()=>{
  assert(calcular("acot(-2)").inferior.n>0n,"acot negative argument has positive range");
  const ctx={uso:"presentar" as const,variable:"x",supuestos:[]};
  for(const [a,op,b] of [["acot(-2)",">","pi/2"],["acot(2)","<","pi/2"],["asin(-1/2)","<","0"],["acos(-1/2)",">","pi/2"],
    ["asec(-2)",">","pi/2"],["acsc(-2)","<","0"],["acot(-2^-100)",">","acot(2^-100)"]] as const)
   igual(consultarRelacionSupuestos(leer(a),op,leer(b),ctx,opts),"demostrado",a);
 });
 test("las nueve hiperbólicas registradas se encierran con argumentos compuestos y próximos a singularidades",()=>{
  for(const bits of [64,256,1024])for(const s of ["sinh(ln(2))","cosh(sqrt(2))","tanh(-pi)","sech(pi)","csch(-1/3)","coth(-1/3)",
    "asinh(-sqrt(2))","acosh(2)","atanh(-1/2)","sinh(2^-100)","tanh(2^-100)","csch(2^-100)","coth(2^-100)",
    "asinh(2^-100)","acosh(1+2^-100)","atanh(1-2^-100)","atanh(-1+2^-100)","tanh(100)","sech(100)"])calcular(s,bits);
 });
 test("valores hiperbólicos exactos y puntos estacionarios no pierden el intervalo",()=>{
  for(const [s,n] of [["sinh(0)",0n],["cosh(0)",1n],["tanh(0)",0n],["sech(0)",1n],["asinh(0)",0n],["atanh(0)",0n],["acosh(1)",0n]] as const){
   const v=calcular(s,1024);igual(comparar(v.inferior,rac(n)),0);igual(comparar(v.superior,rac(n)),0);
  }
  igual(comparar(calcular("cosh(exp(ln(2))-2)").inferior,rac(1n)),0,"cosh minimum");
  igual(comparar(calcular("sech(exp(ln(2))-2)").superior,rac(1n)),0,"sech maximum");
 });
 test("dominios abiertos, cerrados, polos y huecos se preservan antes de plegar cero",()=>{
  for(const s of ["asin(2)","acos(-2)","asec(0)","asec(1/2)","acsc(-1/2)","acosh(0)","acosh(-2)","atanh(1)","atanh(-1)","atanh(2)",
    "coth(0)","csch(0)","0*asin(2)","acos(2)^0","0*atanh(1)","coth(0)^0","acot(0*ln(-1))",
    "asin(1+2^-100)","acos(-1-2^-100)","acosh(1-2^-100)","atanh(1+2^-100)"])
   igual(encerrarExpresionReal(pedir(s),opts).estado,"no-soportado",s);
 });
 test("árbol composicional rechaza testigos de atan ausentes, sobrantes o ligados a otra fuente",()=>{
  const p=pedir("atan(sqrt(2))"),r=encerrarExpresionReal(p,opts);if(r.estado!=="calculado")throw new Error(r.motivo);
  const v=r.valor,c=v.certificado,w=c.arcotangentes[0];assert(!!w,"atan witness");
  for(const arcotangentes of [[],[...c.arcotangentes,w],[{...w,argumento:rac(99n)},...c.arcotangentes.slice(1)]])
   assert(!verificarEvaluacionReal(p,{...v,certificado:{...c,arcotangentes}},opts),"source-bound witness replay");
 });
 test("comparación y simplificación productiva mantienen símbolos y una trayectoria comprobable",()=>{
  const ctx={uso:"presentar" as const,variable:"x",supuestos:[]};
  for(const [a,b] of [["atan(sqrt(2))","9/10"],["asinh(1)","4/5"],["tanh(1)","3/4"]])
   igual(consultarRelacionSupuestos(leer(a),">",leer(b),ctx,opts),"demostrado",a);
  igual(consultarRelacionSupuestos(leer("atan(1)"),"=",leer("pi/4"),ctx,opts),"desconocido","overlap is not equality");
  for(const s of ["abs(atan(sqrt(2))-9/10)","abs(asinh(1)-4/5)","abs(tanh(1)-3/4)"]) {
   const r=simplificarElementalTexto(s,{reloj:()=>0});assert(r.estado==="verificada",r.estado==="verificada"?r.texto:r.motivo);
   if(r.estado==="verificada"){assert(!r.texto.includes("abs"),r.texto);assert(verificarTrayectoria(leer(s),r.trayectoria,ctx),"productive trace");}
  }
 });
});
