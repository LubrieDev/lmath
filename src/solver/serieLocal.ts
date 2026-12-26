import { parse, type MathNode, type OperatorNode, type FunctionNode, type SymbolNode, type ConstantNode, type ParenthesisNode } from "mathjs";

/**
 * Desarrollo de una expresión cuando t → 0⁺, con coeficientes en coma flotante. Cubre polos,
 * exponentes fraccionarios, `ln t` y las exponenciales que crecen o decaen más que cualquier
 * potencia, que son los casos que las series racionales del CAS dejan fuera.
 */

const TERMINOS = 26;
const CERO_RELATIVO = 1e-12;

/** Σ c[k]·t^(v+k) + O(t^fin). Sin coeficientes es cero hasta `fin`; `v = −∞` es una exponencial. */
interface Laurent { readonly v: number; readonly c: readonly number[]; readonly fin: number }

/** Potencia de `ln t` → su coeficiente. */
type ConLogaritmos = ReadonlyMap<number, Laurent>;

/** `amplitud` es la envolvente de una parte que oscila sin límite, como `cos(1/t)`. */
export interface Desarrollo { readonly base: ConLogaritmos; readonly amplitud: ConLogaritmos | null }

export class SinDesarrollo extends Error {}
/** La expresión no toma valores reales a este lado del punto. */
export class FueraDeDominio extends Error {}

const sinDesarrollo = (): never => { throw new SinDesarrollo(); };

const NULO: Laurent = { v: 0, c: [], fin: Infinity };
const esExponencial = (a: Laurent): boolean => a.v === -Infinity;

function laurent(v: number, c: readonly number[], fin: number): Laurent {
  let i = 0, largo = c.length;
  while (i < largo && c[i] === 0) i++;
  while (largo > i && c[largo - 1] === 0) largo--;
  if (i === largo) return { v: 0, c: [], fin };
  const tope = Math.min(largo, i + TERMINOS, Math.max(0, Math.ceil(fin - v)));
  if (tope <= i) return { v: 0, c: [], fin };
  return { v: v + i, c: c.slice(i, tope), fin: tope < largo ? Math.min(fin, v + tope) : fin };
}

function sumarLaurent(a: Laurent, b: Laurent): Laurent {
  if (esExponencial(a) || esExponencial(b)) {
    if (esExponencial(a) && esExponencial(b) && a.c[0] !== b.c[0]) return sinDesarrollo();
    return esExponencial(a) ? a : b;
  }
  const fin = Math.min(a.fin, b.fin);
  if (a.c.length === 0) return laurent(b.v, b.c, fin);
  if (b.c.length === 0) return laurent(a.v, a.c, fin);
  const salto = b.v - a.v;
  if (Math.abs(salto - Math.round(salto)) > 1e-9) return sinDesarrollo();
  if (salto < 0) return sumarLaurent(b, a);
  const d = Math.round(salto);
  const c: number[] = [];
  for (let k = 0; k < Math.max(a.c.length, d + b.c.length); k++) {
    const x = a.c[k] ?? 0, y = b.c[k - d] ?? 0, s = x + y;
    c.push(Math.abs(s) <= CERO_RELATIVO * Math.max(Math.abs(x), Math.abs(y)) ? 0 : s);
  }
  return laurent(a.v, c, fin);
}

function multiplicarLaurent(a: Laurent, b: Laurent): Laurent {
  if (esExponencial(a) || esExponencial(b)) {
    if (a.c.length === 0 || b.c.length === 0) return sinDesarrollo();
    return { v: -Infinity, c: [Math.sign(a.c[0]) * Math.sign(b.c[0])], fin: Infinity };
  }
  if (a.c.length === 0 || b.c.length === 0) {
    const orden = (x: Laurent): number => (x.c.length === 0 ? x.fin : x.v);
    return { v: 0, c: [], fin: orden(a) + orden(b) };
  }
  const c: number[] = [];
  const n = Math.min(TERMINOS, a.c.length + b.c.length - 1);
  for (let k = 0; k < n; k++) {
    let s = 0, escala = 0;
    for (let i = Math.max(0, k - b.c.length + 1); i <= Math.min(k, a.c.length - 1); i++) {
      const p = a.c[i] * b.c[k - i];
      s += p; escala = Math.max(escala, Math.abs(p));
    }
    c.push(Math.abs(s) <= CERO_RELATIVO * escala ? 0 : s);
  }
  const fin = Math.min(a.v + b.fin, b.v + a.fin,
    a.c.length + b.c.length - 1 > n ? a.v + b.v + n : Infinity);
  return laurent(a.v + b.v, c, fin);
}

