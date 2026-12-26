// Varias escrituras de la misma expresión y una medida fija para elegir: letras y números, más lo que
// cuesta leer cada división, cada radical y cada función.

import { CERO, type Racional, UNO, cociente, esEntero, rac } from "../math/racional";
import { type E, UN, clave, conHijos, esNum, fun, igualE, inv, num, pot, prod, recorrer, sum } from "./arbol";
import { type Condicion, condicionesDe } from "./condicionesEscritas";
import { Cuerpo, DivisionPorCero, type Frac, type Hechos, NoReal, SIN_HECHOS } from "./cuerpo";
import { partes } from "./escribir";
import { type Factor, LimitePolinomios, type Poli, type Termino } from "./polinomios";

const esRaiz = (e: E): boolean => e.t === "pot" && e.e.t === "num" && !esEntero(e.e.v);
function llevaRaizNumerica(e: E): boolean {
  let si = false;
  recorrer(e, (x) => { if (x.t === "pot" && x.b.t === "num" && esRaiz(x)) si = true; });
  return si;
}
/** A igual número de piezas, gana la de cifras menores: `(8−3√21)/25` y no `(16−6√21)/50`. */
const cifras = (n: bigint): number => 1 + Math.floor(String(n < 0n ? -n : n).length / 4) + 0.01 * n.toString(2).length;

const INVERSAS = new Set(["asin", "acos", "atan", "acot", "asec", "acsc"]);
/** `sin(π/4)` tiene un valor, y se prefiere aunque ocupe más; `sin(π/7)` no lo tiene y se queda. */
const TRIGONOMETRICAS = new Set(["sin", "cos", "tan", "cot", "sec", "csc"]);
function esAnguloFijo(u: E): boolean {
  let pi = false, letras = false;
  recorrer(u, (x) => { if (x.t === "sim") { if (x.s === "pi") pi = true; else letras = true; } });
  return pi && !letras;
}
/** `√(12x³)` se puede sacar de la raíz, y eso cuenta. */
function saleDeLaRaiz(b: E, q: number): boolean {
  return (b.t === "prod" ? b.xs : [b]).some((x) => x.t === "pot" && x.e.t === "num" ? esEntero(x.e.v) && Number(x.e.v.n) >= q
    : x.t === "num" && [2, 3, 5, 7, 11, 13].some((p) => x.v.n !== 0n && x.v.n % BigInt(p) ** BigInt(q) === 0n));
}

