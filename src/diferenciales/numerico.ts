import { compilarVarias } from "../expresiones/evaluar";
import { type Edo, type NombreMetodo, variables } from "./lectura";

/** `u' = F(x, u)`, con una de segundo orden escrita como dos de primero. */
export type Campo = (x: number, u: readonly number[]) => number[];
export function campoDe(d: Edo): Campo {
  const fs = d.f.map((e) => compilarVarias(e, variables(d)));
  if (d.orden === 2) return (x, u) => [u[1], fs[0]([x, u[0], u[1]])];
  return fs.length === 1 ? (x, u) => [fs[0]([x, u[0]])] : (x, u) => { const v = [x, u[0], u[1]]; return [fs[0](v), fs[1](v)]; };
}
export interface Punto { readonly x: number; readonly u: readonly number[] }

const A: readonly (readonly number[])[] = [[1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729], [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656], [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]];
const NODO = [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1], ERROR = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];
const PASOS_TOPE = 20_000;
export interface Trayecto { readonly puntos: readonly Punto[]; /** Se paró antes de `hasta`: la solución se va a infinito o deja de existir. */ readonly corta: boolean }

/** Dormand–Prince 5(4): el paso se ajusta solo. Para en cuanto `u` sale de `tope` o deja de ser un número. */
export function trayecto(F: Campo, desde: Punto, hasta: number, { tol = 1e-8, paso = Math.abs(hasta - desde.x) / 100, fuera = (u: readonly number[]) => u.some((v) => Math.abs(v) > 1e8) }: { tol?: number; paso?: number; fuera?: (u: readonly number[]) => boolean } = {}): Trayecto {
  const signo = Math.sign(hasta - desde.x), largo = Math.abs(hasta - desde.x), puntos: Punto[] = [desde], minimo = 1e-11 * Math.max(1, largo, Math.abs(desde.x));
  let { x, u } = desde, k = F(x, u), h = Math.min(paso, largo) / 10;
  if (!signo || k.some((v) => !Number.isFinite(v))) return { puntos, corta: signo !== 0 };
  for (let i = 0; i < PASOS_TOPE; i++) {
    const queda = Math.abs(hasta - x);
    if (queda <= minimo) return { puntos, corta: false };
    h = Math.min(h, paso, queda);
    const ks = [k];
    let v: readonly number[] = u;
    for (let s = 0; s < 6; s++) { v = u.map((q, c) => q + signo * h * A[s].reduce((t, a, j) => t + a * ks[j][c], 0)); ks.push(F(x + signo * NODO[s] * h, v)); }
    const e = Math.sqrt(u.reduce((t, q, c) => t + (h * ERROR.reduce((s, b, j) => s + b * ks[j][c], 0) / (tol * (1 + Math.max(Math.abs(q), Math.abs(v[c]))))) ** 2, 0) / u.length);
    if (e <= 1) {
      x += signo * h; u = v; k = ks[6];
      puntos.push({ x, u });
      if (fuera(u)) return { puntos, corta: true };
    }
    h *= Number.isFinite(e) ? Math.max(0.2, Math.min(4, 0.9 * Math.pow(Math.max(e, 1e-10), -0.2))) : 0.2;
    if (h < minimo) return { puntos, corta: true };
  }
  return { puntos, corta: true };
}
/** El valor en `x`, o `null` si la solución no llega. */
export function valorEn(F: Campo, desde: Punto, x: number): readonly number[] | null {
  if (x === desde.x) return desde.u;
  const { puntos, corta } = trayecto(F, desde, x, { tol: 1e-11 });
  return corta ? null : puntos[puntos.length - 1].u;
}

/** Orden con que baja el error al reducir el paso. */
export const ORDEN_METODO: Readonly<Record<NombreMetodo, number>> = { euler: 1, backward: 1, heun: 2, trapezoid: 2, rk4: 4 };
const mas = (u: readonly number[], k: readonly number[], h: number): number[] => u.map((v, i) => v + h * k[i]);
/** Resuelve `w = base + c·F(x, w)`, lo que un método implícito pide en cada paso. */
function implicita(F: Campo, x: number, base: readonly number[], c: number, w0: readonly number[]): number[] {
  let w = [...w0];
  for (let i = 0; i < 40; i++) {
    const f = F(x, w), r = w.map((v, j) => v - base[j] - c * f[j]), n = w.length;
    const J = w.map((_, j) => w.map((v, m) => { const d = 1e-6 * Math.max(1, Math.abs(v)), g = F(x, w.map((q, o) => (o === m ? q + d : q))); return (j === m ? 1 : 0) - c * (g[j] - f[j]) / d; }));
    const det = n === 1 ? J[0][0] : J[0][0] * J[1][1] - J[0][1] * J[1][0], s = n === 1 ? [r[0] / det] : [(r[0] * J[1][1] - r[1] * J[0][1]) / det, (r[1] * J[0][0] - r[0] * J[1][0]) / det];
    w = w.map((v, j) => v - s[j]);
    if (s.some((v) => !Number.isFinite(v))) break;
    if (s.every((v, j) => Math.abs(v) <= 1e-13 * Math.max(1, Math.abs(w[j])))) return w;
  }
  return w.map(() => NaN);
}
const PASO: Readonly<Record<NombreMetodo, (F: Campo, x: number, u: readonly number[], h: number) => number[]>> = {
  euler: (F, x, u, h) => mas(u, F(x, u), h),
  backward: (F, x, u, h) => implicita(F, x + h, u, h, mas(u, F(x, u), h)),
  heun: (F, x, u, h) => { const k = F(x, u), l = F(x + h, mas(u, k, h)); return u.map((v, i) => v + (h / 2) * (k[i] + l[i])); },
  trapezoid: (F, x, u, h) => { const k = F(x, u); return implicita(F, x + h, mas(u, k, h / 2), h / 2, mas(u, k, h)); },
  rk4: (F, x, u, h) => { const a = F(x, u), b = F(x + h / 2, mas(u, a, h / 2)), c = F(x + h / 2, mas(u, b, h / 2)), d = F(x + h, mas(u, c, h)); return u.map((v, i) => v + (h / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i])); },
};
export function porPasos(F: Campo, metodo: NombreMetodo, desde: Punto, h: number, n: number): Punto[] {
  const r: Punto[] = [desde];
  for (let i = 1; i <= n; i++) {
    const p = r[i - 1], u = PASO[metodo](F, p.x, p.u, h);
    if (u.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e12)) break;
    r.push({ x: desde.x + i * h, u });
  }
  return r;
}
/** El mayor `h·|λ|` con que el método no amplifica `y' = λy`, `λ < 0`. Los implícitos no tienen tope. */
export const ESTABLE_HASTA: Readonly<Record<NombreMetodo, number>> = { euler: 2, heun: 2, rk4: 2.785293563405282, backward: Infinity, trapezoid: Infinity };
