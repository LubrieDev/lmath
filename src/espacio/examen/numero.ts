import { cocienteS, deRacional, productoS, raizS, sumaS, type Surdo } from "../../geometria/surdo";
import {
  aNumero, CERO, cociente, desdeDecimal, esCero, iguales, negado, producto, rac, suma, UNO, type Racional,
} from "../../math/racional";
import { decimalLatex } from "../../solver/valorExacto";

interface Grupo { readonly s: Surdo; readonly p: number; readonly q: Racional }
/** Suma de `s·π^p·e^q`, con `s` suma de raíces cuadradas. Sin grupos repetidos ni nulos: vacía es cero. */
export type Exacto = readonly Grupo[];
/** Un número y su forma exacta, si se conoce. Solo la exacta demuestra una igualdad. */
export interface Numero { readonly n: number; readonly x: Exacto | null }

const DOS = rac(2n), MEDIO = rac(1n, 2n);

function juntar(grupos: readonly Grupo[]): Exacto {
  const m = new Map<string, Grupo>();
  for (const g of grupos) {
    const k = `${g.p}|${g.q.n}/${g.q.d}`, previo = m.get(k);
    m.set(k, previo ? { ...g, s: sumaS(previo.s, g.s) } : g);
  }
  return [...m.values()].filter((g) => g.s.length > 0).sort((a, b) => b.p - a.p || aNumero(b.q) - aNumero(a.q));
}

export const deSurdo = (s: Surdo): Exacto => s.length ? [{ s, p: 0, q: CERO }] : [];
export const deFraccion = (r: Racional): Exacto => deSurdo(deRacional(r));
export const PI: Exacto = [{ s: deRacional(UNO), p: 1, q: CERO }];
export const E: Exacto = [{ s: deRacional(UNO), p: 0, q: UNO }];
export const UNIDAD: Exacto = deFraccion(UNO);

/** El surdo de un número sin π ni e, o `null`. */
export const soloSurdo = (x: Exacto): Surdo | null => x.length === 0 ? [] : x.length === 1 && x[0].p === 0 && esCero(x[0].q) ? x[0].s : null;
export function soloFraccion(x: Exacto): Racional | null {
  const s = soloSurdo(x);
  return s === null || s.length > 1 ? null : s.length === 0 ? CERO : s[0].r === 1n ? s[0].c : null;
}

export const sumaX = (a: Exacto, b: Exacto): Exacto => juntar([...a, ...b]);
export const productoX = (a: Exacto, b: Exacto): Exacto =>
  juntar(a.flatMap((g) => b.map((h) => ({ s: productoS(g.s, h.s), p: g.p + h.p, q: suma(g.q, h.q) }))));
export const negadoX = (a: Exacto): Exacto => productoX(a, deFraccion(rac(-1n)));
export function cocienteX(a: Exacto, b: Exacto): Exacto | null {
  if (b.length !== 1) return null;
  const [d] = b, partes = a.map((g) => ({ s: cocienteS(g.s, d.s), p: g.p - d.p, q: suma(g.q, negado(d.q)) }));
  return partes.every((g): g is Grupo => g.s !== null) ? juntar(partes) : null;
}
export function raizX(a: Exacto): Exacto | null {
  if (a.length === 0) return [];
  if (a.length > 1 || a[0].p % 2 !== 0) return null;
  const s = raizS(a[0].s);
  return s && [{ s, p: a[0].p / 2, q: cociente(a[0].q, DOS) }];
}
function raizEnesima(a: Exacto, k: bigint): Exacto | null {
  const f = soloFraccion(a);
  if (!f || k < 2n || k > 9n) return null;
  if (f.n < 0n && k % 2n === 0n) return null;
  const entera = (n: bigint): bigint | null => { const r = BigInt(Math.round(Number(n) ** (1 / Number(k)))); return r ** k === n ? r : null; };
  const n = entera(f.n < 0n ? -f.n : f.n), d = entera(f.d);
  return n === null || d === null ? null : deFraccion(rac(f.n < 0n ? -n : n, d));
}
export function potenciaX(a: Exacto, e: Racional): Exacto | null {
  if (e.d !== 1n) {
    const base = e.d === 2n ? raizX(a) : raizEnesima(a, e.d);
    return base && potenciaX(base, rac(e.n));
  }
  if (e.n < -40n || e.n > 40n) return null;
  let r = UNIDAD;
  for (let i = e.n < 0n ? -e.n : e.n; i > 0n; i--) r = productoX(r, a);
  return e.n < 0n ? cocienteX(UNIDAD, r) : r;
}

