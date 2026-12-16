import {describe,test,assert,igual} from "../runner";
import {parsearBloqueVector,dibujoDeBloque,type Entrada} from "../../src/vector/bloqueVector";
import {entradaALatex,rotuloALatex,etiquetaEntradaALatex} from "../../src/vector/latexVector";
import {resolverLinealExacto,verificarLinealExacto,leerEntradaSimbolica,expresionExactaTexto,type racionales} from "../../src/CAS/api";
import {azar,fraccion,sumar,multiplicar,type Fraccion} from "../referencia/generador-simbolico";
const bloque=(s:string)=>parsearBloqueVector(s,{reloj:()=>0});
function exacta(e:Entrada){assert(e.tipo==="coordenadas"&&!!e.par.racionalesExactas,"coordenadas racionales certificadas");if(e.tipo!=="coordenadas"||!e.par.racionalesExactas)throw Error("sin coordenadas");return e.par.racionalesExactas;}
const texto=(q:racionales.Racional)=>q.d===1n?String(q.n):q.n+"/"+q.d;
const T=(q:Fraccion)=>q[0]+"/"+q[1];
const comprobar=(q:racionales.Racional,v:Fraccion)=>igual(q.n*v[1],v[0]*q.d,"referencia racional independiente");

describe("Vector V2b: coordenadas racionales en una base ordenada",()=>{
 for(const [u,v,w,c]of [
  ["8,13","1,2","3,5","-1,3"],["8,13","3,5","1,2","3,-1"],
  ["3,4","1,0","0,1","3,4"],["3,4","2,0","0,-2","3/2,-2"],
  ["0,0","1,2","3,5","0,0"],["1/3,1/5","1/2,0","0,1/7","2/3,7/5"],
 ]as const)test(`base ordenada (${v}); (${w}) para (${u})`,()=>{
  const b=bloque(`u=(${u})\nv=(${v})\nw=(${w})\nc=coords(u,(v,w))`);
  igual(exacta(b.entradas[3]).map(texto).join(),c);igual(dibujoDeBloque(b).flechas.length,3);
  igual(rotuloALatex(b.entradas[3]),null,"las coordenadas relativas no son una flecha cartesiana");
 });
 test("tarjeta, selector y columna distinguen la base del plano",()=>{
  const b=bloque("u=(8,13)\nv=(1,2)\nw=(3,5)\nc=coords(u,(v,w))\ncoords(u,(w,v))"),e=b.entradas[3];exacta(e);
  igual(etiquetaEntradaALatex(e),"c");
  igual(entradaALatex(e),String.raw`c=\left[\vec{u}\right]_{\left(\vec{v},\vec{w}\right)}=\begin{pmatrix}-1\\3\end{pmatrix}`);
  igual(etiquetaEntradaALatex(b.entradas[4]),String.raw`\left[\vec{u}\right]_{\left(\vec{w},\vec{v}\right)}`);
  igual(dibujoDeBloque(b).flechas.map(f=>f.rol).join(),"0,1,2");
 });
 test("referencias adelantadas, sumas y proyecciones como argumentos",()=>{
  const b=bloque("c=coords(2u+v,(v,w))\nv=(1,0)\nw=(0,1)\nu=(3,4)\ncoords(proj(u,v),(v,w))");
  igual(exacta(b.entradas[0]).map(texto).join(),"7,8");igual(exacta(b.entradas[4]).map(texto).join(),"3,0");
 });
 test("operatorname, left/right y referencias con flecha",()=>{
  const b=bloque(String.raw`u=(8,13)
v=(1,2)
w=(3,5)
c=\operatorname{coords}\left(\vec{u},\left(\vec{v},\vec{w}\right)\right)`);
  igual(exacta(b.entradas[3]).map(texto).join(),"-1,3");
 });
 test("bases casi paralelas se deciden exactamente sin tolerancia flotante",()=>{
  const b=bloque("u=(0,1)\nv=(1,1)\nw=(1,1.00000000000000000001)\nc=coords(u,(v,w))");
  igual(exacta(b.entradas[3]).map(texto).join(),"-100000000000000000000,100000000000000000000");
 });
 test("decimales largos y enteros mayores que binary64 conservan sus dígitos",()=>{
  const b=bloque("u=(9007199254740993,0.12345678901234567890123456789)\nv=(1,0)\nw=(0,1)\nc=coords(u,(v,w))");
  igual(exacta(b.entradas[3]).map(texto).join(),"9007199254740993,12345678901234567890123456789/100000000000000000000000000000");
 });
 test("escala extrema no se trata como base nula ni infinita",()=>{
  for(const k of ["1e-100","1e100"]){const b=bloque(`u=(${k},${k})\nv=(${k},0)\nw=(0,${k})\nc=coords(u,(v,w))`);igual(exacta(b.entradas[3]).map(texto).join(),"1,1");}
 });
 test("racionales certificados de más de 512 caracteres conservan su procedencia",()=>{
  const b=bloque("u=(1e-600,1)\nv=(1,0)\nw=(0,1)\nc=coords(u,(v,w))"),e=b.entradas[3];
  const qs=exacta(e);igual(qs[0].n,1n);igual(qs[0].d,10n**600n);
  assert(e.tipo==="coordenadas"&&!e.par.procedenciaAproximada,"el certificado no se sustituye por binary64");
 });
 for(const [u,v,w]of [["3,6","1,2","2,4"],["3,4","1,2","2,4"],["0,0","0,0","0,0"],["0,0","1,2","2,4"]])
 test(`base dependiente conserva la consulta: ${u}; ${v}; ${w}`,()=>{
  const b=bloque(`u=(${u})\nv=(${v})\nw=(${w})\nc=coords(u,(v,w))`);igual(b.entradas[3].tipo,"libre");
  assert(!!b.incidencias?.some(i=>i.indice===3&&i.motivo==="base-dependiente"),"sin representante particular como coordenadas únicas");
 });
 for(const tail of ["c=coords(u,v,w)","c=coords(u,(v))","c=coords(u,(v,w))+u","c=coords(u,(v,z))",
  "c=coords(0,(v,w))","c=coords(A,(v,w))","c=coords(f,(v,w))","c=coords(c,(v,w))"])
 test("rechazo conservador: "+tail,()=>{
  const b=bloque("u=(3,4)\nv=(1,0)\nw=(0,1)\nA=(2,3)\nf(x,y)=(x,y)\n"+tail);
  igual(b.entradas[5].tipo,"libre");assert(!!b.incidencias?.length,"diagnóstico sin componentes inventadas");
 });
 test("coordenadas nombradas no se reutilizan como vector del plano",()=>{
  const b=bloque("u=(3,4)\nv=(1,0)\nw=(0,1)\nc=coords(u,(v,w))\na=c+u\nb=proj(c,u)\nd=coords(u,(c,w))");
  exacta(b.entradas[3]);for(const e of b.entradas.slice(4))igual(e.tipo,"libre");
  assert(!!b.incidencias?.every(i=>i.motivo==="tipo-invalido"),"contrato de marcos preservado");igual(dibujoDeBloque(b).flechas.length,3);
 });
 for(const u of ["sqrt(2),1","a,1","i,1","1/0,1","sqrt(-1),1"])
 test("no se racionaliza una componente no demostrada: "+u,()=>{
  const b=bloque(`u=(${u})\nv=(1,0)\nw=(0,1)\nc=coords(u,(v,w))`);igual(b.entradas[3].tipo,"libre");assert(!!b.incidencias?.length,"rechazo inspeccionable");
 });
 test("duplicados y ciclos de vectores conservan su diagnóstico",()=>{
  const d=bloque("u=(3,4)\nv=(1,0)\nv=(2,0)\nw=(0,1)\nc=coords(u,(v,w))");assert(!!d.incidencias?.some(i=>i.motivo==="nombre-ambiguo"),"base ambigua");
  const c=bloque("u=v\nv=u\nw=(0,1)\nc=coords(u,(v,w))");assert(!!c.incidencias?.some(i=>i.indice===3&&i.motivo==="ciclo"),"ciclo conservado");
 });
 test("cancelación y presupuesto mantienen las declaraciones independientes",()=>{
  for(const options of [{presupuesto:{operaciones:0}},{cancelado:()=>true}]){
   const b=parsearBloqueVector("u=(3,4)\nv=(1,0)\nw=(0,1)\nc=coords(u,(v,w))",options);
   igual(b.entradas[0].tipo,"declaracion");igual(b.entradas[3].tipo,"libre");assert(!!b.incidencias?.length,"sin resultado parcial falso");
  }
 });
 test("64 bases con coeficientes plantados y oráculo BigInt independiente",()=>{
  const next=azar(20261022),Q=()=>fraccion(BigInt(next()%31)-15n,BigInt(next()%7+1));
  for(let i=0;i<64;i++){
   const a=Q(),b=Q(),vx=fraccion(BigInt(next()%9+1),BigInt(next()%5+1)),vy=Q(),wy=fraccion(-BigInt(next()%9+1),BigInt(next()%5+1));
   // Triangular basis with nonzero diagonal: independent by construction.
   const ux=multiplicar(a,vx),uy=sumar(multiplicar(a,vy),multiplicar(b,wy));
   const src=`u=(${T(ux)},${T(uy)})\nv=(${T(vx)},${T(vy)})\nw=(0,${T(wy)})\nc=coords(u,(v,w))\ncoords(u,(w,v))`;
   const out=bloque(src),c=exacta(out.entradas[3]),swapped=exacta(out.entradas[4]);
   comprobar(c[0],a);comprobar(c[1],b);comprobar(swapped[0],b);comprobar(swapped[1],a);
   const cx:Fraccion=[c[0].n,c[0].d],cy:Fraccion=[c[1].n,c[1].d];
   igual(T(multiplicar(cx,vx)),T(ux));igual(T(sumar(multiplicar(cx,vy),multiplicar(cy,wy))),T(uy));
   for(const e of out.entradas.slice(3))if(e.tipo==="coordenadas")for(const component of e.par.componentesPropias??[])
    assert(!!leerEntradaSimbolica(expresionExactaTexto(component),"lmath"),"coordenada escrita releíble");
  }
 });
 test("el contrato usa el solucionador y verificador lineal existentes",()=>{
  const q=(n:bigint)=>({n,d:1n}),A=[[q(1n),q(3n)],[q(2n),q(5n)]],b=[q(8n),q(13n)];
  const result=resolverLinealExacto(A,b,{reloj:()=>0});assert(verificarLinealExacto(A,b,result,{reloj:()=>0}),"certificado real verificable");
  const e=bloque("u=(8,13)\nv=(1,2)\nw=(3,5)\nc=coords(u,(v,w))").entradas[3];exacta(e);
  if(e.tipo==="coordenadas")assert(verificarLinealExacto(A,b,e.resolucion,{reloj:()=>0}),"testigo publicado coincide con su sistema");
 });
});
