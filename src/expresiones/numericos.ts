// Raíces con `≈` cuando no hay forma cerrada. Entre dos puntos críticos seguidos la función es monótona y
// tiene a lo sumo una raíz: así se sabe si están todas, en lugar de confiar en un muestreo.

import { type E, NUM_E, PI, contiene, letrasDe, menos, num, poner, prod, recorrer, sum } from "./arbol";
import { type Cero, anula, ceroEn, ceros, fundir, recta, simple } from "./ceros";
import { condicionesDe } from "./condicionesEscritas";
import { Cuerpo, SIN_HECHOS } from "./cuerpo";
import { derivar } from "./derivar";
import { compilar, evaluar } from "./evaluar";
import { intentar } from "./formas";
import { hay } from "./pasos";
import { cortesDe } from "./tramos";

export interface Halladas {
  readonly raices: readonly Cero[];
  /** `false`: puede faltar alguna. */
  readonly completo: boolean;
  /** Solo se ha mirado aquí. */
  readonly ventana: readonly [number, number] | null;
}
type Vista = readonly [number, number];
interface Lista { readonly ns: readonly number[]; readonly seguro: boolean }

const HONDO = 5, MUESTRAS = 4000, MITADES = 200, VENTANA = 50, MUCHOS = 400, GRANDE = 600, LEGIBLES = 40;
const tamano = (e: E): number => { let n = 0; recorrer(e, () => { n++; }); return n; };
const TRIG = new Set(["sin", "cos", "tan", "cot", "sec", "csc"]);
const COTAS: Readonly<Record<string, number>> = { sin: 1, cos: 1, atan: Math.PI / 2, asin: Math.PI / 2, acos: Math.PI };
const TODO: Vista = [-Infinity, Infinity];
const infinita = (v: Vista): boolean => !Number.isFinite(v[0]) || !Number.isFinite(v[1]);

/** Los ceros de `e` en la vista; `null` si son infinitos. */
function lista(e: E, x: string, v: Vista, hondo: number): Lista | null {
  const r = ceros(e, x);
  if (r.todos) return { ns: [], seguro: true };
  const cortes = r.tramo ? cortesDe(e, x) : r;
  if (r.tramo && !cortes.completo) return null;
  if (!cortes.completo) return raicesEn(e, x, v, hondo + 1);
  const ns: number[] = [];
  for (const z of cortes.ceros) {
    if (Number.isNaN(z.n)) return null;
    if (!z.periodo) { ns.push(z.n); continue; }
    if (infinita(v)) return null;
    const p = evaluar(z.periodo), desde = Math.ceil((v[0] - z.n) / p), hasta = Math.floor((v[1] - z.n) / p);
    if (hasta - desde > MUCHOS) return null;
    for (let k = desde; k <= hasta; k++) ns.push(z.n + k * p);
  }
  return { ns, seguro: true };
}

function biseca(f: (x: number) => number, a: number, b: number): number {
  const sa = Math.sign(f(a));
  for (let i = 0; i < MITADES; i++) {
    const m = a + (b - a) / 2;
    if (m === a || m === b) break;
    if (Math.sign(f(m)) === sa) a = m; else b = m;
  }
  return Math.abs(f(a)) < Math.abs(f(b)) ? a : b;
}
const LEJOS = [1e-9, 1e-4, 0.1, 1, 2, 4, 16, 256, 65536, 1e10, 1e20, 1e50, 1e100, 1e200, 1e300], DENTRO = [1e-12, 1e-9, 1e-6, 1e-3, 0.05, 0.25, 0.5];
function muestras(a: number, b: number): number[] {
  if (Number.isFinite(a) && Number.isFinite(b)) return [...DENTRO.map((t) => a + (b - a) * t), ...[...DENTRO].reverse().slice(1).map((t) => b - (b - a) * t)];
  if (Number.isFinite(a)) return LEJOS.map((t) => a + t * Math.max(1, Math.abs(a)));
  if (Number.isFinite(b)) return LEJOS.map((t) => b - t * Math.max(1, Math.abs(b))).reverse();
  return [...LEJOS.map((t) => -t).reverse(), 0, ...LEJOS];
}