const S = (...t: readonly (readonly [bigint, bigint, bigint])[]): Exacto => deSurdo(t.map(([r, n, d]) => ({ r, c: rac(n, d) })));
const SENOS: readonly Exacto[] = [[], S([2n, -1n, 4n], [6n, 1n, 4n]), S([1n, 1n, 2n]), S([2n, 1n, 2n]), S([3n, 1n, 2n]), S([2n, 1n, 4n], [6n, 1n, 4n]), UNIDAD];
function doceavos(x: Exacto): number | null {
  if (x.length === 0) return 0;
  const [g] = x;
  if (x.length > 1 || g.p !== 1 || !esCero(g.q) || g.s.length > 1 || g.s[0].r !== 1n) return null;
  const k = producto(g.s[0].c, rac(12n));
  return k.d === 1n ? Number(((k.n % 24n) + 24n) % 24n) : null;
}
const senoDoceavos = (k: number): Exacto => {
  const m = ((k % 24) + 24) % 24, medio = m % 12, v = SENOS[medio > 6 ? 12 - medio : medio];
  return m >= 12 ? negadoX(v) : v;
};
export const igualesX = (a: Exacto, b: Exacto): boolean => sumaX(a, negadoX(b)).length === 0;
const anguloDe = (x: Exacto, f: (k: number) => Exacto | null, desde: number, hasta: number): Exacto | null => {
  for (let k = desde; k <= hasta; k++) { const v = f(k); if (v && igualesX(v, x)) return productoX(PI, deFraccion(rac(BigInt(k), 12n))); }
  return null;
};
const tangenteDoceavos = (k: number): Exacto | null => cocienteX(senoDoceavos(k), senoDoceavos(k + 6));

/** `f(x)` exacta en los valores notables; `null` en los demás. */
export function funcionX(nombre: string, args: readonly Exacto[]): Exacto | null {
  const [x, y] = args, k = doceavos(x), f = soloFraccion(x), inverso = (v: Exacto | null): Exacto | null => v && v.length ? cocienteX(UNIDAD, v) : null;
  switch (nombre) {
    case "sqrt": return raizX(x);
    case "cbrt": return raizEnesima(x, 3n);
    case "nthRoot": { const i = y ? soloFraccion(y) : DOS; return !i || i.d !== 1n ? null : i.n === 2n ? raizX(x) : raizEnesima(x, i.n); }
    case "abs": return aproximar(x) < 0 ? negadoX(x) : x;
    case "exp": return f && [{ s: deRacional(UNO), p: 0, q: f }];
    case "log": {
      if (igualesX(x, UNIDAD)) return [];
      if (x.length !== 1 || x[0].p !== 0 || !igualesX([{ ...x[0], q: CERO }], UNIDAD)) return null;
      return y === undefined || igualesX(y, E) ? deFraccion(x[0].q) : null;
    }
    case "sin": return k === null ? null : senoDoceavos(k);
    case "cos": return k === null ? null : senoDoceavos(k + 6);
    case "tan": return k === null ? null : tangenteDoceavos(k);
    case "sec": return k === null ? null : inverso(senoDoceavos(k + 6));
    case "csc": return k === null ? null : inverso(senoDoceavos(k));
    case "cot": return k === null ? null : inverso(tangenteDoceavos(k));
    case "asin": return anguloDe(x, senoDoceavos, -6, 6);
    case "acos": return anguloDe(x, (i) => senoDoceavos(i + 6), 0, 12);
    case "atan": return anguloDe(x, tangenteDoceavos, -5, 5);
    case "sinh": case "tanh": return x.length === 0 ? [] : null;
    case "cosh": return x.length === 0 ? UNIDAD : null;
    default: return null;
  }
}

