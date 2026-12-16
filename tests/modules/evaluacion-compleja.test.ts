import {describe,test,assert,igual} from "../runner";
import {encerrarExpresionCompleja,verificarEvaluacionCompleja,presentarEvaluacionCompleja,encerrarExpresionReal,leerEntradaSimbolica,type PeticionEvaluacionCompleja,type OpcionesExactas} from "../../src/CAS/api";
import {rac,comparar,suma,negado,producto,aNumero} from "../../src/math/racional";
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const opciones:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
const pedir=(s:string,bitsAbsolutos=64):PeticionEvaluacionCompleja=>({dominio:"complejo",rama:"principal",norma:"maximo",expresion:leer(s),bitsAbsolutos});
const calcular=(p:PeticionEvaluacionCompleja)=>{const r=encerrarExpresionCompleja(p,opciones);assert(r.estado==="calculado",r.estado==="calculado"?"":r.motivo);if(r.estado!=="calculado")throw new Error(r.motivo);assert(verificarEvaluacionCompleja(p,r.valor,opciones),"replay independiente");return r.valor;};
describe("Evaluación compleja explícita y certificada",()=>{
 test("refinamiento por anchura final conserva el rectángulo y cabe en un presupuesto menor",()=>{
  const p:PeticionEvaluacionCompleja={dominio:"complejo",rama:"principal",norma:"maximo",expresion:leer("i*2^-300*pi"),bitsRelativos:1024};
  const r=encerrarExpresionCompleja(p,{reloj:()=>0,presupuesto:{bits:8192,operaciones:400000}});
  assert(r.estado==="calculado",r.estado==="calculado"?"":r.motivo);if(r.estado!=="calculado")throw new Error(r.motivo);
  assert(verificarEvaluacionCompleja(p,r.valor,opciones),"la programación de precisión no sustituye la prueba");
  igual(r.valor.real.inferior.n,0n);igual(r.valor.real.superior.n,0n);
  assert(r.valor.imaginaria.inferior.n>0n,"magnitud relativa demostrada");
  const ancho=suma(r.valor.imaginaria.superior,negado(r.valor.imaginaria.inferior));
  assert(comparar(ancho,producto(r.valor.imaginaria.inferior,rac(1n,1n<<1024n)))<=0,"anchura relativa final");
 });
 test("racionales complejos, Euler y cuartos de vuelta son exactos",()=>{
  for(const [s,a,b] of [["i^2",-1,0],["(1+i)/(1-i)",0,1],["sqrt(-1)",0,1],["sqrt(3+4*i)",2,1],["abs(3+4*i)",5,0],["exp(i*pi)+1",0,0],["exp(-i*pi/2)",0,-1],["sin(pi)",0,0],["cos(pi/2)",0,0],["sinh(i*pi/2)",0,1],["(pi-pi)+i",0,1],["0^2",0,0]] as const){
   const v=calcular(pedir(s,256));igual(v.real.inferior.n,BigInt(a),s);igual(v.real.inferior.d,1n);igual(v.real.superior.n,BigInt(a));igual(v.imaginaria.inferior.n,BigInt(b));igual(v.imaginaria.inferior.d,1n);igual(v.imaginaria.superior.n,BigInt(b));
  }
 });
 test("logaritmo, raíz y potencia distinguen ambos lados del corte",()=>{
  for(const signo of [-1,1])for(const f of ["ln","sqrt","cbrt"]){
   const v=calcular(pedir(`${f}(-1+${signo}*i*2^-300)`,256));assert(signo>0?v.imaginaria.inferior.n>0n:v.imaginaria.superior.n<0n,"lado del corte");
  }
  const z=calcular(pedir("ln(-1)"));assert(z.imaginaria.inferior.n>0n,"eje negativo asignado a +pi");
  const p=calcular(pedir("(-1)^(1/3)"));assert(p.real.inferior.n>0n&&p.imaginaria.inferior.n>0n,"raíz cúbica principal compleja");
 });
 test("inversas conservan los valores prescritos sobre los cortes",()=>{
  for(const [s,a,b] of [["asin(2)",Math.PI/2,-1.3169578969248167],["asin(-2)",-Math.PI/2,1.3169578969248167],["atan(2*i)",Math.PI/2,.5493061443340548],["asinh(-2*i)",-1.3169578969248167,-Math.PI/2],["acosh(-2)",1.3169578969248167,Math.PI],["atanh(2)",.5493061443340548,-Math.PI/2]] as const){
   const v=calcular(pedir(s));assert(Math.abs(aNumero(v.real.inferior)-a)<1e-14,s);assert(Math.abs(aNumero(v.imaginaria.inferior)-b)<1e-14,s);
  }
 });
 test("funciones elementales compuestas y precisión final cubren ambas coordenadas",()=>{
  for(const f of ["exp","sin","cos","tan","cot","sec","csc","asin","acos","atan","acot","asec","acsc","sinh","cosh","tanh","sech","csch","coth","asinh","acosh","atanh"]){
   const v=calcular(pedir(`${f}(1+2*i)`));for(const a of [v.real,v.imaginaria])assert(comparar(suma(a.superior,negado(a.inferior)),rac(1n,1n<<64n))<=0,f);
  }
  calcular(pedir("log(exp(1+i),2+i)"));calcular(pedir("nthRoot(-2+i,5)"));calcular(pedir("(1+i)^(2-i)"));
 });
 test("precisión relativa y sustitución simultánea usan la norma máximo declarada",()=>{
  for(const s of ["0","i*2^-300*pi","2^300*(1+i*pi)","exp(i*pi)+1"]){
   const p:PeticionEvaluacionCompleja={dominio:"complejo",rama:"principal",norma:"maximo",expresion:leer(s),bitsRelativos:128};calcular(p);
  }
  const p={...pedir("sqrt(z)+w"),sustituciones:[{simbolo:"z",valor:leer("-1")},{simbolo:"w",valor:leer("1+2*i")}]};
  const v=calcular(p);igual(v.real.inferior.n,1n);igual(v.imaginaria.inferior.n,3n);
  assert(!verificarEvaluacionCompleja({...p,sustituciones:[{simbolo:"z",valor:leer("-1")},{simbolo:"w",valor:leer("1-2*i")}]},v,opciones),"vinculado al valor sustituido");
 });
 test("polos, origen y operandos inválidos sobreviven al plegado",()=>{
  for(const s of ["ln(0)","0*ln(0)","ln(0)^0","0^0","0^-1","0^(1/3)","1/(i-i)","log(2,1)","atan(i)","atan(-i)","atanh(1)","atanh(-1)","asec(0)","acsc(0)","tan(pi/2)","sec(3*pi/2)","cot(pi)","csc(0)","tanh(i*pi/2)","csch(0)","atan2(0,0)","atan2(i,1)"])
   igual(encerrarExpresionCompleja(pedir(s),opciones).estado,"no-soportado",s);
  for(const s of ["sqrt(0)","cbrt(0)","nthRoot(0,5)"])calcular(pedir(s));
 });
 test("petición compleja no altera el dominio ni los símbolos de las curvas reales",()=>{
  igual(encerrarExpresionReal({dominio:"real",expresion:leer("i^2"),bitsAbsolutos:64},opciones).estado,"no-soportado");
  igual(encerrarExpresionReal({dominio:"real",expresion:leer("sqrt(-1)"),bitsAbsolutos:64},opciones).estado,"no-soportado");
  for(const extra of [{dominio:"real"},{rama:"otra"},{norma:"euclidea"},{bitsAbsolutos:0},{sustituciones:[{simbolo:"i",valor:leer("2")}]},{sustituciones:[{simbolo:"x",valor:leer("1")},{simbolo:"x",valor:leer("2")}]}])
   igual(encerrarExpresionCompleja({...pedir("i"),...extra} as PeticionEvaluacionCompleja,opciones).estado,"entrada-invalida");
  igual(encerrarExpresionCompleja({...pedir("x"),sustituciones:[{simbolo:"x",valor:leer("y")},{simbolo:"y",valor:leer("1")}]},opciones).estado,"no-soportado");
 });
 test("certificados rechazan otra fuente, rama, coordenada, testigo y precisión falsa",()=>{
  const p=pedir("ln(1+i)"),v=calcular(p);
  assert(!verificarEvaluacionCompleja(pedir("ln(1-i)"),v,opciones),"otra rama");
  assert(!verificarEvaluacionCompleja(p,{...v,rama:"otra"} as never,opciones),"convención falsa");
  assert(!verificarEvaluacionCompleja(p,{...v,real:v.imaginaria},opciones),"coordenadas intercambiadas");
  const c=structuredClone(v);(c.certificado.testigos[0].valor as {bitsAbsolutos:number}).bitsAbsolutos=1;
  assert(!verificarEvaluacionCompleja(p,c,opciones),"testigo alterado");
  const w={...v,real:{inferior:rac(0n),superior:rac(1n)}};assert(!verificarEvaluacionCompleja(p,w,opciones),"intervalo que contiene el valor sin precisión");
  assert(!verificarEvaluacionCompleja({...p,bitsAbsolutos:256},{...v,bitsAbsolutos:256},opciones),"precisión inventada");
 });
 test("presentación exacta o rectangular verifica el resultado y redondea hacia fuera",()=>{
  for(const [fuente,texto,latex] of [["sqrt(3+4*i)","2+i",String.raw`2+\mathrm{i}`],["i^-1","-i",String.raw`-\mathrm{i}`],["(1+i)/3","1/3+1/3*i",String.raw`\frac{1}{3}+\frac{1}{3}\mathrm{i}`],["0","0","0"]]){
   const p=pedir(fuente),v=calcular(p),s=presentarEvaluacionCompleja(p,v,opciones);igual(s.estado,"presentada");if(s.estado!=="presentada")throw new Error(s.motivo);
   igual(s.forma,"exacta");igual(s.texto,texto);igual(s.latex,latex);
  }
  const p=pedir("ln(1-i)"),v=calcular(p);
  for(const decimales of [0,12,128]){
   const s=presentarEvaluacionCompleja(p,v,{...opciones,decimales});igual(s.estado,"presentada");if(s.estado!=="presentada")throw new Error(s.motivo);
   igual(s.forma,"encierro");for(const k of ["real","imaginaria"] as const){assert(comparar(s.cotas[k].inferior,v[k].inferior)<=0,"inferior hacia fuera");assert(comparar(s.cotas[k].superior,v[k].superior)>=0,"superior hacia fuera");}
   assert(s.latex.includes(String.raw`\left[`),"rectángulo explícito");
  }
  igual(presentarEvaluacionCompleja(pedir("ln(1+i)"),v,opciones).estado,"rechazada");
  igual(presentarEvaluacionCompleja(p,v,{...opciones,decimales:-1}).estado,"rechazada");
  igual(presentarEvaluacionCompleja(p,v,{cancelado:()=>true}).estado,"rechazada");
 });
 test("recursos compartidos y cancelación terminan sin devolver una coordenada parcial",()=>{
  for(const presupuesto of [{operaciones:1},{celdas:1},{bits:16},{nodos:1},{profundidad:1},{milisegundos:0}])
   igual(encerrarExpresionCompleja(pedir("ln(1+i)"),{reloj:()=>0,presupuesto}).estado,"presupuesto");
  igual(encerrarExpresionCompleja(pedir("ln(1+i)"),{cancelado:()=>true}).estado,"cancelado");
  const p=pedir("sqrt(2+i)"),v=calcular(p);assert(!verificarEvaluacionCompleja(p,v,{presupuesto:{operaciones:1}}),"verificador comparte el límite");
 });
});
