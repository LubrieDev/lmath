import type { Valor } from "../geometria/surdo";
import { igualA, texDe } from "./exacto";
import { idx, nombreSuma, terminoInicialLatex } from "./latex";
import { INDICE_MAXIMO, type BloqueSucesiones, type Pieza, type Sucesion } from "./lectura";
import { dentroDe, propiedadesDe, sumaHasta, sumasHasta } from "./propiedades";

/** Una fila de puntos: los términos de una sucesión o sus sumas parciales. */
export interface Traza { readonly s: Sucesion; readonly color: number; readonly sumas: boolean; readonly hasta: number; readonly tenue: boolean; readonly y: (n: number) => number }
export interface Banda { readonly l: number; readonly eps: number; /** El primer término desde el que todos caen dentro. */ readonly n: number | null }
export interface Vista {
  readonly color: number;
  readonly trazas: readonly Traza[];
  readonly limites: readonly { readonly v: Valor; readonly tex: string }[];
  readonly banda: Banda | null;
  readonly destacado: { readonly traza: Traza; readonly n: number } | null;
  /** La recurrencia que se puede ver como una telaraña. */
  readonly telarana: Sucesion | null;
  readonly desde: number;
  readonly hasta: number;
}

const TERMINOS = 12, MINIMOS = 6, CONSULTA_JUNTO = 60, BANDA_JUNTO = 150;
export const haySolo = (b: BloqueSucesiones): boolean => b.piezas.filter((p) => p.clase === "sucesion").length < 2;
export const sucesionDe = (p: Pieza): Sucesion => p.clase === "sucesion" ? p : p.de;
/** El valor de un punto, con todas sus cifras. */
export const valorDe = (t: Traza, n: number): Valor => t.sumas ? sumaHasta(t.s, n) : t.s.valor(n);
export const rotuloDe = (t: Traza, n: number, solo: boolean): string => (t.sumas ? null : terminoInicialLatex(t.s, n)) ?? `${t.sumas ? nombreSuma(t.s, n, solo) : idx(t.s.nombre, n)}${igualA(valorDe(t, n))}`;

/** Los términos que caben sin que los últimos aplasten a los primeros. */
function cuantosCaben(ts: readonly Traza[], desde: number, hasta: number): number {
  const alto = (n: number): number => Math.max(...ts.map((t) => { const y = t.y(n); return Number.isFinite(y) ? Math.abs(y) : Infinity; }));
  let n = hasta;
  while (n > desde + MINIMOS - 1 && alto(n) > 40 * Math.max(alto(desde), alto(desde + 1), alto(desde + 2), 1e-9)) n--;
  return n;
}

export function vistaDe(b: BloqueSucesiones, p: Pieza): Vista {
  const s = sucesionDe(p), color = b.piezas.indexOf(p), sucesiones = b.piezas.filter((q): q is Sucesion => q.clase === "sucesion");
  const terminos = sucesiones.map((q): Traza => ({ s: q, color: b.piezas.indexOf(q), sumas: false, hasta: Math.min(q.hasta, q.desde + INDICE_MAXIMO), tenue: q !== s, y: q.numero }));
  const propia = terminos.find((t) => t.s === s)!, { limite, serie } = propiedadesDe(s), infinita = p.clase === "suma" && p.n === Infinity;
  const n = p.clase === "termino" || p.clase === "cual" || (p.clase === "suma" && !infinita) ? p.n : null;
  const sumas: Traza | null = p.clase === "suma" ? { s, color, sumas: true, hasta: infinita ? Math.min(s.hasta, s.desde + INDICE_MAXIMO) : p.n, tenue: false, y: () => NaN } : null;
  let hasta = Math.min(s.hasta, s.desde + Math.max(TERMINOS, s.dados.length + 3) - 1), desde = s.desde;
  if (n !== null) {
    if (n - s.desde <= CONSULTA_JUNTO) hasta = Math.min(s.hasta, Math.max(n + (p.clase === "suma" ? 0 : 2), s.desde + MINIMOS));
    else { desde = n - TERMINOS; hasta = Math.min(s.hasta, n + 3); }
  }
  const conSumas = sumas && { ...sumas, y: sumasHasta(s, infinita ? s.desde + SUMAS_MAXIMAS : sumas.hasta) };
  const trazas = conSumas ? [propia, conSumas] : terminos;
  if (n === null) hasta = cuantosCaben(conSumas ? trazas : [propia], desde, hasta);
  const l = !sumas && limite?.tipo === "finito" ? limite.v : null, eps = l && b.epsilon ? { l: l.n, eps: b.epsilon, n: dentroDe(s, l.n, b.epsilon) } : null;
  if (eps?.n && n === null && eps.n - s.desde < BANDA_JUNTO) hasta = Math.max(hasta, Math.ceil(eps.n * 1.25) + 2);
  const limites = infinita && serie?.tipo === "finito" ? [{ v: serie.v, tex: `S_{\\infty}${igualA(serie.v)}` }]
    : sumas || !limite ? [] : limite.tipo === "finito" ? [{ v: limite.v, tex: `L${limite.estimado ? `\\approx ${texDe(limite.v)}` : igualA(limite.v)}` }]
    : limite.tipo === "no-existe" && limite.ramas ? limite.ramas.map((v, i) => ({ v, tex: `${idx(s.nombre, i ? "2k+1" : "2k")}\\to ${texDe(v)}` })) : [];
  return { color, trazas, limites, banda: eps, destacado: n === null ? null : { traza: conSumas ?? propia, n }, telarana: s.mapa && !sumas ? s : null, desde, hasta };
}
const SUMAS_MAXIMAS = 4000;