export function costo(e: E): number {
  switch (e.t) {
    case "num": return cifras(e.v.n) + (e.v.d === 1n ? 0 : 1 + cifras(e.v.d));
    case "sim": return 1;
    // x(4x+9)−5 no gana a 4x²+9x−5: un paréntesis dentro de una suma pesa algo más.
    case "sum": return e.xs.reduce((s, x) => s + costo(x) + (x.t === "prod" && x.xs.some((y) => y.t === "sum") ? 0.5 : 0), e.xs.length - 1);
    // A igualdad se queda lo escrito: cos(−x) no debe empatar con cos x, ni ln(x⁴) ganar a 4·ln x.
    case "fun": return e.xs.reduce((s, x) => s + costo(x) + (x.t === "prod" && x.xs[0].t === "num" && x.xs[0].v.n < 0n ? 0.5 : 0) + (x.t === "fun" && INVERSAS.has(x.f) ? 3 : 0) + (e.f === "ln" && x.t === "pot" && x.e.t === "num" && esEntero(x.e.v) ? 0.5 : 0), INVERSAS.has(e.f) ? 7 : TRIGONOMETRICAS.has(e.f) && esAnguloFijo(e.xs[0]) ? 8 : 2);
    case "pot": {
      if (e.e.t === "num" && e.e.v.n < 0n) return costoFraccion(e);
      if (e.e.t === "num" && esEntero(e.e.v)) return costo(e.b) + 1 + (e.b.t === "sum" ? 1 : 0);
      if (e.e.t === "num") return costo(pot(e.b, num(e.e.v.n))) + 2 + (llevaRaizNumerica(e.b) || (e.b.t === "num" && !esEntero(e.b.v)) ? 3 : 0) + (saleDeLaRaiz(e.b, Number(e.e.v.d)) ? 3 : 0);
      return costo(e.b) + costo(e.e) + (e.b.t === "sum" ? 1 : 0);
    }
    default: return costoFraccion(e);
  }
}
function costoFraccion(e: E): number {
  const [n, d] = partes(e);
  // Un signo de más desempata: af/(a−f) antes que −af/(f−a).
  const negativo = (x: E): boolean => { const k = x.t === "prod" ? x.xs[0] : x; return k.t === "num" && k.v.n < 0n; }, signo = (negativo(n) ? 0.1 : 0) + (negativo(d) ? 0.2 : 0);
  // x(x−6)/2 antes que x(x/2−3).
  const quebrada = (x: E): boolean => !esNum(partes(x)[1], 1);
  // En −(x+1)/x² la barra ya agrupa la suma; con signos mezclados se lee mejor (8−3x)/x².
  const entera = esNum(d, 1), agrupa = (x: E): boolean => !entera && x.t === "prod" && x.xs.length === 2 && esNum(x.xs[0], -1) && x.xs[1].t === "sum" && !x.xs[1].xs.some(negativo);
  // Ni xx empata con x².
  const repetidos = (xs: readonly E[]): number => xs.filter((y, i) => y.t !== "num" && xs.some((z, j) => j < i && igualE(y, z))).length * 0.5;
  const lado = (x: E): number => x.t !== "prod" ? costo(x) : repetidos(x.xs) + x.xs.reduce((s, y) => s + (esNum(y, -1) ? 0 : costo(y) + (y.t !== "sum" || agrupa(x) ? 0 : y.xs.some(quebrada) ? 1.5 : 1)), 0);
  return signo + lado(n) + (entera ? 0 : lado(d) + 2 + (llevaRaizNumerica(d) ? 6 : 0));
}

/** Gana la de menor medida; a igualdad, la primera, que es la más parecida a lo escrito. */
export const masSencilla = (es: readonly E[]): E => es.reduce((a, b) => (costo(b) < costo(a) - 1e-9 ? b : a));

// ── Trigonometría ──
interface Angulo { readonly c: number; readonly s: number; readonly u: Frac; readonly h: boolean }
export function angulosDe(C: Cuerpo): Angulo[] {
  return C.nucleos.flatMap(({ origen: o }, c) => {
    if (o.tipo !== "cos" && o.tipo !== "cosh") return [];
    const s = C.nucleos.findIndex(({ origen: q }) => q.tipo === (o.tipo === "cos" ? "sin" : "sinh") && C.igual(q.angulo, o.angulo));
    return s < 0 ? [] : [{ c, s, u: o.angulo, h: o.tipo === "cosh" }];
  });
}
const exponentes = (t: Termino, cambios: Readonly<Record<number, number>>): number[] => t.e.map((x, i) => cambios[i] ?? x);

/** Los cosenos al cuadrado, como `1 − sin²`. */
function enSenos(C: Cuerpo, p: Poli): Poli {
  const { A } = C;
  for (const { c, s, h } of angulosDe(C)) {
    const dos = h ? A.suma(A.uno(), A.variable(s, 2)) : A.resta(A.uno(), A.variable(s, 2));
    let r: Poli = [];
    for (const t of p) r = A.suma(r, A.producto([{ e: exponentes(t, { [c]: t.e[c] % 2 }), c: t.c }], A.potencia(dos, Math.floor(t.e[c] / 2))));
    p = r;
  }
  return p;
}

