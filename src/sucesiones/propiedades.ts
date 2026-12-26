import { parse, type FunctionNode, type MathNode, type OperatorNode } from "mathjs";
import { aNumero } from "../math/racional";
import { cocienteS, deRacional, igualesS, productoS, sumaS, valor, type Surdo, type Valor } from "../geometria/surdo";
import { calcularLimite } from "../solver/limite";
import { racionalCercano } from "../solver/valorExacto";
import { calcularSuma, tendenciaPorFormas, type Criterio } from "../solver/sumatoria";
import { enteroDe, exacto, NADA, numeroS, pelar, potenciaS, restaS, simbolosDe, UNIDAD } from "./exacto";
import { evaluarF, evaluarNum, formaDe, productoF, restaF, sumaParcial, trasladar, type Forma } from "./forma";
import type { Sucesion } from "./lectura";

export type LimiteS =
  | { readonly tipo: "finito"; readonly v: Valor; readonly estimado: boolean }
  | { readonly tipo: "infinito"; readonly signo: 1 | -1; readonly estimado: boolean }
  /** `ramas` son los valores a los que se acercan los términos pares y los impares. */
  | { readonly tipo: "no-existe"; readonly ramas: readonly [Valor, Valor] | null; readonly estimado: boolean }
  | { readonly tipo: "desconocido" };
export interface Monotonia { readonly tipo: "creciente" | "decreciente" | "constante" | "no"; readonly desde: number; /** Demostrada, y no solo comprobada en los primeros términos. */ readonly probada: boolean }
export interface Cota { readonly v: Valor; readonly alcanzada: number | null }
export interface Cotas { readonly inferior: Cota | null; readonly superior: Cota | null; readonly probadas: boolean }
export type Serie =
  | { readonly tipo: "finito"; readonly v: Valor; readonly criterio: Criterio | null }
  | { readonly tipo: "converge" | "diverge"; readonly criterio: Criterio | null }
  | { readonly tipo: "infinito"; readonly signo: 1 | -1; readonly criterio: Criterio | null };
export interface Propiedades {
  /** `null` si la sucesión es finita. */
  readonly limite: LimiteS | null;
  readonly monotonia: Monotonia;
  readonly cotas: Cotas | null;
  readonly parcial: Forma | null;
  readonly serie: Serie | null;
}

const finito = (v: Valor, estimado = false): LimiteS => ({ tipo: "finito", v, estimado });
const infinito = (signo: number, estimado = false): LimiteS => ({ tipo: "infinito", signo: signo > 0 ? 1 : -1, estimado });
const DESCONOCIDO: LimiteS = { tipo: "desconocido" };
const OSCILA: LimiteS = { tipo: "no-existe", ramas: null, estimado: false };

function limiteDeForma(f: Forma): LimiteS {
  const peso = f.map((s) => ({ s, r: numeroS(s.r), g: s.p.length - 1, c: numeroS(s.p[s.p.length - 1]) })).filter(({ r, g }) => Math.abs(r) > 1 || (Math.abs(r) === 1 && g > 0));
  if (peso.length) {
    peso.sort((a, b) => Math.abs(b.r) - Math.abs(a.r) || b.g - a.g || Math.abs(b.c) - Math.abs(a.c));
    const [a, b] = peso, empatan = b && Math.abs(a.r) === Math.abs(b.r) && a.g === b.g;
    if (a.r > 0 && !(empatan && Math.abs(a.c) === Math.abs(b.c))) return infinito(a.c);
    return OSCILA;
  }
  const de = (r: number): Surdo => f.find((s) => numeroS(s.r) === r)?.p[0] ?? NADA, c = de(1), alterna = de(-1);
  return alterna.length ? { tipo: "no-existe", ramas: [valor(0, sumaS(c, alterna)), valor(0, restaS(c, alterna))], estimado: false } : finito(valor(0, c));
}