function invertirLaurent(a: Laurent): Laurent {
  if (esExponencial(a)) return NULO;
  if (a.c.length === 0) return sinDesarrollo();
  const n = Math.min(TERMINOS, Number.isFinite(a.fin) ? Math.ceil(a.fin - a.v) : TERMINOS);
  const c = [1 / a.c[0]];
  for (let k = 1; k < n; k++) {
    let s = 0;
    for (let i = 1; i <= Math.min(k, a.c.length - 1); i++) s += a.c[i] * c[k - i];
    c.push(-s / a.c[0]);
  }
  return laurent(-a.v, c, a.c.length === 1 && a.fin === Infinity ? Infinity : -a.v + n);
}

const soloLaurent = (l: Laurent): ConLogaritmos => new Map([[0, l]]);
const deLaurent = (l: Laurent): Desarrollo => ({ base: soloLaurent(l), amplitud: null });
const constante = (x: number): Desarrollo =>
  deLaurent(x === 0 ? NULO : { v: 0, c: [x], fin: Infinity });

function sumarLog(a: ConLogaritmos, b: ConLogaritmos): ConLogaritmos {
  const r = new Map(a);
  for (const [k, l] of b) r.set(k, r.has(k) ? sumarLaurent(r.get(k)!, l) : l);
  return r;
}

function multiplicarLog(a: ConLogaritmos, b: ConLogaritmos): ConLogaritmos {
  const r = new Map<number, Laurent>();
  for (const [i, x] of a) for (const [j, y] of b) {
    const p = multiplicarLaurent(x, y);
    r.set(i + j, r.has(i + j) ? sumarLaurent(r.get(i + j)!, p) : p);
  }
  return r;
}

function sumar(a: Desarrollo, b: Desarrollo): Desarrollo {
  if (a.amplitud && b.amplitud) return sinDesarrollo();
  return { base: sumarLog(a.base, b.base), amplitud: a.amplitud ?? b.amplitud };
}

function multiplicar(a: Desarrollo, b: Desarrollo): Desarrollo {
  if (a.amplitud && b.amplitud) return sinDesarrollo();
  const base = multiplicarLog(a.base, b.base);
  if (a.amplitud) return { base, amplitud: multiplicarLog(a.amplitud, b.base) };
  if (b.amplitud) return { base, amplitud: multiplicarLog(b.amplitud, a.base) };
  return { base, amplitud: null };
}

const escalar = (a: Desarrollo, x: number): Desarrollo => multiplicar(a, constante(x));
const restar = (a: Desarrollo, b: Desarrollo): Desarrollo => sumar(a, escalar(b, -1));

/** El término que manda cuando t → 0⁺: menor potencia de t y, a igualdad, mayor potencia de |ln t|. */
interface Dominante { readonly v: number; readonly log: number; readonly coef: number }

function dominanteDe(s: ConLogaritmos): { termino: Dominante | null; fin: number } {
  let termino: Dominante | null = null, fin = Infinity;
  for (const [log, l] of s) {
    fin = Math.min(fin, l.fin);
    if (l.c.length === 0) continue;
    if (!termino || l.v < termino.v || (l.v === termino.v && log > termino.log)) termino = { v: l.v, log, coef: l.c[0] };
  }
  if (termino && termino.v >= fin) return { termino: null, fin };
  return { termino, fin };
}

const signoDe = (d: Dominante): 1 | -1 => (Math.sign(d.coef) * (d.log % 2 === 0 ? 1 : -1)) as 1 | -1;

function unico(s: Desarrollo): { log: number; l: Laurent } {
  if (s.amplitud) return sinDesarrollo();
  const vivos = [...s.base].filter(([, l]) => l.c.length > 0);
  if (vivos.length !== 1) return sinDesarrollo();
  return { log: vivos[0][0], l: vivos[0][1] };
}

function invertir(s: Desarrollo): Desarrollo {
  const { log, l } = unico(s);
  return { base: new Map([[-log, invertirLaurent(l)]]), amplitud: null };
}

