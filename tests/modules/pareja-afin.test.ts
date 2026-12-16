import {describe,test,assert,igual} from "../runner";
import {resolverParejaAfinTexto,verificarParejaAfinTexto,type ParejaAfinExacta,leerEntradaSimbolica,reducirCerosElementales,verificarCerosElementales} from "../../src/CAS/api";
import {racionalDe,type Algebraico} from "../../src/CAS/numeros/algebraico";
import {refinarRaizAlgebraicaConRecursos} from "../../src/CAS/numeros/cotasAlgebraico";
import {conRecursos} from "../../src/CAS/transformar/exactos/proveedores";
import * as Q from "../../src/math/racional";
import * as P from "../../src/math/polinomio";
const fijo={reloj:()=>0};
function resolver(a="y=log(x,2)",b="y=3"){
 const r=resolverParejaAfinTexto(a,b,fijo);assert(r.estado==="calculado",`${a}; ${b}: ${r.estado}`);if(r.estado!=="calculado")throw Error(r.motivo);
 assert(verificarParejaAfinTexto(a,b,r.valor,fijo),"replay independiente");return r.valor;
}
describe("Pareja afín propia: preimágenes, dominio y certificados",()=>{
 test("sin ventana: un logaritmo tiene la raíz exacta 1000",()=>{const v=resolver("y=log(x,10)","y=3");igual(v.puntos[0].x.n,1000n);igual(v.puntos[0].x.d,1n);igual(v.alcance,"todos-los-reales-del-dominio-original");});
 test("puntos racionales próximos permanecen distintos en el proveedor",()=>{const v=resolver("y=abs(x)","y=1e-10");igual(v.puntos.length,2);assert(v.puntos[0].x.n<0n&&v.puntos[1].x.n>0n,"signos");});
 test("reconstrucción racional desplazada reutiliza el refinador con recursos",()=>{
  const v=resolver("y=abs(x+3)","y=2");igual(v.puntos.map(p=>p.x.n.toString()).join(),"-5,-1");
  for(let i=-4;i<=4;i++){
   const q=Q.rac(BigInt(13*i+1),BigInt(Math.abs(i)+2));
   const a:Algebraico={polinomio:P.productoPol([Q.negado(q),Q.UNO],[Q.UNO,Q.CERO,Q.UNO]),a:Q.resta(q,Q.UNO),b:Q.suma(q,Q.UNO)};
   let refinamientos=0;
   const r=conRecursos(fijo,p=>racionalDe(a,{polinomios:p,refinar:(v,tol)=>{refinamientos++;const u=refinarRaizAlgebraicaConRecursos(v,tol,p);return{...v,a:u.inferior,b:u.superior};}}));
   igual(r.estado,"calculado");if(r.estado!=="calculado")continue;assert(r.valor!==null&&Q.iguales(r.valor,q),"referencia racional plantada");assert(refinamientos>0,"refinamiento compartido observado");
  }
 });
 test("el refinamiento interno respeta cancelación, bits y presupuesto compartidos",()=>{
  const a:Algebraico={polinomio:[Q.rac(-1n),Q.rac(3n),Q.rac(-1n),Q.rac(3n)],a:Q.CERO,b:Q.UNO};
  for(const estado of ["presupuesto","cancelado"] as const){
   let cancelar=false,llamadas=0;
   const r=conRecursos({...fijo,cancelado:()=>cancelar},p=>racionalDe(a,{polinomios:p,refinar:(v,tol)=>{llamadas++;if(estado==="presupuesto")p.r.limite("refinamiento observado");cancelar=true;const u=refinarRaizAlgebraicaConRecursos(v,tol,p);return{...v,a:u.inferior,b:u.superior};}}));
   igual(r.estado,estado);igual(llamadas,1);
  }
  igual(conRecursos({...fijo,presupuesto:{bits:2}},p=>racionalDe(a,{polinomios:p,refinar:()=>{throw Error("no debe refinar tras agotar bits");}})).estado,"presupuesto");
 });
 test("los decimales escritos largos conservan todos sus dígitos",()=>{
  const v=resolver("y=log(x,2)+0.1000000000000000000000001","y=3.1000000000000000000000001");igual(v.puntos[0].x.n,8n);
  igual(v.puntos[0].y.n,31000000000000000000000001n);igual(v.puntos[0].y.d,10000000000000000000000000n);
 });
 test("un coeficiente diminuto no desaparece",()=>{const v=resolver("y=1e-30*ln(x)","y=0");igual(v.puntos.length,1);igual(v.puntos[0].x.n,1n);});
 test("principales y signo de raíz impar",()=>{
  igual(resolver("y=sqrt(x)","y=-1").puntos.length,0);igual(resolver("y=cbrt(x)","y=-2").puntos[0].x.n,-8n);
 });
 test("el polo original no se cancela en la solución",()=>{const v=resolver("y=sqrt((x^2-1)/(x-1))","y=0");igual(v.puntos.length,1);igual(v.puntos[0].x.n,-1n);});
 test("no convertir intervalos continuos o valores no transportables en listas finitas",()=>{
  for(const [a,b]of [["y=0*ln(x)","y=0"],["y=ln(x)","y=1"],["y=sqrt(x*x)","y=x"],["y=sin(x)","y=0"]])
   igual(resolverParejaAfinTexto(a,b,fijo).estado,"no-soportado",a);
 });
 test("dominio real estricto: un logaritmo inválido no prueba una solución",()=>{
  for(const a of ["y=log(x,1)","y=log(x,-2)","y=0*ln(-1)"])
   assert(resolverParejaAfinTexto(a,"y=0",fijo).estado!=="calculado",a);
  const vacio=resolver("y=0^0","y=0");igual(vacio.puntos.length,0);igual(vacio.conjunto.dominioVacio,true,"0^0 conserva su dominio vacío");
 });
 test("fuente, ancla, puntos y conjunto alterados se rechazan",()=>{
  const a="y=log(x,2)",b="y=3",v=resolver(a,b);
  assert(!verificarParejaAfinTexto(a,"y=4",v,fijo),"otra fuente");
  for(const bad of [
   {...v,indiceAfin:2} as unknown as ParejaAfinExacta,
   {...v,puntos:[]},
   {...v,puntos:[{...v.puntos[0],x:{n:9n,d:1n}}]},
   {...v,conjunto:{...v.conjunto,puntos:v.conjunto.puntos.map(()=>false)}},
   {...v,reduccion:{...v.reduccion,pasos:v.reduccion.pasos.map(s=>({...s,regla:"exp" as const}))}}
  ])assert(!verificarParejaAfinTexto(a,b,bad,fijo),"certificado alterado");
 });
 test("presupuesto, cancelación y errores del llamador se distinguen",()=>{
  for(const [o,estado]of [[{presupuesto:{operaciones:0}},"presupuesto"],[{cancelado:()=>true},"cancelado"],[{presupuesto:{milisegundos:0}},"presupuesto"],[{presupuesto:{bits:-1}},"entrada-invalida"]] as const)
   igual(resolverParejaAfinTexto("y=ln(x)","y=0",o).estado,estado);
  let n=0;const good=resolverParejaAfinTexto("y=log(x,2)","y=3",{...fijo,cancelado:()=>{n++;return false;}});igual(good.estado,"calculado");
  let k=0;igual(resolverParejaAfinTexto("y=log(x,2)","y=3",{...fijo,cancelado:()=>++k>=n-1}).estado,"cancelado","cancelación final");
  const v=resolver();assert(!verificarParejaAfinTexto("y=log(x,2)","y=3",v,{presupuesto:{operaciones:0}}),"replay agotado");
  const err=new Error("caller");try{resolverParejaAfinTexto("y=ln(x)","y=0",{cancelado:()=>{throw err;}});throw Error("error oculto");}catch(e){igual(e,err);}
 });
 test("literales extremos se acotan antes de construir potencias de diez",()=>{
  igual(resolverParejaAfinTexto("y=1e99999999","y=0",fijo).estado,"presupuesto");
 });
 test("e^u y potenciaReal(e,u) conservan el átomo original en el testigo",()=>{
  for(const s of ["e^x-1","potenciaReal(e,x)-1"]){
   const e=leerEntradaSimbolica(s,"lmath")!.expresion,r=reducirCerosElementales(e,fijo);igual(r.estado,"calculado");if(r.estado!=="calculado")continue;
   assert(r.valor.pasos.length>0&&verificarCerosElementales(e,r.valor,fijo),"potencia escrita verificada");
   assert(!verificarCerosElementales(leerEntradaSimbolica("2^x-1","lmath")!.expresion,r.valor,fijo),"otra base no reutiliza exp");
  }
 });
 test("64 familias afines con referencia BigInt independiente y semilla fija",()=>{
  let seed=20261025;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  for(let i=0;i<64;i++){
   const a=BigInt(Number(next()%15)-7),b=BigInt(Number(next()%11)-5),k=Number(next()%9)-3;
   const n=k<0?1n:1n<<BigInt(k),d=k<0?1n<<BigInt(-k):1n,Y=BigInt(k)+b;
   const v=i%2?resolver(`x=log(y-(${a}),2)+(${b})`,`x=${Y}`):resolver(`y=log(x-(${a}),2)+(${b})`,`y=${Y}`);
   igual(v.puntos.length,1);const p=v.puntos[0],q=i%2?p.y:p.x,c=i%2?p.x:p.y;
   igual(q.n*d,(a*d+n)*q.d,"preimagen exacta");igual(c.n,Y*c.d,"coordenada afín");
  }
 });
});
