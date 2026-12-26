import type { ResultadoInterrumpidoWorker,PresentacionRaicesReales,PresentacionEvaluacionIntegralRaices,IntervaloReal } from "../../CAS/api";
import type { ResultadoArea, EtiquetaArea } from "../../engine/analysis/areaBajoRama";
import type { FalloCuadraturaResultado } from "../../engine/analysis/cuadratura";
import type { ResultadoBloque, NotablesImplicita } from "../../CAS/api-legado";
import { APARTADOS, AVISOS, CUADRICAS, REGLAS, REGLAS_ESPACIO, type Paso } from "../../desarrollo/contratos";
import { esCalculada, type Calculada } from "../../cuaderno/contratos";
import { esVistaAlgoritmo, type VistaAlgoritmo } from "../../algoritmo/contratos";
import { esVistaEdo, type VistaEdo } from "../../diferenciales/contratos";
import { esEstudioCampo, type EstudioCampo } from "../../vector/estudioCampo";
import { esVistaTensor, type VistaTensor } from "../../tensores/contratos";
import { esRespuestaCalculadora, type RespuestaCalculadora } from "../../calculadora/contratos";
import { ROTULOS_EXAMEN, type Examen } from "../../espacio/examen/contratos";
type Racional=IntervaloReal["inferior"];

/** Host presentation is a consumer of the CAS, not a kernel operation. The
 * original substituted source is the complete cache/ownership identity.
 *  `sistema-panel`: las ecuaciones del ⓘ de _system, ya sustituidas, una por línea.
 *  `desarrollo-panel`: el modo del bloque en la primera línea y, debajo, sus ecuaciones ya sustituidas.
 *  `notables-panel`: la ecuación de una curva implícita del ⓘ de _graph, ya sustituida.
 *  `espacio-panel`: la caja de _graph3d en la primera línea y, debajo, el bloque ya sustituido.
 *  `cuaderno-panel`: una línea de _algebra.
 *  `algoritmo`: un bloque `_algorithm` entero, con su hoja y la traza de sus pasos.
 *  `tensor`: un bloque `_tensor` entero. `edo`: un bloque `_ode` con los parámetros ya puestos.
 *  `calculadora`: lo escrito en la calculadora con sus nombres y su unidad, en JSON.
 *  `derivada-panel`: las ecuaciones de _derivate, ya sustituidas, una por línea. */
/** Todas las raíces reales, escritas; las que no tienen forma cerrada llevan su `≈`. */
export interface RaicesExactas { readonly valores: readonly string[]; readonly aproximadas: readonly number[]; /** 0 en las que no se repiten. */ readonly periodos: readonly number[]; /** Con él, intervalos enteros: `x ≥ 0`. */ readonly conjunto?: string }
export interface PuntoExacto { readonly x: number; readonly latex: readonly [string, string] }
export type TipoTrabajoCASHost = "integral-panel"|"raices-panel"|"sistema-panel"|"notables-panel"|"desarrollo-panel"|"espacio-panel"|"cuaderno-panel"|"derivada-panel"|"calculadora"|"algoritmo"|"tensor"|"edo"|"campo";
export const TIPOS_TRABAJO_CAS_HOST: readonly TipoTrabajoCASHost[] = ["integral-panel","raices-panel","sistema-panel","notables-panel","desarrollo-panel","espacio-panel","cuaderno-panel","derivada-panel","calculadora","algoritmo","tensor","edo","campo"];
export interface TrabajoCASHost { readonly tipo: TipoTrabajoCASHost; readonly source: string }
export interface VistaIntegralHost {
  readonly proyeccionRaices?: (IntervaloReal & {readonly estado:"calculado";readonly bitsAbsolutos:32;
    readonly metodo:"suma-de-raices-con-rangos-y-fases-verificados";readonly presentacion:PresentacionEvaluacionIntegralRaices}) |
    {readonly estado:"presupuesto"|"cancelado"|"no-soportado"|"entrada-invalida";readonly motivo:string};
  readonly operador: string;
  readonly resultado: string;
  readonly area: ResultadoArea | null;
  readonly cuerpo: string | null;
  readonly conector: string;
  readonly garantia: "racional-verificada" | "cuadrado-afin-verificado" | "cola-elemental-verificada" | "compatibilidad" | "entrada-incompleta";
}
export type ResultadoCASHost = (ResultadoInterrumpidoWorker & { readonly numerica?: FalloCuadraturaResultado })
  | { readonly estado: "entrada-invalida"; readonly motivo: string; readonly numerica?: FalloCuadraturaResultado; readonly etiquetaEntrada?: EtiquetaArea }
  | { readonly estado: "no-soportado" | "precision"; readonly motivo: string; readonly numerica?: FalloCuadraturaResultado }
  | { readonly estado: "terminado"; readonly tipo: "integral-panel"; readonly source: string;
      readonly vista: VistaIntegralHost;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"raices-panel";readonly source:string;
      readonly vista:PresentacionRaicesReales; readonly exactas?:RaicesExactas; readonly estacionarios?:readonly PuntoExacto[]; readonly enCero?:string;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"sistema-panel";readonly source:string;
      readonly vista:ResultadoBloque;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"notables-panel";readonly source:string;
      readonly vista:NotablesImplicita|null;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"desarrollo-panel";readonly source:string;
      readonly vista:readonly Paso[];
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"espacio-panel";readonly source:string;
      readonly vista:Examen;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"cuaderno-panel";readonly source:string;
      readonly vista:Calculada;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"calculadora";readonly source:string;
      readonly vista:RespuestaCalculadora;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"algoritmo";readonly source:string;
      readonly vista:VistaAlgoritmo;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"tensor";readonly source:string;
      readonly vista:VistaTensor;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"campo";readonly source:string;
      readonly vista:EstudioCampo;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"edo";readonly source:string;
      readonly vista:VistaEdo | null;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } }
  | { readonly estado:"terminado";readonly tipo:"derivada-panel";readonly source:string;
      readonly vista:string;
      readonly diagnostico: { readonly proveedor: string; readonly verificador: string } };
