import {describe,test,assert,igual} from "../runner";
import {parsearBloqueVector,dibujoDeBloque,type Entrada} from "../../src/vector/bloqueVector";
import {entradaALatex,rotuloALatex} from "../../src/vector/latexVector";
import {leerEntradaSimbolica,expresionExactaTexto,type racionales} from "../../src/CAS/api";
import {azar,fraccion,sumar,multiplicar,type Fraccion} from "../referencia/generador-simbolico";
const bloque=(s:string)=>parsearBloqueVector(s,{reloj:()=>0});
function exacta(e:Entrada){assert(e.tipo==="operacion"&&!!e.par.racionalesExactas,"resultado racional exacto");if(e.tipo!=="operacion"||!e.par.racionalesExactas)throw Error("sin resultado");return e.par.racionalesExactas;}
const texto=(q:racionales.Racional)=>q.d===1n?String(q.n):q.n+"/"+q.d;
const comprobar=(q:racionales.Racional,v:Fraccion)=>igual(q.n*v[1],v[0]*q.d,"referencia racional independiente");

describe("Vector V2a: proyección y componente perpendicular racionales",()=>{
 for(const [u,v,p,q]of [
  ["3,4","1,0","3,0","0,4"],["3,4","0,2","0,4","3,0"],
  ["3,4","1,1","7/2,7/2","-1/2,1/2"],["1,-1","1,1","0,0","1,-1"],
  ["0,0","2,3","0,0","0,0"],["-3,2","-2,1","-16/5,8/5","1/5,2/5"],
 ] as const)test(`componentes exactas: (${u}) sobre (${v})`,()=>{
  const b=bloque(`u=(${u})\nv=(${v})\np=proj(u,v)\nq=perp(u,v)\ns=p+q`);
  igual(exacta(b.entradas[2]).map(texto).join(),p);igual(exacta(b.entradas[3]).map(texto).join(),q);
  igual(exacta(b.entradas[4]).map(texto).join(),u);igual(dibujoDeBloque(b).flechas.length,5);
 });
 test("proyecciones sin nombre conservan notación formal, rótulos y roles",()=>{
  const b=bloque("u=(3,4)\nv=(1,1)\nproj(u,v)\nperp(u,v)"),p=b.entradas[2],q=b.entradas[3];exacta(p);exacta(q);
  const tex=entradaALatex(p);assert(tex.includes(String.raw`\operatorname{proj}_{\vec{v}}\left(\vec{u}\right)`),"proyección formal");
  assert(entradaALatex(q).includes(String.raw`\vec{v}^{\perp}`),"proyección sobre el complemento ortogonal");
  igual(rotuloALatex(p),tex.split("=")[0]);igual(dibujoDeBloque(b).flechas[3].rol,3);assert(!tex.includes(String.raw`\cdot`),"sin productos innecesarios");
 });
 test("referencias adelantadas, sumas en argumentos y proyecciones anidadas",()=>{
  const b=bloque("p=proj(2u+v,v)\nq=perp(u,v)\nz=proj(proj(u,v),v)\nv=(1,1)\nu=(3,4)");
  igual(exacta(b.entradas[0]).map(texto).join(),"8,8");igual(exacta(b.entradas[1]).map(texto).join(),"-1/2,1/2");igual(exacta(b.entradas[2]).map(texto).join(),"7/2,7/2");
 });
 test("alias operatorname y referencias con flecha conservan el mismo contrato",()=>{
  const b=bloque(String.raw`u=(3,4)
v=(1,1)
p=\operatorname{proj}\left(\vec{u},\vec{v}\right)
q=\operatorname{perp}(u,v)`);
  igual(exacta(b.entradas[2]).map(texto).join(),"7/2,7/2");igual(exacta(b.entradas[3]).map(texto).join(),"-1/2,1/2");
 });
 test("decimales largos e enteros mayores que binary64 no se reconstruyen desde coordenadas",()=>{
  const b=bloque("u=(9007199254740993,0.12345678901234567890123456789)\nv=(1,0)\np=proj(u,v)\nq=perp(u,v)");
  igual(texto(exacta(b.entradas[2])[0]),"9007199254740993");igual(texto(exacta(b.entradas[3])[1]),"12345678901234567890123456789/100000000000000000000000000000");
  assert(entradaALatex(b.entradas[2]).includes("9007199254740993"),"entero exacto mostrado");
 });
 test("normas cuadradas fuera del rango binary64 no deciden nulidad",()=>{
  for(const v of ["1e-200","1e200"]){const b=bloque(`u=(3,4)\nv=(${v},0)\np=proj(u,v)`);igual(exacta(b.entradas[2]).map(texto).join(),"3,0");}
 });
 test("una componente exacta no proyectable no se convierte en vector nulo",()=>{
  const b=bloque("u=(1e-400,1)\nv=(1,0)\np=proj(u,v)");const e=b.entradas[2];exacta(e);assert(e.tipo==="operacion"&&e.par.valor===null,"no se inventa una flecha cero por subdesbordamiento");
 });
 test("vector receptor nulo conserva la consulta y distingue dominio de sintaxis",()=>{
  const b=bloque("u=(3,4)\nv=(0,0)\np=proj(u,v)\nq=perp(u,v)\nz=u+u");
  igual(b.entradas[2].tipo,"libre");igual(b.entradas[3].tipo,"libre");assert(b.incidencias?.filter(i=>i.motivo==="fuera-de-dominio").length===2,"receptor nulo indefinido");
  igual(exacta(b.entradas[4]).map(texto).join(),"6,8");
 });
 for(const source of ["u=(sqrt(2),1)\nv=(1,0)\np=proj(u,v)","u=(a,1)\nv=(1,0)\np=proj(u,v)",
  "u=(1/0,1)\nv=(1,0)\np=proj(u,v)","u=(1,2)\nA=(3,4)\np=proj(u,A)",
  "u=(1,2)\np=proj(u)","u=(1,2)\np=proj(u,u,u)","u=(1,2)\np=proj(u,u)+u",
  "u=(1,2)\np=proj(p,u)","u=(1,2)\np=perp(0,u)"])
 test("rechazo conservador: "+source.replace(/\n/g,";"),()=>{
  const b=bloque(source);igual(b.entradas[b.entradas.length-1]?.tipo,"libre");assert(!!b.incidencias?.length,"estado explícito sin resultado inventado");
 });
 test("escala del receptor, idempotencia, reconstrucción, ortogonalidad y paralelo con semilla fija",()=>{
  const next=azar(20261021),Q=(lo:number,den:number)=>fraccion(BigInt(next()%lo)-BigInt(Math.floor(lo/2)),BigInt(next()%den+1));
  for(let i=0;i<64;i++){
   const a=Q(51,11),b=Q(49,9),c=Q(31,7),d=Q(29,5);if(c[0]===0n&&d[0]===0n)continue;
   const T=(q:Fraccion)=>q[0]+"/"+q[1],dot=sumar(multiplicar(a,c),multiplicar(b,d)),norm=sumar(multiplicar(c,c),multiplicar(d,d));
   const coef=fraccion(dot[0]*norm[1],dot[1]*norm[0]),px=multiplicar(coef,c),py=multiplicar(coef,d);
   const src=`u=(${T(a)},${T(b)})\nv=(${T(c)},${T(d)})\np=proj(u,v)\nq=perp(u,v)\ns=p+q\nt=-3v\nr=proj(u,t)\nz=proj(p,v)`;
   const out=bloque(src),p=exacta(out.entradas[2]),q=exacta(out.entradas[3]);
   comprobar(p[0],px);comprobar(p[1],py);comprobar(exacta(out.entradas[4])[0],a);comprobar(exacta(out.entradas[4])[1],b);
   for(const index of [6,7]){comprobar(exacta(out.entradas[index])[0],px);comprobar(exacta(out.entradas[index])[1],py);}
   const qx:Fraccion=[q[0].n,q[0].d],qy:Fraccion=[q[1].n,q[1].d];igual(sumar(multiplicar(qx,c),multiplicar(qy,d))[0],0n,"perpendicularidad exacta");
   const det=sumar(multiplicar([p[0].n,p[0].d],d),multiplicar(fraccion(-p[1].n,p[1].d),c));igual(det[0],0n,"paralelismo exacto");
   for(const e of out.entradas.slice(2)){if(e.tipo!=="operacion")continue;for(const component of e.par.componentesPropias??[]){const text=expresionExactaTexto(component);assert(!!leerEntradaSimbolica(text,"lmath"),"coordenada escrita releíble");}}
  }
 });
 test("cancelación, presupuesto y profundidad no alteran las declaraciones independientes",()=>{
  const source="u=(3,4)\nv=(1,1)\np=proj(u,v)";
  for(const opts of [{presupuesto:{operaciones:0}},{cancelado:()=>true}]){const b=parsearBloqueVector(source,opts);igual(b.entradas[0].tipo,"declaracion");igual(b.entradas[2].tipo,"libre");assert(!!b.incidencias?.length,"fallo acotado");}
  const deep="proj(".repeat(40)+"u"+",v)".repeat(40),b=bloque("u=(3,4)\nv=(1,1)\np="+deep);igual(b.entradas[2].tipo,"libre");assert(!!b.incidencias?.some(i=>i.motivo==="presupuesto"),"profundidad acotada");
 });
});
