// Puntos singulares de una curva polinómica: donde `F = F_x = F_y = 0` y no hay una tangente única.
// Se calculan con la ecuación y no con el trazado, que a cierta distancia los pierde o los inventa.

import { Anillo, LimitePolinomios, type Poli } from "../expresiones/polinomios";
import { enAnillo, textoXY } from "../expresiones/polinomiosXY";
import { separarRestriccion } from "../engine/parsing/restriccionDominio";
import { ecuacionAPolinomio } from "./extraer";
import { evaluarNum2, sinComponentesDe } from "./polinomio2";
import { derivada, mcdPol, raicesReales } from "./polinomio";
import { CERO, aNumero, cociente, esCero, negado, rac, signo, suma, type Racional } from "./racional";
import { resolverBloque, type Solucion } from "./resolverSistema";

/**
 * - `aislado`: la curva es solo ese punto en su entorno.
 * - `cruce`: varias ramas lo atraviesan con tangentes distintas.
 * - `pico`: una rama llega y se vuelve por la misma dirección.
 * - `multiple`: pasan varias ramas y alguna comparte tangente con otra.
 * - `singular`: es singular, pero no se ha podido decir de qué clase.
 */
export type ClaseSingular = "aislado" | "cruce" | "pico" | "multiple" | "singular";

export interface PuntoSingular { readonly solucion: Solucion; readonly clase: ClaseSingular }

export interface Singulares {
  readonly puntos: readonly PuntoSingular[];
  /** Donde la curva pasa por un punto en el que la ecuación escrita divide entre cero. */
  readonly huecos: readonly Solucion[];
  /** Con `false` puede faltar alguno. */
  readonly completo: boolean;
  readonly aproximado: boolean;
}

const GRADO_TOTAL = 10;
const gradoTotal = (p: Poli): number => p.reduce((g, t) => Math.max(g, t.e[0] + t.e[1]), 0);

const racionalDe = (e: Solucion["exactoX"]): Racional | null => (e && (e.d === 1n || esCero(e.b)) ? (e.d === 1n ? suma(e.a, e.b) : e.a) : null);

/** `p(a+x, b+y)`: el mismo polinomio con el punto en el origen. */
function centrar(A: Anillo, p: Poli, a: Racional, b: Racional): Poli {
  const x = A.suma(A.variable(0), A.constante(a)), y = A.suma(A.variable(1), A.constante(b));
  const potencias = (q: Poli, n: number): Poli[] => {
    const r = [A.uno()];
    for (let i = 1; i <= n; i++) r.push(A.producto(r[i - 1], q));
    return r;
  };
  const X = potencias(x, A.grado(p, 0)), Y = potencias(y, A.grado(p, 1));
  return p.reduce<Poli>((s, t) => A.suma(s, A.escala(A.producto(X[t.e[0]], Y[t.e[1]]), t.c)), []);
}

type Signo = -1 | 0 | 1;
/** Media rama que sale del origen: el signo de cada coordenada cerca de él. */
type Media = readonly [Signo, Signo];
interface Tangentes { readonly mitades: readonly Media[]; readonly direccion: number }

/** La explosión no terminó dentro del límite o pide una dirección irracional. */
class SinClase extends Error {}

const PROFUNDIDAD = 24;
const orden = (p: Poli): number => Math.min(...p.map((t) => t.e[0] + t.e[1]));
const girar = (p: Poli): Poli => p.map((t) => ({ e: [t.e[1], t.e[0]], c: t.c }));
const vuelta = ([x, y]: Media): Media => [y, x];

/** Las medias ramas de una curva sin factores repetidos en el origen, agrupadas por tangente. */
function tangentes(A: Anillo, p: Poli, nivel = 0): Tangentes[] {
  if (nivel > PROFUNDIDAD) throw new SinClase();
  const m = orden(p);
  if (m === 0) return [];
  const cono: Racional[] = Array.from({ length: m + 1 }, () => CERO);
  for (const t of p) if (t.e[0] + t.e[1] === m) cono[t.e[1]] = t.c;
  const dobles = raicesReales(mcdPol(cono, derivada(cono))).map(({ valor }) => valor);
  const sale: Tangentes[] = [];
  if (esCero(cono[m])) sale.push({ direccion: Infinity, mitades: porDireccion(A, girar(p), CERO, m, nivel).map(vuelta) });
  for (const { valor, exacto } of raicesReales(cono)) {
    const doble = dobles.some((d) => Math.abs(d - valor) <= 1e-9 * Math.max(1, Math.abs(valor)));
    if (exacto && (doble || esCero(exacto))) sale.push({ direccion: valor, mitades: porDireccion(A, p, exacto, m, nivel) });
    else if (doble) throw new SinClase();
    else { const s = Math.sign(valor) as Signo; sale.push({ direccion: valor, mitades: [[1, s], [-1, -s as Signo]] }); }
  }
  return sale;
}

