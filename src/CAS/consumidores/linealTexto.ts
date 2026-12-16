import {leerEntradaSimbolica} from "../io/leer/latex";
import {resta,simbolo,type Expresion} from "../nucleo/expresion";
import {extraerSistemaLineal,resolverLinealExacto,verificarLinealExacto,type ResultadoLinealExacto} from "../algebra/lineal";
import {RecursosExactos,FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

export type ResultadoLinealTexto=
  | {readonly estado:"verificada";readonly resultado:Extract<ResultadoLinealExacto,{estado:"demostrada"}>;
      readonly proveedor:"resolverLinealExacto";readonly verificador:"verificarLinealExacto"}
  | {readonly estado:"conservar";readonly motivo:string};
function ecuacion(texto:string):Expresion|null {
  const partes=texto.split("=");if(partes.length>2)return null;
  const leer=(s:string)=>leerEntradaSimbolica(s,"lmath")?.expresion??null;
  const a=partes.length===1?simbolo("y"):leer(partes[0]),b=leer(partes[partes.length-1]);
  return a&&b?resta(a,b):null;
}
/** Adaptador de las dos curvas reales del plugin. Lee el original antes de
 * simplificar, admite solo formas afines totales sobre Q y comparte un límite
 * síncrono pequeño entre extracción, generación y comprobación. */
export function resolverLinealTexto(a:string,b:string,opciones:OpcionesExactas={}):ResultadoLinealTexto {
  const conservar=(motivo:string):ResultadoLinealTexto=>({estado:"conservar",motivo});
  if(a.length+b.length>4096)return conservar("texto fuera del presupuesto del adaptador");
  try {
    const recursos=new RecursosExactos({...opciones,presupuesto:{milisegundos:plazoSeguridad(10),operaciones:20000,celdas:12000,...opciones.presupuesto}}),opt={recursos},A=ecuacion(a),B=ecuacion(b);
    recursos.paso(0);if(!A||!B)return conservar("lectura fuera de la notación admitida");
    const e=extraerSistemaLineal([A,B],["x","y"],opt);
    if(e.estado!=="extraido")return conservar(`${e.estado}: ${e.motivo}`);
    const r=resolverLinealExacto(e.matriz,e.independientes,opt);
    if(r.estado!=="demostrada")return conservar(`${r.estado}: ${r.motivo}`);
    if(!verificarLinealExacto(e.matriz,e.independientes,r,opt))return conservar("certificado de filas rechazado");
    recursos.paso(0);return {estado:"verificada",resultado:r,proveedor:"resolverLinealExacto",verificador:"verificarLinealExacto"};
  }catch(e){if(e instanceof FalloProveedor)return conservar(`${e.estado}: ${e.motivo}`);throw e;}
}
