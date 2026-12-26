import type { MarkdownPostProcessorContext } from "obsidian";

/**
 * Los bloques con PLANO, que son los que admiten un encabezado con límites y opciones
 * (`_graph(-4,4:-3,2; pi)`). `_trig` y `_vector` tienen su propio lienzo y no lo leen.
 */
export const MODOS_CON_CABECERA = ["graph", "system", "derivate", "integral", "limit", "sum", "taylor", "graph3d", "geo", "complex", "matrix", "sequence", "algebra", "algorithm", "tensor", "ode", "contour"] as const;
export type ModoConCabecera = typeof MODOS_CON_CABECERA[number];

const CLASE_CABECERA = new RegExp(`^language-_(${MODOS_CON_CABECERA.join("|")})\\(`);

/** Lectura conserva los paréntesis en language-*; Live Preview separa el nombre del bloque. */
export async function procesarCabecerasGraph(
  raiz: HTMLElement,
  ctx: MarkdownPostProcessorContext,
  procesar: (modo: ModoConCabecera, source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => Promise<void>,
): Promise<void> {
  // La clase `language-…` es la palabra de información HASTA EL PRIMER ESPACIO, así que
  // `_graph(-4,4:-3,2; pi)` llega como `language-_graph(-4,4:-3,2;`. El encabezado completo se
  // recupera del texto de la sección: el primero aún no usado que empiece por lo recortado.
  const seccion = ctx.getSectionInfo?.(raiz) ?? null;
  const textoSeccion = seccion
    ? seccion.text.split(/\r?\n/).slice(seccion.lineStart, seccion.lineEnd + 1).join("\n")
    : null;
  const usadas = new Set<string>();
  for (const code of raiz.querySelectorAll("pre > code")) {
    let modo: ModoConCabecera | null = null;
    let lenguaje: string | null = null;
    for (const clase of code.classList) {
      const m = clase.match(CLASE_CABECERA);
      if (m) { modo = m[1] as ModoConCabecera; lenguaje = clase; break; }
    }
    if (!modo || !lenguaje) continue;
    const recortada = lenguaje.slice("language-".length);
    let cabecera = recortada;
    if (textoSeccion !== null) {
      const candidatas = cabecerasGraph(textoSeccion, modo);
      const i = candidatas.findIndex((c, k) => !usadas.has(`${modo}:${k}`) && c.startsWith(recortada));
      if (i >= 0) { usadas.add(`${modo}:${i}`); cabecera = candidatas[i]; }
    }
    const el = createDiv();
    el.className = `block-language-_${modo}`;
    el.dataset.lmathGraphHeader = cabecera;
    const source = (code.textContent ?? "").replace(/\n$/, "");
    code.parentElement!.replaceWith(el);
    await procesar(modo, source, el, ctx);
  }
}

/** Lee encabezados, nunca fórmulas que casualmente contengan `_graph(...)`. */
export function cabecerasGraph(texto: string, modo: ModoConCabecera = "graph"): string[] {
  return vallasGraph(texto, modo).map((v) => v.info);
}

/** Lo mismo, con la línea (relativa a `texto`) de cada valla: lo necesita quien escribe en el bloque. */
export function vallasGraph(texto: string, modo: string = "graph"): { info: string; linea: number }[] {
  const resultado: { info: string; linea: number }[] = [];
  const inicio = new RegExp(`^_${modo}(?=\\s|\\(|$)`);
  let cerca: string | null = null;
  texto.split(/\r?\n/).forEach((linea, n) => {
    const limpia = linea.replace(/^\s*(?:>\s*)*/, "");
    const m = limpia.match(/^\s*(?:[-+*]\s+|\d+[.)]\s+)?(`{3,}|~{3,})(.*)$/);
    if (!m) return;
    if (cerca) {
      if (m[1][0] === cerca[0] && m[1].length >= cerca.length && !m[2].trim()) cerca = null;
      return;
    }
    cerca = m[1];
    const info = m[2].trim();
    if (inicio.test(info)) resultado.push({ info, linea: n });
  });
  return resultado;
}

/** getSectionInfo también puede abarcar una lista o un callout con varios bloques. */
export function leerCabeceraGraph(
  el: HTMLElement, ctx: MarkdownPostProcessorContext, modo: ModoConCabecera = "graph",
): string | null {
  const seccion = ctx.getSectionInfo(el);
  if (!seccion) return el.dataset?.lmathGraphHeader ?? null;
  const cabeceras = cabecerasGraph(seccion.text.split(/\r?\n/)
    .slice(seccion.lineStart, seccion.lineEnd + 1).join("\n"), modo);
  if (cabeceras.length <= 1) return cabeceras[0] ?? null;
  let raiz = el;
  while (raiz.parentElement) {
    const info = ctx.getSectionInfo(raiz.parentElement);
    if (!info || info.lineStart !== seccion.lineStart || info.lineEnd !== seccion.lineEnd) break;
    raiz = raiz.parentElement;
  }
  const bloques = [...raiz.querySelectorAll(
    `.block-language-_${modo}, code.language-_${modo}, code[class*="language-_${modo}("]`)];
  return cabeceras[bloques.indexOf(el)] ?? null;
}

export function tieneCabecera(modo: string): modo is ModoConCabecera {
  return (MODOS_CON_CABECERA as readonly string[]).includes(modo);
}

/**
 * Línea ABSOLUTA del fichero donde abre este bloque (su valla), o null si no vive en un fichero
 * editable o no se puede saber cuál de los bloques de la sección es. Mismo criterio que
 * `leerCabeceraGraph` para distinguir varios bloques en una misma sección.
 */
export function lineaDeValla(
  el: HTMLElement, ctx: MarkdownPostProcessorContext, modo: string,
): number | null {
  const seccion = ctx.getSectionInfo(el);
  if (!seccion) return null;
  const vallas = vallasGraph(seccion.text.split(/\r?\n/)
    .slice(seccion.lineStart, seccion.lineEnd + 1).join("\n"), modo);
  if (vallas.length === 0) return null;
  if (vallas.length === 1) return seccion.lineStart + vallas[0].linea;
  let raiz = el;
  while (raiz.parentElement) {
    const info = ctx.getSectionInfo(raiz.parentElement);
    if (!info || info.lineStart !== seccion.lineStart || info.lineEnd !== seccion.lineEnd) break;
    raiz = raiz.parentElement;
  }
  const bloques = [...raiz.querySelectorAll(
    `.block-language-_${modo}, code.language-_${modo}, code[class*="language-_${modo}("]`)];
  const i = bloques.indexOf(el);
  return i >= 0 && vallas[i] ? seccion.lineStart + vallas[i].linea : null;
}
