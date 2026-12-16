import {type Racional,negado} from "../../math/racional";
import {type PeticionEvaluacionCompleja,type EvaluacionCompleja,type RectanguloComplejo,verificarEvaluacionCompleja} from "../numeros/evaluacionCompleja";
import {iguales} from "../numeros/aritmeticaCompleja";
import {type OpcionesExactas,FalloProveedor} from "../transformar/exactos/recursos";
import {conRecursos} from "../transformar/exactos/proveedores";
import {EscritorExacto,LIMITES_PRESENTACION,ErrorPresentacion} from "./latex";
export type PresentacionCompleja=
 | {readonly estado:"presentada";readonly forma:"exacta"|"encierro";readonly dominio:"complejo";readonly rama:"principal";readonly norma:"maximo";
    readonly texto:string;readonly latex:string;readonly cotas:RectanguloComplejo;readonly decimales?:number}
 | {readonly estado:"rechazada";readonly motivo:string};
/** A separate checked presentation gate. Singleton rational coordinates remain
 * exact. Otherwise it prints a rectangle with directed decimal endpoints,
 * never a single rounded value or an invented equality/precision claim. */
export function presentarEvaluacionCompleja(p:PeticionEvaluacionCompleja,v:EvaluacionCompleja,
 opciones:OpcionesExactas & {readonly decimales?:number}={}):PresentacionCompleja {
 const res=conRecursos(opciones,q=>{
  const r=q.r,d=opciones.decimales??12;
  if(!Number.isSafeInteger(d)||d<0||d>128)throw new FalloProveedor("entrada-invalida","decimales de presentación 0..128 requeridos");
  if(!verificarEvaluacionCompleja(p,v,{recursos:r})){r.paso(0);throw new FalloProveedor("entrada-invalida","resultado complejo no verificado");}
  const exacta=iguales(v.real.inferior,v.real.superior)&&iguales(v.imaginaria.inferior,v.imaginaria.superior),w=new EscritorExacto();
  const rac=(a:Racional)=>a.d===1n?a.n.toString():`${a.n}/${a.d}`;
  let texto:string,latex:string,cotas:RectanguloComplejo;
  if(exacta){
   const a=v.real.inferior,b=v.imaginaria.inferior,ab=b.n<0n?negado(b):b,sgn=b.n<0n?"-":"+",unidad=ab.n===1n&&ab.d===1n;
   texto=!b.n?rac(a):`${a.n?rac(a)+sgn:b.n<0n?"-":""}${unidad?"":rac(ab)+"*"}i`;
   latex=!b.n?w.racional(a):`${a.n?w.racional(a)+sgn:b.n<0n?"-":""}${unidad?"":w.racional(ab)}\\mathrm{i}`;
   cotas={real:{inferior:{...a},superior:{...a}},imaginaria:{inferior:{...b},superior:{...b}}};
  }else{
   r.comprobarBits(1+Math.ceil(d*3.322));const escala=10n**BigInt(d);
   const extremo=(a:Racional,alto:boolean):{q:Racional;texto:string}=>{
    const n=r.multiplicarEnteros(a.n,escala),t=n/a.d,resto=n%a.d,k=t+(alto&&resto>0n?1n:!alto&&resto<0n?-1n:0n),abs=k<0n?-k:k;
    r.paso();const digitos=abs.toString().padStart(d+1,"0"),s=(k<0n?"-":"")+(d?digitos.slice(0,-d)+"."+digitos.slice(-d):digitos);
    return {q:r.racional(k,escala),texto:s};
   };
   const ar=extremo(v.real.inferior,false),br=extremo(v.real.superior,true),ai=extremo(v.imaginaria.inferior,false),bi=extremo(v.imaginaria.superior,true);
   cotas={real:{inferior:ar.q,superior:br.q},imaginaria:{inferior:ai.q,superior:bi.q}};
   for(const k of ["real","imaginaria"] as const)if(r.comparar(cotas[k].inferior,v[k].inferior)>0||r.comparar(cotas[k].superior,v[k].superior)<0)
    throw new Error("presentación compleja: redondeo no dirigido");
   texto=`[${ar.texto}, ${br.texto}] + i*[${ai.texto}, ${bi.texto}]`;
   latex=`\\left[${ar.texto},${br.texto}\\right]+\\mathrm{i}\\left[${ai.texto},${bi.texto}\\right]`;
  }
  if(texto.length>LIMITES_PRESENTACION.caracteres||latex.length>LIMITES_PRESENTACION.caracteres)throw new ErrorPresentacion("presupuesto");
  return {estado:"presentada" as const,forma:exacta?"exacta" as const:"encierro" as const,dominio:"complejo" as const,rama:"principal" as const,norma:"maximo" as const,
   texto,latex,cotas,...(exacta?{}:{decimales:d})};
 });
 return res.estado==="calculado"?res.valor:{estado:"rechazada",motivo:res.motivo};
}
