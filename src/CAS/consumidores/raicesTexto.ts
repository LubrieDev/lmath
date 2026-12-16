import {leerEntradaSimbolica} from "../io/leer/latex";
import {resolverRaicesReales,type PeticionRaicesReales} from "../numeros/raicesReales";
import {presentarRaicesReales,type PresentacionRaicesReales} from "../presentacion/raicesReales";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {type OpcionesExactas,FalloProveedor} from "../transformar/exactos/recursos";
import {reducirCerosElementales,verificarCerosElementales} from "./cerosElementales";
/** Productive analysis adapter. Search range is fixed and visibly declared,
 * independent of the viewport; coefficients remain the substituted exact text.
 * Generation, independent checking and presentation share one resource session. */
export function resolverRaicesTexto(source:string,opciones:OpcionesExactas={}):ResultadoExacto<PresentacionRaicesReales> {
  return conRecursos(opciones,q=>{
    if(typeof source!=="string"||source.length>1024)throw new FalloProveedor("no-soportado","fuente de raíces fuera del fragmento productivo");
    const e=leerEntradaSimbolica(source,"lmath");if(!e)throw new FalloProveedor("entrada-invalida","notación de raíces no admitida");
    const reduccion=reducirCerosElementales(e.expresion,{recursos:q.r});
    if(reduccion.estado!=="calculado")throw new FalloProveedor(reduccion.estado,reduccion.motivo);
    if(!verificarCerosElementales(e.expresion,reduccion.valor,{recursos:q.r})){q.r.paso(0);throw new FalloProveedor("entrada-invalida","reducción de ceros no verificada");}
    const p:PeticionRaicesReales={dominio:"real",expresion:reduccion.valor.reducida,variable:"x",intervalo:{inferior:{n:-10n,d:1n},superior:{n:10n,d:1n}},bitsAbsolutos:32};
    const v=resolverRaicesReales(p,{recursos:q.r});if(v.estado!=="calculado")throw new FalloProveedor(v.estado,v.motivo);
    const r=presentarRaicesReales(p,v.valor,{recursos:q.r});if(r.estado!=="calculado")throw new FalloProveedor(r.estado,r.motivo);
    // A zero-set equivalence does not in general preserve multiplicities.
    return reduccion.valor.pasos.length?{...r.valor,raices:r.valor.raices.map(a=>({...a,multiplicidad:null}))}:r.valor;
  });
}