export const aproximar = (x: Exacto): number =>
  x.reduce((t, { s, p, q }) => t + s.reduce((u, { r, c }) => u + aNumero(c) * Math.sqrt(Number(r)), 0) * Math.PI ** p * Math.exp(aNumero(q)), 0);

export const numero = (n: number, x: Exacto | null = null): Numero => ({ n: x ? aproximar(x) : n, x });
export const entero = (n: number): Numero => numero(n, deFraccion(rac(BigInt(n))));
/** El decimal escrito es exacto: `0.25` es un cuarto. */
export function deDecimal(v: number): Numero {
  const r = desdeDecimal(String(Math.abs(v)));
  return numero(v, r && deFraccion(v < 0 ? negado(r) : r));
}
export const esNulo = (a: Numero): boolean => a.x !== null && a.x.length === 0;

const operar = (f: (a: Exacto, b: Exacto) => Exacto | null, g: (a: number, b: number) => number) =>
  (a: Numero, b: Numero): Numero => numero(g(a.n, b.n), a.x && b.x && f(a.x, b.x));
export const mas = operar(sumaX, (a, b) => a + b);
export const menos = operar((a, b) => sumaX(a, negadoX(b)), (a, b) => a - b);
const producir = operar(productoX, (a, b) => a * b);
export const por = (a: Numero, b: Numero): Numero => (esNulo(a) || esNulo(b)) && Number.isFinite(a.n + b.n) ? entero(0) : producir(a, b);
export const entre = operar(cocienteX, (a, b) => a / b);
export const raiz = (a: Numero): Numero => numero(Math.sqrt(a.n), a.x && raizX(a.x));
export const opuesto = (a: Numero): Numero => menos(entero(0), a);
export const absoluto = (a: Numero): Numero => a.n < 0 ? opuesto(a) : a;
export const sumarTodos = (l: readonly Numero[]): Numero => l.reduce(mas, entero(0));

const cabe = (n: bigint, cifras: number): boolean => String(n < 0n ? -n : n).length <= cifras;
const deE = (q: Racional): string => iguales(q, UNO) ? "e" : iguales(q, MEDIO) ? "\\sqrt{e}" : `e^{${q.d === 1n ? q.n : `${q.n}/${q.d}`}}`;
const dePi = (p: number): string => p === 0 ? "" : p === 1 ? "\\pi " : `\\pi^{${p}}`;

interface Partes { readonly negativo: boolean; readonly arriba: string; readonly abajo: string }
/** `c·√r·π^p·e^q` repartido entre numerador y denominador; un 1 se deja en blanco. */
function partesDe({ r, c, p, q }: { readonly r: bigint; readonly c: Racional; readonly p: number; readonly q: Racional }): Partes {
  const abajoE = q.n < 0n, n = c.n < 0n ? -c.n : c.n;
  const letras = `${r === 1n ? "" : `\\sqrt{${r}}`}${p > 0 ? dePi(p) : ""}${!esCero(q) && !abajoE ? deE(q) : ""}`;
  return {
    negativo: c.n < 0n, arriba: `${n === 1n ? "" : n}${letras}`,
    abajo: `${c.d === 1n ? "" : c.d}${p < 0 ? dePi(-p) : ""}${abajoE ? deE(negado(q)) : ""}`,
  };
}
const terminosDe = (x: Exacto) => x.flatMap(({ s, p, q }) => s.map((t) => ({ ...t, p, q })));
const seLee = (t: { readonly r: bigint; readonly c: Racional }): boolean => cabe(t.c.n, 7) && cabe(t.c.d, 6) && cabe(t.r, 6);
export const partesSueltas = (x: Exacto): Partes | null => { const t = terminosDe(x); return t.length === 1 ? partesDe(t[0]) : null; };
export const fraccionLatex = ({ negativo, arriba, abajo }: Partes): string => `${negativo ? "-" : ""}${abajo ? `\\frac{${arriba || "1"}}{${abajo}}` : arriba || "1"}`;
/** Une sumandos ya escritos, cada uno con su signo; empieza por uno positivo si lo hay. */
export const sumandos = (t: readonly string[]): string => {
  const i = t.findIndex((s) => !s.startsWith("-"));
  return unir(i > 0 ? [t[i], ...t.slice(0, i), ...t.slice(i + 1)] : t);
};
const unir = (t: readonly string[]): string => t.join("+").replace(/\+-/g, "-") || "0";