/** La expresión con los signos que alternan ya decididos: `(−1)ⁿ` vale 1 en los pares y −1 en los impares. */
function rama(nodo: MathNode, par: boolean): { nodo: MathNode; alterna: boolean } {
  let alterna = false;
  const signo = (a: number, b: number): number => (par ? b : a + b) % 2 ? -1 : 1;
  const salida = nodo.transform((h) => {
    if (h.type === "OperatorNode" && (h as OperatorNode).op === "^") {
      const [base, exp] = (h as OperatorNode).args, b = simbolosDe(base).has("n") ? null : exacto(base, new Map()), e = b?.length && numeroS(b) < 0 ? enteroLineal(formaDe(exp)) : null;
      if (!b || !e || e.a % 2 === 0) return h;
      alterna = true;
      const abs = numeroS(b) === -1 ? "1" : `(${pelar(base).toString()} * -1)^(${exp.toString()})`;
      return parse(`(${signo(e.a, e.b)} * ${abs})`);
    }
    if (h.type === "FunctionNode" && (h as FunctionNode).fn.name === "cos") {
      const f = formaDe(h);
      if (!f || f.length !== 1 || numeroS(f[0].r) !== -1) return h;
      alterna = true;
      return parse(`(${numeroS(f[0].p[0]) * (par ? 1 : -1)})`);
    }
    return h;
  });
  return { nodo: salida, alterna };
}
function enteroLineal(f: Forma | null): { a: number; b: number } | null {
  if (!f || f.length !== 1 || !igualesS(f[0].r, UNIDAD) || f[0].p.length > 2) return null;
  const b = enteroDe(f[0].p[0]), a = enteroDe(f[0].p[1] ?? NADA);
  return a === null || b === null ? null : { a: Math.abs(a), b: Math.abs(b) };
}

function limiteAnalitico(nodo: MathNode): LimiteS {
  const t = tendenciaPorFormas(nodo.toString(), "n");
  if (t?.tipo === "infinito") return infinito(t.signo);
  if (t?.tipo === "oscila") return OSCILA;
  const { valor: v } = calcularLimite(t?.resto ?? nodo.toString(), "n", Infinity, 0);
  if (v.tipo === "finito") return finito(valor(v.valor), v.estimado);
  return v.tipo === "infinito" ? infinito(v.signo, v.estimado) : v.tipo === "no-existe" ? OSCILA : DESCONOCIDO;
}
const mismo = (a: Valor, b: Valor): boolean => Math.abs(a.n - b.n) <= 1e-9 * Math.max(1, Math.abs(a.n));
function limiteDeNodo(nodo: MathNode): LimiteS {
  const par = rama(nodo, true);
  if (!par.alterna) return limiteAnalitico(nodo);
  const [a, b] = [par.nodo, rama(nodo, false).nodo].map(limiteAnalitico);
  if (a.tipo === "finito" && b.tipo === "finito") return mismo(a.v, b.v) ? a : { tipo: "no-existe", ramas: [a.v, b.v], estimado: a.estimado || b.estimado };
  if (a.tipo === "infinito" && b.tipo === "infinito" && a.signo === b.signo) return a;
  return a.tipo === "desconocido" || b.tipo === "desconocido" ? DESCONOCIDO : OSCILA;
}

