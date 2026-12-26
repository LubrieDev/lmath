// Cambios sobre el cuerpo de un bloque (dominio, parámetros, límites), texto → texto con los
// mismos analizadores que leen lo escrito a mano. Si el resultado no se leería como se pidió, null.

import { dividirEcuaciones } from "../engine/parsing/dividirEcuaciones";
import { separarEstilosLinea } from "../engine/parsing/estiloLinea";
import { leerFormaDeclaracion } from "../engine/parsing/formaDeclaracion";
import { filasDeDatos, type ModeloPedido } from "../engine/parsing/datos";
import { DIRECTIVA_VISTA, separarLimitesVista } from "../engine/parsing/limitesVista";
import { leerDeclaracion, partirRango, separarParametros, type Parametro } from "../engine/parsing/parametros";
import { ELEMENTOS_CONICA, curvaDeDirectiva, pedidoDe, separarCurva, separarDirectivas, tipoDeDirectiva, type AreaEscrita, type ElementoConica, type PuntosMarcados } from "../engine/parsing/directivas";
import { separarRestriccion } from "../engine/parsing/restriccionDominio";
import { resolverDatos } from "./analysis/datosPlano";
import { estiloDeLinea, fijarEstiloEnLinea, lineasDeEcuaciones } from "./reescrituraBloque";

/** Las ecuaciones que ve el bloque, por la misma tubería con la que las pinta. */
export function ecuacionesDe(source: string): string[] {
  return dividirEcuaciones(separarEstilosLinea(
    separarParametros(separarDirectivas(separarLimitesVista(source, null).source).source).source).source);
}

const contar = (source: string): number => ecuacionesDe(source).length;

// ── Dominio de una curva ───────────────────────────────────────────────────────────────

export interface DominioCurva {
  /** La variable que se acota: la escrita o, sin restricción, la propia del tipo de curva. */
  readonly variable: string;
  /** Los extremos tal como están escritos; vacío = sin acotar por ese lado. */
  readonly desde: string;
  readonly hasta: string;
}

function variablePropia(expr: string): string {
  const e = expr.trim();
  if (/^r\s*(?:(?:\\left)?\(\s*(?:\\theta|θ|theta)\s*(?:\\right)?\))?\s*=/.test(e)) return "\\theta";
  if (/^\([^=]*,[^=]*\)$/.test(e) || /^[xy]\s*(?:\\left)?\(\s*t\s*(?:\\right)?\)\s*=/.test(e)) return "t";
  return "x";
}

export function dominioDeLinea(linea: string): DominioCurva {
  const { expr, restriccion } = separarRestriccion(fijarEstiloEnLinea(linea, {}));
  if (!restriccion) return { variable: variablePropia(expr), desde: "", hasta: "" };
  const { piezas, signos } = restriccion;
  // `\theta`, `θ` y `theta` son el mismo nombre; el resto de variables se escriben como son.
  const nombre = (pieza: string) => pieza.trim().replace(/^\\/, "").replace("θ", "theta");
  const posicion = piezas.findIndex((p) => nombre(p) === restriccion.variable);
  const variable = piezas[posicion] ?? restriccion.variable;
  if (signos.length === 2) {
    const [desde, hasta] = signos[0] === "le" ? [piezas[0], piezas[2]] : [piezas[2], piezas[0]];
    return { variable, desde, hasta };
  }
  const cota = piezas[posicion === 0 ? 1 : 0];
  return restriccion.max !== Infinity
    ? { variable, desde: "", hasta: cota }
    : { variable, desde: cota, hasta: "" };
}

/** La línea con su restricción cambiada (sin extremos, quitada), conservando su estilo. */
export function fijarDominioEnLinea(linea: string, desde: string, hasta: string): string | null {
  const estilo = estiloDeLinea(linea) ?? {};
  const { expr, ilegible } = separarRestriccion(fijarEstiloEnLinea(linea, {}));
  if (ilegible) return null;
  const v = dominioDeLinea(linea).variable;
  const a = desde.trim(), b = hasta.trim();
  const grupo = a && b ? `{${a} \\leq ${v} \\leq ${b}}`
    : a ? `{${v} \\geq ${a}}` : b ? `{${v} \\leq ${b}}` : "";
  const nueva = grupo ? `${expr.trimEnd()} ${grupo}` : expr.trimEnd();
  if (grupo) {
    const r = separarRestriccion(nueva).restriccion;
    if (!r || !(r.min < r.max)) return null;
  }
  return fijarEstiloEnLinea(nueva, estilo);
}

