// Cambios sobre el cuerpo de un bloque (dominio, parámetros, límites), texto → texto con los
// mismos analizadores que leen lo escrito a mano. Si el resultado no se leería como se pidió, null.

import { dividirEcuaciones } from "../engine/parsing/dividirEcuaciones";
import { separarEstilosLinea } from "../engine/parsing/estiloLinea";
import { leerFormaDeclaracion } from "../engine/parsing/formaDeclaracion";
import { DIRECTIVA_VISTA, separarLimitesVista } from "../engine/parsing/limitesVista";
import { separarParametros } from "../engine/parsing/parametros";
import { separarRestriccion } from "../engine/parsing/restriccionDominio";
import { estiloDeLinea, fijarEstiloEnLinea, lineasDeEcuaciones } from "./reescrituraBloque";

/** Las ecuaciones que ve el bloque, por la misma tubería con la que las pinta. */
export function ecuacionesDe(source: string): string[] {
  return dividirEcuaciones(separarEstilosLinea(
    separarParametros(separarLimitesVista(source, null).source).source).source);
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
}

/** `reservados`: los nombres que en este bloque son coordenadas (ver `separarParametros`). */
type Reservados = ReadonlySet<string> | undefined;

function declaracionDe(linea: string, reservados: Reservados): ParametroEscrito | null {
  const [p] = separarParametros(linea, reservados).parametros;
  const forma = p && leerFormaDeclaracion(linea, reservados);
  return forma ? { nombre: forma.nombre, escrito: forma.escrito, valor: forma.derecha.trim() } : null;
}

/** Los parámetros del bloque, en orden de aparición; de uno repetido manda la última línea. */
export function parametrosDeFuente(source: string, reservados: Reservados): ParametroEscrito[] {
  const porNombre = new Map<string, ParametroEscrito>();
  for (const linea of source.split(/\r?\n/)) {
    const d = declaracionDe(linea, reservados);
    if (d) porNombre.set(d.nombre, d);
  }
  return [...porNombre.values()];
}

/** Cambia el valor de un parámetro (`null` borra sus declaraciones). */
export function fijarParametro(
  source: string, nombre: string, valor: string | null, reservados: Reservados,
): string | null {
  const lineas = source.split(/\r?\n/);
  const suyas = lineas.flatMap((l, i) => declaracionDe(l, reservados)?.nombre === nombre ? [i] : []);
  if (suyas.length === 0) return null;
  if (valor === null) return lineas.filter((_, i) => !suyas.includes(i)).join("\n");
  const ultima = suyas[suyas.length - 1];
  const nueva = `${declaracionDe(lineas[ultima], reservados)!.escrito} = ${valor.trim()}`;
  if (declaracionDe(nueva, reservados)?.nombre !== nombre) return null;
  lineas[ultima] = nueva;
  return lineas.join("\n");
}

/** Declara un parámetro nuevo, junto a los que ya haya o al principio del bloque. */
export function anadirParametro(
  source: string, escrito: string, valor: string, reservados: Reservados,
): string | null {
  const nueva = `${escrito.trim()} = ${valor.trim()}`;
  const d = declaracionDe(nueva, reservados);
  if (!d || parametrosDeFuente(source, reservados).some((p) => p.nombre === d.nombre)) return null;
  const lineas = source.split(/\r?\n/);
  let destino = 0;
  lineas.forEach((l, i) => { if (declaracionDe(l, reservados)) destino = i + 1; });
  lineas.splice(destino, 0, nueva);
  return lineas.join("\n");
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
