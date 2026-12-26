import type { E } from "./arbol";
import { evaluar } from "./evaluar";

type Rango = readonly [number, number];
const TODO: Rango = [-Infinity, Infinity];
const por = (a: number, b: number): number => (a === 0 || b === 0 ? 0 : a * b);
const deEsquinas = ([a, b]: Rango, [c, d]: Rango): Rango => { const xs = [por(a, c), por(a, d), por(b, c), por(b, d)]; return [Math.min(...xs), Math.max(...xs)]; };

/** Entre qué valores está `e` donde existe, valgan lo que valgan sus letras. Puede ser más ancho de lo justo. */
export function rango(e: E): Rango {
  if (e.t === "num" || (e.t === "sim" && ["e", "pi"].includes(e.s))) { const v = evaluar(e); return [v, v]; }
  if (e.t === "sim") return TODO;
  if (e.t === "sum") return e.xs.map(rango).reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0] as Rango);
  if (e.t === "prod") return e.xs.map(rango).reduce(deEsquinas, [1, 1] as Rango);
  if (e.t === "pot") {
    const [a, b] = rango(e.b);
    if (e.e.t !== "num") return [0, Infinity];
    const { n, d } = e.e.v, k = Number(n) / Number(d);
    if (n < 0n) return n % 2n === 0n || d % 2n === 0n || a >= 0 ? [0, Infinity] : TODO;
    if (d % 2n === 0n) return [Math.max(0, a) ** k, Math.max(0, b) ** k];
    const f = (x: number): number => Math.sign(x) ** Number(n) * Math.abs(x) ** k;
    return n % 2n !== 0n ? [f(a), f(b)] : a <= 0 && b >= 0 ? [0, Math.max(f(a), f(b))] : [Math.min(f(a), f(b)), Math.max(f(a), f(b))];
  }
  const [a, b] = rango(e.xs[0]);
  switch (e.f) {
    case "sin": case "cos": return [-1, 1];
    case "asin": case "atan": return [-Math.PI / 2, Math.PI / 2];
    case "acos": return [0, Math.PI];
    case "abs": return a <= 0 && b >= 0 ? [0, Math.max(-a, b)] : [Math.min(Math.abs(a), Math.abs(b)), Math.max(Math.abs(a), Math.abs(b))];
    case "cosh": return [1, Infinity];
    case "sech": return [0, 1];
    case "tanh": return [-1, 1];
  }
  return TODO;
}
