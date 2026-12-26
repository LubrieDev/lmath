import { cocienteS, igualesS, productoS, type Surdo } from "../geometria/surdo";
import { racionalLatex } from "../solver/valorExacto";
import { deEntero, enteroDe, NADA, negarS, racionalDe, restaS, UNIDAD } from "./exacto";
import { evaluarF, evaluarP, geometrica, interpolar, polinomica, resolverLineal, type Forma } from "./forma";

export type ClaseHallada = "constante" | "aritmetica" | "geometrica" | "polinomica" | "lineal" | "alterna" | "cociente" | "factorial";
export interface Hallada {
  readonly clase: ClaseHallada;
  readonly forma: Forma | null;
  /** La fórmula como texto del motor, cuando no es una suma de `p(n)·rⁿ`. */
  readonly expr: string | null;
  /** `aₙ = c₁aₙ₋₁ + c₂aₙ₋₂ + q`. */
  readonly recurrencia: { readonly coef: readonly Surdo[]; readonly q: Surdo } | null;
}

const div = (a: Surdo, b: Surdo): Surdo | null => b.length ? cocienteS(a, b) : null;
const deForma = (clase: ClaseHallada, forma: Forma, recurrencia: Hallada["recurrencia"] = null): Hallada => ({ clase, forma, expr: null, recurrencia });
const deTexto = (clase: ClaseHallada, expr: string): Hallada => ({ clase, forma: null, expr, recurrencia: null });

const GRADO_HALLADO = 3;
function polinomio(v: readonly Surdo[], desde: number): readonly Surdo[] | null {
  for (let g = 0; g <= Math.min(GRADO_HALLADO, v.length - 2); g++) {
    const p = interpolar(v.slice(0, g + 1), desde);
    if (v.every((x, i) => igualesS(x, evaluarP(p, desde + i)))) return p;
  }
  return null;
}
/** El determinante 3×3 con filas `(a, b, c)`. */
const det3 = (m: readonly (readonly Surdo[])[]): Surdo => [0, 1, 2].reduce<Surdo>((s, j) => {
  const [a, b] = [0, 1, 2].filter((k) => k !== j), menor = restaS(productoS(m[1][a], m[2][b]), productoS(m[1][b], m[2][a]));
  return restaS(s, j === 1 ? productoS(m[0][j], menor) : negarS(productoS(m[0][j], menor)));
}, NADA);

const texto = (s: Surdo): string | null => { const q = racionalDe(s); return q && `(${q.n}/${q.d})`; };
/** `(αn + β)/(n + γ)`, escrita con enteros. */
function homografica(v: readonly Surdo[], desde: number): string | null {
  if (v.length < 4) return null;
  // a·n + a·γ = αn + β, con tres términos para α, β y γ.
  const m = [0, 1, 2].map((i) => [deEntero(desde + i), UNIDAD, negarS(v[i])]), t = [0, 1, 2].map((i) => productoS(v[i], deEntero(desde + i))), d = det3(m);
  if (!d.length) return null;
  const [al, be, ga] = [0, 1, 2].map((j) => cocienteS(det3(m.map((f, i) => f.map((x, k) => k === j ? t[i] : x))), d));
  if (!al || !be || !ga || !v.every((x, i) => { const n = deEntero(desde + i); return igualesS(productoS(x, [...sumar(n, ga)]), sumar(productoS(al, n), be)); })) return null;
  const q = [al, be, ga].map(racionalDe);
  if (q.some((x) => !x)) return null;
  const comun = q.reduce((s, x) => s * x!.d / mcd(s, x!.d), 1n), [a, b, c] = q.map((x) => x!.n * (comun / x!.d));
  if ([a, b, c, comun].some((x) => x > 200n || x < -200n)) return null;
  const lineal = (k: bigint, h: bigint): string => k === 0n ? String(h) : `${k === 1n ? "" : k === -1n ? "-" : `${k}*`}n${h === 0n ? "" : h > 0n ? `+${h}` : h}`;
  return `(${lineal(a, b)})/(${lineal(comun, c)})`;
}
const sumar = (a: Surdo, b: Surdo): Surdo => restaS(a, negarS(b));
const mcd = (a: bigint, b: bigint): bigint => { while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a; };

