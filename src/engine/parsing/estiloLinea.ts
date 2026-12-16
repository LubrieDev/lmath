// Estilo de línea por ecuación (`y = \sin x [dashed, thick, red]`)
//
// Una ecuación puede terminar con una lista de palabras entre corchetes que dice CÓMO se
// pinta su curva: trazo (`solid`, `dashed`, `dotted`), grosor (`thin`, `normal`, `thick`) y
// color (`blue`, `orange`, `green`, `purple`, `red`, `cyan`, que son los seis matices de la
// paleta del plano). Es presentación pura: no cambia la matemática, ni el panel, ni el análisis.
//
// Solo se reconoce al FINAL de una línea y solo si TODAS las palabras son conocidas. Así un
// corchete que sea matemática —`\sqrt[3]{x}`, un intervalo, un argumento opcional— nunca se
// confunde con un estilo: si sobra una sola palabra, la línea se deja intacta y la lee el
// parser de siempre.

import { dividirEcuaciones } from "./dividirEcuaciones";

export type TrazoLinea = "solid" | "dashed" | "dotted";
export type GrosorLinea = "thin" | "normal" | "thick";

/** Lo que una ecuación pide para su curva. Los campos ausentes toman el valor por defecto. */
export interface EstiloLinea {
  readonly trazo?: TrazoLinea;
  readonly grosor?: GrosorLinea;
  /** Índice en la paleta de curvas (0 azul … 5 cian). */
  readonly color?: number;
}

const TRAZOS: ReadonlySet<string> = new Set(["solid", "dashed", "dotted"]);
const GROSORES: ReadonlySet<string> = new Set(["thin", "normal", "thick"]);
/** El orden es el de `curvas` en la paleta: el nombre elige el mismo papel en ambos temas. */
const COLORES: readonly string[] = ["blue", "orange", "green", "purple", "red", "cyan"];

const SUFIJO = /\s*\[\s*([A-Za-z]+(?:\s*,\s*[A-Za-z]+)*)\s*\]\s*$/;

/** Lee la lista de palabras de un sufijo. `null` si alguna no es conocida o se contradice. */
export function leerEstiloLinea(lista: string): EstiloLinea | null {
  let trazo: TrazoLinea | undefined, grosor: GrosorLinea | undefined, color: number | undefined;
  for (const palabra of lista.split(",").map((p) => p.trim().toLowerCase())) {
    if (TRAZOS.has(palabra)) {
      if (trazo !== undefined) return null;
      trazo = palabra as TrazoLinea;
    } else if (GROSORES.has(palabra)) {
      if (grosor !== undefined) return null;
      grosor = palabra as GrosorLinea;
    } else if (COLORES.includes(palabra)) {
      if (color !== undefined) return null;
      color = COLORES.indexOf(palabra);
    } else {
      return null;
    }
  }
  return { ...(trazo ? { trazo } : {}), ...(grosor ? { grosor } : {}), ...(color !== undefined ? { color } : {}) };
}

export interface EntradaConEstilos {
  /** El bloque sin los sufijos de estilo. */
  readonly source: string;
  /** Estilo de cada ecuación, en el orden de `dividirEcuaciones(source)`; `null` = el de siempre. */
  readonly estilos: readonly (EstiloLinea | null)[];
}

/**
 * Aparta los sufijos de estilo de cada línea y los asigna a la ecuación a la que pertenecen.
 *
 * La asignación se hace contando cuántas ecuaciones hay HASTA esa línea con el mismo divisor
 * que usa el resto del bloque, y no por número de línea: un `\begin{cases}`, una expresión
 * partida en varias líneas o una paramétrica escrita como `x(t)=…`/`y(t)=…` no son una
 * ecuación por línea, y el estilo tiene que caer en la curva que se dibuja.
 */
export function separarEstilosLinea(source: string): EntradaConEstilos {
  const lineas = source.split(/\r?\n/);
  const marcas: Array<{ linea: number; estilo: EstiloLinea }> = [];
  const limpias = lineas.map((linea, i) => {
    const m = SUFIJO.exec(linea);
    if (!m || m.index === 0) return linea;
    const estilo = leerEstiloLinea(m[1]);
    if (!estilo) return linea;
    marcas.push({ linea: i, estilo });
    return linea.slice(0, m.index);
  });
  if (marcas.length === 0) return { source, estilos: [] };
  const limpio = limpias.join("\n");
  const estilos: (EstiloLinea | null)[] = [];
  for (const { linea, estilo } of marcas) {
    const indice = dividirEcuaciones(limpias.slice(0, linea + 1).join("\n")).length - 1;
    if (indice < 0) continue;
    while (estilos.length < indice) estilos.push(null);
    estilos[indice] = { ...(estilos[indice] ?? {}), ...estilo };
  }
  return { source: limpio, estilos };
}
