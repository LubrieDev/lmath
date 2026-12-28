import type { LimitesVista } from "../contracts";
import { noTras } from "../../algebra/patronAislado";

export type ErrorLimitesVista = "formato" | "valores" | "orden" | "duplicada" | "opcion";

/** Unidad de los ejes pedida por un bloque. `auto` elige π si el bloque tiene trigonometría. */
export type UnidadCabecera = "numbers" | "pi" | "both" | "auto";

/** Opciones de presentación escritas en el encabezado, además de los límites. */
export interface OpcionesCabecera {
  /** Unidad de los ejes de ESTE bloque; `null` = la del ajuste global. */
  readonly unidad: UnidadCabecera | null;
  /** ¿Encerrar la vista en los límites escritos? `null` = lo que diga el ajuste global. */
  readonly bloqueo: boolean | null;
}

export interface EntradaConVista {
  readonly source: string;
  readonly limites: LimitesVista | null;
  readonly error: ErrorLimitesVista | null;
  readonly opciones: OpcionesCabecera;
}

export const DIRECTIVA_VISTA = /^\s*dom\s*:/;
const NUMERO = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
/** El nombre del bloque al principio del encabezado: `_graph`, `_system`, `_derivate`… */
const NOMBRE_BLOQUE = /^_[a-z]+\b/;
const SIN_OPCIONES: OpcionesCabecera = { unidad: null, bloqueo: null };

const UNIDADES: Readonly<Record<string, UnidadCabecera>> = {
  numbers: "numbers", pi: "pi", both: "both", auto: "auto",
};
const BLOQUEOS: Readonly<Record<string, boolean>> = { lock: true, free: false };

/**
 * Separa la ventana inicial —y las opciones del encabezado— antes de que el bloque llegue al
 * parser matemático.
 *
 * El encabezado admite una lista de elementos separados por `;`, en cualquier orden y como
 * mucho uno de cada clase:
 *
 *   • los límites `x1,x2:y1,y2`;
 *   • la unidad de los ejes: `numbers`, `pi`, `both` o `auto`;
 *   • el bloqueo de la vista: `lock` o `free`.
 *
 * Así `_graph(-4,4:-3,2)` sigue significando lo mismo que antes y `_graph(-4,4:-3,2; pi; lock)`
 * o `_system(auto)` añaden lo demás sin una sintaxis nueva por cada opción.
 */
export function separarLimitesVista(source: string, cabecera: string | null = null): EntradaConVista {
  const lineas = source.split(/\r?\n/);
  const directivas = lineas.filter((linea) => DIRECTIVA_VISTA.test(linea));
  const sufijo = cabecera?.replace(NOMBRE_BLOQUE, "").trim() ?? "";
  if (directivas.length === 0 && !sufijo) return { source, limites: null, error: null, opciones: SIN_OPCIONES };

  const limpio = directivas.length ? lineas.filter((linea) => !DIRECTIVA_VISTA.test(linea)).join("\n") : source;
  const fallo = (error: ErrorLimitesVista): EntradaConVista =>
    ({ source: limpio, limites: null, error, opciones: SIN_OPCIONES });
  if (sufijo && !/^\([^()]*\)$/.test(sufijo)) return fallo("formato");

  // Elementos del encabezado: uno es (a lo sumo) el rango; el resto, palabras clave.
  let rangoCabecera: string | null = null;
  let unidad: UnidadCabecera | null = null;
  let bloqueo: boolean | null = null;
  if (sufijo) {
    const elementos = sufijo.slice(1, -1).split(";").map((e) => e.trim());
    if (elementos.some((e) => e === "")) return fallo("formato");
    for (const elemento of elementos) {
      const clave = elemento.toLowerCase();
      if (clave in UNIDADES) {
        if (unidad !== null) return fallo("opcion");
        unidad = UNIDADES[clave];
      } else if (clave in BLOQUEOS) {
        if (bloqueo !== null) return fallo("opcion");
        bloqueo = BLOQUEOS[clave];
      } else if (/[,:]/.test(elemento)) {
        if (rangoCabecera !== null) return fallo("duplicada");
        rangoCabecera = elemento;
      } else if (/^[a-z]+$/i.test(elemento)) {
        return fallo("opcion");
      } else {
        return fallo("formato");
      }
    }
  }
  const opciones: OpcionesCabecera = { unidad, bloqueo };

  if (directivas.length + (rangoCabecera !== null ? 1 : 0) > 1) return fallo("duplicada");
  if (directivas.length === 0 && rangoCabecera === null)
    return { source: limpio, limites: null, error: null, opciones };

  const texto = rangoCabecera ?? directivas[0].replace(DIRECTIVA_VISTA, "");
  const rangos = texto.split(":").map((r) => r.split(","));
  if (rangos.length !== 2 || rangos.some((r) => r.length !== 2)) return fallo("formato");
  const textos = rangos.flat().map((v) => v.trim());
  if (textos.some((v) => !NUMERO.test(v))) return fallo("valores");
  const valores = textos.map(Number);
  if (!valores.every(Number.isFinite)) return fallo("valores");

  let [x0, x1, y0, y1] = valores;
  // El encabezado acepta extremos en cualquier orden; dom: conserva su contrato.
  if (rangoCabecera !== null) {
    [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)];
    [y0, y1] = [Math.min(y0, y1), Math.max(y0, y1)];
  }
  if (x0 >= x1 || y0 >= y1) return fallo("orden");
  // Un intervalo puede tener extremos finitos y aun así desbordar al calcular su
  // anchura, o no tener un centro representable. No se entrega esa vista a la cámara.
  for (const [min, max] of [[x0, x1], [y0, y1]]) {
    const centro = (min + max) / 2;
    if (!Number.isFinite(max - min) || !Number.isFinite(centro) || centro <= min || centro >= max)
      return fallo("valores");
  }
  return { source: limpio, limites: { domX: [x0, x1], domY: [y0, y1] }, error: null, opciones };
}

/**
 * ¿Escribe el bloque alguna función trigonométrica circular (directa o inversa)? Es lo que
 * decide la unidad `auto`: sus ceros, periodos y extremos caen en fracciones de π. Las
 * hiperbólicas no cuentan: `sinh` no es periódica y sus puntos notables no son múltiplos de π.
 */
export function tieneTrigonometria(source: string): boolean {
  return noTras(/[a-z]/i, /(?:a|arc)?(?:sin|cos|tan|sec|csc|cot)(?![a-z])/i).test(source);
}
