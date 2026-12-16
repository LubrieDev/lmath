import {describe,test,assert as comprobar,igual} from "../runner";
import {evaluarIntegralRaices,verificarEvaluacionIntegralRaices,presentarEvaluacionIntegralRaices,evaluarValorIntegralRaicesTexto,leerEntradaSimbolica,type PeticionEvaluacionIntegralRaices,type OpcionesExactas,type EvaluacionIntegralRaices} from "../../src/CAS/api";
import {rac,aNumero,CERO,UNO} from "../../src/math/racional";
const fin=(n:number)=>({tipo:"finito" as const,valor:rac(BigInt(n))}),inf=(signo:-1|1)=>({tipo:"infinito" as const,signo});
function assert(cond:unknown,msg="condición certificada"):asserts cond {comprobar(Boolean(cond),msg);}
const opciones:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000,celdas:2000000}};
const pedir=(s:string,a=fin(0),b:ReturnType<typeof fin>|ReturnType<typeof inf>=fin(1),bitsAbsolutos=32):PeticionEvaluacionIntegralRaices=>({
 dominio:"real",complejo:{dominio:"complejo",rama:"principal",norma:"maximo"},integral:{expresion:leerEntradaSimbolica(s,"matematico")!.expresion,variable:"x",inferior:a,superior:b},bitsAbsolutos});