/** Los productos de senos y cosenos, como suma de ángulos múltiples: `2 sin x cos x = sin 2x`. */
export function plegar(C: Cuerpo, p: Poli): E | null {
  const { A } = C, as = angulosDe(C).filter((a) => !a.h && (A.grado(p, a.c) > 0 || A.grado(p, a.s) > 0));
  if (!as.length || as.some((a) => A.grado(p, a.c) + A.grado(p, a.s) > 8)) return null;
  type Onda = { f: number[]; c: Poli; s: Poli };
  const mitad = rac(1n, 2n), junta = (os: Onda[]): Onda[] => {
    const m = new Map<string, Onda>();
    for (const { f, c, s } of os) {
      const gira = (f.find((k) => k) ?? 0) < 0, g = gira ? f.map((k) => -k || 0) : f, id = g.join(), v = m.get(id), seno = g.every((k) => !k) ? [] : gira ? A.escala(s, rac(-1n)) : s;
      m.set(id, { f: g, c: v ? A.suma(v.c, c) : c, s: v ? A.suma(v.s, seno) : seno });
    }
    return [...m.values()];
  };
  let todas: Onda[] = [];
  for (const t of p) {
    let os: Onda[] = [{ f: as.map(() => 0), c: [{ e: exponentes(t, Object.fromEntries(as.flatMap((a) => [[a.c, 0], [a.s, 0]]))), c: t.c }], s: [] }];
    as.forEach((a, j) => {
      const mueve = (f: number[], k: number): number[] => f.map((x, i) => (i === j ? x + k : x));
      for (let k = 0; k < t.e[a.c]; k++) os = junta(os.flatMap(({ f, c, s }) => [1, -1].map((d) => ({ f: mueve(f, d), c: A.escala(c, mitad), s: A.escala(s, mitad) }))));
      for (let k = 0; k < t.e[a.s]; k++) os = junta(os.flatMap(({ f, c, s }) => [1, -1].map((d) => ({ f: mueve(f, d), c: A.escala(s, rac(BigInt(-d), 2n)), s: A.escala(c, rac(BigInt(d), 2n)) }))));
    });
    todas = junta([...todas, ...os]);
  }
  const angulo = (f: number[]): E => C.arbol(f.map((k, j) => C.escala(as[j].u, rac(BigInt(k)))).reduce((a, b) => C.mas(a, b)));
  const altura = (f: number[]): number => Math.max(...f.map(Math.abs));
  const ts = todas.filter((o) => o.c.length || o.s.length).sort((a, b) => altura(b.f) - altura(a.f)).flatMap(({ f, c, s }) => {
    if (f.every((k) => !k)) return c.length ? [C.arbolPoli(C.reducir(c))] : [];
    const u = angulo(f);
    return [...(s.length ? [prod(C.arbolPoli(C.reducir(s)), fun("sin", u))] : []), ...(c.length ? [prod(C.arbolPoli(C.reducir(c)), fun("cos", u))] : [])];
  });
  return sum(...ts);
}

/** `s^a·c^b` con tangentes, secantes y sus recíprocas. */
function monomioTrig(u: E, a: number, b: number, h: boolean): E {
  const f = (n: string, k: number): E => (k ? pot(fun(h ? { sin: "sinh", cos: "cosh", tan: "tanh", cot: "coth", sec: "sech", csc: "csch" }[n]! : n, u), num(k)) : UN);
  if (a >= 0 && b >= 0) return prod(f("sin", a), f("cos", b));
  if (a <= 0 && b <= 0) return prod(f("csc", -a), f("sec", -b));
  if (a > 0) { const m = Math.min(a, -b); return prod(f("tan", m), f("sin", a - m), f("sec", -b - m)); }
  const m = Math.min(-a, b);
  return prod(f("cot", m), f("cos", b - m), f("csc", -a - m));
}