/** Parte `s = c0 + w` con w → 0; lanza si `s` no tiende a un número. */
function separarConstante(s: Desarrollo): { c0: number; w: Desarrollo } {
  if (s.amplitud) return sinDesarrollo();
  const { termino, fin } = dominanteDe(s.base);
  if (!termino) return fin > 0 ? { c0: 0, w: s } : sinDesarrollo();
  if (termino.v > 0) return { c0: 0, w: s };
  if (termino.v < 0 || termino.log !== 0) return sinDesarrollo();
  const l = s.base.get(0)!;
  const resto = new Map(s.base).set(0, laurent(l.v + 1, l.c.slice(1), l.fin));
  if (dominanteDe(resto).termino?.v === 0) return sinDesarrollo();
  return { c0: l.c[0], w: { base: resto, amplitud: null } };
}

/** Σ coef[k]·wᵏ, con w → 0. */
function componer(coef: readonly number[], w: Desarrollo): Desarrollo {
  let r = constante(coef[coef.length - 1]);
  for (let k = coef.length - 2; k >= 0; k--) r = sumar(multiplicar(r, w), constante(coef[k]));
  const { termino, fin } = dominanteDe(w.base);
  const orden = (termino ? termino.v : fin) * coef.length;
  if (orden === Infinity) return r;
  return sumar(r, deLaurent({ v: 0, c: [], fin: orden }));
}

const indices = (n = TERMINOS): number[] => Array.from({ length: n }, (_, k) => k);

function coeficientesPotencia(p: number, c0: number): number[] {
  const r = [Math.pow(c0, p)];
  for (let k = 1; k < TERMINOS; k++) r.push(r[k - 1] * (p - k + 1) / k / c0);
  return r;
}

function exponencial(s: Desarrollo): Desarrollo {
  if (s.amplitud) return sinDesarrollo();
  const { termino } = dominanteDe(s.base);
  if (termino && termino.v < 0)
    return signoDe(termino) > 0 ? deLaurent({ v: -Infinity, c: [1], fin: Infinity }) : constante(0);
  const log = s.base.get(1);
  let potencia = 0, resto = s;
  if (log && log.c.length > 0 && log.v === 0) {
    potencia = log.c[0];
    resto = { base: new Map(s.base).set(1, laurent(1, log.c.slice(1), log.fin)), amplitud: null };
  }
  const { c0, w } = separarConstante(resto);
  let f = Math.exp(c0);
  const r = componer(indices().map((k) => (k === 0 ? f : (f /= k))), w);
  return potencia === 0 ? r : multiplicar(r, deLaurent({ v: potencia, c: [1], fin: Infinity }));
}

function logaritmo(s: Desarrollo): Desarrollo {
  const { log, l } = unico(s);
  if (log !== 0 || esExponencial(l)) return sinDesarrollo();
  if (l.c[0] < 0) throw new FueraDeDominio();
  const { c0, w } = separarConstante(deLaurent({ v: 0, c: l.c, fin: l.fin - l.v }));
  const r = componer(indices().map((k) => (k === 0 ? Math.log(c0) : -Math.pow(-1 / c0, k) / k)), w);
  return l.v === 0 ? r : sumar(r, { base: new Map([[1, { v: 0, c: [l.v], fin: Infinity }]]), amplitud: null });
}

function potenciaReal(s: Desarrollo, p: number, negativa: BaseNegativa): Desarrollo {
  if (p === 0) return constante(1);
  if (Number.isInteger(p) && Math.abs(p) <= 64) {
    let r = constante(1);
    for (let k = 0; k < Math.abs(p); k++) r = multiplicar(r, s);
    return p > 0 ? r : invertir(r);
  }
  const vivos = [...s.base].filter(([, l]) => l.c.length > 0);
  if (vivos.length === 0 && !s.amplitud && p > 0) {
    const fin = dominanteDe(s.base).fin;
    return deLaurent({ v: 0, c: [], fin: fin * p });
  }
  const { log, l } = unico(s);
  if (log !== 0 || esExponencial(l)) return sinDesarrollo();
  if (l.c[0] < 0) {
    if (negativa === "fuera") throw new FueraDeDominio();
    return escalar(potenciaReal(escalar(s, -1), p, "fuera"), negativa === "par" ? 1 : -1);
  }
  const { c0, w } = separarConstante(deLaurent({ v: 0, c: l.c, fin: l.fin - l.v }));
  const r = componer(coeficientesPotencia(p, c0), w);
  return l.v === 0 ? r : multiplicar(r, deLaurent({ v: l.v * p, c: [1], fin: Infinity }));
}