/** La forma exacta en LaTeX, o `null` si no la hay o no cabe en un renglón. */
export function exactoLatex(x: Exacto | null): string | null {
  if (!x) return null;
  const t = terminosDe(x);
  return t.length > 4 || !t.every(seLee) ? null : sumandos(t.map((k) => fraccionLatex(partesDe(k))));
}

export const cifra = (v: Numero): string => exactoLatex(v.x) ?? decimalLatex(v.n);
export const seEscribe = (v: Numero): boolean => exactoLatex(v.x) !== null;
export const signoIgual = (...vs: readonly Numero[]): string => vs.every(seEscribe) ? "=" : "\\approx ";
const FINITO = /^-?\d+(?:\.\d+)?$/;

/** `5/3 ≈ 1.66667`, `13/2 = 6.5`, `4` o, sin forma exacta, `≈ 1.23457`. */
export function medida(v: Numero): string {
  const tex = exactoLatex(v.x), decimal = decimalLatex(v.n);
  if (tex === null) return `\\approx ${decimal}`;
  if (/^-?\d+$/.test(tex)) return tex;
  const f = v.x && soloFraccion(v.x), leido = f && FINITO.test(decimal) ? desdeDecimal(decimal.replace("-", "")) : null;
  const finito = !!f && !!leido && iguales(leido, f.n < 0n ? negado(f) : f);
  return `${tex} ${finito ? "=" : "\\approx"} ${decimal}`;
}
export const igualA = (v: Numero): string => { const s = medida(v); return s.startsWith("\\approx") ? s : `=${s}`; };

export const suelto = (s: string): boolean => /^(?:\d+(?:\.\d+)?|[a-zA-Z]|\\pi|\\sqrt\{[^{}]*\})$/.test(s);
export const agrupar = (s: string): string => suelto(s) ? s : `\\left(${s}\\right)`;
export const ternaLatex = (p: readonly Numero[]): string => `\\left(${p.map(cifra).join(",\\;")}\\right)`;
/** Con `≈` delante si alguna coordenada no tiene forma exacta. */
export const ternaMedida = (p: readonly Numero[]): string => `${p.every(seEscribe) ? "" : "\\approx "}${ternaLatex(p)}`;

/** `k·letra` como sumando; el 1 no se escribe y un coeficiente de varios sumandos va entre paréntesis. */
export function conCoeficiente(k: Numero, letra: string, abajo = ""): string {
  const p = k.x && seEscribe(k) ? partesSueltas(k.x) : null;
  const suelta = p && !p.arriba && (p.abajo || abajo) ? /^\\left\(([^()]*)\\right\)$/.exec(letra)?.[1] ?? letra : letra;
  if (p) return fraccionLatex({ ...p, arriba: `${p.arriba}${suelta}`, abajo: `${p.abajo}${abajo}` });
  const s = cifra(k), cuerpo = !letra ? s : `${k.x && seEscribe(k) ? agrupar(s) : s}${letra}`;
  return abajo ? `\\frac{${cuerpo || "1"}}{${abajo}}` : cuerpo;
}
/** Cero demostrado o, sin forma exacta, indistinguible de cero. */
export const seAnula = (k: Numero): boolean => k.x ? k.x.length === 0 : Math.abs(k.n) < 1e-11;
/** `2x-y+3`: los términos nulos no se escriben. */
export const combinacionLatex = (terminos: readonly (readonly [Numero, string])[]): string =>
  sumandos(terminos.filter(([k]) => !seAnula(k)).map(([k, letra]) => conCoeficiente(k, letra)));
