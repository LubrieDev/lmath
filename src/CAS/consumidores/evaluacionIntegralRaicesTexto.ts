import {construirEvaluacionIntegralRaicesConRecursos,type EvaluacionIntegralRaices,type PeticionEvaluacionIntegralRaices} from "./evaluacionIntegralRaices";
import {type IntegralDefinidaRaices} from "./integralDefinidaRaices";
import {peticionIntegralTextoRacional,opcionesTextoRacional} from "./racionalTexto";
import {LIMITES_INTEGRAL_DEFINIDA_TEXTO} from "./integralDefinidaTexto";
import {presentarEvaluacionIntegralRaices,type PresentacionEvaluacionIntegralRaices} from "../presentacion/evaluacionIntegralRaices";
import {type PrecisionEvaluacionReal} from "../numeros/evaluacionReal";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
export interface EvaluacionIntegralRaicesTexto {
 readonly evaluacion:Extract<EvaluacionIntegralRaices,{tipo:"valor"}>;
 readonly presentacion:PresentacionEvaluacionIntegralRaices;
}
/** Compose a supplied exact integral with its ORIGINAL bounded text. It is
 * independently checked before reuse; the presenter replays the full numeric
 * certificate once, in the same session. No curve oracle receives complex AST. */
export function evaluarValorIntegralRaicesTexto(texto:string,inferior:string,superior:string,
 previa:Extract<IntegralDefinidaRaices,{tipo:"valor"}>,precision:PrecisionEvaluacionReal,
 opciones:OpcionesExactas={}):ResultadoExacto<EvaluacionIntegralRaicesTexto> {
 return conRecursos(opcionesTextoRacional(opciones,LIMITES_INTEGRAL_DEFINIDA_TEXTO),p=>{
  const integral=peticionIntegralTextoRacional(texto,inferior,superior,p),s:PeticionEvaluacionIntegralRaices={
   dominio:"real",complejo:{dominio:"complejo",rama:"principal",norma:"maximo"},integral,...precision};
  const v=construirEvaluacionIntegralRaicesConRecursos(s,p.r,previa);
  if(v.tipo!=="valor")throw new FalloProveedor("entrada-invalida","se esperaba un valor de integral convergente");
  const presentacion=presentarEvaluacionIntegralRaices(s,v,{recursos:p.r});
  if(presentacion.estado!=="calculado")throw new FalloProveedor(presentacion.estado,presentacion.motivo);
  return {evaluacion:v,presentacion:presentacion.valor};
 });
}