export interface SesionCASHost {
  ejecutar(trabajo: TrabajoCASHost): Promise<ResultadoCASHost>;
  cancelar(): void;
  cerrar(): void;
}

const cadenas = (v: unknown): boolean => v === undefined || Array.isArray(v) && v.length <= 32 && v.every((s) => typeof s === "string" && s.length <= 4096);
const REGLAS_VALIDAS: readonly string[] = [...REGLAS, ...REGLAS_ESPACIO];
const unaDe = (lista: readonly unknown[], v: unknown): boolean => v === undefined || lista.includes(v);
const esPaso = (p: unknown): boolean => {
  if (!p || typeof p !== "object") return false;
  const { tex, reglas, formulas, aviso, apartado, figura } = p as Record<string, unknown>;
  return typeof tex === "string" && tex.length <= 32768 && cadenas(formulas) && cadenas(reglas) && ((reglas ?? []) as string[]).every((r) => REGLAS_VALIDAS.includes(r)) &&
    unaDe(AVISOS, aviso) && unaDe(APARTADOS, apartado) && unaDe(CUADRICAS, figura);
};
const esTexto = (v: unknown): boolean => v === undefined || typeof v === "string" && v.length <= 32768;
const esDato = (d: unknown): boolean => esRegistro(d) && unaDe(ROTULOS_EXAMEN, d.rotulo) && esTexto(d.tex) && esTexto(d.valor) && unaDe(CUADRICAS, d.figura) && unaDe(AVISOS, d.aviso);
const esExamen = (v: unknown): boolean => esRegistro(v) && esLista(v.pasos) && v.pasos.length <= 1024 && v.pasos.every(esPaso) &&
  esLista(v.marcas) && v.marcas.length <= 1024 && v.marcas.every((p) => esLista(p) && p.length === 3 && p.every((n) => typeof n === "number" && Number.isFinite(n))) &&
  esLista(v.secciones) && v.secciones.length <= 512 && v.secciones.every((s) => esRegistro(s) && ["objeto", "tangente", "pareja"].includes(s.clase as string) &&
    contador(s.indice) && esTexto(s.titulo) && esLista(s.datos) && s.datos.length <= 256 && s.datos.every(esDato));

/** Validate the transport boundary before a malformed response reaches the UI.
 * This validates presentation shape/identity, not mathematical certificates. */
