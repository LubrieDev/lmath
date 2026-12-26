// Los cruces de dos fronteras con su forma exacta: rectas con curvas polinómicas, cónicas que comparten
// la parte cuadrática y gráficas `y = f(x)`.

import { ecuacionAPolinomio } from "../math/extraer";
import { variablesLibresDe } from "../math/dominio";
import { compilarFuncion } from "../algebra/evaluador";
import { escalarPol, esNulo, grado, type Polinomio } from "../math/polinomio";
import { gradoX, gradoY, resta2, sustituirX, sustituirY, type Polinomio2 } from "../math/polinomio2";
import { aNumero, CERO, cociente, negado, UNO, type Racional } from "../math/racional";
import { raicesConForma } from "../math/simbolico/raicesSimbolicas";
import { aLatexE } from "../math/simbolico/valorExacto";
import { corteDe, type Corte } from "./conjuntoReal";
import { curvaExplicita, puntosDeCurva } from "./puntosCurva";
import { racionalLatex } from "./valorExacto";

export interface Vertice { readonly x: Corte; readonly y: Corte }

/** Los dos lados de una frontera, ya normalizados. */
export type Lados = readonly [string, string];

const coef = (p: Polinomio2, i: number, j: number): Racional => p[j]?.[i] ?? CERO;
const esLineal = (p: Polinomio2): boolean => gradoX(p) <= 1 && gradoY(p) <= 1 && coef(p, 1, 1).n === 0n;
const raicesDe = (p: Polinomio): Corte[] => raicesConForma(p).map(({ raiz, exacto }) =>
  exacto ? { valor: raiz.valor, tex: aLatexE(exacto), exacto: true } : corteDe(raiz.valor));
const racional = (r: Racional): Corte => ({ valor: aNumero(r), tex: racionalLatex(r), exacto: true });

function conRecta(recta: Polinomio2, otra: Polinomio2): Vertice[] | null {
  const a = coef(recta, 1, 0), b = coef(recta, 0, 1), c = coef(recta, 0, 0);
  if (b.n !== 0n) {
    const y: Polinomio = escalarPol([c, a], negado(cociente(UNO, b)));
    const p = sustituirY(otra, y);
    return esNulo(p) ? null : raicesDe(p).map((x) => ({ x, y: corteDe(aNumero(y[0] ?? CERO) + aNumero(y[1] ?? CERO) * x.valor) }));
  }
  if (a.n === 0n) return null;
  const x = negado(cociente(c, a)), p = sustituirX(otra, x);
  return esNulo(p) ? null : raicesDe(p).map((y) => ({ x: racional(x), y }));
}

const despejada = ([a, b]: Lados): string | null =>
  a === "y" && !variablesLibresDe(b).includes("y") ? b : b === "y" && !variablesLibresDe(a).includes("y") ? a : null;

/** `null` si no hay forma de asegurar que están todos. */
export function verticesDe(l: Lados, m: Lados): Vertice[] | null {
  const p = ecuacionAPolinomio(l.join(" = ")), q = ecuacionAPolinomio(m.join(" = "));
  const polinomica = (r: typeof p): Polinomio2 | null => r && gradoX(r.denominador) <= 0 && gradoY(r.denominador) <= 0 ? r.p : null;
  const pp = polinomica(p), qq = polinomica(q);
  if (pp && qq) {
    if (esLineal(pp)) return conRecta(pp, qq);
    if (esLineal(qq)) return conRecta(qq, pp);
    const guia = [[2, 0], [0, 2], [1, 1]].find(([i, j]) => coef(pp, i, j).n !== 0n && coef(qq, i, j).n !== 0n);
    if (guia && grado2(pp) === 2 && grado2(qq) === 2) {
      const [i, j] = guia, k = cociente(coef(pp, i, j), coef(qq, i, j));
      const recta = resta2(pp, qq.map((fila) => escalarPol(fila, k)));
      if (esLineal(recta)) return conRecta(recta, pp);
    }
  }
  const f = despejada(l), g = despejada(m);
  if (f && g) {
    const curva = curvaExplicita(`(${f}) - (${g})`, null);
    if (!curva) return null;
    const alto = compilarFuncion(f, "x");
    return puntosDeCurva(curva, [-30, 30]).raices.flatMap((x) => {
      const y = alto(x);
      return typeof y === "number" && Number.isFinite(y) ? [{ x: corteDe(x), y: corteDe(y) }] : [];
    });
  }
  const vertical = [l, m].map((s) => ecuacionAPolinomio(s.join(" = "))).findIndex((r) => r !== null && gradoY(r.p) === 0 && grado(r.p[0]) === 1 && gradoX(r.denominador) <= 0);
  const altura = vertical === 0 ? g : vertical === 1 ? f : null;
  if (altura === null) return null;
  const [x] = raicesDe((vertical === 0 ? p : q)!.p[0]), y = compilarFuncion(altura, "x")(x.valor);
  return typeof y === "number" && Number.isFinite(y) ? [{ x, y: corteDe(y) }] : [];
}

const grado2 = (p: Polinomio2): number => Math.max(...p.map((fila, j) => esNulo(fila) ? 0 : grado(fila) + j));
