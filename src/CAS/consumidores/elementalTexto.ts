import {type Expresion} from "../nucleo/expresion";
import {iguales} from "../nucleo/igualdad";
import {leerEntradaSimbolica} from "../io/leer/latex";
import {expresionExactaTexto} from "../presentacion/texto";
import {expresionExactaLatex,ErrorPresentacion} from "../presentacion/latex";
import {buscarTransformacion,type OpcionesBusqueda} from "../transformar/busqueda";
import {verificarTrayectoria,verificarCandidato,contextoValido} from "../transformar/verificar";
import {normalizarEstructural} from "../transformar/normalizar";
import {medirDatos} from "../transformar/ejecucion/datos";
import {TRANSFORMACIONES_GENERALES} from "../transformar/registro";
import {LEYES_ELEMENTALES} from "../transformar/elementales";
import {inferir} from "../transformar/inferencias";
import {inspeccionar,posiciones,enRuta,LIMITES_SIMBOLICOS,presupuestoAdmisible} from "../transformar/estructura";
import {type ContextoSimbolico,type PresupuestoSimbolico,type ResultadoTransformacion} from "../transformar/contrato";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

export const LIMITES_ELEMENTAL_TEXTO = /* @__PURE__ */ Object.freeze({
  milisegundos:plazoSeguridad(24),candidatos:96,expansiones:24,profundidad:8,ancho:4,nodos:96,profundidadAST:12,bits:1024,estados:48,crecimiento:4,bytesRetenidos:262144,
});
const transformaciones=/* @__PURE__ */ TRANSFORMACIONES_GENERALES.filter(t=>LEYES_ELEMENTALES.includes(t.ley)||["estructura","raiz-cuadrado","modulo-signo"].includes(t.ley));
const contexto:ContextoSimbolico={uso:"presentar",variable:"x",supuestos:[]};
export type ResultadoElementalTexto =
  | {readonly estado:"verificada";readonly texto:string;readonly latex:string;readonly expresion:Expresion;readonly trayectoria:ResultadoTransformacion;
      readonly proveedor:"buscarTransformacion"|"reescritura-directa";readonly verificador:"verificarTrayectoria"}
  | {readonly estado:"no-soportado"|"conservada";readonly motivo:string};

/** Exact real theorem adapter. Only a matching, domain-valid elementary rule
 * admits the source. Once admitted, interruption preserves the original instead
 * of silently falling back to unverified formal simplification. */