function calcular(s:PeticionEvaluacionIntegralRaices){const r=evaluarIntegralRaices(s,opciones);assert(r.estado==="calculado",JSON.stringify(r,(_k,v)=>typeof v==="bigint"?String(v):v));assert(verificarEvaluacionIntegralRaices(s,r.valor,opciones));return r.valor;}
function cerca(v:EvaluacionIntegralRaices,numero:number){assert(v.tipo==="valor");assert(Math.abs(aNumero(v.inferior)-numero)<1e-12);assert(Math.abs(aNumero(v.superior)-numero)<1e-12);}
describe("Evaluación certificada de integrales mediante sumas de raíces",()=>{
 test("polinomios y fracciones sin logaritmos mantienen puntos exactos",()=>{
  const v=calcular(pedir("x"));assert(v.tipo==="valor");igual(v.inferior.n,1n);igual(v.inferior.d,2n);igual(v.raices,null);igual(v.contribuciones.length,0);
 });
 test("raíces reales se prueban por conjugación, no por solapamiento",()=>{
  const v=calcular(pedir("1/(x^3+2)"));cerca(v,0.4508221292637548);assert(v.tipo==="valor");
  const j=v.contribuciones.findIndex(c=>c.tipo==="real-por-conjugacion-y-unicidad");assert(j>=0);igual(v.raices!.raices[j].centro.imaginaria.n,0n);
 });
 test("parejas conjugadas y residuos racionales conservan orientación",()=>{
  cerca(calcular(pedir("1/(x^2+1)")),Math.PI/4);
  cerca(calcular(pedir("1/(x^2+1)",fin(1),fin(0))),-Math.PI/4);
  cerca(calcular(pedir("2*x/(x^2+1)")),Math.log(2));
  const cero=calcular(pedir("1/(x^3+2)",fin(1),fin(1)));assert(cero.tipo==="valor");igual(cero.inferior.n,0n);igual(cero.superior.n,0n);
 });
 test("fases finitas en infinito se prueban antes de restar extremos",()=>{
  const s=pedir("1/(x^4+1)");
  cerca(calcular({...s,integral:{...s.integral,inferior:inf(-1),superior:inf(1)}}),Math.PI/Math.sqrt(2));
  cerca(calcular({...s,integral:{...s.integral,inferior:inf(1),superior:inf(-1)}}),-Math.PI/Math.sqrt(2));
  cerca(calcular(pedir("1/(x^4+1)",fin(0),inf(1))),Math.PI/(2*Math.sqrt(2)));
 });
 test("polos y colas divergentes nunca se cancelan por valor principal",()=>{
  for(const f of ["1/x","1/x^2","x/(x^2+1)"]){const s=pedir(f),v=calcular({...s,integral:{...s.integral,inferior:inf(-1),superior:inf(1)}});igual(v.tipo,"divergente");}
  igual(calcular(pedir("1/(x-1)",fin(0),fin(1))).tipo,"divergente");
 });
 test("agujeros originales removibles conservan su convergencia impropia",()=>{
  const v=calcular(pedir("(x-1)/((x-1)*(x^2+1))",fin(0),fin(2)));assert(v.tipo==="valor");igual(v.integral.convergencia.tipo,"impropia-convergente");cerca(v,Math.atan(2));
 });
 test("precisión final absoluta y relativa se comprueba sobre la suma",()=>{
  for(const bits of [1,32,128,512,1024]){const s=pedir("1/(x^2+1)",fin(0),fin(1),bits),v=calcular(s);assert(v.tipo==="valor");
   const w=v.superior.n*v.inferior.d-v.inferior.n*v.superior.d;assert((w<<BigInt(bits))<=v.superior.d*v.inferior.d);}
  const s=pedir("1/(x^2+1)");const {bitsAbsolutos:_b,...p}=s;assert(calcular({...p,bitsRelativos:64}).tipo==="valor");
  const z=pedir("x",fin(0),fin(0));const {bitsAbsolutos:_z,...q}=z;const v=calcular({...q,bitsRelativos:64});assert(v.tipo==="valor");igual(v.inferior.n,0n);
 });
 test("certificados alterados no pueden omitir términos, raíces o fases",()=>{
  const s=pedir("1/(x^3+2)"),v=calcular(s);
  const modificaciones:((v:any)=>void)[]=[w=>w.inferior=rac(5n),w=>w.superior=rac(-5n),w=>w.bitsAbsolutos=1,w=>w.contribuciones.pop(),
   w=>w.raices.raices.pop(),w=>w.raices.raices[0].radio=rac(0n),w=>w.integral.valor.racional=rac(7n),
   w=>w.contribuciones.find((c:any)=>c.tipo==="semiplano-superior").terminos.pop(),
   w=>w.contribuciones.find((c:any)=>c.tipo==="semiplano-superior").tipo="semiplano-inferior",
   w=>w.contribuciones.find((c:any)=>c.tipo==="semiplano-superior").terminos[0].certificado.real.inferior=rac(99n),
   w=>w.integral.convergencia.convencion="valor-principal",w=>w.raices.raices[0].centro.imaginaria=rac(0n),
   w=>w.contribuciones=null,w=>w.integral=null,w=>w.integral.valor=null,w=>w.integral.primitiva.hermite=null,w=>w.raices.factorizacion=null];
  for(const cambiar of modificaciones){const w=structuredClone(v);cambiar(w);assert(!verificarEvaluacionIntegralRaices(s,w,opciones));}
  const f=pedir("1/(x^4+1)"),p={...f,integral:{...f.integral,inferior:inf(-1),superior:inf(1)}},c=calcular(p);assert(c.tipo==="valor");
  const w=structuredClone(c);const a=w.contribuciones.find(c=>c.tipo==="semiplano-superior");assert(a?.tipo==="semiplano-superior");(a as {fase:unknown}).fase=null;assert(!verificarEvaluacionIntegralRaices(p,w,opciones));
  assert(!verificarEvaluacionIntegralRaices(pedir("1/(x^3+3)"),v,opciones));
 });
 test("permiso complejo explícito y estados de interrupción son obligatorios",()=>{
  const s=pedir("1/(x^3+2)");for(const q of [{...s,complejo:undefined},{...s,dominio:"complejo"},{...s,complejo:{...s.complejo,rama:"otra"}},{...s,bitsAbsolutos:0}])igual(evaluarIntegralRaices(q as never,opciones).estado,"entrada-invalida");
  igual(evaluarIntegralRaices(s,{cancelado:()=>true}).estado,"cancelado");igual(evaluarIntegralRaices(s,{presupuesto:{operaciones:10}}).estado,"presupuesto");
  let pasos=0;igual(evaluarIntegralRaices(s,{...opciones,cancelado:()=>++pasos>1000}).estado,"cancelado");
  igual(evaluarIntegralRaices(pedir("exp(x)"),opciones).estado,"no-soportado");
 });
 test("presentación redondea hacia fuera, sin igualdad con un punto medio",()=>{
  for(const [a,b,signo] of [[0,1,1],[1,0,-1]] as const){
   const s=pedir("1/(x^2+1)",fin(a),fin(b)),v=calcular(s);assert(v.tipo==="valor");
   const r=presentarEvaluacionIntegralRaices(s,v,opciones);assert(r.estado==="calculado");igual(r.valor.forma,"encierro");
   igual(r.valor.texto,signo===1?"[0.785398,0.785399]":"[-0.785399,-0.785398]");
   const c=r.valor.cotas;assert(c.inferior.n*v.inferior.d<=v.inferior.n*c.inferior.d&&c.superior.n*v.superior.d>=v.superior.n*c.superior.d);
   const roto={...v,inferior:rac(9n)};igual(presentarEvaluacionIntegralRaices(s,roto,opciones).estado,"entrada-invalida");
  }
  const s=pedir("x"),v=calcular(s),p=presentarEvaluacionIntegralRaices(s,v,opciones);assert(p.estado==="calculado");igual(p.valor.forma,"exacta");igual(p.valor.texto,"1/2");
 });
 test("el consumidor textual vuelve a comprobar el certificado y la fuente original",()=>{
  const s=pedir("1/(x^3+2)"),v=calcular(s);assert(v.tipo==="valor");
  const r=evaluarValorIntegralRaicesTexto("1/(x^3+2)","0","1",v.integral,{bitsAbsolutos:32},{reloj:()=>0});
  assert(r.estado==="calculado");igual(r.valor.presentacion.texto,"[0.450822,0.450823]");
  igual(evaluarValorIntegralRaicesTexto("1/(x^3+3)","0","1",v.integral,{bitsAbsolutos:32},opciones).estado,"entrada-invalida");
  igual(evaluarValorIntegralRaicesTexto("1/(x^3+2)","1","2",v.integral,{bitsAbsolutos:32},opciones).estado,"entrada-invalida");
  igual(evaluarValorIntegralRaicesTexto("1/(x^3+2)","0","1",v.integral,{bitsAbsolutos:32},{cancelado:()=>true}).estado,"cancelado");
 });
 test("el consumidor numérico y textual conserva un pico racional estrecho sin tratarlo como cero",()=>{
  for(const e of [40,80]){
   const f=`1/(x^2+3/${1n<<BigInt(e)})`,p=pedir(f),r=evaluarIntegralRaices(p,{reloj:()=>0});
   assert(r.estado==="calculado",r.estado==="calculado"?"":r.motivo);const v=r.valor;
   assert(v.tipo==="valor"&&v.integral.tipo==="valor");assert(v.inferior.n>0n,"valor real grande positivo");
   assert(verificarEvaluacionIntegralRaices(p,v,{reloj:()=>0}),"certificado completo bajo presupuesto productivo");
   const t=evaluarValorIntegralRaicesTexto(f,"0","1",v.integral,{bitsAbsolutos:32},{reloj:()=>0});
   assert(t.estado==="calculado",t.estado==="calculado"?"":t.motivo);igual(t.valor.presentacion.forma,"encierro");
   assert(t.valor.evaluacion.inferior.n>0n,"ningún subdesbordamiento introduce cero");
  }
 });
 test("un polo diminuto interior sigue siendo divergente aunque una cuadratura lo pierda",()=>{
  for(const e of [40,80,200])igual(calcular(pedir(`1/(x^2-3*2^-${e})`)).tipo,"divergente");
 });
 test("ningún certificado publicado comparte constantes racionales mutables",()=>{
  for(const f of ["x","1/(x^3+2)","1/x"]){
   const s=pedir(f),v=calcular(s),vistos=new Set<object>();
   const recorrer=(a:unknown)=>{assert(a!==CERO&&a!==UNO,"referencia a una constante mutable global");
    if(a&&typeof a==="object"&&!vistos.has(a)){vistos.add(a);for(const h of Object.values(a))recorrer(h);}};
   recorrer(v);
   if(v.tipo==="valor"){
    (v.integral.primitiva.hermite.racional.denominador[0] as {n:bigint}).n=77n;
    assert(!verificarEvaluacionIntegralRaices(s,v,opciones));
    const fresco=calcular(s);assert(fresco.tipo==="valor");igual(fresco.integral.primitiva.hermite.racional.denominador[0].n,1n);
   }
   igual(CERO.n,0n);igual(UNO.n,1n);
  }
 });
});
