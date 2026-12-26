// Lo que el menú de ajustes escribe en la nota. Todo acaba en el texto del bloque, con la misma
// sintaxis que se escribe a mano (la cabecera `_graph(x1,x2:y1,y2; pi; lock)` y los sufijos
// `[dashed, thick, red]`): la nota sigue siendo la única fuente de verdad, funciona sin el menú
// y se lee con los mismos analizadores. Texto → texto, sin DOM ni Obsidian.

import type { EstiloLinea, GrosorLinea, TrazoLinea } from "../engine/parsing/estiloLinea";
import { leerEstiloLinea } from "../engine/parsing/estiloLinea";
import type { UnidadCabecera } from "../engine/parsing/limitesVista";

/** Lo que dice (o puede decir) la cabecera de un bloque, separado en sus tres opciones. */
export interface OpcionesEscritas {
  /** El rango tal como está escrito (`-4,4:-3,2`), o null si no hay. */
  readonly rango: string | null;
  readonly unidad: UnidadCabecera | null;
  readonly bloqueo: boolean | null;
}

const UNIDADES: readonly UnidadCabecera[] = ["numbers", "pi", "both", "auto"];

/**
 * Descompone la cabecera (`_graph(-4,4:-3,2; pi; lock)`) en sus opciones, o null si no se puede
 * leer con seguridad (paréntesis sin cerrar, palabra desconocida, opción repetida): el menú no
 * reescribe lo que no entiende, porque lo perdería. Sin cabecera, todo es null.
 */
export function leerOpcionesCabecera(cabecera: string | null): OpcionesEscritas | null {
  const vacia: OpcionesEscritas = { rango: null, unidad: null, bloqueo: null };
  if (!cabecera) return vacia;
  const sufijo = cabecera.replace(/^_[a-z]+/, "").trim();
  if (!sufijo) return vacia;
  if (!/^\([^()]*\)$/.test(sufijo)) return null;
  let rango: string | null = null;
  let unidad: UnidadCabecera | null = null;
  let bloqueo: boolean | null = null;
  for (const crudo of sufijo.slice(1, -1).split(";")) {
    const e = crudo.trim();
    const clave = e.toLowerCase();
    if (!e) return null;
    if ((UNIDADES as readonly string[]).includes(clave)) {
      if (unidad !== null) return null;
      unidad = clave as UnidadCabecera;
    } else if (clave === "lock" || clave === "free") {
      if (bloqueo !== null) return null;
      bloqueo = clave === "lock";
    } else if (/[,:]/.test(e)) {
      if (rango !== null) return null;
      rango = e;
    } else {
      return null;
    }
  }
  return { rango, unidad, bloqueo };
}

/** La cabecera que dice exactamente `opciones`. Sin ninguna, el nombre del bloque a secas. */
export function componerCabecera(modo: string, opciones: OpcionesEscritas): string {
  const partes: string[] = [];
  if (opciones.rango !== null) partes.push(opciones.rango);
  if (opciones.unidad !== null) partes.push(opciones.unidad);
  if (opciones.bloqueo !== null) partes.push(opciones.bloqueo ? "lock" : "free");
  return partes.length ? `_${modo}(${partes.join("; ")})` : `_${modo}`;
}

/**
 * Un extremo de la ventana sin cifras de ruido (`-3.9999999998`): se redondea a un paso
 * proporcional al ancho de la ventana, menos de un píxel en cualquier plano.
 */
export function redondearExtremo(v: number, ancho: number): string {
  if (!Number.isFinite(v)) return "0";
  const paso = Math.pow(10, Math.floor(Math.log10(Math.max(Math.abs(ancho), 1e-12) / 1000)));
  const r = Math.round(v / paso) * paso;
  const decimales = Math.max(0, -Math.floor(Math.log10(paso)));
  const texto = r.toFixed(Math.min(decimales, 12));
  // Sin ceros de relleno ni «-0».
  const limpio = texto.includes(".") ? texto.replace(/\.?0+$/, "") : texto;
  return limpio === "-0" ? "0" : limpio;
}

/** El rango `x1,x2:y1,y2` de una ventana, listo para la cabecera. */
export function rangoDeVista(domX: readonly [number, number], domY: readonly [number, number]): string {
  const ax = domX[1] - domX[0], ay = domY[1] - domY[0];
  const f = (v: number, a: number) => redondearExtremo(v, a);
  return `${f(domX[0], ax)},${f(domX[1], ax)}:${f(domY[0], ay)},${f(domY[1], ay)}`;
}

const SUFIJO = /\s*\[\s*([A-Za-z]+(?:\s*,\s*[A-Za-z]+)*)\s*\]\s*$/;
const COLORES = ["blue", "orange", "green", "purple", "red", "cyan"] as const;

