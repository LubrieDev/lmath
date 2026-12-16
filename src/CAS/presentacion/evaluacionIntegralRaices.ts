import {verificarEvaluacionIntegralRaices,type PeticionEvaluacionIntegralRaices,type EvaluacionIntegralRaices} from "../consumidores/evaluacionIntegralRaices";
import {type IntervaloReal} from "../numeros/intervalosReales";
import {type Racional} from "../../math/racional";
import {EscritorExacto} from "./latex";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
export interface PresentacionEvaluacionIntegralRaices {
 readonly forma:"exacta"|"encierro";readonly texto:string;readonly latex:string;readonly cotas:IntervaloReal;
}
/** Outward decimals are an enclosure. Only an exact rational singleton can
 * use equality. The full source-bound proof is checked before presentation. */
export function presentarEvaluacionIntegralRaices(s:PeticionEvaluacionIntegralRaices,v:EvaluacionIntegralRaices,
 opciones:OpcionesExactas & {readonly decimales?:number}={}):ResultadoExacto<PresentacionEvaluacionIntegralRaices> {
 return conRecursos(opciones,p=>{
  const r=p.r,d=opciones.decimales??6;
  if(!Number.isSafeInteger(d)||d<0||d>128)throw new FalloProveedor("entrada-invalida","decimales de integral 0..128 requeridos");
  if(v?.tipo!=="valor"||!verificarEvaluacionIntegralRaices(s,v,{recursos:r})){r.paso(0);throw new FalloProveedor("entrada-invalida","valor integral no verificado para presentación");}
  if(v.inferior.n===v.superior.n&&v.inferior.d===v.superior.d){
   const w=new EscritorExacto(),texto=v.inferior.d===1n?String(v.inferior.n):`${v.inferior.n}/${v.inferior.d}`;
   return {forma:"exacta",texto,latex:w.racional(v.inferior),cotas:{inferior:v.inferior,superior:v.superior}};
  }
  const escala=10n**BigInt(d);r.comprobarBits(1+Math.ceil(d*3.322));
  const extremo=(q:Racional,alto:boolean)=>{
   const n=r.multiplicarEnteros(q.n,escala),a=n/q.d,t=n%q.d,k=a+(alto&&t>0n?1n:!alto&&t<0n?-1n:0n),abs=k<0n?-k:k,
    digitos=abs.toString().padStart(d+1,"0"),texto=(k<0n?"-":"")+(d?digitos.slice(0,-d)+"."+digitos.slice(-d):digitos);
   r.reservar(texto.length);return {valor:r.racional(k,escala),texto};
  };
  const a=extremo(v.inferior,false),b=extremo(v.superior,true);
  return {forma:"encierro",texto:`[${a.texto},${b.texto}]`,latex:`\\left[${a.texto},${b.texto}\\right]`,cotas:{inferior:a.valor,superior:b.valor}};
 });
}