/**
 * El cuerpo con el dominio de la curva `curva` cambiado, o null si no se puede: la curva no tiene
 * línea propia, un extremo no se lee, o el motor no atribuiría la restricción a esa curva.
 */
export function fijarDominio(
  source: string, curva: number, total: number, desde: string, hasta: string,
): string | null {
  const lineas = source.split(/\r?\n/);
  const i = lineasDeEcuaciones(lineas, total, contar)[curva];
  if (i === null || i === undefined) return null;
  const nueva = fijarDominioEnLinea(lineas[i], desde, hasta);
  if (nueva === null) return null;
  lineas[i] = nueva;
  const resultado = lineas.join("\n");
  const antes = ecuacionesDe(source), despues = ecuacionesDe(resultado);
  if (antes.length !== despues.length) return null;
  const acotada = separarRestriccion(despues[curva]).restriccion !== null;
  return acotada === Boolean(desde.trim() || hasta.trim()) ? resultado : null;
}

// ── Parámetros ─────────────────────────────────────────────────────────────────────────

export interface ParametroEscrito {
  readonly nombre: string;
  readonly escrito: string;
  /** El lado derecho tal como está escrito (`2\pi`). */
  readonly valor: string;
  /** El recorrido escrito tras el valor, con sus llaves. */
  readonly rango?: string;
}

/** `reservados`: los nombres que en este bloque son coordenadas (ver `separarParametros`). */
type Reservados = ReadonlySet<string> | undefined;

/** Lo que declara cada línea, o `null`: un parámetro puede depender de los que tiene encima. */
function declaraciones(source: string, reservados: Reservados): (ParametroEscrito | null)[] {
  const previos = new Map<string, Parametro>();
  return source.split(/\r?\n/).map((linea) => {
    const p = leerDeclaracion(linea, reservados, [...previos.values()]), { declaracion, rango } = partirRango(linea);
    const forma = p && leerFormaDeclaracion(declaracion, reservados);
    if (!p || !forma) return null;
    previos.set(p.nombre, p);
    return { nombre: forma.nombre, escrito: forma.escrito, valor: forma.derecha.trim(), ...(rango ? { rango: rango.texto } : {}) };
  });
}

/** Los parámetros del bloque, en orden de aparición; de uno repetido manda la última línea. */
export function parametrosDeFuente(source: string, reservados: Reservados): ParametroEscrito[] {
  return [...new Map(declaraciones(source, reservados).flatMap((d) => d ? [[d.nombre, d] as const] : [])).values()];
}

/** Cambia el valor de un parámetro (`null` borra sus declaraciones). */
export function fijarParametro(
  source: string, nombre: string, valor: string | null, reservados: Reservados,
): string | null {
  const lineas = source.split(/\r?\n/), leidas = declaraciones(source, reservados);
  const suyas = leidas.flatMap((d, i) => d?.nombre === nombre ? [i] : []);
  if (suyas.length === 0) return null;
  if (valor === null) return lineas.filter((_, i) => !suyas.includes(i)).join("\n");
  const ultima = suyas[suyas.length - 1];
  const { escrito, rango } = leidas[ultima]!;
  lineas[ultima] = `${escrito} = ${valor.trim()}${rango ? ` ${rango}` : ""}`;
  const nueva = lineas.join("\n");
  return declaraciones(nueva, reservados)[ultima]?.nombre === nombre ? nueva : null;
}

/** Declara un parámetro nuevo, junto a los que ya haya o al principio del bloque. */
export function anadirParametro(
  source: string, escrito: string, valor: string, reservados: Reservados,
): string | null {
  const lineas = source.split(/\r?\n/), leidas = declaraciones(source, reservados);
  const destino = leidas.reduce((n, d, i) => d ? i + 1 : n, 0);
  lineas.splice(destino, 0, `${escrito.trim()} = ${valor.trim()}`);
  const nueva = lineas.join("\n"), d = declaraciones(nueva, reservados)[destino];
  return !d || leidas.some((p) => p?.nombre === d.nombre) ? null : nueva;
}