/** El estilo que lleva escrita una línea (su sufijo), o null si no lleva ninguno válido. */
export function estiloDeLinea(linea: string): EstiloLinea | null {
  const m = SUFIJO.exec(linea);
  if (!m || m.index === 0) return null;
  return leerEstiloLinea(m[1]);
}

/**
 * La línea con su sufijo de estilo cambiado. Solo se quita un sufijo que sea un estilo válido
 * (`y = f[x]` no se toca, igual que en el analizador), y los valores por defecto no se escriben.
 */
export function fijarEstiloEnLinea(linea: string, estilo: EstiloLinea): string {
  const m = SUFIJO.exec(linea);
  const base = m && m.index > 0 && leerEstiloLinea(m[1]) ? linea.slice(0, m.index) : linea.replace(/\s+$/, "");
  const palabras: string[] = [];
  if (estilo.trazo && estilo.trazo !== "solid") palabras.push(estilo.trazo);
  if (estilo.grosor && estilo.grosor !== "normal") palabras.push(estilo.grosor);
  if (estilo.color !== undefined && COLORES[estilo.color]) palabras.push(COLORES[estilo.color]);
  return palabras.length ? `${base} [${palabras.join(", ")}]` : base;
}

/** Un cambio de una propiedad del estilo; `null` la devuelve a su defecto. */
export function cambiarEstilo(
  actual: EstiloLinea | null,
  cambio: { trazo?: TrazoLinea | null; grosor?: GrosorLinea | null; color?: number | null },
): EstiloLinea {
  const r: { trazo?: TrazoLinea; grosor?: GrosorLinea; color?: number } = { ...(actual ?? {}) };
  if (cambio.trazo !== undefined) { if (cambio.trazo === null) delete r.trazo; else r.trazo = cambio.trazo; }
  if (cambio.grosor !== undefined) { if (cambio.grosor === null) delete r.grosor; else r.grosor = cambio.grosor; }
  if (cambio.color !== undefined) { if (cambio.color === null) delete r.color; else r.color = cambio.color; }
  return r;
}

/**
 * Para cada ecuación del bloque, la línea del cuerpo donde su sufijo de estilo surte efecto, o
 * null si no tiene una línea propia.
 *
 * `contar(prefijo)` es cuántas ecuaciones ve el bloque en las primeras líneas, pasadas por la
 * misma tubería que al pintar. El sufijo de una línea pinta la última ecuación que termina en
 * ella, así que la línea de la ecuación `e` es la primera en la que el contador pasa de `e` a
 * `e + 1`. Con dos ecuaciones en la misma línea (`\begin{cases}a\\b\end{cases}`) la primera no
 * tiene línea propia y queda sin editar desde el menú.
 */
export function lineasDeEcuaciones(
  lineas: readonly string[], total: number, contar: (prefijo: string) => number,
): (number | null)[] {
  const resultado: (number | null)[] = Array.from({ length: total }, () => null);
  let previo = 0;
  for (let i = 0; i < lineas.length; i++) {
    const n = contar(lineas.slice(0, i + 1).join("\n"));
    if (n > previo) {
      if (n - 1 < total) resultado[n - 1] = i;
      previo = n;
    }
  }
  return resultado;
}

/** Prefijo de una línea dentro de citas o listas (`> `, `> > `), que hay que conservar. */
const PREFIJO_CITA = /^(\s*(?:>\s*)*)/;
const VALLA = /^(\s*(?:>\s*)*(?:[-+*]\s+|\d+[.)]\s+)?)(`{3,}|~{3,})(\s*)(\S.*?)?\s*$/;

/** La cabecera y el cuerpo de un bloque, tal como están escritos en el fichero. */
export interface SeccionLeida {
  readonly cabecera: string;
  readonly source: string;
}

/**
 * Lee el bloque cuya valla abre en `lineaInicio` tal como lo recibiría el procesador de Obsidian,
 * sin marcas de cita ni sangría. Null si ahí no abre un bloque de este modo.
 */
export function leerSeccion(texto: string, lineaInicio: number, modo: string): SeccionLeida | null {
  const lineas = texto.split(/\r?\n/);
  const m = VALLA.exec(lineas[lineaInicio] ?? "");
  if (!m) return null;
  const cabecera = (m[4] ?? "").trim();
  if (!new RegExp(`^_${modo}(?=\\s|\\(|$)`).test(cabecera)) return null;
  const citas = m[1].split(">").length - 1;
  // El espacio que sigue al último `>` es de la cita, no sangría del bloque.
  const tras = m[1].slice(m[1].lastIndexOf(">") + 1);
  const sangria = (citas ? tras.replace(/^ /, "") : tras).length;
  const cuerpo: string[] = [];
  for (const cruda of lineas.slice(lineaInicio + 1)) {
    let linea = cruda;
    for (let i = 0; i < citas; i++) linea = linea.replace(/^\s*> ?/, "");
    const cierre = /^\s*(`{3,}|~{3,})\s*$/.exec(linea);
    if (cierre && cierre[1][0] === m[2][0] && cierre[1].length >= m[2].length) break;
    let quitar = 0;
    while (quitar < sangria && (linea[quitar] === " " || linea[quitar] === "\t")) quitar++;
    cuerpo.push(linea.slice(quitar));
  }
  return { cabecera, source: cuerpo.join("\n") };
}