// ── Logaritmos ──
/** `k₁ln u + k₂ln v + resto`, junto: `ln(u^k₁·v^k₂) + resto`. */
export function juntarLogaritmos(C: Cuerpo, p: Poli): { coef: Racional; arg: E; resto: Poli }[] {
  if (!p.length) return [];
  const { A } = C, grupos: { t: Termino; arg: E }[] = [], resto: Termino[] = [];
  for (const t of p) {
    const logs = t.e.flatMap((k, i) => (k && C.nucleos[i].origen.tipo === "ln" ? [i] : []));
    if (logs.length === 1 && t.e.every((k, i) => (i === logs[0] ? k === 1 : k === 0))) grupos.push({ t, arg: (C.nucleos[logs[0]].origen as { arg: E }).arg });
    else resto.push(t);
  }
  if (!grupos.length) return [];
  const mcd = (a: bigint, b: bigint): bigint => (b ? mcd(b, a % b) : a < 0n ? -a : a);
  let g = 0n, d = 1n;
  for (const { t } of grupos) { d = (d * t.c.d) / mcd(d, t.c.d); }
  for (const { t } of grupos) g = mcd(g, (t.c.n * d) / t.c.d);
  if (grupos.every(({ t }) => t.c.n < 0n)) g = -g;
  const coef = rac(g, d), junto = (k: Racional): E => prod(...grupos.map(({ t, arg }) => pot(arg, num(cociente(t.c, k)))));
  const sale = [{ coef, arg: junto(coef), resto: A.normal(resto) }];
  if (grupos.every(({ t }) => esEntero(t.c))) sale.push({ coef: UNO, arg: junto(UNO), resto: sale[0].resto });
  return sale;
}
function conLogaritmos(C: Cuerpo, f: Frac, mejorar: (e: E) => E): E[] {
  const abajo = juntarLogaritmos(C, f.d).filter((x) => !x.resto.length && x.arg.t === "num"), sale: E[] = [], limpio = (e: E): E => mejorar(e);
  for (const a of juntarLogaritmos(C, f.n)) {
    const cola = (d: Poli): E => (a.resto.length ? C.arbol(C.frac(a.resto, d)) : num(0));
    sale.push(prod(num(a.coef), fun("ln", limpio(a.arg)), inv(C.arbolPoli(f.d))), sum(prod(num(a.coef), fun("ln", limpio(a.arg)), inv(C.arbolPoli(f.d))), cola(f.d)));
    if (a.resto.length) sale.shift();
    for (const b of abajo) sale.push(sum(prod(num(cociente(a.coef, b.coef)), fun("log", limpio(a.arg), b.arg)), cola(f.d)));
  }
  return sale;
}

// ── Candidatas ──
export function deFactores(C: Cuerpo, p: Poli): { c: Racional; fs: { p: Poli; k: number }[] } {
  const { contenido, factores } = C.A.factorizar(p);
  return { c: contenido, fs: factores.map(({ p: q, k }) => ({ p: q, k })) };
}
export const intentar = <T>(f: () => T): T | null => { try { return f(); } catch (x) { if (x instanceof LimitePolinomios || x instanceof NoReal || x instanceof DivisionPorCero) return null; throw x; } };

/** El orden en que se escriben: los más cortos delante, y con el signo menos primero. */
export function ordenar(ps: readonly Factor[]): Factor[] {
  const grado = (p: Poli): number => Math.max(...p.map((t) => t.e.reduce((s, x) => s + x, 0))), suelto = (p: Poli): Racional => p.find((t) => t.e.every((x) => !x))?.c ?? CERO;
  const valor = (r: Racional): number => Number(r.n) / Number(r.d);
  const compara = ({ p: a }: Factor, { p: b }: Factor): number => {
    if ((a.length === 1) !== (b.length === 1)) return a.length === 1 ? -1 : 1;
    const k = grado(a) - grado(b) || a.length - b.length || Math.abs(valor(suelto(a))) - Math.abs(valor(suelto(b)));
    if (k) return k;
    for (let i = a.length - 1; i >= 0; i--) { const d = valor(a[i].c) - valor(b[i].c); if (d) return d; }
    // Iguales en todo: por el orden de las letras, x antes que y.
    for (let i = 0; i < a[0].e.length; i++) { const d = (b[0].e[i] ?? 0) - (a[0].e[i] ?? 0); if (d) return d; }
    return 0;
  };
  return [...ps].sort(compara);
}

/** `ρ³` de un radical se escribe `⁴√8`, no `(⁴√2)³`. */
export const potenciaDe = (C: Cuerpo, p: Poli, k: number, escribe: (p: Poli) => E): E =>
  p.length === 1 && p[0].e.reduce((s, x) => s + x, 0) === 1 && p[0].c.n === 1n && p[0].c.d === 1n ? C.monomio(UNO, p[0].e.map((x) => x * k)) : pot(escribe(p), num(k));

