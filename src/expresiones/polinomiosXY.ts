import type { Polinomio2 } from "../math/polinomio2";
import type { Racional } from "../math/racional";
import type { Anillo, Poli } from "./polinomios";

const coeficienteTexto = (c: Racional): string => (c.d === 1n ? `(${c.n})` : `(${c.n}/${c.d})`);

/** Un polinomio en `x` e `y` escrito para volver a leerlo con el analizador del motor. */
export const textoXY = (p: Poli): string => p.length === 0 ? "0" : p.map((t) => [
  coeficienteTexto(t.c), ...["x", "y"].flatMap((v, i) => (t.e[i] === 0 ? [] : [`${v}^${t.e[i]}`])),
].join("*")).join("+");

export const enAnillo = (A: Anillo, p: Polinomio2): Poli => A.normal(p.flatMap((c, j) => c.map((k, i) => ({ e: [i, j], c: k }))));