function raicesEn(e: E, x: string, v: Vista, hondo: number): Lista | null {
  // Lo que no pasa del redondeo de sus sumandos no tiene signo.
  const cruda = compilar(e, x), partes = e.t === "sum" ? e.xs.map((y) => compilar(y, x)) : [], talla = (t: number): number => partes.reduce((m, g) => Math.max(m, Math.abs(g(t)) || 0), 0);
  const f = (t: number): number => { const y = cruda(t); return Math.abs(y) <= 4e-15 * talla(t) ? 0 : y; }, d = hondo > HONDO || tamano(e) > GRANDE ? null : derivar(e, x);
  let seguro = d !== null;
  const cortes: number[] = [];
  if (d) for (const g of [d, ...condicionesDe(e).filter((c) => contiene(c.e, x)).map((c) => c.e)]) {
    const l = lista(g, x, v, hondo);
    if (!l) return null;
    cortes.push(...l.ns); seguro &&= l.seguro;
  }
  if (!d) {
    if (infinita(v)) return null;
    for (let i = 1; i < MUESTRAS; i++) cortes.push(v[0] + ((v[1] - v[0]) * i) / MUESTRAS);
  }
  const bordes = [v[0], ...cortes.filter((c) => c > v[0] && c < v[1]).sort((a, b) => a - b).filter((c, i, cs) => !i || c - cs[i - 1] > 1e-12 * Math.max(1, Math.abs(c))), v[1]], ns: number[] = [];
  for (const [i, c] of bordes.entries()) {
    if (Number.isFinite(c) && d) {
      // Una raíz doble está en un punto crítico: tocar el cero no cambia el signo.
      const y = f(c);
      if (Math.abs(y) < 1e-9) { const z = exacta(e, x, c); if (z) ns.push(evaluar(z)); else if (y === 0 || talla(c) > 1e-3) seguro = false; }
    }
    if (i === bordes.length - 1) break;
    const xs = (d ? muestras(c, bordes[i + 1]) : [c, (c + bordes[i + 1]) / 2, bordes[i + 1]]).filter((t) => { const y = f(t); return y !== 0 && !Number.isNaN(y); });
    for (let j = 1; j < xs.length; j++) {
      const [p, q] = [f(xs[j - 1]), f(xs[j])];
      if (p * q < 0) { const n = biseca(cruda, xs[j - 1], xs[j]); if (Math.abs(f(n)) < 1e-3 * Math.max(1, Math.min(Math.abs(p), Math.abs(q)))) ns.push(n); }
    }
  }
  const limpias = ns.sort((a, b) => a - b).filter((n, i, m) => !i || n - m[i - 1] > 1e-10 * Math.max(1, Math.abs(n)));
  return { ns: limpias, seguro };
}

/** `n` reconocido como un valor sencillo que anula `e` de verdad. */
function exacta(e: E, x: string, n: number): E | null {
  for (const [u, w] of [[num(1), 1], [PI, Math.PI], [NUM_E, Math.E]] as const) for (let q = 1; q <= 12; q++) {
    const p = Math.round((n / w) * q);
    if (Math.abs(p) > 1e6 || Math.abs(n - (p * w) / q) > 1e-6 * Math.max(1, Math.abs(n))) continue;
    const c = prod(num(p, q), u);
    if (anula(poner(e, x, c))) return simple(c);
  }
  return null;
}

/** Los sumandos que no pasan de una cota, y los demás: donde estos la superan no hay raíces. */
export function vistaAcotada(e: E, x: string): Vista | null {
  const ts = e.t === "sum" ? e.xs : [e], acotado = (t: E): boolean => (t.t === "fun" && COTAS[t.f] !== undefined) || t.t === "num" || (t.t === "pot" && t.e.t === "num" && t.e.v.n > 0n && t.e.v.d === 1n && acotado(t.b)) || (t.t === "prod" && t.xs.every(acotado));
  const ondas = ts.filter((t) => contiene(t, x) && acotado(t)), resto = sum(...ts.filter((t) => !ondas.includes(t)));
  if (!ondas.length || !contiene(resto, x)) return null;
  const techo = (t: E): number => t.t === "fun" ? COTAS[t.f] : t.t === "num" ? Math.abs(evaluar(t)) : t.t === "pot" ? techo(t.b) ** evaluar(t.e) : t.t === "prod" ? t.xs.reduce((s, y) => s * techo(y), 1) : 1;
  const cota = ondas.reduce((s, t) => s + techo(t), 0), M = num(Math.ceil(cota));
  const ls = [menos(resto, M), sum(resto, M)].map((g) => lista(g, x, TODO, 1));
  if (ls.some((l) => !l?.seguro)) return null;
  const ns = ls.flatMap((l) => l!.ns), W = Math.max(1, ...ns.map(Math.abs)) + 1;
  const fuera = [W, -W, 2 * W, -2 * W].map((t) => evaluar(resto, { [x]: t }));
  return fuera.every((y) => Number.isNaN(y) || Math.abs(y) >= Math.ceil(cota)) ? [-W, W] : null;
}
/** El periodo común de una expresión hecha solo de senos y cosenos. */
export function periodoDe(e: E, x: string): E | null {
  const as: E[] = [];
  const quita = (y: E): E => (y.t === "fun" && TRIG.has(y.f) && contiene(y, x) ? (as.push(y.xs[0]), num(1)) : y.t === "pot" ? { ...y, b: quita(y.b), e: quita(y.e) } : y.t === "num" || y.t === "sim" ? y : { ...y, xs: y.xs.map(quita) });
  if (contiene(quita(e), x) || !as.length) return null;
  const ks = as.map((u) => recta(u, x)?.a);
  let g: [bigint, bigint] = [0n, 1n];
  for (const k of ks) {
    if (k?.t !== "num") return null;
    const mcd = (a: bigint, b: bigint): bigint => (b ? mcd(b, a % b) : a < 0n ? -a : a);
    g = [mcd(g[0] * k.v.d, k.v.n * g[1]), g[1] * k.v.d];
  }
  return simple(prod(num(2), PI, num({ n: g[1], d: g[0] })));
}

