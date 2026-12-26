import { aNumero, esEntero } from "../math/racional";
import type { E } from "./arbol";

export type Valores = Readonly<Record<string, number>>;

function factorial(n: number): number {
  if (!(Number.isInteger(n) && n >= 0)) return NaN;
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}
const inverso = (v: number): number => (Math.abs(v) < 1e-12 ? NaN : 1 / v);
const UNA: Readonly<Record<string, (x: number) => number>> = {
  abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  cot: (x) => Math.cos(x) * inverso(Math.sin(x)), sec: (x) => inverso(Math.cos(x)), csc: (x) => inverso(Math.sin(x)),
  coth: (x) => Math.cosh(x) * inverso(Math.sinh(x)), sech: (x) => 1 / Math.cosh(x), csch: (x) => inverso(Math.sinh(x)),
  acot: (x) => Math.PI / 2 - Math.atan(x), asec: (x) => Math.acos(inverso(x)), acsc: (x) => Math.asin(inverso(x)),
  ln: (x) => (x > 0 ? Math.log(x) : NaN), fact: factorial,
};

/** El valor real, o `NaN` donde la expresión no existe. */
export function evaluar(e: E, en: Valores = {}): number {
  switch (e.t) {
    case "num": return aNumero(e.v);
    case "sim": return en[e.s] ?? (e.s === "pi" ? Math.PI : e.s === "e" ? Math.E : NaN);
    case "sum": return e.xs.reduce((s, x) => s + evaluar(x, en), 0);
    case "prod": return e.xs.reduce((s, x) => s * evaluar(x, en), 1);
    case "pot": {
      const b = evaluar(e.b, en);
      if (e.e.t === "num") {
        const { v } = e.e, k = aNumero(v);
        if (b === 0) return k > 0 ? 0 : NaN;
        if (b < 0 && !esEntero(v)) return v.d % 2n === 0n ? NaN : (v.n % 2n === 0n ? 1 : -1) * Math.pow(-b, k);
        return Math.pow(b, k);
      }
      const k = evaluar(e.e, en);
      return b > 0 || (b < 0 && Number.isInteger(k)) ? Math.pow(b, k) : b === 0 && k > 0 ? 0 : NaN;
    }
    default: {
      if (e.f === "log") {
        const x = evaluar(e.xs[0], en), b = evaluar(e.xs[1], en);
        return x > 0 && b > 0 && b !== 1 ? Math.log(x) / Math.log(b) : NaN;
      }
      return UNA[e.f]?.(evaluar(e.xs[0], en)) ?? NaN;
    }
  }
}

/** Lo mismo que `evaluar`, preparado para llamarse miles de veces. */
export const compilar = (e: E, letra: string): ((x: number) => number) => compilarCon<number>(e, (s) => (s === letra ? (x) => x : null));
/** Con varias letras, que llegan en ese orden. */
export const compilarVarias = (e: E, letras: readonly string[]): ((v: readonly number[]) => number) => compilarCon<readonly number[]>(e, (s) => { const i = letras.indexOf(s); return i < 0 ? null : (v) => v[i]; });

function compilarCon<T>(e: E, hoja: (s: string) => ((x: T) => number) | null): (x: T) => number {
  switch (e.t) {
    case "num": { const v = aNumero(e.v); return () => v; }
    case "sim": { const h = hoja(e.s); if (h) return h; const v = evaluar(e); return () => v; }
    case "sum": case "prod": {
      const fs = e.xs.map((y) => compilarCon(y, hoja)), suma = e.t === "sum", n = fs.length;
      return (x) => { let r = suma ? 0 : 1; for (let i = 0; i < n; i++) r = suma ? r + fs[i](x) : r * fs[i](x); return r; };
    }
    case "pot": {
      const f = compilarCon(e.b, hoja);
      if (e.e.t === "num") {
        const { v } = e.e, k = aNumero(v), entero = esEntero(v), par = v.d % 2n === 0n, signo = v.n % 2n === 0n ? 1 : -1;
        return (x) => { const b = f(x); return b === 0 ? (k > 0 ? 0 : NaN) : b < 0 && !entero ? (par ? NaN : signo * Math.pow(-b, k)) : Math.pow(b, k); };
      }
      const g = compilarCon(e.e, hoja);
      return (x) => { const b = f(x), k = g(x); return b > 0 || (b < 0 && Number.isInteger(k)) ? Math.pow(b, k) : b === 0 && k > 0 ? 0 : NaN; };
    }
    default: {
      const f = compilarCon(e.xs[0], hoja);
      if (e.f === "log") { const g = compilarCon(e.xs[1], hoja); return (x) => { const u = f(x), b = g(x); return u > 0 && b > 0 && b !== 1 ? Math.log(u) / Math.log(b) : NaN; }; }
      const una = UNA[e.f];
      return una ? (x) => una(f(x)) : () => NaN;
    }
  }
}
