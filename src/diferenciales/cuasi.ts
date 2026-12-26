import { type E, NUM_E, UN, clave, contiene, esNum, fun, neg, num, pot, prod, sim, sum } from "../expresiones/arbol";
import { recta } from "../expresiones/ceros";
import { expandirLeida } from "../expresiones/transformar";
import { type Racional, CERO, UNO, cociente, esCero, esEntero, negado, producto, resta, suma } from "../math/racional";

/** Un complejo de partes racionales. */
export type Gauss = readonly [Racional, Racional];
export const mas = (a: Gauss, b: Gauss): Gauss => [suma(a[0], b[0]), suma(a[1], b[1])];
export const por = (a: Gauss, b: Gauss): Gauss => [resta(producto(a[0], b[0]), producto(a[1], b[1])), suma(producto(a[0], b[1]), producto(a[1], b[0]))];
const entre = (a: Gauss, b: Gauss): Gauss => { const n = suma(producto(b[0], b[0]), producto(b[1], b[1])), [x, y] = por(a, [b[0], negado(b[1])]); return [cociente(x, n), cociente(y, n)]; };
const nulo = (a: Gauss): boolean => esCero(a[0]) && esCero(a[1]);
const real = (n: number): Gauss => [{ n: BigInt(n), d: 1n }, CERO];

/** `k·xⁿ·e^{ax}·cos(bx)`, o con seno. */
export interface Cuasi { readonly k: E; readonly n: number; readonly a: Racional; readonly b: Racional; readonly seno: boolean }
const GRADO_MAXIMO = 12;

const factores = (e: E): readonly E[] => e.t === "prod" ? e.xs : [e];
/** Los sumandos de `e` en esa forma; `null` si alguno no la tiene. */
export function enCuasi(e: E, x: string): Cuasi[] | null {
  const abierta = expandirLeida({ e, noNegativos: [] }).e, r: Cuasi[] = [];
  for (const s of abierta.t === "sum" ? abierta.xs : [abierta]) {
    const k: E[] = [];
    let n = 0, a: Racional = CERO, b: Racional | null = null, seno = false;
    for (const g of factores(s)) {
      const f = g.t === "pot" && g.b.t === "pot" && !contiene(g.b.b, x) && g.e.t === "num" ? pot(g.b.b, prod(g.b.e, g.e)) : g;
      if (!contiene(f, x)) { k.push(f); continue; }
      if (f.t === "sim") { n++; continue; }
      if (f.t === "pot" && f.b.t === "sim" && f.b.s === x && f.e.t === "num" && esEntero(f.e.v) && f.e.v.n > 0n) { n += Number(f.e.v.n); continue; }
      if (f.t === "pot" && !contiene(f.b, x)) {
        const l = recta(f.e, x);
        if (!l || clave(f.b) !== clave(NUM_E) || l.a.t !== "num") return null;
        a = suma(a, l.a.v);
        if (!esNum(l.b, 0)) k.push(pot(NUM_E, l.b));
        continue;
      }
      if (f.t === "fun" && (f.f === "sin" || f.f === "cos") && b === null) {
        const l = recta(f.xs[0], x);
        if (!l || l.a.t !== "num" || !esNum(l.b, 0)) return null;
        b = l.a.v; seno = f.f === "sin";
        continue;
      }
      return null;
    }
    if (n > GRADO_MAXIMO) return null;
    r.push({ k: prod(...k), n, a, b: b ?? CERO, seno });
  }
  return r;
}

const factorial = (n: number): bigint => { let r = 1n; for (let i = 2n; i <= BigInt(n); i++) r *= i; return r; };
/** Los coeficientes de `P(D + λ)`. */
function corrido(p: readonly Racional[], l: Gauss): Gauss[] {
  let r: Gauss[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const s: Gauss[] = Array.from({ length: r.length + 1 }, () => real(0));
    r.forEach((c, j) => { s[j] = mas(s[j], por(c, l)); s[j + 1] = mas(s[j + 1], c); });
    s[0] = mas(s[0], [p[i], CERO]);
    r = s;
  }
  return r;
}
/** Una solución de `P(D)y = g`: `P(D)(e^{λx}Q) = e^{λx}P(D + λ)Q`, y `Q` sale de mayor a menor grado. */
export function particularCuasi(p: readonly Racional[], g: Cuasi, x: string): { readonly e: E; readonly resonancia: number } {
  const c = corrido(p, [g.a, g.b]), m = c.findIndex((v) => !nulo(v)), q: Gauss[] = Array.from({ length: g.n + m + 1 }, () => real(0));
  for (let j = g.n; j >= 0; j--) {
    let r = real(j === g.n ? 1 : 0);
    for (let k = m + 1; k < c.length && j + k < q.length; k++) r = mas(r, por(por(c[k], q[j + k]), [{ n: -(factorial(j + k) / factorial(j)), d: 1n }, CERO]));
    q[j + m] = entre(r, por(c[m], [{ n: factorial(j + m) / factorial(j), d: 1n }, CERO]));
  }
  const poli = (parte: 0 | 1): E => sum(...q.map((v, i) => prod(num(v[parte]), pot(sim(x), num(i)))).reverse()), angulo = prod(num(g.b), sim(x)), R = poli(0), I = poli(1);
  const onda = esCero(g.b) ? (g.seno ? num(0) : R) : g.seno ? sum(prod(R, fun("sin", angulo)), prod(I, fun("cos", angulo))) : sum(prod(R, fun("cos", angulo)), neg(prod(I, fun("sin", angulo))));
  return { e: prod(g.k, esCero(g.a) ? UN : pot(NUM_E, prod(num(g.a), sim(x))), onda), resonancia: m };
}
/** La primitiva de `e` cuando es de esa forma. */
export function integrarCuasi(e: E, x: string): E | null {
  const cs = enCuasi(e, x);
  return cs && sum(...cs.map((c) => particularCuasi([CERO, UNO], c, x).e));
}
