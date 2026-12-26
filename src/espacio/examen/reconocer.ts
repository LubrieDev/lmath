import { aNumero, rac, type Racional } from "../../math/racional";
import { racionalCercano } from "../../math/simbolico/raicesSimbolicas";
import type { ValorExacto } from "../../math/simbolico/valorExacto";
import { aproximar, deFraccion, negadoX, numero, PI, productoX, raizX, sumaX, type Exacto, type Numero } from "./numero";

export const deValor = (n: number, v: ValorExacto | null): Numero =>
  numero(n, v && sumaX(deFraccion(v.a), v.b.n === 0n ? [] : productoX(deFraccion(v.b), raizX(deFraccion(rac(v.d))) ?? [])));

/** Las formas exactas que un decimal podría tener; ninguna vale hasta sustituirla. */
export function propuestas(v: number): Exacto[] {
  const cerca = (r: Racional | null, x: number): boolean => r !== null && Math.abs(aNumero(r) - x) < 1e-9 * (1 + Math.abs(x)), formas: Exacto[] = [];
  const r = racionalCercano(v, 60n), p = racionalCercano(v / Math.PI, 24n), c = racionalCercano(v * v, 60n);
  if (Math.abs(v) < 1e-9) return [[]];
  if (r && cerca(r, v)) formas.push(deFraccion(r));
  if (p && cerca(p, v / Math.PI)) formas.push(productoX(PI, deFraccion(p)));
  if (c && cerca(c, v * v)) { const s = raizX(deFraccion(c)); if (s) formas.push(v < 0 ? negadoX(s) : s); }
  return formas.filter((x) => Math.abs(aproximar(x) - v) < 1e-8 * (1 + Math.abs(v)));
}