/** Las raíces de `e` en un tramo abierto donde existe entera. */
export function raicesEnTramo(e: E, x: string, v: Vista): Halladas {
  const l = raicesEn(e, x, v, 0);
  return { raices: (l?.ns ?? []).filter((n) => n > v[0] && n < v[1]).map((n) => { const z = exacta(e, x, n); return z ? ceroEn(z) : { v: null, n, periodo: null }; }), completo: Boolean(l?.seguro), ventana: null };
}
export function raicesNumericas(e: E, x: string, dentro: Vista = TODO): Halladas {
  const ps = intentar(() => { const { C, fs: [f] } = Cuerpo.de([e], SIN_HECHOS, { abrir: false }); return C.A.factorizar(f.n).factores.map(({ p }) => C.arbolPoli(p)); }) ?? [e];
  const hs = ps.filter((p) => contiene(p, x)).map((p): Halladas => { const r = ceros(p, x); return r.completo ? { raices: r.ceros, completo: true, ventana: null } : deUnFactor(p, x, dentro); });
  const vistas = hs.flatMap((h) => (h.ventana ? [h.ventana] : [])), ventana: Vista | null = vistas.length ? [Math.max(...vistas.map(([a]) => a)), Math.min(...vistas.map(([, b]) => b))] : null;
  return { raices: fundir(hs.flatMap((h) => h.raices)).filter((z) => !ventana || z.periodo || (z.n >= ventana[0] && z.n <= ventana[1])), completo: hs.every((h) => h.completo), ventana };
}
/** Una lista de cientos de valores no se lee: se busca más cerca y se dice hasta dónde. */
function estrechar([a, b]: Vista, ns: readonly number[]): Vista {
  if (ns.length <= LEGIBLES) return [a, b];
  const centro = Math.min(b, Math.max(a, 0)), lejos = ns.map((n) => Math.abs(n - centro)).sort((p, q) => p - q)[LEGIBLES], radio = lejos >= 1 ? Math.floor(lejos) : lejos;
  return [Math.max(a, centro - radio), Math.min(b, centro + radio)];
}
/** Medias vueltas que da el ángulo más rápido: con `x³` son decenas de miles a poca distancia. */
function vueltas(e: E, x: string, [a, b]: Vista): number {
  let n = 0;
  recorrer(e, (y) => {
    if (y.t !== "fun" || !TRIG.has(y.f) || !contiene(y, x)) return;
    const us = Array.from({ length: 33 }, (_, i) => evaluar(y.xs[0], { [x]: a + ((b - a) * i) / 32 })).filter(Number.isFinite);
    n = Math.max(n, us.slice(1).reduce((s, u, i) => s + Math.abs(u - us[i]), 0) / Math.PI);
  });
  return n;
}
function abarcable(e: E, x: string, [a, b]: Vista): Vista {
  const centro = Math.min(b, Math.max(a, 0));
  let v: Vista = [a, b];
  for (let r = Math.max(b - centro, centro - a); vueltas(e, x, v) > MUCHOS && r > 1; r *= 0.8) v = [Math.max(a, centro - r), Math.min(b, centro + r)];
  return v;
}
function deUnFactor(e: E, x: string, dentro: Vista): Halladas {
  const cero = (n: number, periodo: E | null = null): Cero => { const v = exacta(e, x, n); return v ? ceroEn(v, periodo) : { v: null, n, periodo }; };
  if (letrasDe(e).some((l) => l !== x)) return { raices: [], completo: false, ventana: null };
  const T = infinita(dentro) ? periodoDe(e, x) : null;
  if (T) {
    const p = evaluar(T), l = raicesEn(e, x, [-0.0137, p - 0.0137], 0);
    return { raices: (l?.ns ?? []).map((n) => cero(n, simple(T))), completo: Boolean(l?.seguro), ventana: null };
  }
  const entera = !infinita(dentro) && vueltas(e, x, dentro) > 10 * MUCHOS ? null : raicesEn(e, x, dentro, 0);
  if (entera) return { raices: entera.ns.map((n) => cero(n)), completo: entera.seguro, ventana: null };
  const vista = hay(e, (y) => y.t === "fun" && TRIG.has(y.f)) ? vistaAcotada(e, x) : null, usada: Vista = vista ?? abarcable(e, x, [Math.max(dentro[0], -VENTANA), Math.min(dentro[1], VENTANA)]), l = raicesEn(e, x, usada, 0);
  const ns = l?.ns ?? [], corta = vista ? null : estrechar(usada, ns);
  return { raices: ns.filter((n) => !corta || (n >= corta[0] && n <= corta[1])).map((n) => cero(n)), completo: Boolean(vista && l?.seguro), ventana: corta };
}
