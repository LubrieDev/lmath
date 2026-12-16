import {comoRadical,racionalDe,type Algebraico} from "../numeros/algebraico";
import type {Polinomio} from "../../math/polinomio";
import {type Expresion,literal,aplicacion,racional,suma,producto,potencia,entero} from "../nucleo/expresion";
import {CampoRaizReal} from "../algebra/campoAlgebraico";
import {polinomioComoExpresion} from "../algebra/operacionesExpresion";
import {encerrarCoordenadasAlgebraicas,type AproximacionAlgebraica} from "../algebra/sistemaPolinomico";
import {terminoEscalar,sustituirLibres,ErrorAmbito} from "../transformar/ambitos";
import {reducirCerosElementales,verificarCerosElementales} from "./cerosElementales";
import {conRecursos,extraerFraccion,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import {aNumero,negado,UNO} from "../../math/racional";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";
/** Same selected real algebraic generator for BOTH coordinates. Numeric
 * projection is separate; it never replaces these exact coordinate maps. */
export interface PuntoAlgebraicoReal {readonly raiz:Algebraico;readonly coordenadas:readonly [Polinomio,Polinomio]}
const acotadas=(o:OpcionesExactas):OpcionesExactas=>({...o,presupuesto:{...o.presupuesto,milisegundos:Math.min(plazoSeguridad(24),o.presupuesto?.milisegundos??plazoSeguridad(24)),operaciones:Math.min(40000,o.presupuesto?.operaciones??40000),celdas:Math.min(24000,o.presupuesto?.celdas??24000)}});
/** Materialization only; all algebraic claims belong to the owning checker.
 * General roots remain literals; the exact writer prints their defining interval. */
export function expresionesPuntoAlgebraico(v:PuntoAlgebraicoReal):readonly [Expresion,Expresion]{
 let t:Expresion;
 // Reuse existing closed forms only in constant-work admission: a linear
 // root or a binomial whose selected interval already fixes its sign. No
 // reconstruction, root search or refinement is performed by presentation.
 const q=v.raiz.polinomio.length===2?racionalDe(v.raiz):null;
 const r=q===null&&(v.raiz.a.n>=0n||v.raiz.b.n<0n)?comoRadical(v.raiz):null;
 if(q)t=racional(q);
 else if(r){const root=aplicacion(r.indice===2?"sqrt":"nthRoot",r.indice===2?[racional(r.radicando)]:[racional(r.radicando),entero(r.indice)]);t=r.signo<0?producto([entero(-1),root]):root;}
 else t=literal({clase:"algebraico",valor:v.raiz});
 const expresar=(q:Polinomio):Expresion=>suma(q.flatMap((a,i)=>a.n?[i===0?racional(a):producto([...(a.n===a.d?[]:[racional(a)]),i===1?t:potencia(t,entero(i))])]:[]));
 return [expresar(v.coordenadas[0]),expresar(v.coordenadas[1])];
}
export function proyectarPuntoAlgebraico(v:PuntoAlgebraicoReal,o:OpcionesExactas={}):ResultadoExacto<{readonly x:number;readonly y:number;readonly encierro:AproximacionAlgebraica}>{
 return conRecursos(acotadas(o),p=>{
  if(v.coordenadas.length!==2)throw new FalloProveedor("entrada-invalida","dos coordenadas");
  let campo:CampoRaizReal|undefined;
  const c=()=>campo??=new CampoRaizReal(v.raiz,p);
  const entradas=v.coordenadas.map(q=>p.entrada(q));
  // Affine maps need no quotient-field reduction. The existing coordinate
  // enclosure validates/isolate-checks the root itself. Construct its field
  // lazily only if a zero-containing enclosure still needs an equality proof.
  const qs=entradas.some(q=>q.length>2)?entradas.map(q=>c().entrada(q)):entradas;
  const ceros:(boolean|undefined)[]=qs.map(q=>q.length?undefined:true);
  for(const digitos of [16,32,64,128]){
   const r=encerrarCoordenadasAlgebraicas(v.raiz,qs,digitos,{recursos:p.r});if(r.estado!=="calculado")throw new FalloProveedor(r.estado,r.motivo);
   const exactas=r.valor.coordenadas;
   for(let i=0;i<2;i++)if(ceros[i]===undefined){
    const z=exactas[i];ceros[i]=!z.inferior.n&&!z.superior.n?true:z.inferior.n>0n||z.superior.n<0n?false:c().cero(qs[i]);
   }
   const medios=exactas.map((q,i)=>ceros[i]?p.r.racional(0n):p.r.cociente(p.r.suma(q.inferior,q.superior),p.r.racional(2n)));
   const precisas=exactas.every((q,i)=>ceros[i]||medios[i].n&&p.r.comparar(p.r.suma(q.superior,negado(q.inferior)),p.r.producto(p.r.racional(medios[i].n<0n?-medios[i].n:medios[i].n,medios[i].d),p.r.racional(1n,1000000000000n)))<=0);
   if(!precisas)continue;const [x,y]=medios.map(aNumero);
   if(!Number.isFinite(x)||!Number.isFinite(y)||!ceros[0]&&x===0||!ceros[1]&&y===0)throw new FalloProveedor("no-soportado","proyección fuera de binary64");
   return{x,y,encierro:r.valor};
  }
  return p.r.limite("precisión relativa de coordenadas");
 });
}
/** Exact membership of an original rational/preimage condition. Unknown syntax,
 * budget and cancellation remain typed, never numerical fallback proofs. */
export function comprobarPuntoAlgebraico(e:Expresion,v:PuntoAlgebraicoReal,o:OpcionesExactas={}):ResultadoExacto<boolean>{
 return conRecursos(acotadas(o),p=>{
  const c=new CampoRaizReal(v.raiz,p);if(v.coordenadas.length!==2)throw new FalloProveedor("entrada-invalida","dos coordenadas");
  let u;try{u=sustituirLibres(terminoEscalar(e),new Map(v.coordenadas.map((q,i)=>[i===0?"x":"y",terminoEscalar(polinomioComoExpresion(c.entrada(q),"LMATHROOT"))])),{nodos:p.r.p.nodos,profundidad:p.r.p.profundidad});}
  catch(e){if(e instanceof ErrorAmbito){if(e.motivo==="presupuesto")p.r.limite("pertenencia algebraica");throw new FalloProveedor("no-soportado",e.message);}throw e;}
  if(u.tipo!=="escalar")throw new FalloProveedor("no-soportado","condición no escalar");
  const r=reducirCerosElementales(u.expresion,{recursos:p.r});if(r.estado!=="calculado")throw new FalloProveedor(r.estado,r.motivo);
  if(!verificarCerosElementales(u.expresion,r.valor,{recursos:p.r})){p.r.paso(0);throw new FalloProveedor("no-soportado","preimagen no verificada");}
  const f=extraerFraccion(r.valor.reducida,"LMATHROOT",p);
  return !c.cero(f.denominador)&&!f.exclusiones.some(q=>c.cero(q))&&c.cero(f.numerador);
 });
}
/** Equality is proved in a common selected generator, including rational legacy
 * coordinates. Failure to prove equality must never merge nearby exact points. */
export function mismosPuntosAlgebraicos(a:PuntoAlgebraicoReal,b:PuntoAlgebraicoReal,o:OpcionesExactas={}):boolean{
 const r=conRecursos(acotadas(o),p=>{
  const c=new CampoRaizReal(a.raiz,p),t=[p.r.racional(0n),UNO];new CampoRaizReal(b.raiz,p);
  if(!c.cero(b.raiz.polinomio)||c.signo(c.resta(t,[b.raiz.a]))<=0||c.signo(c.resta(t,[b.raiz.b]))>0)return false;
  return a.coordenadas.length===2&&b.coordenadas.length===2&&a.coordenadas.every((q,i)=>c.iguales(c.entrada(q),c.entrada(b.coordenadas[i])));
 });return r.estado==="calculado"&&r.valor;
}
