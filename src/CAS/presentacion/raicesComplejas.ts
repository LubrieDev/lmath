import {type PeticionRaicesComplejas,type RaicesComplejasCertificadas,verificarRaicesComplejas} from "../numeros/raicesComplejas";
import {type RectanguloComplejo} from "../numeros/aritmeticaCompleja";
import {type Racional} from "../../math/racional";
import {type OpcionesExactas,FalloProveedor} from "../transformar/exactos/recursos";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {EscritorExacto,LIMITES_PRESENTACION} from "./latex";
export interface PresentacionRaicesComplejas {
 readonly dominio:"complejo";readonly rama:"principal";readonly norma:"maximo";
 readonly completitud:"todas-las-raices-complejas";
 readonly raices:readonly {readonly forma:"exacta"|"encierro";readonly latex:string;readonly cotas:RectanguloComplejo;readonly multiplicidad:number}[];
}
/** Checked directed decimal rectangles. Membership is never replaced by an
 * equality to a midpoint. Exact rational point roots retain rational output. */
export function presentarRaicesComplejas(s:PeticionRaicesComplejas,v:RaicesComplejasCertificadas,opciones:OpcionesExactas & {readonly decimales?:number}={}):ResultadoExacto<PresentacionRaicesComplejas> {
 return conRecursos(opciones,p=>{
  const r=p.r,d=opciones.decimales??6;
  if(!Number.isSafeInteger(d)||d<0||d>128)throw new FalloProveedor("entrada-invalida","decimales 0..128 requeridos");
  if(!verificarRaicesComplejas(s,v,{recursos:r})){r.paso(0);throw new FalloProveedor("entrada-invalida","raíces complejas no verificadas");}
  const w=new EscritorExacto(),escala=10n**BigInt(d);r.comprobarBits(1+Math.ceil(d*3.322));let longitud=0;
  const extremo=(q:Racional,alto:boolean)=>{
   const n=r.multiplicarEnteros(q.n,escala),a=n/q.d,t=n%q.d,k=a+(alto&&t>0n?1n:!alto&&t<0n?-1n:0n),abs=k<0n?-k:k;
   const digitos=abs.toString().padStart(d+1,"0"),texto=(k<0n?"-":"")+(d?digitos.slice(0,-d)+"."+digitos.slice(-d):digitos);
   return {q:r.racional(k,escala),texto};
  };
  const raices=v.raices.map(a=>{
   r.paso();r.reservar(1);
   if(!a.radio.n){const latex=w.racional(a.centro.real);longitud+=latex.length;return {forma:"exacta" as const,latex,cotas:{real:a.real,imaginaria:a.imaginaria},multiplicidad:a.multiplicidad};}
   const ar=extremo(a.real.inferior,false),br=extremo(a.real.superior,true),ai=extremo(a.imaginaria.inferior,false),bi=extremo(a.imaginaria.superior,true);
   const latex=`\\left[${ar.texto},${br.texto}\\right]+\\mathrm{i}\\left[${ai.texto},${bi.texto}\\right]`;
   longitud+=latex.length;
   return {forma:"encierro" as const,latex,cotas:{real:{inferior:ar.q,superior:br.q},imaginaria:{inferior:ai.q,superior:bi.q}},multiplicidad:a.multiplicidad};
  });
  if(longitud>LIMITES_PRESENTACION.caracteres)throw new FalloProveedor("presupuesto","presentación compleja demasiado larga");
  return {dominio:"complejo",rama:"principal",norma:"maximo",completitud:"todas-las-raices-complejas",raices};
 });
}