/** Las que salen con tangente `y = t₀x`: con `y = x(t₀+t)` quedan separadas de las demás. */
function porDireccion(A: Anillo, p: Poli, t0: Racional, m: number, nivel: number): Media[] {
  if (m === 1) return lisa(p);
  const t = A.suma(A.variable(1), A.constante(t0)), potencias = [A.uno()];
  for (let i = 1; i <= A.grado(p, 1); i++) potencias.push(A.producto(potencias[i - 1], t));
  const q = p.reduce<Poli>((s, k) => A.suma(s, A.producto([{ e: [k.e[0] + k.e[1] - m, 0], c: k.c }], potencias[k.e[1]])), []);
  const s0 = signo(t0);
  return tangentes(A, q, nivel + 1).flatMap(({ mitades }) => mitades)
    .filter(([x]) => x !== 0).map(([x, y]) => [x, (x * (s0 || y)) as Signo]);
}

/** Una rama lisa tangente al eje x: `b·y + c·x^k + … = 0`. */
function lisa(p: Poli): Media[] {
  const b = p.find((t) => t.e[0] === 0 && t.e[1] === 1)!.c;
  const c = p.filter((t) => t.e[1] === 0).sort((u, v) => u.e[0] - v.e[0])[0];
  if (!c) return [[1, 0], [-1, 0]];
  const s = -signo(b) * signo(c.c);
  return [[1, s as Signo], [-1, (c.e[0] % 2 ? -s : s) as Signo]];
}

function claseEnOrigen(A: Anillo, p: Poli): ClaseSingular {
  try {
    const ts = tangentes(A, p).filter(({ mitades }) => mitades.length > 0), n = ts.reduce((s, { mitades }) => s + mitades.length, 0);
    if (n === 0) return "aislado";
    if (n > 2) return ts.every(({ mitades }) => mitades.length === 2) && ts.length === n / 2 ? "cruce" : "multiple";
    const [a, b] = ts[0].mitades, eje = ts[0].direccion === Infinity ? 1 : 0;
    return ts.length === 1 && a[eje] === b[eje] ? "pico" : "singular";
  } catch (e) {
    if (e instanceof SinClase) return "singular";
    throw e;
  }
}

function clasificar(A: Anillo, G: Poli, s: Solucion): ClaseSingular {
  const a = racionalDe(s.exactoX), b = racionalDe(s.exactoY);
  if (a && b) return claseEnOrigen(A, centrar(A, G, a, b));
  const valor = (p: Poli): number => p.reduce((v, t) => v + aNumero(t.c) * s.x ** t.e[0] * s.y ** t.e[1], 0);
  const xx = valor(A.derivada(A.derivada(G, 0), 0)), xy = valor(A.derivada(A.derivada(G, 0), 1)), yy = valor(A.derivada(A.derivada(G, 1), 1));
  const disc = xy * xy - xx * yy, escala = xy * xy + Math.abs(xx * yy);
  // Con coordenadas aproximadas un discriminante casi nulo no decide nada.
  if (!(escala > 1e-12) || Math.abs(disc) < 1e-6 * escala) return "singular";
  return disc > 0 ? "cruce" : "aislado";
}

const PRODUCTO_GRADOS = 16;
const MAX_SISTEMAS = 24;

/** `n·F − x·F_x − y·F_y`: se anula donde lo hacen las tres y tiene menos grado que `F`. */
function sinHomogeneizar(A: Anillo, p: Poli): Poli {
  const n = gradoTotal(p);
  return A.normal(p.map((t) => ({ e: t.e, c: { n: t.c.n * BigInt(n - t.e[0] - t.e[1]), d: t.c.d } })));
}

/**
 * Parte un sistema por los factores de sus ecuaciones y elimina términos entre ellas, para que lo que
 * quede por resolver tenga el menor grado posible. La unión de los que salen tiene las mismas soluciones.
 */
function partir(A: Anillo, inicial: readonly Poli[]): Poli[][] {
  const listos: Poli[][] = [], cola: Poli[][] = [[...inicial]];
  for (let vueltas = 0; cola.length > 0; vueltas++) {
    if (vueltas > 200 || listos.length > MAX_SISTEMAS) throw new LimitePolinomios();
    const sistema = reducir(A, cola.pop()!);
    if (sistema.some((p) => A.esConstante(p))) continue;
    const i = sistema.findIndex((p) => A.factorizar(p).factores.some(({ k }, _, f) => k > 1 || f.length > 1));
    if (i < 0) { listos.push(sistema); continue; }
    for (const { p } of A.factorizar(sistema[i]).factores) cola.push([p, ...sistema.filter((_, j) => j !== i)]);
  }
  return listos;
}

/** Resta múltiplos de una ecuación a otra mientras el grado o el número de términos baje. */
function reducir(A: Anillo, sistema: Poli[]): Poli[] {
  let ps = sinRepetir(A, sistema);
  for (let cambio = true, n = 0; cambio && n < 40; n++) {
    cambio = false;
    for (let i = 0; i < ps.length && !cambio; i++) for (let j = 0; j < ps.length && !cambio; j++) {
      if (i === j) continue;
      const q = restoSimple(A, ps[i], ps[j]);
      if (q) { ps = sinRepetir(A, ps.map((p, k) => (k === i ? q : p))); cambio = true; }
    }
  }
  return ps.sort((a, b) => gradoTotal(a) - gradoTotal(b) || a.length - b.length);
}

