import { nombreLatex } from "../complejos/latex";
import type { Nodo } from "./expresion";
import type { BloqueMatrices, Pieza, PiezaPropios, PiezaSistema, PiezaValor } from "./lectura";
import { altoDe, anchoDe, columnas, multiplicarM, type Matriz } from "./matriz";

/** Una columna que se puede arrastrar: de qué línea y cuál. */
export interface Asa { readonly pieza: PiezaValor; readonly columna: number }
export interface Flecha { readonly id: string; readonly v: Matriz; readonly tex: string; readonly color: number; readonly asa: Asa | null; readonly tenue: boolean }

/** Lo que se ve en el plano de la pieza elegida. */
export interface Vista {
  readonly color: number;
  /** La matriz 2×2 que deforma la cuadrícula. */
  readonly transforma: Matriz | null;
  readonly flechas: readonly Flecha[];
  /** Una figura, por sus vértices, y su imagen. */
  readonly figura: { readonly antes: Matriz; readonly despues: Matriz } | null;
  readonly propios: PiezaPropios | null;
  readonly sistema: PiezaSistema | null;
}

export const esDeDos = (m: Matriz): boolean => altoDe(m) === 2 && anchoDe(m) === 2 && !m.corte;
const esVector = (m: Matriz): boolean => altoDe(m) === 2 && anchoDe(m) === 1;
const matrizDe = (p: PiezaValor): Matriz | null => p.cosa.t === "matriz" ? p.cosa.m : null;
const e = (n: number): string => `\\vec{e}_{${n}}`;

/** `null` si la pieza no cabe en el plano y solo se puede escribir. */
export function vistaDe(b: BloqueMatrices, p: Pieza): Vista | null {
  const color = b.piezas.indexOf(p);
  const origen = (n: Nodo): PiezaValor | null => (n.t === "nombre" ? b.piezas.find((q): q is PiezaValor => q.clase === "valor" && q.nombre === n.n) : n.t === "lit" ? b.piezas.find((q): q is PiezaValor => q.clase === "valor" && q.nodo === n) : null) ?? null;
  const asaDe = (q: PiezaValor | null, columna: number): Asa | null => q?.escrita ? { pieza: q, columna } : null;
  const deMatriz = (m: Matriz, n: Nodo, nombre: string | null): Flecha[] => [0, 1].map((j) => ({
    id: `c${j}`, v: columnas(m, j, j + 1), tex: `${nombre ?? ""}${nombre ? e(j + 1) : `${e(j + 1)}'`}`, color, asa: asaDe(origen(n), j), tenue: false,
  }));
  const base = { color, transforma: null, flechas: [], figura: null, propios: null, sistema: null };
  if (p.clase === "sistema") return p.incognitas.length === 2 && !p.traspuesta && anchoDe(p.b) === 1 ? { ...base, sistema: p } : null;
  if (p.clase === "propios") return esDeDos(p.de) ? { ...base, transforma: p.de, flechas: deMatriz(p.de, p.nodo, p.nodo.t === "nombre" ? nombreLatex(p.nodo.n) : null), propios: p } : null;
  if (p.clase === "estudio") return null;
  const m = matrizDe(p), o = p.operacion;
  if (o?.op === "*" && o.a.t === "matriz" && o.b.t === "matriz" && esDeDos(o.a.m) && !esDeDos(o.b.m) && altoDe(o.b.m) === 2 && p.nodo.t === "op") {
    const { a, b: der } = p.nodo, cambio = o.a.m, antes = o.b.m, despues = multiplicarM(cambio, antes);
    if (!esVector(antes)) return { ...base, transforma: cambio, figura: { antes, despues } };
    const tex = der.t === "nombre" ? nombreLatex(der.n) : "\\vec{v}", izq = a.t === "nombre" ? nombreLatex(a.n) : "A";
    return { ...base, transforma: cambio, flechas: [
      { id: "v", v: antes, tex, color: origen(der) ? b.piezas.indexOf(origen(der)!) : color, asa: asaDe(origen(der), 0), tenue: origen(der) === null },
      { id: "av", v: despues, tex: p.nombre ? nombreLatex(p.nombre) : `${izq}${tex}`, color, asa: null, tenue: false },
    ] };
  }
  if (m && esDeDos(m)) return { ...base, transforma: m, flechas: deMatriz(m, p.nodo.t === "lit" ? p.nodo : { t: "num", v: "" }, p.nombre ? nombreLatex(p.nombre) : null) };
  if (m && esVector(m)) {
    const otros = b.piezas.filter((q): q is PiezaValor => q !== p && q.clase === "valor" && q.nombre !== null && q.cosa.t === "matriz" && esVector(q.cosa.m));
    const flecha = (q: PiezaValor): Flecha => ({ id: `p${q.fila}`, v: matrizDe(q)!, tex: q.nombre ? nombreLatex(q.nombre) : "\\vec{v}", color: b.piezas.indexOf(q), asa: asaDe(q, 0), tenue: q !== p });
    return { ...base, flechas: [...otros, p].map(flecha) };
  }
  if (p.cosa.t === "escalar" && o && "a" in o && !("t" in o.a) && o.op !== "pot" && esDeDos(o.a) && p.nodo.t === "fn") {
    return { ...base, transforma: o.a, flechas: deMatriz(o.a, p.nodo.a, p.nodo.a.t === "nombre" ? nombreLatex(p.nodo.a.n) : null) };
  }
  return null;
}