const ESCRITOS = new WeakMap<Cuerpo, Map<string, E>>();
/** La escritura más corta de un polinomio de núcleos, sin tocar el otro lado de la fracción. */
function mejorPolinomio(C: Cuerpo, p: Poli): E {
  const escritos = ESCRITOS.get(C) ?? new Map<string, E>(), id = `${C.nucleos.length}:${p.map((t) => `${t.c.n}/${t.c.d}^${t.e.join()}`).join("+")}`;
  ESCRITOS.set(C, escritos);
  const e = escritos.get(id) ?? buscarPolinomio(C, p);
  escritos.set(id, e);
  return e;
}
function buscarPolinomio(C: Cuerpo, p: Poli): E {
  const es = [C.arbolPoli(p)], con = (f: () => E | null): void => { const e = intentar(f); if (e) es.push(e); };
  con(() => plegar(C, p));
  con(() => C.arbolPoli(enSenos(C, p)));
  return masSencilla(es);
}
export function fraccion(C: Cuerpo, f: Frac): E[] {
  const { A } = C, sale: E[] = [];
  if (!f.n.length) return [num(0)];
  const une = (c: Racional, a: E[], b: E[]): E => prod(num(c), ...a, ...b.map(inv));
  sale.push(une(UNO, [mejorPolinomio(C, f.n)], [mejorPolinomio(C, f.d)]));
  if (f.d[0].c.n < 0n || f.n[0].c.n < 0n) sale.push(une(UNO, [mejorPolinomio(C, A.escala(f.n, rac(-1n)))], [mejorPolinomio(C, A.escala(f.d, rac(-1n)))]));
  C.nucleos.forEach(({ q, valor, origen }, i) => {
    // ρ/ρ² = 1/ρ: el radical de arriba divide a su propio radicando.
    const k = origen.tipo === "radical" && q && valor ? A.divide(f.n, A.variable(i)) : null, d = k && A.divide(f.d, valor!);
    if (k && d) sale.push(...fraccion(C, { n: k, d: A.producto(d, A.variable(i, q! - 1)) }));
  });
  for (const [i, giro] of [(p: Poli): Poli => p, (p: Poli): Poli => enSenos(C, p)].entries()) intentar(() => {
    if (i && A.igual(giro(f.n), f.n) && A.igual(giro(f.d), f.d)) return;
    const n = deFactores(C, giro(f.n)), d = deFactores(C, giro(f.d)), c = cociente(n.c, d.c), as = angulosDe(C);
    const lado = (x: typeof n): E[] => x.fs.map(({ p, k }) => potenciaDe(C, p, k, (q) => mejorPolinomio(C, q)));
    const nE = lado(n), dE = lado(d);
    const nJ = mejorPolinomio(C, A.escala(giro(f.n), cociente(UNO, n.c))), dJ = mejorPolinomio(C, A.escala(giro(f.d), cociente(UNO, d.c)));
    for (const a of [nE, [nJ]]) for (const b of [dE, [dJ]]) {
      sale.push(une(c, a, b));
      if (c.n < 0n) {
        sale.push(une(rac(-c.n, c.d), [mejorPolinomio(C, A.escala(giro(f.n), cociente(rac(-1n), n.c)))], b));
        if (!A.esConstante(f.d)) sale.push(une(rac(-c.n, c.d), a, [mejorPolinomio(C, A.escala(giro(f.d), cociente(rac(-1n), d.c)))]));
      }
    }
    if (as.length) {
      const quita = new Set<Poli>(), piezas: E[] = [];
      for (const ang of as) {
        const de = (x: typeof n, i: number): number => x.fs.reduce((s, y) => { if (!A.igual(y.p, A.variable(i))) return s; quita.add(y.p); return s + y.k; }, 0);
        const a = de(n, ang.s) - de(d, ang.s), b = de(n, ang.c) - de(d, ang.c);
        if (a || b) piezas.push(monomioTrig(C.arbol(ang.u), a, b, ang.h));
      }
      const resto = (x: typeof n): E[] => lado({ c: x.c, fs: x.fs.filter((y) => !quita.has(y.p)) });
      if (piezas.length) sale.push(prod(num(c), ...resto(n), ...piezas, ...resto(d).map(inv)));
    }
  });
  return sale;
}