export function validarResultadoCASHost(r: unknown, trabajo: TrabajoCASHost): r is ResultadoCASHost {
  if (!r || typeof r !== "object") return false;
  const v = r as Record<string, unknown>;
  if (v.estado !== "terminado") return ["presupuesto", "cancelado", "obsoleto", "error", "entrada-invalida", "no-soportado", "precision"]
    .includes(v.estado as string) && typeof v.motivo === "string" && (v.numerica === undefined ||
      validarFalloNumerico(v.numerica) && v.numerica.estado === v.estado) &&
      (v.etiquetaEntrada === undefined || v.estado === "entrada-invalida" && trabajo.tipo === "integral-panel" &&
        esRegistro(v.etiquetaEntrada) && v.etiquetaEntrada.tipo === "etiqueta" &&
        ["Indefinida", "Indeterminada"].includes(v.etiquetaEntrada.etiqueta as string) &&
        typeof v.etiquetaEntrada.detalle === "string" && v.etiquetaEntrada.detalle.length <= 4096);
  if (v.tipo === "notables-panel" && v.tipo === trabajo.tipo && v.source === trabajo.source && esRegistro(v.diagnostico) &&
    typeof v.diagnostico.proveedor === "string" && typeof v.diagnostico.verificador === "string")
    return v.vista === null || esRegistro(v.vista) && (v.vista.enZona === undefined || typeof v.vista.enZona === "boolean") && [v.vista.conjuntoX, v.vista.conjuntoY].every(esTexto) && validarResultadoBloque(v.vista.raices) &&
      validarResultadoBloque(v.vista.interseccionesY) && (v.vista.vertices === null || validarResultadoBloque(v.vista.vertices)) &&
      (v.vista.singulares === null || validarSingulares(v.vista.singulares));
  if (v.tipo === "desarrollo-panel" && v.tipo === trabajo.tipo && v.source === trabajo.source) return esLista(v.vista) && v.vista.length <= 256 && v.vista.every(esPaso);
  if (v.tipo === "espacio-panel" && v.tipo === trabajo.tipo && v.source === trabajo.source) return esExamen(v.vista);
  if (v.tipo === "cuaderno-panel" && v.tipo === trabajo.tipo && v.source === trabajo.source) return esCalculada(v.vista);
  if (v.tipo === "calculadora" && v.tipo === trabajo.tipo && v.source === trabajo.source) return esRespuestaCalculadora(v.vista);
  if (v.tipo === "algoritmo" && v.tipo === trabajo.tipo && v.source === trabajo.source) return esVistaAlgoritmo(v.vista);
  if (v.tipo === "tensor" && v.tipo === trabajo.tipo && v.source === trabajo.source) return esVistaTensor(v.vista);
  if (v.tipo === "campo" && v.tipo === trabajo.tipo && v.source === trabajo.source) return esEstudioCampo(v.vista, esDato, esPaso);
  if (v.tipo === "edo" && v.tipo === trabajo.tipo && v.source === trabajo.source) return v.vista === null || esVistaEdo(v.vista);
  if (v.tipo === "derivada-panel" && v.tipo === trabajo.tipo && v.source === trabajo.source) return typeof v.vista === "string" && v.vista.length <= 32768;
  if (v.tipo !== trabajo.tipo || v.source !== trabajo.source || !v.vista || typeof v.vista !== "object" ||
    !v.diagnostico || typeof v.diagnostico !== "object") return false;
  const p = v.vista as Record<string, unknown>, d = v.diagnostico as Record<string, unknown>;
  if(typeof d.proveedor!=="string"||typeof d.verificador!=="string")return false;
  if(v.tipo==="sistema-panel")return validarResultadoBloque(p);
  if(v.tipo==="raices-panel")return typeof p.intervalo==="string"&&p.intervalo.length<=32768&&
    ["completa-en-intervalo","parcial"].includes(p.completitud as string)&&
    esLista(p.raices)&&p.raices.length<=256&&p.raices.every(a=>esRegistro(a)&&typeof a.intervalo==="string"&&a.intervalo.length<=32768&&
      (a.multiplicidad===null||typeof a.multiplicidad==="number"&&Number.isSafeInteger(a.multiplicidad)&&a.multiplicidad>0)&&
      (a.aproximacion===undefined||typeof a.aproximacion==="number"&&Number.isFinite(a.aproximacion)))&&
    esLista(p.intervalosDeCeros)&&p.intervalosDeCeros.length<=256&&p.intervalosDeCeros.every(a=>typeof a==="string"&&a.length<=32768)&&
    (p.conjuntoExacto===undefined||typeof p.conjuntoExacto==="string"&&p.conjuntoExacto.length<=32768)&&
    contador(p.regionesNoResueltas)&&(p.completitud==="parcial"?(p.regionesNoResueltas as number)>0:p.regionesNoResueltas===0)&&
    (p.resumenGlobal===undefined||validarResumenGlobal(p.resumenGlobal))&&(v.enCero===undefined||typeof v.enCero==="string")&&(v.exactas===undefined||esRaicesExactas(v.exactas))&&(v.estacionarios===undefined||esLista(v.estacionarios)&&v.estacionarios.length<=64&&v.estacionarios.every(esPuntoExacto));
  if (typeof p.operador !== "string" || typeof p.resultado !== "string" ||
    !(p.cuerpo === null || typeof p.cuerpo === "string") || typeof p.conector !== "string" ||
    !["racional-verificada", "cuadrado-afin-verificado", "cola-elemental-verificada", "compatibilidad", "entrada-incompleta"].includes(p.garantia as string) ||
    typeof d.proveedor !== "string" || typeof d.verificador !== "string") return false;
  if(p.proyeccionRaices!==undefined&&!validarProyeccionRaices(p.proyeccionRaices))return false;
  if (p.area === null) return true;
  if (!p.area || typeof p.area !== "object") return false;
  const a = p.area as Record<string, unknown>;
  if (a.tipo === "fallo") return validarFalloNumerico(a);
  return a.tipo === "valor" ? typeof a.valor === "number" && Number.isFinite(a.valor) && typeof a.impropia === "boolean" &&
    (a.aproximada === undefined || a.aproximada === true) && (a.numerica === undefined || validarEstimacionNumerica(a.numerica))
    : a.tipo === "etiqueta" && typeof a.etiqueta === "string" && typeof a.detalle === "string";
}
const sonTextos = (v: unknown): boolean => esLista(v) && v.length <= 256 && v.every((s) => typeof s === "string" && s.length <= 32768);
const sonFinitos = (v: unknown): boolean => esLista(v) && v.length <= 256 && v.every(Number.isFinite);
const esRaicesExactas = (v: unknown): boolean => esRegistro(v) && esTexto(v.conjunto) && sonTextos(v.valores) && [v.aproximadas, v.periodos].every((n) => sonFinitos(n) && (n as unknown[]).length === (v.valores as unknown[]).length);
const esPuntoExacto = (v: unknown): boolean => esRegistro(v) && Number.isFinite(v.x) && sonTextos(v.latex) && (v.latex as unknown[]).length === 2;
function validarResumenGlobal(v:unknown):boolean {
  if(!esRegistro(v))return false;
  if(v.tipo==="periodico")return true;
  if(v.tipo==="finito")return esLista(v.valores)&&v.valores.length<=256&&v.valores.every(x=>typeof x==="string"&&x.length<=32768)&&
    (v.ordenRacional===undefined||esLista(v.ordenRacional)&&v.ordenRacional.length===v.valores.length&&v.ordenRacional.every(a=>
      esLista(a)&&a.length===2&&a.every(x=>typeof x==="string"&&x.length<=620&&/^-?\d+$/.test(x))&&racionalAcotado({n:BigInt(a[0] as string),d:BigInt(a[1] as string)})));
  return v.tipo==="dominio"&&typeof v.latex==="string"&&v.latex.length<=32768&&typeof v.todo==="boolean";
}
function esLista(n:unknown):n is readonly unknown[] { return Array.isArray(n); }
function esRegistro(n:unknown):n is Record<string,unknown> { return !!n&&typeof n==="object"; }
function racionalAcotado(q:unknown):q is Racional {
 return esRegistro(q)&&typeof q.n==="bigint"&&typeof q.d==="bigint"&&q.d>0n&&q.n.toString(2).length<=2048&&q.d.toString(2).length<=2048;
}
function validarProyeccionRaices(n:unknown):boolean {
 if(!esRegistro(n))return false;const v=n;
 if(v.estado!=="calculado")return typeof v.estado==="string"&&["presupuesto","cancelado","no-soportado","entrada-invalida"].includes(v.estado)&&typeof v.motivo==="string";
 const racional=racionalAcotado;
 const intervalo=(a:unknown):a is IntervaloReal=>esRegistro(a)&&racional(a.inferior)&&racional(a.superior)&&a.inferior.n*a.superior.d<=a.superior.n*a.inferior.d;
 const p=v.presentacion;
 return v.bitsAbsolutos===32&&v.metodo==="suma-de-raices-con-rangos-y-fases-verificados"&&intervalo(v)&&
  ((v.superior.n*v.inferior.d-v.inferior.n*v.superior.d)<<32n)<=v.superior.d*v.inferior.d&&
  esRegistro(p)&&typeof p.forma==="string"&&["exacta","encierro"].includes(p.forma)&&typeof p.latex==="string"&&p.latex.length<=32768&&
  typeof p.texto==="string"&&p.texto.length<=32768&&intervalo(p.cotas)&&
  p.cotas.inferior.n*v.inferior.d<=v.inferior.n*p.cotas.inferior.d&&p.cotas.superior.n*v.superior.d>=v.superior.n*p.cotas.superior.d;
}
/** Forma de un `ResultadoBloque` transportado (ver `solucionTransportable`): sin generador algebraico. */
function validarResultadoBloque(n: unknown): boolean {
  if (!esRegistro(n) || !["puntos", "solape", "noResoluble"].includes(n.tipo as string) ||
    typeof n.aproximado !== "boolean" || typeof n.parcial !== "boolean") return false;
  const lista = (l: unknown, max: number, f: (x: unknown) => boolean) => esLista(l) && l.length <= max && l.every(f);
  return lista(n.puntos, 4096, validarSolucion) && lista(n.exploradas, 2, e => e === "x" || e === "y") &&
    (n.candidatos === undefined || lista(n.candidatos, 4096, validarSolucion)) &&
    (n.interrupciones === undefined || lista(n.interrupciones, 8, e => ["presupuesto", "cancelado", "entrada-invalida"].includes(e as string)));
}
function validarSingulares(n: unknown): boolean {
  return esRegistro(n) && typeof n.completo === "boolean" && typeof n.aproximado === "boolean" && esLista(n.puntos) && n.puntos.length <= 4096 &&
    n.puntos.every((p) => esRegistro(p) && validarSolucion(p.solucion) && ["aislado", "cruce", "pico", "multiple", "singular"].includes(p.clase as string));
}
function validarSolucion(n: unknown): boolean {
  const exacto = (e: unknown) => e === null || esRegistro(e) && racionalAcotado(e.a) && racionalAcotado(e.b) &&
    typeof e.d === "bigint" && e.d.toString(2).length <= 2048;
  const textos = (t: unknown) => esLista(t) && t.length === 2 && t.every(x => typeof x === "string" && x.length <= 32768);
  if (!esRegistro(n) || typeof n.x !== "number" || typeof n.y !== "number" || !exacto(n.exactoX) || !exacto(n.exactoY) ||
    n.algebraico !== undefined) return false;
  const p = n.presentacionAlgebraica;
  return p === undefined || esRegistro(p) && textos(p.latex) && textos(p.texto);
}
function contador(n: unknown): boolean { return typeof n === "number" && Number.isSafeInteger(n) && n >= 0; }
function validarFalloNumerico(n: unknown): n is FalloCuadraturaResultado {
  if (!n || typeof n !== "object") return false;
  const v = n as Record<string, unknown>, e = v.estadisticas as Record<string, unknown> | undefined;
  return v.tipo === "fallo" && ["presupuesto", "cancelado", "precision", "no-soportado", "entrada-invalida"].includes(v.estado as string) &&
    typeof v.motivo === "string" && !!e && contador(e.evaluaciones) && contador(e.nodos) && contador(e.profundidad);
}
function validarEstimacionNumerica(n: unknown): boolean {
  if (!n || typeof n !== "object") return false;
  const v = n as Record<string, unknown>;
  return ["estimacion-adaptativa", "extrapolacion-extremo"].includes(v.alcance as string) &&
    [v.errorEstimado, v.toleranciaAbsoluta, v.toleranciaRelativa].every(x => typeof x === "number" && Number.isFinite(x) && x >= 0) &&
    contador(v.evaluaciones) && contador(v.nodos);
}