// ── Límites de la vista ────────────────────────────────────────────────────────────────

/** El rango escrito: el de la cabecera o, en su defecto, el de una línea `dom:`. */
export function rangoEscrito(deCabecera: string | null, source: string): string | null {
  if (deCabecera !== null) return deCabecera;
  const directiva = source.split(/\r?\n/).find((l) => DIRECTIVA_VISTA.test(l));
  return directiva ? directiva.replace(DIRECTIVA_VISTA, "").trim() : null;
}

/** Sin las líneas `dom:`: declarar los límites en dos sitios es un error del bloque. */
export function sinDirectivaDom(source: string): string {
  return source.split(/\r?\n/).filter((l) => !DIRECTIVA_VISTA.test(l)).join("\n");
}

/**
 * `x1,x2:y1,y2` listo para la cabecera, o null si el bloque no lo aceptaría. Cada par se escribe
 * de menor a mayor, y con coma decimal se entiende lo mismo que con punto.
 */
export function componerRango(x0: string, x1: string, y0: string, y1: string): string | null {
  const [a, b, c, d] = [x0, x1, y0, y1].map((v) => v.trim().replace(",", "."));
  const par = (p: string, q: string) => Number(p) > Number(q) ? `${q},${p}` : `${p},${q}`;
  const rango = `${par(a, b)}:${par(c, d)}`;
  return separarLimitesVista("", `_graph(${rango})`).limites ? rango : null;
}

// ── Curvas añadidas ────────────────────────────────────────────────────────────────────

const PLOT = /^\s*plot\s*:\s*/;

/** Las líneas `plot:`, en orden: van detrás de la ecuación propia del bloque. */
export const lineasPlot = (source: string): number[] =>
  source.split(/\r?\n/).flatMap((l, i) => tipoDeDirectiva(l) === "plot" ? [i] : []);

export const ecuacionDePlot = (linea: string): string => linea.replace(PLOT, "");

export function fijarDominioDePlot(source: string, linea: number | null, desde: string, hasta: string): string | null {
  const lineas = source.split(/\r?\n/);
  const nueva = linea === null ? null : fijarDominioEnLinea(ecuacionDePlot(lineas[linea]), desde, hasta);
  if (linea === null || nueva === null) return null;
  lineas[linea] = `plot: ${nueva}`;
  return lineas.join("\n");
}

/** Añade curvas al bloque; en uno vacío la primera es su ecuación. */
export function anadirCurvas(source: string, ecuaciones: readonly string[]): string {
  const vacio = contar(source) === 0 && !separarDirectivas(source).directivas.datos;
  return ecuaciones.reduce((s, ec, i) => vacio && i === 0
    ? (s.trim() === "" ? ec : `${ec}\n${s}`) : conLinea(s, `plot: ${ec}`), source);
}

const filasTras = (lineas: readonly string[], i: number): number => tipoDeDirectiva(lineas[i] ?? "") === "data" ? filasDeDatos(lineas, i + 1) : 0;

/** Las líneas que piden un dibujo, con su posición en el cuerpo. */
export const directivasEscritas = (source: string): { linea: number; texto: string }[] =>
  source.split(/\r?\n/).flatMap((l, linea) => tipoDeDirectiva(l) ? [{ linea, texto: l.trim() }] : []);

/** Quita una línea; la de `data:`, con las filas de su tabla, y la de `plot:`, con lo que se pedía a esa curva. */
export function quitarLinea(source: string, linea: number): string {
  const lineas = source.split(/\r?\n/), hasta = linea + filasTras(lineas, linea);
  const orden = lineasPlot(source).indexOf(linea), resto = lineas.filter((_, i) => i < linea || i > hasta).join("\n");
  if (orden < 0) return trasCambiarAjustes(source, resto);
  const quitada = curvasAntesDePlot(source) + orden + 1;
  return renumerarCurvas(resto, (n) => n === quitada ? null : n > quitada ? n - 1 : n);
}

/** La curva del bloque y los ajustes van delante de las de `plot:` al numerarlas. */
function curvasAntesDePlot(source: string): number {
  const { datos } = separarDirectivas(source).directivas, propia = contar(source) > 0 ? 1 : 0;
  return datos ? propia + (resolverDatos({ datos })?.ajustes.length ?? 0) : 1;
}