function circular(s: Desarrollo, seno: boolean): Desarrollo {
  if (!s.amplitud) {
    const { termino } = dominanteDe(s.base);
    if (termino && (termino.v < 0 || (termino.v === 0 && termino.log > 0)))
      return { base: soloLaurent(NULO), amplitud: soloLaurent({ v: 0, c: [1], fin: Infinity }) };
  }
  const { c0, w } = separarConstante(s);
  let factorial = 1;
  return componer(indices().map((k) => {
    if (k > 0) factorial *= k;
    return valorCircular(c0, (seno ? 0 : 1) + k) / factorial;
  }), w);
}

/** Derivada `orden`-ésima del seno en x, sin el residuo de coma flotante de `sin(π)`. */
function valorCircular(x: number, orden: number): number {
  const v = [Math.sin(x), Math.cos(x), -Math.sin(x), -Math.cos(x)][orden % 4];
  return Math.abs(v) < 4 * Number.EPSILON * Math.max(1, Math.abs(x)) ? 0 : v;
}

/** Coeficientes de ∫(1 ± u²)^p du alrededor de c0: arcotangente (p = −1) y arcoseno (p = −½). */
function coeficientesInversa(c0: number, valor: number, signo: 1 | -1, p: number): number[] {
  const u: Laurent = laurent(0, [c0, 1], Infinity);
  const radicando = sumarLaurent({ v: 0, c: [1], fin: Infinity }, multiplicarLaurent({ v: 0, c: [signo], fin: Infinity }, multiplicarLaurent(u, u)));
  if (radicando.v !== 0) return sinDesarrollo();
  const d = potenciaReal(deLaurent(radicando), p, "fuera").base.get(0)!;
  return indices().map((k) => (k === 0 ? valor : (d.c[k - 1 - d.v] ?? 0) / k));
}

function arcotangente(s: Desarrollo): Desarrollo {
  if (!s.amplitud) {
    const { termino } = dominanteDe(s.base);
    if (termino && termino.v < 0)
      return restar(constante(signoDe(termino) * Math.PI / 2),
        [...s.base.values()].some(esExponencial) ? constante(0) : arcotangente(invertir(s)));
  }
  const { c0, w } = separarConstante(s);
  return componer(coeficientesInversa(c0, Math.atan(c0), 1, -1), w);
}

function arcoseno(s: Desarrollo): Desarrollo {
  const { c0, w } = separarConstante(s);
  if (Math.abs(c0) > 1) throw new FueraDeDominio();
  return componer(coeficientesInversa(c0, Math.asin(c0), -1, -0.5), w);
}

function absoluto(s: Desarrollo): Desarrollo {
  if (s.amplitud) return sinDesarrollo();
  const { termino, fin } = dominanteDe(s.base);
  if (!termino) return fin > 0 ? s : sinDesarrollo();
  return signoDe(termino) > 0 ? s : escalar(s, -1);
}

const hiperbolica = (s: Desarrollo, signo: 1 | -1): Desarrollo =>
  escalar(sumar(exponencial(s), escalar(exponencial(escalar(s, -1)), signo)), 0.5);

function tangenteHiperbolica(s: Desarrollo): Desarrollo {
  const { termino } = dominanteDe(s.base);
  if (termino && termino.v < 0) return constante(signoDe(termino));
  return multiplicar(hiperbolica(s, -1), invertir(hiperbolica(s, 1)));
}

const cocienteDe = (a: Desarrollo, b: Desarrollo): Desarrollo => multiplicar(a, invertir(b));
const RECIPROCAS: Readonly<Record<string, string>> = {
  sec: "cos", csc: "sin", cot: "tan", sech: "cosh", csch: "sinh", coth: "tanh",
};

