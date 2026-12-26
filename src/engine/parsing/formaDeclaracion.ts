// Compatibility notation only. No evaluation or numeric-domain admission.
import { normalizarEntrada } from "../../algebra/parser";

/** Coordinates keep their curve meaning rather than declaring a parameter. */
const COORDENADAS = new Set(["x", "y", "r", "t", "theta"]);
const DECLARACION = /^\s*(\\[a-zA-Z]+|[a-zA-Z][a-zA-Z0-9]*)\s*=([^=]+?);?\s*$/;

export interface FormaDeclaracion {
  readonly nombre: string;
  readonly escrito: string;
  /** Raw right-hand text. Its presence does not imply a finite numeric value. */
  readonly derecha: string;
}

/** The same name/pattern rules serve parameter admission and integral notation.
 * Custom reserved names replace the default coordinates, as in separarParametros.
 * A second equals sign is rejected; a trailing semicolon remains optional. */
export function leerFormaDeclaracion(linea: string, coordenadas: ReadonlySet<string> = COORDENADAS): FormaDeclaracion | null {
  const m = DECLARACION.exec(linea);
  if (!m) return null;
  const nombre = normalizarEntrada(m[1]).trim();
  if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(nombre) || coordenadas.has(nombre)) return null;
  // `xy = 1` es una hipérbola, no un parámetro de dos letras.
  if (/^(xy|yx)$/.test(nombre) && coordenadas.has("x") && coordenadas.has("y")) return null;
  return { nombre, escrito: m[1], derecha: m[2] };
}

/** Tests shape only: callers needing a numeric value must evaluate it separately. */
export function esDeclaracion(linea: string): boolean {
  return leerFormaDeclaracion(linea) !== null;
}
