import {type Racional,negado} from "../../math/racional";
import {RecursosExactos,FalloProveedor,bits as bitsEntero} from "../transformar/exactos/recursos";
export interface IntervaloReal {readonly inferior:Racional;readonly superior:Racional}
/** A transient uncertainty requests more precision; it is never a domain proof. */
export class Refinar extends Error {}
const UNO:Racional=/* @__PURE__ */Object.freeze({n:1n,d:1n});
const igual=(a:Racional,b:Racional):boolean=>a.n===b.n&&a.d===b.d;
const fuera=(motivo:string):never=>{throw new FalloProveedor("no-soportado",motivo);};
export const intervalo=(q:Racional):IntervaloReal=>({inferior:q,superior:q});
/** Scheduling hint from an already computed final enclosure, never a proof.
 * Exact bit lengths bound the width/tolerance ratio without cross-products or
 * floating logarithms. Relative magnitude is a proved minimum over the whole
 * enclosure; mixed precision uses the more permissive tolerance. Generation
 * and independent final-width checking still decide acceptance. If magnitude
 * is unresolved, retain geometric refinement rather than infer zero. */
export function siguientePrecision(bits:number,p:{readonly bitsAbsolutos?:number;readonly bitsRelativos?:number},
 intervalos:readonly IntervaloReal[],r:RecursosExactos):number {
 r.paso();let ancho:Racional={n:0n,d:1n},magnitud:Racional={n:0n,d:1n};
 for(const a of intervalos){
  const w=r.suma(a.superior,negado(a.inferior)),m=a.inferior.n>0n?a.inferior:a.superior.n<0n?negado(a.superior):{n:0n,d:1n};
  if(r.comparar(w,ancho)>0)ancho=w;if(r.comparar(m,magnitud)>0)magnitud=m;
 }
 const cotas:number[]=[];
 if(ancho.n>0n){
  const escala=bitsEntero(ancho.n)-bitsEntero(ancho.d);
  if(p.bitsAbsolutos!==undefined)cotas.push(escala+p.bitsAbsolutos+1);
  if(p.bitsRelativos!==undefined&&magnitud.n>0n)
   cotas.push(escala+bitsEntero(magnitud.d)-bitsEntero(magnitud.n)+p.bitsRelativos+2);
 }
 return Math.min(2048,cotas.length?bits+Math.max(24,Math.min(...cotas)+16):Math.max(bits+24,2*bits));
}
export function suma(a:IntervaloReal,b:IntervaloReal,r:RecursosExactos):IntervaloReal {
  return {inferior:r.suma(a.inferior,b.inferior),superior:r.suma(a.superior,b.superior)};
}
export function producto(a:IntervaloReal,b:IntervaloReal,r:RecursosExactos):IntervaloReal {
  r.reservar(4);
  // Choose extremal products by signs before creating fractions. Comparing all
  // four unreduced products needlessly doubles bigint size near a pole.
  const al=a.inferior,ah=a.superior,bl=b.inferior,bh=b.superior;
  const par=(x:Racional,y:Racional,u:Racional,v:Racional):IntervaloReal=>({inferior:r.producto(x,y),superior:r.producto(u,v)});
  if(al.n>=0n)return bl.n>=0n?par(al,bl,ah,bh):bh.n<=0n?par(ah,bl,al,bh):par(ah,bl,ah,bh);
  if(ah.n<=0n)return bl.n>=0n?par(al,bh,ah,bl):bh.n<=0n?par(ah,bh,al,bl):par(al,bh,al,bl);
  if(bl.n>=0n)return par(al,bh,ah,bh);
  if(bh.n<=0n)return par(ah,bl,al,bl);
  const l=r.producto(al,bh),m=r.producto(ah,bl),u=r.producto(al,bl),v=r.producto(ah,bh);
  return {inferior:r.comparar(l,m)<0?l:m,superior:r.comparar(u,v)>0?u:v};
}
export function sinCero(a:IntervaloReal):void {
  if(a.inferior.n<=0n&&a.superior.n>=0n) {
    if(!a.inferior.n&&!a.superior.n)return fuera("división o potencia indefinida en cero");
    throw new Refinar();
  }
}
export function positivo(a:IntervaloReal):void {
  if(a.superior.n<=0n)return fuera("logaritmo real requiere argumento positivo");
  if(a.inferior.n<=0n)throw new Refinar();
}
export function inverso(a:IntervaloReal,r:RecursosExactos):IntervaloReal {
  sinCero(a);return {inferior:r.cociente(UNO,a.superior),superior:r.cociente(UNO,a.inferior)};
}
/** Bound denominator growth after each composed operation with directed dyadic
 * rounding. Exact rational leaves and exact arithmetic remain singletons. */
export function redondear(a:IntervaloReal,bits:number,r:RecursosExactos):IntervaloReal {
  if(igual(a.inferior,a.superior))return a;
  r.comprobarBits(bits+1);const escala=1n<<BigInt(bits);
  const extremo=(q:Racional,superior:boolean):Racional=>{
    const n=r.multiplicarEnteros(q.n,escala),t=n/q.d,resto=n%q.d;
    return r.racional(t+(superior&&resto>0n?1n:!superior&&resto<0n?-1n:0n),escala);
  };
  return {inferior:extremo(a.inferior,false),superior:extremo(a.superior,true)};
}