/** Marcas de cita y sangría que llevan las líneas que siguen a una valla; la de lista se vuelve espacios. */
const prefijoDeCuerpo = (prefijo: string): string =>
  prefijo.replace(/(?:[-+*]|\d+[.)])\s+$/, (marca) => " ".repeat(marca.length));

/** Pone un bloque nuevo justo debajo del que abre en `lineaInicio`, o null si ahí ya no está ese bloque. */
export function insertarBloqueDebajo(
  texto: string, lineaInicio: number, modo: string, nuevo: SeccionLeida,
): string | null {
  if (!leerSeccion(texto, lineaInicio, modo)) return null;
  const lineas = texto.split(/\r?\n/);
  const m = VALLA.exec(lineas[lineaInicio])!;
  let fin = lineaInicio + 1;
  while (fin < lineas.length) {
    const c = /^\s*(?:>\s*)*(`{3,}|~{3,})\s*$/.exec(lineas[fin]);
    if (c && c[1][0] === m[2][0] && c[1].length >= m[2].length) break;
    fin++;
  }
  if (fin === lineas.length) return null;
  const prefijo = prefijoDeCuerpo(m[1]);
  const bloque = ["", `\`\`\`${nuevo.cabecera}`, ...nuevo.source.split("\n"), "```"];
  if (lineas[fin + 1]?.replace(/^[\s>]+/, "")) bloque.push("");
  lineas.splice(fin + 1, 0, ...bloque.map((l) => (prefijo + l).replace(/\s+$/, "")));
  return lineas.join(texto.includes("\r\n") ? "\r\n" : "\n");
}

/**
 * Aplica los cambios al texto del fichero, o devuelve null si la sección ya no es la que se leyó:
 * escribir sobre una línea inesperada estropearía la nota. Las líneas del cuerpo van de
 * `lineaInicio + 1` en adelante, en el orden de la fuente que recibió el bloque.
 */
export function reescribirSeccion(
  texto: string,
  lineaInicio: number,
  modo: string,
  cambios: { cabecera?: string; lineas?: ReadonlyMap<number, string>; cuerpo?: string },
): string | null {
  const salto = texto.includes("\r\n") ? "\r\n" : "\n";
  const lineas = texto.split(/\r?\n/);
  const valla = lineas[lineaInicio];
  if (valla === undefined) return null;
  const m = VALLA.exec(valla);
  if (!m) return null;
  const info = (m[4] ?? "").trim();
  if (!new RegExp(`^_${modo}(?=\\s|\\(|$)`).test(info)) return null;
  if (cambios.cabecera !== undefined) {
    lineas[lineaInicio] = `${m[1]}${m[2]}${cambios.cabecera}`;
  }
  for (const [i, nueva] of cambios.lineas ?? []) {
    const n = lineaInicio + 1 + i;
    const actual = lineas[n];
    if (actual === undefined) return null;
    // El cuerpo no puede contener la valla de cierre: si la línea lo es, la sección cambió.
    if (/^\s*(?:>\s*)*(`{3,}|~{3,})\s*$/.test(actual)) return null;
    const prefijo = PREFIJO_CITA.exec(actual)?.[1] ?? "";
    // La sangría ya va en el prefijo: sin quitarla de `nueva` crecería en cada escritura.
    lineas[n] = prefijo + nueva.replace(/^\s+/, "");
  }
  if (cambios.cuerpo !== undefined) {
    const prefijo = prefijoDeCuerpo(m[1]);
    const cierra = (linea: string) => {
      const c = /^\s*(?:>\s*)*(`{3,}|~{3,})\s*$/.exec(linea);
      return c !== null && c[1][0] === m[2][0] && c[1].length >= m[2].length;
    };
    const nuevas = cambios.cuerpo.split(/\r?\n/);
    if (nuevas.some(cierra)) return null;
    let fin = lineaInicio + 1;
    while (fin < lineas.length && !cierra(lineas[fin])) fin++;
    lineas.splice(lineaInicio + 1, fin - lineaInicio - 1,
      ...nuevas.map((linea) => (prefijo + linea).replace(/\s+$/, "")));
  }
  return lineas.join(salto);
}