function funcion(nombre: string, args: readonly Desarrollo[]): Desarrollo {
  const [u] = args;
  if (nombre in RECIPROCAS) return invertir(funcion(RECIPROCAS[nombre], args));
  switch (nombre) {
    case "sin": return circular(u, true);
    case "cos": return circular(u, false);
    case "tan": return cocienteDe(circular(u, true), circular(u, false));
    case "exp": return exponencial(u);
    case "log": case "ln":
      return args.length > 1 ? cocienteDe(logaritmo(u), logaritmo(args[1])) : logaritmo(u);
    case "log10": return escalar(logaritmo(u), 1 / Math.LN10);
    case "log2": return escalar(logaritmo(u), 1 / Math.LN2);
    case "sqrt": return potenciaReal(u, 0.5, "fuera");
    case "cbrt": return potenciaReal(u, 1 / 3, "impar");
    case "nthRoot": {
      const n = args[1] ? valorConstante(args[1]) : 2;
      return potenciaReal(u, 1 / n, Number.isInteger(n) ? baseNegativa(1, n) : "fuera");
    }
    case "abs": return absoluto(u);
    case "atan": return arcotangente(u);
    case "acot": return restar(constante(Math.PI / 2), arcotangente(u));
    case "asin": return arcoseno(u);
    case "acos": return restar(constante(Math.PI / 2), arcoseno(u));
    case "sinh": return hiperbolica(u, -1);
    case "cosh": return hiperbolica(u, 1);
    case "tanh": return tangenteHiperbolica(u);
    default: return sinDesarrollo();
  }
}

function valorConstante(s: Desarrollo): number {
  if (s.amplitud || s.base.size !== 1) return sinDesarrollo();
  const l = s.base.get(0);
  if (!l || l.fin !== Infinity || l.c.length > 1 || (l.c.length === 1 && l.v !== 0)) return sinDesarrollo();
  return l.c[0] ?? 0;
}

function constanteONulo(s: Desarrollo): number | null {
  try { return valorConstante(s); } catch { return null; }
}

const esE = (n: MathNode): boolean => n.type === "SymbolNode" && (n as SymbolNode).name === "e";

/** El exponente si está escrito como fracción de enteros: decide qué pasa con una base negativa. */
function fraccionEscrita(n: MathNode): { num: number; den: number } | null {
  if (n.type === "ParenthesisNode") return fraccionEscrita((n as ParenthesisNode).content);
  if (n.type === "ConstantNode") {
    const num = Number((n as ConstantNode).value);
    return Number.isInteger(num) ? { num, den: 1 } : null;
  }
  if (n.type !== "OperatorNode") return null;
  const { op, args } = n as OperatorNode;
  const a = fraccionEscrita(args[0]);
  if (args.length === 1) return a && op === "-" ? { num: -a.num, den: a.den } : null;
  const b = op === "/" ? fraccionEscrita(args[1]) : null;
  return a && b && b.num !== 0 ? { num: a.num * b.den, den: a.den * b.num } : null;
}

type BaseNegativa = "fuera" | "impar" | "par";

function baseNegativa(num: number, den: number): BaseNegativa {
  let a = Math.abs(num), b = Math.abs(den);
  while (b) [a, b] = [b, a % b];
  if ((den / a) % 2 === 0) return "fuera";
  return (num / a) % 2 === 0 ? "par" : "impar";
}

function desarrollarNodo(n: MathNode, variable: string, x: Desarrollo): Desarrollo {
  const rec = (m: MathNode): Desarrollo => desarrollarNodo(m, variable, x);
  if (n.type === "ParenthesisNode") return rec((n as ParenthesisNode).content);
  if (n.type === "ConstantNode") return constante(Number((n as ConstantNode).value));
  if (n.type === "SymbolNode") {
    const { name } = n as SymbolNode;
    if (name === variable) return x;
    if (name === "e") return constante(Math.E);
    if (name === "pi") return constante(Math.PI);
    if (name === "tau") return constante(2 * Math.PI);
    if (name === "phi") return constante((1 + Math.sqrt(5)) / 2);
    return sinDesarrollo();
  }
  if (n.type === "FunctionNode") {
    const f = n as FunctionNode;
    return funcion(f.fn.name, f.args.map(rec));
  }
  if (n.type !== "OperatorNode") return sinDesarrollo();
  const { op, args } = n as OperatorNode;
  if (args.length === 1) return op === "-" ? escalar(rec(args[0]), -1) : op === "+" ? rec(args[0]) : sinDesarrollo();
  if (op === "^") {
    const e = rec(args[1]);
    if (esE(args[0])) return exponencial(e);
    const p = constanteONulo(e), b = rec(args[0]);
    if (p !== null) {
      const f = fraccionEscrita(args[1]);
      return potenciaReal(b, p, f ? baseNegativa(f.num, f.den) : "fuera");
    }
    return exponencial(multiplicar(e, logaritmo(b)));
  }
  const partes = args.map(rec);
  if (op === "+") return partes.reduce(sumar);
  if (op === "-") return partes.reduce(restar);
  if (op === "*") return partes.reduce(multiplicar);
  if (op === "/") return partes.reduce(cocienteDe);
  return sinDesarrollo();
}