const VUELTAS = 4096;
/** Lo que hace una recurrencia sin fórmula, mirando sus términos. */
function limiteIterado(s: Sucesion): LimiteS {
  const a = (k: number): number => s.numero(s.desde + k);
  for (let k = 2; k <= VUELTAS; k++) if (!Number.isFinite(a(k)) || Math.abs(a(k)) > 1e150) {
    const signos = [a(k - 3), a(k - 2), a(k - 1)].map(Math.sign);
    return Number.isNaN(a(k)) && Math.abs(a(k - 1)) < 1e100 ? DESCONOCIDO : signos.every((x) => x === signos[0]) ? infinito(signos[0], true) : { ...OSCILA, estimado: true } as LimiteS;
  }
  const u = a(VUELTAS), v = a(VUELTAS - 1), junto = (x: number, y: number): boolean => Math.abs(x - y) <= 1e-12 * Math.max(1, Math.abs(x));
  if (junto(u, v) && junto(u, a(VUELTAS / 2)) && junto(u, a(VUELTAS / 2 + 1))) return finito(valor(Math.abs(u) < 1e-11 ? 0 : u), true);
  if (junto(u, a(VUELTAS - 2)) && junto(v, a(VUELTAS - 3)) && junto(u, a(VUELTAS / 2))) return { tipo: "no-existe", ramas: s.desde % 2 === 0 ? [valor(u), valor(v)] : [valor(v), valor(u)], estimado: true };
  return s.mapa ? limiteLento(a, s.mapa) : DESCONOCIDO;
}
/** Una convergencia como `1/nᵖ` no se asienta nunca: se extrapola, y solo vale si cae en un punto fijo sencillo. */
function limiteLento(a: (k: number) => number, f: (x: number) => number): LimiteS {
  const [x, y, z] = [VUELTAS / 4, VUELTAS / 2, VUELTAS].map(a), razon = (x - y) / (y - z);
  if (!(razon > 1.05)) return DESCONOCIDO;
  const l = z - (y - z) / (razon - 1), q = racionalCercano(Math.abs(l) < 0.05 * Math.abs(x - z) ? 0 : l, 1);
  return q && Math.abs(l - aNumero(q)) < 0.05 * Math.abs(x - z) && Math.abs(f(aNumero(q)) - aNumero(q)) < 1e-14 ? finito(valor(0, deRacional(q)), true) : DESCONOCIDO;
}

const MUESTRA = 400;
const LEJOS = [1e3, 3e3, 1e4, 1e5];
function monotonia(s: Sucesion): Monotonia {
  const cuantos = Math.min(MUESTRA, s.hasta - s.desde), signos: number[] = [];
  for (let k = 0; k < cuantos; k++) {
    const a = s.numero(s.desde + k), b = s.numero(s.desde + k + 1);
    if (!Number.isFinite(a) || !Number.isFinite(b)) break;
    if (a === b && s.numero(s.desde + k + 2) === b && signos.some((x) => x !== 0)) break;
    signos.push(Math.abs(b - a) <= 1e-14 * Math.max(Math.abs(a), Math.abs(b)) ? 0 : Math.sign(b - a));
  }
  const ultimo = [...signos].reverse().find((x) => x !== 0);
  if (ultimo === undefined) return { tipo: "constante", desde: s.desde, probada: s.hasta < Infinity || s.forma !== null };
  let k = signos.length;
  while (k > 0 && signos[k - 1] !== -ultimo) k--;
  const no: Monotonia = { tipo: "no", desde: s.desde, probada: true };
  if (s.hasta === Infinity ? k > signos.length / 4 : k > 0) return no;
  if (s.hasta === Infinity && s.nodo && !s.forma && LEJOS.some((n) => { const d = s.numero(n + 1) - s.numero(n); return Math.abs(d) > 1e-12 * Math.abs(s.numero(n)) && Math.sign(d) === -ultimo; })) return no;
  return { tipo: ultimo > 0 ? "creciente" : "decreciente", desde: s.desde + k, probada: s.hasta < Infinity || (s.forma !== null ? diferenciaSegura(s.forma, s.desde + k) : s.nodo !== null && cocienteSeguro(s.nodo, s.desde + k)) };
}
/** Si el signo de `f(n+1) − f(n)` ya no puede cambiar pasada la muestra. */
function diferenciaSegura(f: Forma, desde: number): boolean {
  const sig = trasladar(f, 1), d = sig && restaF(sig, f);
  if (!d) return false;
  if (d.length <= 1 && (d[0]?.p.length ?? 1) === 1) return !d.length || numeroS(d[0].r) > 0;
  return d.length === 1 && numeroS(d[0].r) > 0 && sinCambio(d[0].p, desde);
}
/** Pasada la cota de Cauchy, un polinomio ya no cambia de signo. */
function sinCambio(p: readonly Surdo[], desde: number): boolean {
  const c = p.map(numeroS), ultimo = c[c.length - 1];
  return 1 + Math.max(0, ...c.slice(0, -1).map((x) => Math.abs(x / ultimo))) < desde + MUESTRA;
}
/** `P/Q` con polinomios: decide el signo de `P(n+1)Q(n) − P(n)Q(n+1)`. */
function cocienteSeguro(nodo: MathNode, desde: number): boolean {
  const m = pelar(nodo) as OperatorNode;
  if (m.type !== "OperatorNode" || m.op !== "/") return false;
  const [p, q] = m.args.map(formaDe), poli = (f: Forma | null): f is Forma => f !== null && f.length === 1 && igualesS(f[0].r, UNIDAD);
  if (!poli(p) || !poli(q)) return false;
  const p1 = trasladar(p, 1), q1 = trasladar(q, 1), d = p1 && q1 && restaF(productoF(p1, q), productoF(p, q1));
  return d !== null && d.length === 1 && sinCambio(d[0].p, desde) && sinCambio(q[0].p, desde);
}

