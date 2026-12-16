import {type Racional,negado} from "../../math/racional";
import {RecursosExactos,FalloProveedor} from "../transformar/exactos/recursos";
import {type IntervaloReal,intervalo,suma,producto,inverso,redondear,Refinar} from "./intervalosReales";
export interface OraculoArgumentoReal {pi():IntervaloReal;atan(q:Racional):IntervaloReal}
/** atan2(y,x) in (-pi,pi], with the negative axis assigned +pi. The origin is
 * undefined; rectangles crossing the cut/origin are refined, never clipped.
 * Both source operands have already been evaluated before this theorem runs. */
export function argumentoRealEnIntervalos(y:IntervaloReal,x:IntervaloReal,bits:number,r:RecursosExactos,o:OraculoArgumentoReal):IntervaloReal {
  r.paso();const rnd=(v:IntervaloReal)=>redondear(v,bits+32,r);
  const menos=(v:IntervaloReal):IntervaloReal=>({inferior:negado(v.superior),superior:negado(v.inferior)});
  const atan=(v:IntervaloReal):IntervaloReal=>{const a=o.atan(v.inferior),b=v.inferior.n===v.superior.n&&v.inferior.d===v.superior.d?a:o.atan(v.superior);return {inferior:a.inferior,superior:b.superior};};
  if(x.inferior.n>0n)return rnd(atan(rnd(producto(y,inverso(x,r),r))));
  if(y.inferior.n>0n||y.superior.n<0n) {
    const v=atan(rnd(producto(x,inverso(y,r),r))),mitad=rnd(producto(o.pi(),intervalo(r.racional(1n,2n)),r));
    return rnd(suma(y.inferior.n>0n?mitad:menos(mitad),menos(v),r));
  }
  if(!y.inferior.n&&!y.superior.n) {
    if(x.superior.n<0n)return o.pi();
    if(!x.inferior.n&&!x.superior.n)throw new FalloProveedor("no-soportado","atan2 indefinido en el origen");
  }
  throw new Refinar();
}
