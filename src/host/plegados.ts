import type { App, MarkdownPostProcessorContext } from "obsidian";
import { esTextoEnMemoria } from "./textoEnMemoria";
import { lineaDeValla, vallasGraph } from "./cabeceraGraph";

/** Un bloque con la fórmula apartada: `n` cuenta los idénticos anteriores e `i` los del mismo tipo. */
export interface Plegado { readonly m: string; readonly h: string; readonly n: number; readonly i: number }
export type Plegados = Readonly<Record<string, readonly Plegado[]>>;

const CLAVE = "lmath-plegados";
const NOTAS_MAXIMAS = 300;

export function huella(source: string): string {
  let h = 0x811c9dc5;
  for (const c of source.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join("\n")) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0;
  return h.toString(36);
}

/** Las huellas de los bloques de un tipo, en el orden de la nota. */
export function huellasDe(texto: string, modo: string): { readonly linea: number; readonly h: string }[] {
  const lineas = texto.split(/\r?\n/);
  return vallasGraph(texto, modo).map(({ linea }) => {
    const cuerpo: string[] = [];
    for (let k = linea + 1; k < lineas.length; k++) {
      const limpia = lineas[k].replace(/^\s*(?:>\s*)*/, "");
      if (/^(?:`{3,}|~{3,})\s*$/.test(limpia)) break;
      cuerpo.push(limpia);
    }
    return { linea, h: huella(cuerpo.join("\n")) };
  });
}

/** El bloque `i` de la nota, o el mismo tras editarlo: ocupa su sitio y lo escrito antes ya no está. */
export function buscarPlegado(entradas: readonly Plegado[], modo: string, huellas: readonly string[], i: number): Plegado | null {
  const h = huellas[i], n = huellas.slice(0, i).filter((x) => x === h).length;
  return entradas.find((e) => e.m === modo && e.h === h && e.n === n)
    ?? entradas.find((e) => e.m === modo && e.i === i && !huellas.includes(e.h)) ?? null;
}

const leer = (app: App): Plegados => {
  const v = app.loadLocalStorage(CLAVE) as unknown;
  return v && typeof v === "object" && !Array.isArray(v) ? v as Plegados : {};
};

/** La nota tocada pasa al final, así que las que se olvidan son las más antiguas. */
export function conNota(todos: Plegados, ruta: string, entradas: readonly Plegado[]): Plegados {
  const resto = Object.entries(todos).filter(([r]) => r !== ruta);
  return Object.fromEntries([...resto, ...(entradas.length ? [[ruta, entradas] as const] : [])].slice(-NOTAS_MAXIMAS));
}

export function renombrarPlegados(app: App, antes: string, ahora: string): void {
  const todos = leer(app), entradas = todos[antes];
  if (entradas) app.saveLocalStorage(CLAVE, conNota(conNota(todos, antes, []), ahora, entradas));
}

/** Lo que el bloque recordaba de su fórmula y cómo recordarlo al apartarla o devolverla. */
export function recordarPlegado(
  app: App, ctx: MarkdownPostProcessorContext, el: HTMLElement, modo: string, source: string, heredado?: boolean,
): { plegado: boolean; alPlegar?: (plegado: boolean) => void } {
  const ruta = ctx.sourcePath;
  if (!ruta || esTextoEnMemoria(ruta)) return { plegado: heredado ?? false };
  const situar = (): { huellas: string[]; i: number; seguro: boolean } => {
    const linea = lineaDeValla(el, ctx, modo), seccion = ctx.getSectionInfo(el);
    const bloques = seccion && linea !== null ? huellasDe(seccion.text, modo) : [], i = bloques.findIndex((b) => b.linea === linea);
    return i < 0 ? { huellas: [huella(source)], i: 0, seguro: false } : { huellas: bloques.map((b) => b.h), i, seguro: true };
  };
  const guardar = (plegado: boolean): void => {
    const todos = leer(app), entradas = todos[ruta] ?? [];
    if (!plegado && !entradas.length) return;
    const { huellas, i } = situar(), previo = buscarPlegado(entradas, modo, huellas, i), h = huellas[i];
    const nuevo: Plegado = { m: modo, h, n: huellas.slice(0, i).filter((x) => x === h).length, i };
    if (plegado && previo && (["h", "n", "i"] as const).every((k) => previo[k] === nuevo[k])) return;
    app.saveLocalStorage(CLAVE, conNota(todos, ruta, [...entradas.filter((e) => e !== previo), ...(plegado ? [nuevo] : [])]));
  };
  if (heredado !== undefined) { guardar(heredado); return { plegado: heredado, alPlegar: guardar }; }
  const entradas = leer(app)[ruta];
  if (!entradas?.length) return { plegado: false, alPlegar: guardar };
  const { huellas, i, seguro } = situar(), plegado = buscarPlegado(entradas, modo, huellas, i) !== null;
  if (plegado && seguro) guardar(true);
  return { plegado, alPlegar: guardar };
}