function cotas(s: Sucesion, l: LimiteS | null, m: Monotonia): Cotas | null {
  if (l?.tipo === "desconocido" || (l?.tipo === "no-existe" && !l.ramas && s.forma === null)) return null;
  const cuantos = Math.min(MUESTRA, s.hasta - s.desde + 1);
  let min = s.desde, max = s.desde;
  for (let k = 1; k < cuantos; k++) {
    const n = s.desde + k, x = s.numero(n);
    if (!Number.isFinite(x)) break;
    if (x < s.numero(min) - 1e-14 * Math.abs(x)) min = n;
    if (x > s.numero(max) + 1e-14 * Math.abs(x)) max = n;
  }
  const topes = l?.tipo === "finito" ? [l.v] : l?.tipo === "no-existe" ? l.ramas ?? [] : [];
  const cota = (n: number, signo: 1 | -1): Cota | null => {
    if (l?.tipo === "infinito" && l.signo === signo) return null;
    if (l?.tipo === "no-existe" && !l.ramas) return null;
    const lejos = [...topes].sort((a, b) => signo * (b.n - a.n))[0];
    if (!lejos) return { v: s.valor(n), alcanzada: n };
    // Pegado al límite, el redondeo da por alcanzado un valor al que los términos solo se acercan.
    const pegado = Math.abs(lejos.n - s.numero(n)) <= 1e-9 * Math.max(1, Math.abs(lejos.n)), v = s.valor(n);
    return signo * (lejos.n - v.n) > 0 || (pegado && !(v.x && lejos.x && igualesS(v.x, lejos.x))) ? { v: lejos, alcanzada: null } : { v, alcanzada: n };
  };
  return { inferior: cota(min, -1), superior: cota(max, 1), probadas: s.hasta < Infinity || (m.probada && m.tipo !== "no" && l !== null && !("estimado" in l && l.estimado)) };
}

