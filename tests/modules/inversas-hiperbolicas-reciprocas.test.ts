import {describe,test,assert as comprobar,igual} from "../runner";
import {leerEntradaSimbolica,encerrarExpresionReal,verificarEvaluacionReal,encerrarEnIntervaloReal,verificarEvaluacionIntervaloReal,
 encerrarExpresionCompleja,derivarGeneral,verificarDerivadaGeneral,fichaDe,aMathjs,simbolo,buscarTransformacion,verificarTrayectoria,verificarCandidato,iguales,
 type PeticionEvaluacionReal,type ContextoSimbolico,type OpcionesExactas} from "../../src/CAS/api";
import {compilarExpresion,compilarFuncion} from "../../src/CAS/api-legado";
import {compilarNativo} from "../../src/algebra/compilador";
import {rac,aNumero} from "../../src/math/racional";
function assert(c:unknown,m="inversa hiperbólica real"):asserts c {comprobar(Boolean(c),m);}
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const opts:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000,celdas:2000000}};
const pedir=(s:string,bitsAbsolutos=64):PeticionEvaluacionReal=>({dominio:"real",expresion:leer(s),bitsAbsolutos});
const calcular=(p:PeticionEvaluacionReal)=>{const r=encerrarExpresionReal(p,opts);assert(r.estado==="calculado",r.estado==="calculado"?"":r.motivo);assert(verificarEvaluacionReal(p,r.valor,opts));return r.valor;};
const base:ContextoSimbolico={uso:"presentar",variable:"x",supuestos:[]};
const ctx=(op:">"|"<",a:string):ContextoSimbolico=>({...base,condiciones:{tipo:"comparacion",izquierda:leer("x"),operador:op,derecha:leer(a)}});
const verificar=(s:string,t:string,c=base)=>verificarCandidato(leer(s),{transformacion:"externa",ley:"composicion-inversa",ruta:[],resultado:leer(t)},c).estado;
describe("Inversas hiperbólicas recíprocas con dominio real",()=>{
 test("el compilador nativo, la alternativa y el registro conservan cada dominio",()=>{
  for(const f of ["acoth","asech","acsch"]){
   const alternativa=compilarExpresion(`${f}(x)`),nativo=compilarNativo(`${f}(x)`,["x"],([x])=>alternativa({x}));assert(nativo!==null,f);
   for(const x of [-3,-1.5,-1,-.5,-0,0,.25,.5,1,1+Number.EPSILON,2,3,Number.MAX_VALUE,Number.MIN_VALUE,-Number.MAX_VALUE,-Number.MIN_VALUE,NaN,Infinity,-Infinity]){
    const dominio=Number.isFinite(x)&&(f==="acoth"?Math.abs(x)>1:f==="asech"?x>0&&x<=1:x!==0);
    const alt=alternativa({x});assert(typeof alt==="number","la alternativa debe conservar un resultado real escalar");
    const valores=[alt,nativo!(x),fichaDe(f)!.evaluar([x])];
    for(const v of valores)assert(dominio?Number.isFinite(v):Number.isNaN(v),`${f}(${x})=${v}`);
    if(dominio){assert(valores.every(v=>v===valores[0]),"ruta compartida coherente");
     const esperado=f==="acoth"?Math.atanh(1/x):f==="asech"?Math.acosh(1/x):Math.asinh(1/x);
     if(Number.isFinite(esperado))assert(Math.abs(valores[0]-esperado)<=1e-13*Math.max(1,Math.abs(esperado)),`${f}: comparación elemental`);
    }
   }
  }
  for(const s of ["abs(acoth(1))","0*acoth(1)","0*asech(0)","abs(acsch(0))","0*acsch(0)"])
   assert(Number.isNaN(compilarExpresion(s)({})),`no extender un operando indefinido: ${s}`);
 });
 test("los subnormales no convierten inversas finitas en infinito",()=>{
  for(const f of ["asech","acsch"]){
   const a=fichaDe(f)!.evaluar([Number.MIN_VALUE]);assert(a>740&&a<750,`${f} mínimo positivo`);
   if(f==="acsch")igual(fichaDe(f)!.evaluar([-Number.MIN_VALUE]),-a);
  }
  for(const f of ["acsch","acoth"]){const v=fichaDe(f)!.evaluar([Number.MAX_VALUE]);assert(v>0&&v<1e-307);}
 });
 test("el lector conserva ids y alias, también las inversas con superíndice",()=>{
  for(const [a,b] of [["arccoth(2)","acoth(2)"],["arcsech(1/2)","asech(1/2)"],["arccsch(2)","acsch(2)"],
   ["\\arcoth(2)","acoth(2)"],["\\arsech(1/2)","asech(1/2)"],["\\arcsch(2)","acsch(2)"],
   ["\\sech^{-1}(1/2)","asech(1/2)"],["\\csch^{-1}(2)","acsch(2)"],["\\coth^{-1}(2)","acoth(2)"]])assert(iguales(leer(a),leer(b)),a);
 });
 test("precisión absoluta final 1..1024 con testigos independientes",()=>{
  for(const f of ["acoth(2)","acoth(-2)","asech(1/2)","acsch(2)","acsch(-2)"])for(const bits of [1,32,128,512,1024]){
   const v=calcular(pedir(f,bits)),w=v.superior.n*v.inferior.d-v.inferior.n*v.superior.d;assert((w<<BigInt(bits))<=v.superior.d*v.inferior.d,f);
  }
  const p=pedir("asech(1)"),{bitsAbsolutos:_b,...s}=p,v=calcular({...s,bitsRelativos:128});igual(v.inferior.n,0n);igual(v.superior.n,0n);
  for(const f of ["acoth(2)","asech(1/2)","acsch(-2)"]){const {bitsAbsolutos:_a,...q}=pedir(f);calcular({...q,bitsRelativos:128});}
 });
 test("origen y extremos excluidos se rechazan antes de cualquier cancelación",()=>{
  for(const s of ["acoth(-1)","acoth(1)","acoth(0)","asech(0)","asech(-1)","asech(2)","acsch(0)","0*acoth(1)","0*asech(0)","acsch(0*sqrt(-1))"])
   igual(encerrarExpresionReal(pedir(s),opts).estado,"no-soportado",s);
  igual(encerrarExpresionReal(pedir("acoth(2)"),{cancelado:()=>true}).estado,"cancelado");
  igual(encerrarExpresionReal(pedir("asech(1/2)"),{presupuesto:{operaciones:10}}).estado,"presupuesto");
 });
 test("rangos cuantificados decrecientes, negativos y con extremo cerrado",()=>{
  const i=(a:number,b:number)=>({inferior:rac(BigInt(a)),superior:rac(BigInt(b))});
  for(const [f,I] of [["acoth",i(2,3)],["acoth",i(-3,-2)],["asech",{inferior:rac(1n,4n),superior:rac(1n)}],["acsch",i(1,2)],["acsch",i(-2,-1)]] as const){
   const p={dominio:"real" as const,expresion:leer(`${f}(x)`),variable:"x",intervalo:I,bitsTrabajo:64},r=encerrarEnIntervaloReal(p,opts);assert(r.estado==="calculado");assert(verificarEvaluacionIntervaloReal(p,r.valor,opts));
   for(let j=0;j<=10;j++){const x=aNumero(I.inferior)+(aNumero(I.superior)-aNumero(I.inferior))*j/10,v=fichaDe(f)!.evaluar([x]);assert(v>=aNumero(r.valor.inferior)-1e-14&&v<=aNumero(r.valor.superior)+1e-14);}
   if(f==="asech")igual(r.valor.inferior.n,0n);
  }
  for(const [f,I] of [["acoth",i(-2,2)],["acoth",i(1,2)],["asech",i(0,1)],["acsch",i(-1,1)]] as const)
   igual(encerrarEnIntervaloReal({dominio:"real",expresion:leer(`${f}(x)`),variable:"x",intervalo:I,bitsTrabajo:64},opts).estado,"no-soportado");
 });
 test("derivadas se verifican contra identidades y dominios separados",()=>{
  for(const f of ["acoth","asech","acsch"]){const e=leer(`${f}(3*x+1)`),r=derivarGeneral(e,"x",1,opts);assert(r.estado==="calculado",r.estado==="calculado"?"":r.motivo);
   assert(verificarDerivadaGeneral(e,"x",1,r.valor,opts),f);
   assert(!verificarDerivadaGeneral(leer(`${f}(3*x+2)`),"x",1,r.valor,opts),"fuente original vinculada");
  }
 });
 test("primitivas registradas tienen la derivada correcta en cada componente real",()=>{
  for(const f of ["acoth","asech","acsch"]){
   const ficha=fichaDe(f)!,p=ficha.primitiva!([simbolo("x")]);assert(p!==null);const F=compilarFuncion(aMathjs(p)!.toString(),"x");let puntos=0;
   for(const x of [-3,-2,-.5,.25,.5,1.5,2,3]){const v=ficha.evaluar([x]);if(!Number.isFinite(v))continue;
    const h=1e-5,a=F(x+h),b=F(x-h);assert(typeof a==="number"&&typeof b==="number","primitiva real en la componente admitida");assert(Number.isFinite(a)&&Number.isFinite(b));
    assert(Math.abs((a-b)/(2*h)-v)<1e-6*(1+Math.abs(v)),`${f}(${x})`);puntos++;}
   assert(puntos>0,"no vacuo");
  }
 });
 test("composiciones principales conservan signos y agujeros originales",()=>{
  igual(verificar("asech(sech(x))","abs(x)"),"demostrada");
  igual(verificar("asech(sech(x))","x"),"rechazada","no simplificar una función par a x");
  igual(verificar("asech(sech(1/x))","abs(1/x)"),"demostrada","conservar el agujero del argumento");
  for(const s of ["acsch(csch(x))","csch(acsch(x))","acoth(coth(x))","sech(asech(x))"])
   igual(verificar(s,"x"),"rechazada",`no ampliar el dominio de ${s}`);
  for(const c of [ctx(">","0"),ctx("<","0")]){
   igual(verificar("acsch(csch(x))","x",c),"demostrada");igual(verificar("acoth(coth(x))","x",c),"demostrada");
  }
  igual(verificar("coth(acoth(x))","x",ctx(">","1")),"demostrada");
  igual(verificar("coth(acoth(x))","x",ctx("<","-1")),"demostrada");
  igual(verificar("coth(acoth(x))","x"),"rechazada");
  const e=leer("asech(1)"),r=buscarTransformacion(e,base,{reloj:()=>0});assert(verificarTrayectoria(e,r,base),"trayectoria asech(1)");assert(iguales(r.expresion,leer("0")),"valor notable asech(1)=0");
 });
 test("certificados alterados y peticiones complejas no heredan el contrato real",()=>{
  const p=pedir("acsch(2)"),v=calcular(p);assert(!verificarEvaluacionReal(pedir("acoth(2)"),v,opts));
  const falso=structuredClone(v);(falso as {inferior:ReturnType<typeof rac>}).inferior=rac(99n);assert(!verificarEvaluacionReal(p,falso,opts));
  for(const f of ["acoth(2)","asech(1/2)","acsch(2)"])igual(encerrarExpresionCompleja({dominio:"complejo",rama:"principal",norma:"maximo",expresion:leer(f),bitsAbsolutos:64},opts).estado,"no-soportado");
 });
});