/** `√((1−x)(1+x))` como `√(1−x²)`. */
function bajoLaRaiz(e: E): E {
  const x = conHijos(e, bajoLaRaiz);
  if (!esRaiz(x) || x.t !== "pot" || x.b.t !== "prod" || !x.b.xs.some((y) => y.t === "sum")) return x;
  return intentar(() => { const { C, fs: [f] } = Cuerpo.de([x.b], SIN_HECHOS, { abrir: false }); return pot(C.arbol(f), x.e); }) ?? x;
}

const PARES = 6;
export interface Contexto { readonly hechos: Hechos; readonly memo: Map<string, E>; gasto: number }
export const contexto = (hechos: Hechos = SIN_HECHOS): Contexto => ({ hechos, memo: new Map(), gasto: 0 });
const TOPE_FORMAS = 160;

function cumple(C: Cuerpo, c: Condicion): boolean {
  return intentar(() => {
    const f = C.leer(c.e);
    return c.tipo === "noNulo" ? C.nuncaNulo(f.n) : c.tipo === "entero" ? C.esEnteroSeguro(f) : C.garantiza(f, c.tipo === "positivo");
  }) ?? false;
}
/** `b` vale lo mismo que `a` y existe en todos los puntos donde existe la expresión de partida. */
export function vale(a: E, b: E, hechos: Hechos): boolean {
  const cs = condicionesDe(b);
  return [false, true].some((abrir) => intentar(() => {
    const { C, fs } = Cuerpo.de([a, b], hechos, { abrir });
    return C.igual(fs[0], fs[1]) && cs.every((c) => cumple(C, c));
  }));
}

export function mejorForma(e: E, x: Contexto): E {
  const id = clave(e), ya = x.memo.get(id);
  if (ya) return ya;
  if (e.t === "num" || e.t === "sim" || ++x.gasto > TOPE_FORMAS) return e;
  x.memo.set(id, e);
  const hijos = conHijos(e, (h) => mejorForma(h, x)), es: E[] = [];
  let conAngulos = false;
  for (const estilo of [{ abrir: false }, { abrir: true }, { abrir: false, mitad: true }]) if (!("mitad" in estilo) || conAngulos) intentar(() => {
    const { C, fs: [f] } = Cuerpo.de([hijos], x.hechos, estilo);
    conAngulos ||= angulosDe(C).length > 0;
    const fs = [f, intentar(() => C.racionalizar(f, false)), intentar(() => C.racionalizar(f, true))].filter((y, i, ys): y is Frac => y !== null && !ys.slice(0, i).some((z) => z && C.A.igual(z.n, y.n) && C.A.igual(z.d, y.d)));
    for (const g of fs) es.push(...fraccion(C, g), ...conLogaritmos(C, g, (a) => mejorForma(a, x)));
  });
  if (hijos.t === "sum" || hijos.t === "prod") es.push(porPares(hijos, x));
  es.push(...es.map(bajoLaRaiz));
  let mejor = costo(hijos) <= costo(e) && vale(e, hijos, x.hechos) ? hijos : e;
  for (const c of [...new Map(es.map((c) => [clave(c), c])).values()].sort((a, b) => costo(a) - costo(b))) {
    if (costo(c) >= costo(mejor) - 1e-9) break;
    if (vale(e, c, x.hechos)) { mejor = c; break; }
  }
  x.memo.set(id, mejor); x.memo.set(clave(mejor), mejor);
  return mejor;
}
/** `sin²x + cos²x + (x+1)¹⁰`: junta solo los términos que se simplifican entre sí. */
function porPares(e: E & { t: "sum" | "prod" }, x: Contexto): E {
  const junta = e.t === "sum" ? sum : prod;
  let ts = [...e.xs];
  if (ts.length < 3 || ts.length > PARES) return e;
  busca: for (;;) {
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
      const par = junta(ts[i], ts[j]), m = mejorForma(par, x);
      if (costo(m) < costo(par) - 1e-9) { ts = [...ts.slice(0, i), m, ...ts.slice(i + 1, j), ...ts.slice(j + 1)]; if (ts.length < 2) break busca; continue busca; }
    }
    break;
  }
  return junta(...ts);
}