const sinRepetir = (A: Anillo, ps: readonly Poli[]): Poli[] => ps.filter((p) => p.length > 0).map((p) => A.escala(p, cociente(rac(1n), p[0].c)))
  .filter((p, i, todos) => todos.findIndex((q) => A.igual(p, q)) === i);

const pesa = (p: Poli): number => gradoTotal(p) * 1000 + p.length;

function restoSimple(A: Anillo, p: Poli, q: Poli): Poli | null {
  const n = gradoTotal(q), cabeza = q.find((t) => t.e[0] + t.e[1] === n)!;
  for (const t of p) {
    const e = [t.e[0] - cabeza.e[0], t.e[1] - cabeza.e[1]];
    if (e[0] < 0 || e[1] < 0) continue;
    const r = A.suma(p, A.producto(q, [{ e, c: negado(cociente(t.c, cabeza.c)) }]));
    if (pesa(r) < pesa(p)) return r;
  }
  return null;
}

const CACHE = new Map<string, Singulares | null>();

/** `null` si la curva no es polinómica, tiene un grado excesivo o se cumple en todo el plano. */
export function singularesDe(ecuacion: string): Singulares | null {
  const guardado = CACHE.get(ecuacion);
  if (guardado !== undefined) return guardado;
  let sale: Singulares | null = null;
  try { sale = calcular(ecuacion); } catch (e) { if (!(e instanceof LimitePolinomios)) throw e; }
  if (CACHE.size >= 128) CACHE.clear();
  CACHE.set(ecuacion, sale);
  return sale;
}

function calcular(ecuacion: string): Singulares | null {
  const { expr, restriccion, ilegible } = separarRestriccion(ecuacion);
  if (ilegible || expr.split("=").length !== 2) return null;
  const q = ecuacionAPolinomio(expr);
  if (!q) return null;
  const A = new Anillo(2), { factores } = A.factorizar(enAnillo(A, sinComponentesDe(q.p, q.denominador)));
  const ps = factores.map(({ p }) => p);
  const G = ps.reduce<Poli>((s, p) => A.producto(s, p), A.uno());
  if (gradoTotal(G) > GRADO_TOTAL) return null;

  const sistemas: Poli[][] = [];
  ps.forEach((p, i) => {
    if (gradoTotal(p) > 1) sistemas.push([p, A.derivada(p, 0), A.derivada(p, 1), sinHomogeneizar(A, p)]);
    for (const o of ps.slice(i + 1)) sistemas.push([p, o]);
  });
  let completo = true, aproximado = false;
  const puntos: Solucion[] = [];
  const denominador = enAnillo(A, q.denominador), cruzan = gradoTotal(denominador) === 0 ? [] : A.factorizar(denominador).factores.flatMap(({ p: d }) => ps.map((p) => [p, d]));
  const huecos = cruzan.filter(([p, d]) => gradoTotal(p) * gradoTotal(d) <= PRODUCTO_GRADOS).flatMap(([p, d]) => {
    const r = resolverBloque([`${textoXY(p)}=0`, `${textoXY(d)}=0`]);
    return r.tipo === "puntos" ? r.puntos : [];
  }).filter((p) => !restriccion || cumple(restriccion, p));
  for (const sistema of sistemas.flatMap((s) => partir(A, s))) {
    const [a, b] = sistema;
    if (!b || gradoTotal(a) * gradoTotal(b) > PRODUCTO_GRADOS) { completo = false; continue; }
    const r = resolverBloque(sistema.map((f) => `${textoXY(f)}=0`));
    if (r.tipo !== "puntos" || r.parcial) completo = false;
    aproximado ||= r.aproximado;
    for (const p of r.puntos) {
      const i = puntos.findIndex((o) => Math.hypot(o.x - p.x, o.y - p.y) <= 1e-9 * Math.max(1, Math.abs(p.x), Math.abs(p.y)));
      if (i < 0) puntos.push(p);
      else if (!puntos[i].exactoX && p.exactoX) puntos[i] = p;
    }
  }
  const dentro = (p: Solucion): boolean => Math.abs(evaluarNum2(q.denominador, p.x, p.y)) > 1e-9 && (!restriccion || cumple(restriccion, p));
  return {
    completo, aproximado, huecos,
    puntos: puntos.filter(dentro).sort((a, b) => a.x - b.x || a.y - b.y).map((solucion) => ({ solucion, clase: clasificar(A, G, solucion) })),
  };
}

function cumple(r: { readonly variable: string; readonly min: number; readonly max: number }, p: Solucion): boolean {
  const v = r.variable === "x" ? p.x : r.variable === "y" ? p.y : NaN;
  return Number.isNaN(v) || (v >= r.min && v <= r.max);
}