/** Con otro número de ajustes, las curvas de `plot:` cambian de número. */
function trasCambiarAjustes(antes: string, nueva: string): string {
  const habia = curvasAntesDePlot(antes), hay = curvasAntesDePlot(nueva);
  return habia === hay ? nueva : renumerarCurvas(nueva, (n) => n > habia ? n + hay - habia : n <= hay ? n : null);
}

/** La línea donde está escrita una curva de `plot:`; la de un ajuste no lo está en ninguna. */
export const lineaDeCurva = (source: string, curva: number): number | null =>
  lineasPlot(source)[curva - curvasAntesDePlot(source) - 1] ?? null;

const sufijoDe = (curva: number): string => curva === 1 ? "" : ` @${curva}`;

/** Lleva cada `tangent:`, `mark:` y `area:` al número nuevo de su curva; `null` la quita. */
export function renumerarCurvas(source: string, nuevo: (curva: number) => number | null): string {
  return source.split(/\r?\n/).flatMap((l) => {
    const curva = curvaDeDirectiva(l), n = curva === null ? null : nuevo(curva);
    if (curva === n || curva === null) return [l];
    if (n === null) return [];
    const [, cuerpo, estilo] = /^(.*?)(\s*\[[^\][]*\]\s*)?$/.exec(l)!;
    return [`${separarCurva(cuerpo).texto}${sufijoDe(n)}${estilo ?? ""}`];
  }).join("\n");
}

// ── Respuestas sobre la curva ──────────────────────────────────────────────────────────

const conLinea = (source: string, linea: string): string => `${source.replace(/\s+$/, "")}\n${linea}`;

/** Quita la tangente número `indice` de las escritas. */
export function quitarTangente(source: string, indice: number): string {
  let n = -1;
  return source.split(/\r?\n/).filter((l) => tipoDeDirectiva(l) !== "tangent" || ++n !== indice).join("\n");
}

export const anadirTangente = (source: string, punto: string, curva = 1): string => conLinea(source, `tangent: ${punto}${sufijoDe(curva)}`);

const sinLineas = (source: string, tipo: "mark" | "area", curva: number): string =>
  source.split(/\r?\n/).filter((l) => tipoDeDirectiva(l) !== tipo || curvaDeDirectiva(l) !== curva).join("\n");

/** Pide o deja de pedir los rótulos de unos puntos; los de una curva quedan en una sola línea `mark:`. */
export function alternarMarca(source: string, puntos: PuntosMarcados, curva = 1): string {
  const pedidas = new Set(pedidoDe(separarDirectivas(source).directivas, curva).marcas);
  if (!pedidas.delete(puntos)) pedidas.add(puntos);
  const resto = sinLineas(source, "mark", curva);
  return pedidas.size ? conLinea(resto, `mark: ${[...pedidas].join(", ")}${sufijoDe(curva)}`) : resto;
}

/** Deja pedidos justo esos elementos de la cónica, sin tocar las raíces ni los extremos. */
export function fijarElementosConica(source: string, elementos: readonly ElementoConica[] | "todos", curva = 1): string {
  const otras = [...pedidoDe(separarDirectivas(source).directivas, curva).marcas].filter((m) => m === "roots" || m === "extrema");
  const pedidas = [...otras, ...(elementos === "todos" ? ["conic"] : ELEMENTOS_CONICA.filter((e) => elementos.includes(e)))];
  const resto = sinLineas(source, "mark", curva);
  return pedidas.length ? conLinea(resto, `mark: ${pedidas.join(", ")}${sufijoDe(curva)}`) : resto;
}

/** Sin modelos quedan los puntos solos. */
export function fijarAjuste(source: string, modelos: readonly ModeloPedido[], residuos: boolean): string {
  const resto = source.split(/\r?\n/).filter((l) => tipoDeDirectiva(l) !== "fit").join("\n");
  return trasCambiarAjustes(source, modelos.length ? conLinea(resto, `fit: ${[...modelos, ...(residuos ? ["residuals"] : [])].join(", ")}`) : resto);
}

/** `null` quita el área. */
export function fijarArea(source: string, area: AreaEscrita | null, curva = 1): string {
  const resto = sinLineas(source, "area", curva);
  return area ? conLinea(resto, `area: ${area.a}, ${area.b}${sufijoDe(curva)}`) : resto;
}
