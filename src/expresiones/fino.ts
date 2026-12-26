// El signo de una constante, decidido con 77 cifras cuando los 16 de un `double` no bastan:
// 1.0000000000001 es mayor que 1, y √2·√3 − √6 es 0.

import { type Racional, rac } from "../math/racional";
import type { E } from "./arbol";
import { evaluar } from "./evaluar";

const BITS = 256n, U = 1n << BITS, NULO = 1n << 56n, MAYOR = 1n << 700n;
const abs = (a: bigint): bigint => (a < 0n ? -a : a);
const por = (a: bigint, b: bigint): bigint => (a * b) >> BITS;
const entre = (a: bigint, b: bigint): bigint => (a << BITS) / b;
const deRac = (v: Racional): bigint => (v.n << BITS) / v.d;
const nulo = (a: bigint): boolean => abs(a) < NULO;
class NoExiste extends Error {}

export function raizEntera(n: bigint, q: bigint): bigint {
  if (n < 2n) return n;
  let x = 1n << (BigInt(n.toString(2).length) / q + 1n);
  for (;;) {
    const y = ((q - 1n) * x + n / x ** (q - 1n)) / q;
    if (y >= x) return x;
    x = y;
  }
}
const raiz = (a: bigint, q = 2n): bigint => raizEntera(a << (BITS * (q - 1n)), q);

function serieAtan(x: bigint): bigint {
  let t = x, s = x;
  const x2 = por(x, x);
  for (let k = 3n; abs(t) > 0n && k < 400n; k += 2n) { t = -por(t, x2); if (t === -1n) break; s += t / k; }
  return s;
}
function atan(x: bigint): bigint {
  for (let i = 0; i < 6; i++) x = entre(x, U + raiz(U + por(x, x)));
  return serieAtan(x) * 64n;
}
let pi: bigint | null = null, ln2: bigint | null = null;
const PI = (): bigint => (pi ??= atan(U) * 4n);
function serieLn(x: bigint): bigint {
  const z = entre(x - U, x + U), z2 = por(z, z);
  let t = z, s = z;
  for (let k = 3n; abs(t) > 1n && k < 2000n; k += 2n) { t = por(t, z2); s += t / k; }
  return 2n * s;
}
function ln(x: bigint): bigint {
  if (x <= 0n) throw new NoExiste();
  const k = BigInt(x.toString(2).length) - BITS - 1n, m = k >= 0n ? x >> k : x << -k;
  return serieLn(m) + k * (ln2 ??= serieLn(2n * U));
}
function exp(x: bigint): bigint {
  ln2 ??= serieLn(2n * U);
  const k = x / ln2, r = (x - k * ln2) >> 8n;
  if (k > 400n) throw new NoExiste();
  if (k < -300n) return 0n;
  let t = U, s = U;
  for (let i = 1n; abs(t) > 1n && i < 200n; i++) { t = por(t, r) / i; s += t; }
  for (let i = 0; i < 8; i++) s = por(s, s);
  return k >= 0n ? s << k : s >> -k;
}
function senoYCoseno(x: bigint): [bigint, bigint] {
  const dosPi = 2n * PI();
  let r = x % dosPi;
  if (r > PI()) r -= dosPi; else if (r < -PI()) r += dosPi;
  const serie = (desde: bigint, primero: bigint): bigint => { let t = primero, s = t; for (let k = desde; abs(t) > 1n && k < 400n; k += 2n) { t = -por(por(t, r), r) / (k * (k + 1n)); s += t; } return s; };
  return [serie(2n, r), serie(1n, U)];
}
const cociente = (a: bigint, b: bigint): bigint => { if (nulo(b)) throw new NoExiste(); return entre(a, b); };
function asin(x: bigint): bigint {
  if (abs(x) > U + NULO) throw new NoExiste();
  const c = U - por(x, x);
  return c < NULO ? (x < 0n ? -PI() : PI()) / 2n : atan(entre(x, raiz(c)));
}

function valor(e: E): bigint {
  switch (e.t) {
    case "num": return deRac(e.v);
    case "sim": if (e.s === "pi") return PI(); if (e.s === "e") return exp(U); throw new NoExiste();
    case "sum": return e.xs.reduce((s, x) => s + valor(x), 0n);
    case "prod": return acotado(e.xs.reduce((s, x) => por(s, valor(x)), U));
    case "pot": {
      const b = valor(e.b);
      if (e.e.t !== "num") { if (nulo(b) || b < 0n) throw new NoExiste(); return exp(por(valor(e.e), ln(b))); }
      const { n, d } = e.e.v, k = abs(n), par = d % 2n === 0n;
      if (d > 64n || k > 4096n) { if (b <= 0n) throw new NoExiste(); return exp(por(deRac(e.e.v), ln(b))); }
      if (nulo(b)) { if (n < 0n) throw new NoExiste(); return d === 1n ? b : 0n; }
      if (b < 0n && par) throw new NoExiste();
      const r = d === 1n ? b : (b < 0n ? -1n : 1n) * raiz(abs(b), d);
      let p = U;
      for (let i = 0n; i < k; i++) p = acotado(por(p, r));
      return n < 0n ? cociente(U, p) : p;
    }
  }
  const [x, y] = e.xs.map(valor);
  const hip = (s: 1n | -1n): bigint => { const a = exp(x); return (a + s * cociente(U, a)) / 2n; };
  switch (e.f) {
    case "abs": return abs(x);
    case "ln": return ln(nulo(x) ? 0n : x);
    case "log": return cociente(ln(x), ln(y));
    case "sin": return senoYCoseno(x)[0];
    case "cos": return senoYCoseno(x)[1];
    case "tan": { const [s, c] = senoYCoseno(x); return cociente(s, c); }
    case "cot": { const [s, c] = senoYCoseno(x); return cociente(c, s); }
    case "sec": return cociente(U, senoYCoseno(x)[1]);
    case "csc": return cociente(U, senoYCoseno(x)[0]);
    case "asin": return asin(x);
    case "acos": return PI() / 2n - asin(x);
    case "atan": return atan(x);
    case "sinh": return hip(-1n);
    case "cosh": return hip(1n);
    case "tanh": return cociente(hip(-1n), hip(1n));
  }
  throw new NoExiste();
}
function acotado(a: bigint): bigint { if (abs(a) > MAYOR) throw new NoExiste(); return a; }

/** `null`: no existe, lleva letras o no se sabe calcular. */
export function signoDe(e: E): -1 | 0 | 1 | null {
  if (e.t === "num") return e.v.n < 0n ? -1 : e.v.n > 0n ? 1 : 0;
  const v = evaluar(e), talla = e.t === "sum" ? Math.max(1, ...e.xs.map((x) => Math.abs(evaluar(x)))) : 1;
  if (Math.abs(v) > 1e-5 * talla) return v > 0 ? 1 : -1;
  try { const f = valor(e); return nulo(f) ? 0 : f > 0n ? 1 : -1; } catch (x) { if (x instanceof NoExiste || x instanceof RangeError) return null; throw x; }
}

/** Con unas 60 cifras buenas, o `null` si no existe, lleva letras o se sale de escala. */
export function valorFino(e: E): Racional | null {
  try { return rac(valor(e), U); } catch (x) { if (x instanceof NoExiste || x instanceof RangeError) return null; throw x; }
}