export function simplificarElementalTexto(texto:string,opciones:OpcionesBusqueda={},formato?:(texto:string)=>string):ResultadoElementalTexto {
  if(texto.length>512)return {estado:"no-soportado",motivo:"texto elemental grande"};
  const entrada=leerEntradaSimbolica(texto,"lmath");if(!entrada)return {estado:"no-soportado",motivo:"notación no admitida"};
  const presupuesto={...LIMITES_SIMBOLICOS,...opciones.presupuesto};
  if(!presupuestoAdmisible(presupuesto))return {estado:"conservada",motivo:"presupuesto inválido"};
  for(const k of Object.keys(LIMITES_ELEMENTAL_TEXTO) as (keyof PresupuestoSimbolico)[])presupuesto[k]=Math.min(presupuesto[k],LIMITES_ELEMENTAL_TEXTO[k]);
  if(!inspeccionar(entrada.expresion,presupuesto).valida)return {estado:"no-soportado",motivo:"fragmento elemental no admitido"};
  if(!contextoValido(contexto))throw new Error("Contexto interno inválido");
  const reloj=opciones.reloj??(()=>performance.now()),inicio=reloj();let ultimo=inicio;
  const ahora=()=>{const t=reloj();if(!Number.isFinite(t)||t<ultimo)throw new Error("Reloj no monótono");ultimo=t;return t;};
  const cancelado=()=>!!opciones.cancelado?.()||ahora()-inicio>=presupuesto.milisegundos;
  let admitida=false;
  for(const ruta of posiciones(entrada.expresion)) {
    if(cancelado())return {estado:"conservada",motivo:"admisión interrumpida"};
    const e=enRuta(entrada.expresion,ruta)!;
    for(const t of transformaciones)if(t.ley!=="estructura"&&t.coincide(e)&&inferir(e,t.ley,contexto,presupuesto)){admitida=true;break;}
    if(admitida)break;
  }
  if(!admitida)return {estado:"no-soportado",motivo:"sin identidad elemental aplicable"};
  const conservar=(motivo:string):ResultadoElementalTexto=>({estado:"conservada",motivo});
  const opt=()=>({presupuesto:{...presupuesto,milisegundos:Math.max(0,presupuesto.milisegundos-(ahora()-inicio))},reloj:ahora,cancelado});
  // Canonicalize admitted input deterministically before theorem search.
  // Otherwise equivalent arithmetic orders compete with the useful identity
  // for beam width/time. Retain source-bound steps and charge this prepass to
  // the same admission, state, retention and wall-clock budgets.
  const previa=normalizarEstructural(entrada.expresion,contexto,opt());
  if(previa&&previa.estado!=="normalizado")return conservar("normalización inicial incompleta");
  let retenidos=0;
  if(previa) {
    try {retenidos=medirDatos(previa,presupuesto.bytesRetenidos);}
    catch{return conservar("retención inicial agotada");}
  }
  const intentos=previa?.intentos??0,estadosPrevios=previa?.pasos.length??0;
  if(intentos>=presupuesto.candidatos||estadosPrevios>=presupuesto.estados)return conservar("presupuesto inicial agotado");
  // Removing a proved absolute value needs one theorem edge. When no further
  // elementary identity applies, avoid constructing a search frontier for an
  // already finished rewrite. Every edge and the final text still get checked.
  let directa:ResultadoTransformacion|undefined;
  const canonica=previa.expresion;
  if(canonica.clase==="aplicacion"&&["abs","sqrt"].includes(canonica.funcion)) {
    const ley = canonica.funcion === "sqrt" ? "raiz-cuadrado" as const : "modulo-signo" as const;
    const resultado=inferir(canonica,ley,contexto,presupuesto);
    if(resultado&&!iguales(resultado,canonica)&&!cancelado()) {
      let pendiente=false;
      for(const ruta of posiciones(resultado)) {
        if(cancelado()){pendiente=true;break;}
        const local=enRuta(resultado,ruta)!;
        for(const t of transformaciones)if(t.ley!=="estructura"&&t.coincide(local)) {
          const otro=inferir(local,t.ley,contexto,presupuesto);
          if(otro&&!iguales(otro,local)){pendiente=true;break;}
        }
        if(pendiente)break;
      }
      const propuesta={transformacion:ley,ley,ruta:[],resultado};
      const validacion=!pendiente?verificarCandidato(canonica,propuesta,contexto,presupuesto):undefined;
      if(validacion?.estado==="demostrada"&&!cancelado()) {
        const paso={origen:canonica,propuesta,evidencia:validacion.evidencia};let bytes:number;
        try {bytes=medirDatos(paso,presupuesto.bytesRetenidos-retenidos);}
        catch{return conservar("retención de reescritura directa agotada");}
        if(intentos+1<presupuesto.candidatos&&estadosPrevios+1<presupuesto.estados)
          directa={expresion:resultado,contexto,pasos:[paso],parada:"agotado",estadisticas:{candidatos:1,verificados:1,
            duplicados:0,rechazados:0,expansiones:1,estados:1,bytesRetenidos:bytes,fronteraMaxima:0,formasMaximas:1,milisegundos:ahora()-inicio}};
      }
    }
  }
  const buscada=directa??buscarTransformacion(previa?.expresion??entrada.expresion,contexto,{...opt(),transformaciones,
    presupuesto:{...opt().presupuesto,candidatos:presupuesto.candidatos-intentos,
      estados:presupuesto.estados-estadosPrevios,bytesRetenidos:presupuesto.bytesRetenidos-retenidos}});
  const r:ResultadoTransformacion=previa?{...buscada,pasos:[...previa.pasos,...buscada.pasos],
    estadisticas:{...buscada.estadisticas,candidatos:buscada.estadisticas.candidatos+intentos,
      verificados:buscada.estadisticas.verificados+estadosPrevios,estados:buscada.estadisticas.estados+estadosPrevios,
      bytesRetenidos:buscada.estadisticas.bytesRetenidos+retenidos}}:buscada;
  if(r.parada!=="agotado"||cancelado())return conservar(`búsqueda ${r.parada}`);
  if(!verificarTrayectoria(entrada.expresion,r,contexto,presupuesto)||cancelado())return conservar("trayectoria sin prueba completa");
  try {
    let salida=expresionExactaTexto(r.expresion);
    const original=normalizarEstructural(r.expresion,contexto,opt());
    if(original.estado!=="normalizado")return conservar("normalización incompleta");
    // A finished closed direct rewrite already has exact text and LaTeX.
    // Keep historical variable formatting, while avoiding the cold general
    // formatter on the certified numerical-sign path.
    let directaCerrada=!!directa;
    if(directaCerrada)for(const ruta of posiciones(r.expresion))if(enRuta(r.expresion,ruta)?.clase==="simbolo"){directaCerrada=false;break;}
    // Formatting is an optional proposal, always attempted on the same inputs:
    // whether it runs must not depend on how fast the machine got here (it used to
    // require that less than half of a 24-ms deadline had elapsed, which made the
    // published form depend on warm-up). The wall clock is only a safety net now
    // (`plazoSeguridad`); the mandatory checks below still run after it.
    if(formato&&!directaCerrada) {
      const candidata=formato(salida),leida=candidata.length<=65536?leerEntradaSimbolica(candidata,"lmath"):null;
      if(cancelado())return conservar("presentación interrumpida");
      if(leida) {
        const c=normalizarEstructural(leida.expresion,contexto,opt());
        if(c.estado==="normalizado"&&iguales(original.expresion,c.expresion))salida=candidata;
      }
    }
    const vuelta=leerEntradaSimbolica(salida,"lmath");if(!vuelta)return conservar("texto ilegible");
    const v=normalizarEstructural(vuelta.expresion,contexto,opt());
    if(v.estado!=="normalizado"||!iguales(original.expresion,v.expresion)||cancelado())return conservar("texto sin identidad estructural");
    const latex=expresionExactaLatex(r.expresion);if(cancelado())return conservar("LaTeX interrumpido");
    return {estado:"verificada",texto:salida,latex,expresion:r.expresion,trayectoria:r,proveedor:directa?"reescritura-directa":"buscarTransformacion",verificador:"verificarTrayectoria"};
  }catch(e){if(e instanceof ErrorPresentacion)return conservar(`presentación ${e.motivo}`);throw e;}
}
