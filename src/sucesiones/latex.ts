import { exprALatex } from "../CAS/api-legado";
import { igual, nombreLatex, parentesis } from "../complejos/latex";
import { valor, type Surdo } from "../geometria/surdo";
import { escrito, texDe } from "./exacto";
import { formaLatex, polinomioLatex } from "./forma";
import type { Pieza, Sucesion } from "./lectura";
import type { LimiteS } from "./propiedades";

export const idx = (nombre: string, i: string | number): string => `${nombreLatex(nombre)}_{${i}}`;
export const sd = (x: Surdo): string => texDe(valor(0, x));
/** Un valor como segundo sumando o factor. */
export const dentro = (t: string): string => t.startsWith("-") || /^\{?\\left\(-/.test(t) ? parentesis(t) : /(?!^)[+-](?![^{]*\})/.test(t) ? `\\left(${t}\\right)` : t;
export const conSigno = (t: string): string => t === "0" ? "" : t.startsWith("-") ? t : `+${t}`;
export const enesimo = (s: Sucesion): string => idx(s.nombre, "n");
export const lim = (s: Sucesion): string => `\\lim_{n\\to\\infty}${enesimo(s)}`;
export const nombreSuma = (s: Sucesion, n: number, solo: boolean): string => `S_{${n === Infinity ? "\\infty" : n}}${solo ? "" : `\\left(${enesimo(s)}\\right)`}`;

const LARGO_FORMULA = 220;
/** La fórmula en función de `n`; `null` si no la hay o es tan larga que no aclara nada. */
export function formulaLatex(s: Sucesion, largo = LARGO_FORMULA): string | null {
  const t = s.hallada?.expr || (s.nodo && !s.forma) ? s.nodo && exprALatex(s.nodo.toString()) : s.forma && formaLatex(s.forma, s.desde);
  return t && t.length <= largo ? t : null;
}
/** Los primeros términos separados por comas. */
export function primerosLatex(s: Sucesion, cuantos = 6): string {
  const hasta = Math.min(s.hasta, s.desde + cuantos - 1), t = Array.from({ length: hasta - s.desde + 1 }, (_, i) => texDe(s.valor(s.desde + i)));
  return `${t.join(",\\; ")}${s.hasta > hasta ? ",\\; \\ldots" : ""}`;
}
/** Lo que se escribió, en una línea. */
export function planteoLatex(s: Sucesion): string {
  if (s.origen === "explicita" || s.origen === "recurrente") return `${idx(s.nombre, `n${s.indice ? conSigno(String(s.indice)) : ""}`)}=${s.tex}`;
  return `${enesimo(s)}:\\; ${s.origen === "lista" ? primerosLatex(s, Math.max(4, Math.min(6, s.dados.length || 6))) : primerosLatex(s, 4)}`;
}
const inicialLatex = (s: Sucesion, i: Sucesion["iniciales"][number]): string => `${idx(s.nombre, i.n)}=${i.escrita ? i.escrita.texto.slice(i.escrita.ini, i.escrita.fin).trim() : texDe(i.v)}`;
export const terminoInicialLatex = (s: Sucesion, n: number): string | null => { const i = s.iniciales.find((x) => x.n === n); return i ? inicialLatex(s, i) : null; };
export const inicialesLatex = (s: Sucesion): string => s.iniciales.map((i) => inicialLatex(s, i)).join(",\\; ");
export function recurrenciaLatex(s: Sucesion): string | null {
  const l = s.hallada?.recurrencia ? { coef: s.hallada.recurrencia.coef, q: s.hallada.recurrencia.q.length ? [s.hallada.recurrencia.q] : [] } : s.origen === "recurrente" ? null : s.lineal;
  if (!l) return null;
  const t = l.coef.reduce((r, c, i) => { const k = sd(c); return c.length ? `${r}${r && !k.startsWith("-") ? "+" : ""}${k === "1" ? "" : k === "-1" ? "-" : dentroDeSuma(k)}${idx(s.nombre, `n-${i + 1}`)}` : r; }, "");
  return `${enesimo(s)}=${t}${l.q.length ? conSigno(polinomioLatex(l.q)) : ""}`;
}
const dentroDeSuma = (k: string): string => /(?!^)[+-](?![^{]*\})/.test(k) ? `\\left(${k}\\right)` : k;

export function valorLimiteLatex(l: LimiteS): string | null {
  if (l.tipo === "finito") return l.estimado ? `\\approx ${texDe(l.v)}` : igual(escrito(l.v));
  if (l.tipo === "infinito") return `= ${l.signo < 0 ? "-" : ""}\\infty`;
  return null;
}
export function limiteLatex(s: Sucesion, l: LimiteS): string | null {
  const v = valorLimiteLatex(l);
  return v ? `${lim(s)}${v}` : l.tipo === "no-existe" ? `\\nexists\\,${lim(s)}` : null;
}
export function tituloDe(p: Pieza, solo: boolean): string {
  switch (p.clase) {
    case "sucesion": return planteoLatex(p);
    case "termino": return idx(p.de.nombre, p.n);
    case "suma": return nombreSuma(p.de, p.n, solo);
    case "cual": return `${enesimo(p.de)}=${texDe(p.v)}`;
  }
}