/** Hacia dónde se acerca la variable: `x = a ± t`, o `x = ±1/t` si `a` es infinito. */
export interface Acercamiento { readonly a: number; readonly lado: 1 | -1 }

/** Lanza `SinDesarrollo` si la expresión se sale de lo que sabe desarrollar. */
export function desarrollar(expr: string, variable: string, { a, lado }: Acercamiento): Desarrollo {
  const x: Laurent = Number.isFinite(a)
    ? laurent(0, [a, lado], Infinity)
    : { v: -1, c: [Math.sign(a)], fin: Infinity };
  return desarrollarNodo(parse(expr), variable, deLaurent(x));
}

export type LimiteDesarrollo =
  | { readonly tipo: "finito"; readonly valor: number }
  | { readonly tipo: "infinito"; readonly signo: 1 | -1 }
  | { readonly tipo: "oscila" };

function limiteDeBase(s: ConLogaritmos): Exclude<LimiteDesarrollo, { tipo: "oscila" }> {
  const { termino, fin } = dominanteDe(s);
  if (!termino) return fin > 0 ? { tipo: "finito", valor: 0 } : sinDesarrollo();
  if (termino.v > 0 || (termino.v === 0 && termino.log < 0)) return { tipo: "finito", valor: 0 };
  if (termino.v === 0 && termino.log === 0) return { tipo: "finito", valor: termino.coef };
  return { tipo: "infinito", signo: signoDe(termino) };
}

export function limiteDe(s: Desarrollo): LimiteDesarrollo {
  if (!s.amplitud) return limiteDeBase(s.base);
  const envolvente = limiteDeBase(s.amplitud);
  if (envolvente.tipo === "finito" && envolvente.valor === 0) return limiteDeBase(s.base);
  const a = dominanteDe(s.amplitud).termino!, b = dominanteDe(s.base).termino;
  if (b && (b.v < a.v || (b.v === a.v && b.log > a.log))) return limiteDeBase(s.base);
  return { tipo: "oscila" };
}

/** Los coeficientes 0…grado de una serie de potencias, o `null` si hay polo, raíz o logaritmo. */
export function coeficientesTaylor(s: Desarrollo, grado: number): number[] | null {
  if (s.amplitud) return null;
  for (const [log, l] of s.base) if (log !== 0 && l.c.length > 0) return null;
  const l = s.base.get(0) ?? NULO;
  if (l.fin <= grado || l.v < 0 || !Number.isInteger(l.v)) return null;
  return indices(grado + 1).map((k) => l.c[k - l.v] ?? 0);
}

/**
 * Cómo decae `expr` cuando la variable crece: `c·x^(−p)·(ln x)^log`, o más deprisa que cualquier
 * potencia (`exponencial`). `null` si crece así de rápido, oscila o no se sabe desarrollar.
 */
export type Decaimiento =
  | { readonly tipo: "potencia"; readonly p: number; readonly log: number; readonly signo: 1 | -1; readonly sinLogaritmos: boolean }
  | { readonly tipo: "exponencial" };

export function decaimiento(expr: string, variable: string): Decaimiento | null {
  try {
    const s = desarrollar(expr, variable, { a: Infinity, lado: 1 });
    if (s.amplitud) return null;
    const { termino, fin } = dominanteDe(s.base);
    if (!termino) return fin === Infinity ? { tipo: "exponencial" } : null;
    if (termino.v === -Infinity) return null;
    return {
      tipo: "potencia", p: termino.v, log: termino.log, signo: Math.sign(termino.coef) as 1 | -1,
      sinLogaritmos: [...s.base].every(([k, l]) => k === 0 || l.c.length === 0),
    };
  } catch { return null; }
}
