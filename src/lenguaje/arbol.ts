import type { Racional } from "../math/racional";

export interface Celda {
  readonly col: number;
  readonly fila: number;
  readonly fijaCol: boolean;
  readonly fijaFila: boolean;
  /** Dónde está escrita, para poder corregirla sin tocar lo demás. */
  readonly desde: number;
  readonly hasta: number;
}
export type Operador = "+" | "-" | "*" | "/" | "^" | "=" | "!=" | "<" | "<=" | ">" | ">=" | "and" | "or";
export type Nodo =
  | { readonly t: "num"; readonly v: Racional; readonly escrito: string }
  | { readonly t: "texto"; readonly v: string }
  | { readonly t: "nombre"; readonly n: string }
  | { readonly t: "celda"; readonly c: Celda }
  | { readonly t: "rango"; readonly a: Celda; readonly b: Celda }
  | { readonly t: "op"; readonly op: Operador; readonly a: Nodo; readonly b: Nodo }
  | { readonly t: "neg" | "no" | "fact" | "porcentaje" | "grados"; readonly a: Nodo }
  | { readonly t: "llama"; readonly f: string; readonly xs: readonly Nodo[] };

export const hijosDe = (n: Nodo): readonly Nodo[] => "xs" in n ? n.xs : n.t === "op" ? [n.a, n.b] : n.t === "neg" || n.t === "no" || n.t === "fact" || n.t === "porcentaje" || n.t === "grados" ? [n.a] : [];
export function visitar(n: Nodo, f: (n: Nodo) => void): void { f(n); for (const h of hijosDe(n)) visitar(h, f); }

export function nombreColumna(col: number): string {
  let s = "";
  for (let c = col + 1; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + (c - 1) % 26) + s;
  return s;
}
export const indiceColumna = (s: string): number => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const nombreCelda = (col: number, fila: number): string => `${nombreColumna(col)}${fila + 1}`;