function afin(v: readonly Surdo[]): { coef: Surdo[]; q: Surdo } | null {
  if (v.length < 4) return null;
  const r = div(restaS(v[2], v[1]), restaS(v[1], v[0]));
  if (!r?.length) return null;
  const q = restaS(v[1], productoS(r, v[0]));
  return v.every((x, i) => i === 0 || igualesS(x, sumar(productoS(r, v[i - 1]), q))) ? { coef: [r], q } : null;
}
function segundoOrden(v: readonly Surdo[]): { coef: Surdo[]; q: Surdo } | null {
  if (v.length < 5) return null;
  const d = restaS(productoS(v[1], v[1]), productoS(v[0], v[2])), p = div(restaS(productoS(v[2], v[1]), productoS(v[0], v[3])), d), s = div(restaS(productoS(v[1], v[3]), productoS(v[2], v[2])), d);
  if (!p || !s?.length || enteroDe(p) === null || enteroDe(s) === null) return null;
  return v.every((x, i) => i < 2 || igualesS(x, sumar(productoS(p, v[i - 1]), productoS(s, v[i - 2])))) ? { coef: [p, s], q: NADA } : null;
}
/** `aₙ = a·(n + k)!/k'!`: cada término es el anterior por un factor que crece de uno en uno. */
function factorial(v: readonly Surdo[], desde: number): string | null {
  if (v.length < 4) return null;
  const razones = v.slice(1).map((x, i) => div(x, v[i])), k = razones[0] && enteroDe(razones[0]);
  if (k === null || k < 1 || !razones.every((r, i) => r && enteroDe(r) === k + i)) return null;
  // a_{desde+1}/a_{desde} = k, así que aₙ = c·(n + k − desde − 1)!
  const e = k - desde - 1;
  let f = 1n;
  for (let i = 2n; i <= BigInt(k - 1); i++) f *= i;
  const c = cocienteS(v[0], [{ r: 1n, c: { n: f, d: 1n } }]), q = c && racionalDe(c);
  if (!q) return null;
  const base = e === 0 ? "n!" : `(n${e > 0 ? "+" : ""}${e})!`;
  return q.n === 1n && q.d === 1n ? base : `${racionalLatex(q).includes("frac") ? `(${q.n}/${q.d})` : q.n}*${base}`;
}

/** La regla más sencilla que cumplen todos los términos dados. Hace falta al menos uno de sobra que la confirme. */
export function hallarRegla(v: readonly Surdo[], desde: number, conSigno = true): Hallada | null {
  if (v.length < 3) return null;
  const p = polinomio(v, desde);
  if (p && p.length <= 2) return deForma(p.length < 2 ? "constante" : "aritmetica", polinomica(p));
  const razon = div(v[1], v[0]);
  if (razon?.length && v.every((x, i) => i === 0 || igualesS(x, productoS(v[i - 1], razon)))) return deForma("geometrica", resolverLineal([razon], [], [v[0]], desde)!);
  if (p) return deForma("polinomica", polinomica(p));
  const h = homografica(v, desde);
  if (h) return deTexto("cociente", h);
  const f = factorial(v, desde);
  if (f) return deTexto("factorial", f);
  const inversos = v.every((x) => x.length) && v.length > 3 ? polinomio(v.map((x) => cocienteS(UNIDAD, x) ?? NADA), desde) : null;
  if (inversos && inversos.length > 2) { const t = inversos.map((c, k) => c.length ? `${texto(c)}*n^${k}` : null).filter(Boolean).reverse().join("+"); return deTexto("cociente", `1/(${limpiar(t)})`); }
  if (conSigno && v.length > 3 && v.every((x, i) => x.length && i % 2 === 0 === (signoDe(x) === signoDe(v[0])))) {
    const abs = hallarRegla(v.map((x) => signoDe(x) < 0 ? negarS(x) : x), desde, false), par = (desde % 2 === 0) === (signoDe(v[0]) > 0), signo = geometrica(deEntero(par ? 1 : -1), deEntero(-1));
    if (abs?.forma) return deForma("alterna", abs.forma.flatMap((s) => signo.map((t) => ({ r: productoS(s.r, t.r), p: s.p.map((c) => productoS(c, t.p[0])) }))));
    if (abs?.expr) return deTexto("alterna", `(-1)^${par ? "n" : "(n+1)"}*${abs.expr}`);
  }
  const rec = afin(v) ?? segundoOrden(v), forma = rec && resolverLineal(rec.coef, rec.q.length ? [rec.q] : [], v.slice(0, rec.coef.length), desde);
  return rec && forma && v.every((x, i) => { const y = evaluarF(forma, desde + i); return y !== null && igualesS(x, y); }) ? deForma("lineal", forma, rec) : null;
}
const signoDe = (x: Surdo): number => racionalDe(x) ? racionalDe(x)!.n < 0n ? -1 : 1 : x.reduce((s, t) => s + Number(t.c.n) / Number(t.c.d) * Math.sqrt(Number(t.r)), 0) < 0 ? -1 : 1;
const limpiar = (s: string): string => s.replace(/\((-?\d+)\/1\)/g, "$1").replace(/(^|\+)1\*(?=n)/g, "$1").replace(/n\^1(?!\d)/g, "n").replace(/\*n\^0/g, "").replace(/\+-/g, "-");
