import {type Expresion} from "../nucleo/expresion";
import {RecursosExactos} from "../transformar/exactos/recursos";
import {compararRealesConRecursos} from "./evaluacionReal";

/** Bounded fallback for the actual sign/domain checker. It reuses the public
 * numerical evaluator's interval rules and independently checked witnesses,
 * while sharing cancellation, time and accounting with the symbolic caller. */
export function compararConstantesElementales(a:Expresion,b:Expresion,r:RecursosExactos):number|undefined {
  return compararRealesConRecursos(a,b,new RecursosExactos({recursos:r,presupuesto:{nodos:48,profundidad:12}}));
}
