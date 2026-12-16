import {type Racional} from "../../math/racional";
import {racional} from "../nucleo/expresion";
import {polinomioComoExpresion} from "../algebra/operacionesExpresion";
import {EscritorExacto,ErrorPresentacion} from "./latex";
import {RecursosExactos,type OpcionesExactas,FalloProveedor} from "../transformar/exactos/recursos";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {verificarRaicesReales,type PeticionRaicesReales,type BusquedaRaicesReales} from "../numeros/raicesReales";
import {type IntervaloReal} from "../numeros/intervalosReales";
import {comoExpresion} from "../numeros/forma";
import {aNumero} from "../../math/racional";
/** Extra mathematical knowledge already proved by the owning provider. The
 * local search interval must never masquerade as a global solution set. */
export type ResumenGlobalRaicesReales =
  | {readonly tipo:"finito";readonly valores:readonly string[];
      /** Lossless decimal numerator/denominator pairs, preserving JSON-safe
       * presentation without reparsing TeX or opening a new proof session. */
      readonly ordenRacional?:readonly (readonly [string,string])[]}
  | {readonly tipo:"periodico"}
  | {readonly tipo:"dominio";readonly latex:string;readonly todo:boolean};
export interface PresentacionRaicesReales {
  readonly intervalo:string;
  readonly completitud:"completa-en-intervalo"|"parcial";
  readonly raices:readonly {readonly intervalo:string;readonly multiplicidad:number|null;readonly aproximacion?:number}[];
  readonly intervalosDeCeros:readonly string[];
  readonly conjuntoExacto?:string;
  readonly regionesNoResueltas:number;
  readonly resumenGlobal?:ResumenGlobalRaicesReales;
}
/** Directed decimal text encloses the proved rational bounds. No equality with
 * a decimal midpoint is printed, and partial searches have no finite-set claim. */
function decimal(q:Racional,alto:boolean,r:RecursosExactos):string {
  const n=r.multiplicarEnteros(q.n,1000000n),t=n/q.d,resto=n%q.d;
  const k=t+(alto&&resto>0n?1n:!alto&&resto<0n?-1n:0n),a=(k<0n?-k:k).toString().padStart(7,"0");
  const dec=a.slice(-6).replace(/0+$/,"");r.reservar(a.length);
  return `${k<0n?"-":""}${a.slice(0,-6)}${dec?"."+dec:""}`;
}
function intervalo(a:IntervaloReal,r:RecursosExactos):string {
  const lo=decimal(a.inferior,false,r),hi=decimal(a.superior,true,r);
  return lo===hi?`\\left\\{${lo}\\right\\}`:`\\left[${lo},${hi}\\right]`;
}
export function presentarRaicesReales(p:PeticionRaicesReales,v:BusquedaRaicesReales,opciones:OpcionesExactas={}):ResultadoExacto<PresentacionRaicesReales> {
  return conRecursos(opciones,q=>{
    const r=q.r;if(!verificarRaicesReales(p,v,{recursos:r})) {r.paso(0);throw new FalloProveedor("entrada-invalida","raíces no verificadas para presentación");}
    try {
    const w=new EscritorExacto();
    // A zero interval asserts equality at EVERY point, unlike a root enclosure.
    // Outward decimal rounding would add points where the source may be undefined.
    const exacto=(a:IntervaloReal)=>`\\left[${w.expresion(racional(a.inferior))},${w.expresion(racional(a.superior))}\\right]`;
    const busqueda=exacto(p.intervalo);
    const raices=v.raices.map((a,k)=>{
      const n=aNumero(r.cociente(r.suma(a.inferior,a.superior),{n:2n,d:1n}));
      const proyectable=Number.isFinite(n)&&(n!==0||a.inferior.n===0n&&a.superior.n===0n);
      return{intervalo:intervalo(a,r),multiplicidad:v.metodo==="racional-sturm"?v.refinadas[k].multiplicidad:v.metodo==="periodica-elemental"?v.multiplicidad:
        v.regiones.some(z=>z.tipo==="raiz-unica"&&z.raiz.inferior.n===a.inferior.n&&z.raiz.inferior.d===a.inferior.d&&z.raiz.superior.n===a.superior.n&&z.raiz.superior.d===a.superior.d)?1:null,
        ...(proyectable?{aproximacion:n}:{})};
    });
    let conjuntoExacto:string|undefined;
    let resumenGlobal:ResumenGlobalRaicesReales|undefined;
    if(v.metodo==="periodica-elemental")resumenGlobal={tipo:"periodico"};
    if(v.metodo==="racional-sturm"&&!v.conjunto.intervalos.some(Boolean)){
      const formas=v.conjunto.criticos.filter((_,k)=>v.conjunto.puntos[k]).map(a=>{r.paso();return comoExpresion(a);});
      const valores=formas.map(a=>w.expresion(a));
      const qs=formas.map(e=>e.clase==="literal"&&e.numero.clase==="racional"?e.numero.valor:undefined);
      const ordenRacional=qs.every(q=>q&&q.n.toString(2).length<=2048&&q.d.toString(2).length<=2048)
        ?qs.map(q=>[q!.n.toString(),q!.d.toString()] as const):undefined;
      resumenGlobal={tipo:"finito",valores,...(ordenRacional?{ordenRacional}:{})};
    }
    if(v.metodo==="racional-sturm"&&v.conjunto.intervalos.some(Boolean)) {
      const agujeros=v.conjunto.criticos.filter((_,k)=>!v.conjunto.puntos[k]).map(a=>{
        if(a.polinomio.length===2)return w.racional(r.cociente({n:-a.polinomio[0].n,d:a.polinomio[0].d},a.polinomio[1]));
        return `\\operatorname{Root}\\left(${w.expresion(polinomioComoExpresion(a.polinomio,"t"))};\\left(${w.racional(a.a)},${w.racional(a.b)}\\right]\\right)`;
      });
      conjuntoExacto=busqueda+(agujeros.length?`\\setminus\\left\\{${agujeros.join(",")}\\right\\}`:"");
      resumenGlobal={tipo:"dominio",latex:"\\mathbb{R}"+(agujeros.length?`\\setminus\\left\\{${agujeros.join(",")}\\right\\}`:""),todo:agujeros.length===0};
    }
    const intervalosDeCeros=v.metodo==="intervalos-monotonia"?v.intervalosDeCeros.map(exacto):[];
    const regionesNoResueltas=v.metodo==="intervalos-monotonia"?v.regiones.filter(a=>a.tipo==="no-resuelta").length:0;
    const resultado={intervalo:busqueda,completitud:v.completitud,raices,intervalosDeCeros,...(conjuntoExacto?{conjuntoExacto}:{}),regionesNoResueltas,...(resumenGlobal?{resumenGlobal}:{})};
    w.texto(JSON.stringify(resultado));return resultado;
    }catch(e){if(e instanceof ErrorPresentacion)throw new FalloProveedor(e.motivo,"presentación de raíces fuera del límite");throw e;}
  });
}