/** `Σ rⁿ·c` desde el primer término, si todas las razones son menores que uno. */
function serieExacta(f: Forma, desde: number): Surdo | null {
  let s = NADA;
  for (const { r, p } of f) {
    const k = Math.abs(numeroS(r)) < 1 && p.length === 1 ? potenciaS(r, desde) : null, t = k && cocienteS(productoS(p[0], k), restaS(UNIDAD, r));
    if (!t) return null;
    s = sumaS(s, t);
  }
  return s;
}
function serieDe(s: Sucesion, l: LimiteS): Serie | null {
  const cerrada = s.forma && serieExacta(s.forma, s.desde);
  if (cerrada) return { tipo: "finito", v: valor(0, cerrada), criterio: "geometrica" };
  if (s.nodo) {
    const { valor: v, criterio } = calcularSuma(s.nodo.toString(), "n", false, s.desde, Infinity);
    if (v.tipo === "finito") return { tipo: "finito", v: valor(v.valor), criterio };
    if (v.tipo === "infinito") return { tipo: "infinito", signo: v.signo, criterio };
    if (v.tipo === "converge" || v.tipo === "diverge") return { tipo: v.tipo, criterio };
  }
  if (l.tipo === "infinito") return { tipo: "infinito", signo: l.signo, criterio: "termino" };
  return l.tipo === "no-existe" || (l.tipo === "finito" && !l.estimado && l.v.n !== 0) ? { tipo: "diverge", criterio: "termino" } : null;
}

const hechas = new WeakMap<Sucesion, Propiedades>();
export function propiedadesDe(s: Sucesion): Propiedades {
  let p = hechas.get(s);
  if (!p) {
    const infinita = s.hasta === Infinity, limite = !infinita ? null : s.forma ? limiteDeForma(s.forma) : s.nodo ? limiteDeNodo(s.nodo) : limiteIterado(s), m = monotonia(s);
    hechas.set(s, p = { limite, monotonia: m, cotas: cotas(s, limite, m), parcial: s.forma && sumaParcial(s.forma, s.desde), serie: limite && serieDe(s, limite) });
  }
  return p;
}

const SUMA_EXACTA = 2000;
/** `S_n`: lo que suman los términos desde el primero hasta el `n`. */
export function sumaHasta(s: Sucesion, n: number): Valor {
  const { parcial } = propiedadesDe(s), c = parcial && evaluarF(parcial, n);
  if (c) return valor(0, c);
  let x: Surdo | null = NADA, total = 0;
  for (let k = s.desde; k <= n; k++) {
    const v: Valor | null = x && n - s.desde < SUMA_EXACTA ? s.valor(k) : null;
    x = v?.x && x && x.length < 12 ? sumaS(x, v.x) : null;
    total += s.numero(k);
  }
  return x ? valor(0, x) : valor(total);
}
export function sumasHasta(s: Sucesion, n: number): (k: number) => number {
  const { parcial } = propiedadesDe(s);
  if (parcial) return (k) => evaluarNum(parcial, k);
  const v = [0];
  for (let k = s.desde; k <= n; k++) v.push(v[v.length - 1] + s.numero(k));
  return (k) => v[k - s.desde + 1] ?? NaN;
}

const TOPE_CERCA = 20_000;
/** Desde qué término caen todos a menos de `eps` del límite. */
export function dentroDe(s: Sucesion, l: number, eps: number): number | null {
  // Una distancia que es justo ε no es menor que ε, y en coma flotante puede quedar un pelo por debajo.
  const justo = eps * (1 - 1e-9);
  let ultimo = s.desde - 1, n = s.desde;
  // Un cociente de potencias acaba desbordando: hasta ahí llega lo que se puede mirar.
  for (let x = s.numero(n); n <= s.desde + TOPE_CERCA && Number.isFinite(x); x = s.numero(++n)) if (Math.abs(x - l) >= justo) ultimo = n;
  return ultimo > s.desde + (n - s.desde) / 2 ? null : ultimo + 1;
}
export const progresion = (s: Sucesion): { readonly tipo: "aritmetica" | "geometrica"; readonly paso: Surdo } | null => {
  const f = s.forma;
  if (!f || f.length !== 1) return null;
  if (igualesS(f[0].r, UNIDAD)) return f[0].p.length === 2 ? { tipo: "aritmetica", paso: f[0].p[1] } : null;
  return f[0].p.length === 1 ? { tipo: "geometrica", paso: f[0].r } : null;
};
