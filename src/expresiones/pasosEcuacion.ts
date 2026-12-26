// Los renglones que llevan de una ecuación a sus soluciones, con las operaciones que haría un libro.
// Se escriben aparte de `ceros`: quien decide las soluciones es él, y cada renglón se contrasta con ellas.

import { type E, NUM_E, PI, clave, contiene, div, esNum, fun, hijos, inv, letrasDe, menos, neg, num, pot, prod, raiz, sum, sim } from "./arbol";
import { simple } from "./ceros";
import { letraEntera } from "./condiciones";
import { condicionesDe, hechosDe } from "./condicionesEscritas";
import { Cuerpo } from "./cuerpo";
import { latex } from "./escribir";
import { evaluar } from "./evaluar";
import { contexto, deFactores, intentar, juntarLogaritmos, mejorForma, ordenar, potenciaDe } from "./formas";
import type { ReglaAlgebra } from "./pasos";

export const REGLAS_ECUACION = [
  "pasarSumando", "pasarFactor", "invertir", "elevarPotencia", "raizAmbosLados", "tomarLogaritmos", "aplicarExponencial", "funcionInversa",
  "aislarRadical", "quitarDenominadores", "pasarTodo", "productoNulo", "dividirCoseno", "descartar",
] as const;
export type ReglaEcuacion = typeof REGLAS_ECUACION[number] | ReglaAlgebra;
export interface Igualdad { readonly a: E; readonly b: E }
export interface PasoEcuacion {
  readonly regla: ReglaEcuacion;
  /** Alternativas: basta con que se cumpla una. */
  readonly ecs: readonly Igualdad[];
  /** Un renglón auxiliar, como la fórmula con los números puestos. */
  readonly tex?: string;
}
type Avance = PasoEcuacion | null;

export const igualdadLatex = ({ a, b }: Igualdad): string => `${latex(a)}=${latex(b)}`;
export const pasoLatex = (p: PasoEcuacion): string => p.tex ?? p.ecs.map(igualdadLatex).join("\\;\\lor\\;");

const TOPE = 14, RAMAS = 6;
const corta = (e: E): E => mejorForma(e, contexto(hechosDe(condicionesDe(e))));
const paso = (regla: ReglaEcuacion, ...ecs: Igualdad[]): PasoEcuacion => ({ regla, ecs });
const esCero = (e: E): boolean => esNum(e, 0);

function avanza({ a, b }: Igualdad, x: string, k: string): Avance {
  const enA = contiene(a, x), enB = contiene(b, x);
  if (!enA && !enB) return null;
  if (!enA) return avanza({ a: b, b: a }, x, k);
  if (a.t === "sim" && !enB) return null;
  const [ca, cb] = [a, b].map((l) => (conDenominador(l, x) ? corta(l) : l));
  if ([[a, ca], [b, cb]].some(([l, c]) => l !== c && !conDenominador(c, x))) return paso("cancelar", { a: conDenominador(ca, x) ? a : ca, b: conDenominador(cb, x) ? b : cb });
  return (enB ? null : deshace(a, b, x, k)) ?? reune(a, b, x, k);
}

const conDenominador = (e: E, x: string): boolean => (e.t === "pot" && e.e.t === "num" && e.e.v.n < 0n && contiene(e.b, x)) || hijos(e).some((h) => conDenominador(h, x));
/** Los dos lados por el mínimo común múltiplo de sus denominadores. */
export function sinDenominadores({ a, b }: Igualdad, x: string): { d: Igualdad } | null {
  if (!conDenominador(a, x) && !conDenominador(b, x)) return null;
  return intentar(() => {
    const { C, fs: [f, g] } = Cuerpo.de([a, b], hechosDe([...condicionesDe(a), ...condicionesDe(b)]), { abrir: false }), { A } = C, m = new Map<string, { p: E; k: number }>();
    for (const { p, k } of [f.d, g.d].flatMap((d) => A.factorizar(d).factores)) { const e = C.arbolPoli(p), c = clave(e); m.set(c, { p: e, k: Math.max(k, m.get(c)?.k ?? 0) }); }
    const L = prod(num([f.d, g.d].map((d) => A.factorizar(d).contenido.n).reduce((p, q) => (p < 0n ? -p : p) * (q < 0n ? -q : q))), ...[...m.values()].map(({ p, k }) => pot(p, num(k))));
    const por = [f, g].map((h) => C.por(h, C.leer(L)));
    return por.some((h) => contiene(C.arbolPoli(h.d), x)) ? null : { d: { a: C.arbol(por[0]), b: C.arbol(por[1]) } };
  });
}

/** La letra solo está dentro de un sumando, factor o función: se quita lo de fuera. */
function deshace(a: E, b: E, x: string, k: string): Avance {
  const v = letrasDe(b).length ? NaN : evaluar(b);
  if (a.t === "sum" || a.t === "prod") {
    const con = a.xs.filter((y) => contiene(y, x)), sin = a.xs.filter((y) => !contiene(y, x));
    if (con.length !== 1) return null;
    const [c] = con;
    if (a.t === "sum") return paso("pasarSumando", { a: c, b: corta(menos(b, sum(...sin))) });
    if (c.t === "pot" && c.e.t === "num" && c.e.v.n < 0n) return esCero(b) ? null : paso("invertir", { a: simple(inv(c)), b: corta(div(prod(...sin), b)) });
    return paso("pasarFactor", { a: c, b: corta(div(b, prod(...sin))) });
  }
  if (a.t === "pot") {
    if (contiene(a.e, x)) return contiene(a.b, x) || v <= 0 ? null : paso("tomarLogaritmos", { a: a.e, b: corta(clave(a.b) === clave(NUM_E) ? fun("ln", b) : fun("log", b, a.b)) });
    if (a.e.t !== "num") return null;
    const { n, d } = a.e.v;
    if (n < 0n) return esCero(b) ? null : paso("invertir", { a: pot(a.b, num({ n: -n, d })), b: corta(inv(b)) });
    if (d > 1n) return paso("elevarPotencia", { a: pot(a.b, num(n)), b: corta(pot(b, num(d))) });
    if (esCero(b)) return paso("raizAmbosLados", { a: a.b, b });
    const q = Number(n);
    if (q % 2) return paso("raizAmbosLados", { a: a.b, b: corta(raiz(b, q)) });
    const r = corta(raiz(b, q));
    return v < 0 ? null : paso("raizAmbosLados", { a: a.b, b: r }, { a: a.b, b: corta(neg(r)) });
  }
  if (a.t !== "fun") return null;
  const [u, base] = a.xs, medio = prod(num(1, 2), PI), vueltas = (t: E, p: E): E => sum(t, prod(sim(k), p)), DOS = prod(num(2), PI);
  switch (a.f) {
    case "ln": return paso("aplicarExponencial", { a: u, b: corta(pot(NUM_E, b)) });
    case "log": return contiene(base, x) ? null : paso("aplicarExponencial", { a: u, b: corta(pot(base, b)) });
    case "abs": return v < 0 ? null : esCero(b) ? paso("valorAbsoluto", { a: u, b }) : paso("valorAbsoluto", { a: u, b }, { a: u, b: corta(neg(b)) });
    case "asin": return paso("funcionInversa", { a: u, b: corta(fun("sin", b)) });
    case "acos": return paso("funcionInversa", { a: u, b: corta(fun("cos", b)) });
    case "atan": return paso("funcionInversa", { a: u, b: corta(fun("tan", b)) });
    case "tan": return paso("funcionInversa", { a: u, b: vueltas(corta(v < 0 ? sum(PI, fun("atan", b)) : fun("atan", b)), PI) });
    case "sin": case "cos": {
      if (Math.abs(v) > 1 + 1e-12) return null;
      const seno = a.f === "sin", t = corta(fun(seno ? "asin" : "acos", b));
      if (esCero(b)) return paso("funcionInversa", { a: u, b: vueltas(seno ? num(0) : medio, PI) });
      if (Math.abs(Math.abs(v) - 1) < 1e-12) return paso("funcionInversa", { a: u, b: vueltas(t, DOS) });
      return paso("funcionInversa", { a: u, b: vueltas(t, DOS) }, { a: u, b: vueltas(corta(seno ? menos(PI, t) : neg(t)), DOS) });
    }
  }
  return null;
}

const esRadical = (e: E, x: string): boolean => e.t === "pot" && e.e.t === "num" && e.e.v.d > 1n && contiene(e.b, x);
function radicales(e: E, x: string): E[] {
  const dentro = hijos(e).flatMap((h) => radicales(h, x));
  return esRadical(e, x) ? [e] : dentro;
}
const largo = (e: E): number => clave(e).length;
/** `u − v` como `u = v`: a la derecha lo que lleva signo menos. */
const igualCero = (e: E): Igualdad => ({ a: e, b: num(0) });

function reune(a: E, b: E, x: string, k: string): Avance {
  if (esCero(b)) {
    const fs = (a.t === "prod" ? a.xs : [a]).filter((y) => contiene(y, x)), arriba = fs.filter((y) => !(y.t === "pot" && y.e.t === "num" && y.e.v.n < 0n));
    if (arriba.length > 1) return paso("productoNulo", ...arriba.map((y) => igualCero(y.t === "pot" && y.e.t === "num" && y.e.v.d === 1n ? y.b : y)));
    if (a.t === "prod" && arriba.length === 1 && a.xs.length > 1) return paso("pasarFactor", igualCero(arriba[0]));
  }
  const F = menos(a, b), hechos = hechosDe([...condicionesDe(a), ...condicionesDe(b)]);
  return porValorAbsoluto(a, b, x) ?? porAngulos(a, b, x, k) ?? porExponenciales(a, b, x) ?? porLogaritmo(F, a, b, x) ?? porRadical(a, b, x) ?? intentar(() => algebraica(Cuerpo.de([F], hechos, { abrir: false }), a, b, x)) ?? intentar(() => {
    const { C, fs: [f] } = Cuerpo.de([F], hechos, { abrir: true }), abierta = C.arbol(f);
    return deFactores(C, f.n).fs.filter(({ p }) => contiene(C.arbolPoli(p), x)).length > 1 && clave(abierta) !== clave(F) ? paso("identidadTrigonometrica", igualCero(abierta)) : null;
  });
}

function porValorAbsoluto(a: E, b: E, x: string): Avance {
  const es = (e: E): boolean => e.t === "fun" && e.f === "abs" && contiene(e, x), dentro = (e: E): E => (e.t === "fun" ? e.xs[0] : e), hayAbs = (e: E): boolean => es(e) || hijos(e).some(hayAbs);
  if (es(a) && (es(b) || !hayAbs(b))) { const w = es(b) ? dentro(b) : b; return paso("valorAbsoluto", { a: dentro(a), b: w }, { a: dentro(a), b: corta(neg(w)) }); }
  if (es(b) && !hayAbs(a)) return porValorAbsoluto(b, a, x);
  const F = menos(a, b), xs = F.t === "sum" ? F.xs : [F], con = xs.filter(hayAbs), sin = xs.filter((y) => !hayAbs(y));
  if (con.length !== 1 || !sin.length) return null;
  const [t] = con, k = t.t === "prod" ? t.xs.filter((y) => !es(y)) : [], m = t.t === "prod" ? t.xs.find(es) : t;
  return m && es(m) && !k.some((y) => contiene(y, x)) ? paso("pasarSumando", { a: m, b: corta(div(neg(sum(...sin)), prod(...k))) }) : null;
}
/** `cos 3x = sin x` como `cos 3x = cos(π/2 − x)`. */
function porAngulos(a: E, b: E, x: string, k: string): Avance {
  const es = (e: E): e is E & { t: "fun" } => e.t === "fun" && (e.f === "sin" || e.f === "cos") && contiene(e, x);
  if (!es(a) || !es(b)) return null;
  if (a.f !== b.f) return a.f === "cos" ? paso("identidadTrigonometrica", { a, b: fun("cos", simple(menos(prod(num(1, 2), PI), b.xs[0]))) }) : porAngulos(b, a, x, k);
  const vuelta = prod(num(2), sim(k), PI), [u, w] = [a.xs[0], b.xs[0]];
  return paso("funcionInversa", { a: u, b: sum(w, vuelta) }, { a: u, b: sum(simple(a.f === "sin" ? menos(PI, w) : neg(w)), vuelta) });
}
/** `2^x = 3^{x−1}`: los dos lados son positivos y todo lo que lleva la letra es exponente. */
function porExponenciales(a: E, b: E, x: string): Avance {
  const ln = (e: E): E | null => {
    const ts = (e.t === "prod" ? e.xs : [e]).map((y): E | null => (contiene(y, x) ? (y.t === "pot" && !letrasDe(y.b).length && evaluar(y.b) > 0 ? prod(y.e, simple(fun("ln", y.b))) : null) : !letrasDe(y).length && evaluar(y) > 0 ? simple(fun("ln", y)) : null));
    return ts.every((y) => y !== null) ? sum(...ts) : null;
  };
  const [p, q] = [ln(a), ln(b)];
  return p && q && contiene(a, x) && contiene(b, x) ? paso("tomarLogaritmos", { a: p, b: q }) : null;
}
function porLogaritmo(F: E, a: E, b: E, x: string): Avance {
  return intentar(() => {
    const { C, fs: [f] } = Cuerpo.de([F], hechosDe(condicionesDe(F)), { abrir: false }), con = C.nucleos.filter((o, i) => C.A.grado(f.n, i) > 0 && contiene(o.e, x));
    if (!con.length || con.some((o) => o.origen.tipo !== "ln")) return null;
    const js = juntarLogaritmos(C, f.n), j = js[js.length - 1];
    if (!j || contiene(C.arbolPoli(f.d), x) || contiene(C.arbolPoli(j.resto), x)) return null;
    const izq = fun("ln", simple(j.arg)), der = corta(div(neg(C.arbolPoli(j.resto)), num(j.coef)));
    return clave(izq) === clave(a) && clave(der) === clave(b) ? null : paso("logaritmos", { a: izq, b: der });
  });
}
function porRadical(a: E, b: E, x: string): Avance {
  const rs = [...radicales(a, x), ...radicales(b, x)].sort((p, q) => largo(q) - largo(p));
  if (!rs.length) return null;
  const r = rs[0], q = r.t === "pot" && r.e.t === "num" ? r.e.v.d : 2n, tiene = (e: E): boolean => radicales(e, x).some((y) => clave(y) === clave(r));
  const suelto = (e: E): boolean => clave(e) === clave(r) || (e.t === "prod" && e.xs.some((y) => clave(y) === clave(r)) && e.xs.every((y) => clave(y) === clave(r) || !contiene(y, x)));
  for (const [u, w] of [[a, b], [b, a]]) if (suelto(u) && !tiene(w)) return paso("elevarPotencia", { a: corta(pot(u, num(q))), b: pot(w, num(q)) });
  const ts = menos(a, b), xs = ts.t === "sum" ? ts.xs : [ts], con = xs.filter(tiene), sin = xs.filter((y) => !tiene(y));
  if (con.length !== 1 || !suelto(con[0]) || !sin.length) return null;
  const menosUno = con[0].t === "prod" && con[0].xs[0].t === "num" && con[0].xs[0].v.n < 0n;
  return paso("aislarRadical", menosUno ? { a: neg(con[0]), b: corta(sum(...sin)) } : { a: con[0], b: corta(neg(sum(...sin))) });
}

function algebraica({ C, fs: [f] }: { C: Cuerpo; fs: ReturnType<typeof Cuerpo.de>["fs"] }, a: E, b: E, x: string): Avance {
  const { A } = C, p = f.n, con = C.nucleos.flatMap((o, i) => (A.grado(p, i) > 0 && contiene(o.e, x) ? [i] : []));
  if (contiene(C.arbolPoli(f.d), x) || conDenominador(a, x) || conDenominador(b, x)) { const s = sinDenominadores({ a, b }, x); if (s) return paso("quitarDenominadores", s.d); }
  if (!con.length) return null;
  const pp = A.primitivo(p).p, mayor = A.coeficientes(pp, con[0]), signo = mayor[mayor.length - 1][0].c.n < 0n ? -1n : 1n, limpio = A.escala(pp, { n: signo, d: 1n }), entera = C.arbolPoli(limpio);
  const { fs } = deFactores(C, p), vivos = ordenar(fs).filter(({ p: q }) => contiene(C.arbolPoli(q), x));
  if (con.length === 1) {
    const i = con[0], cs = A.coeficientes(p, i), n = cs.length - 1, y = C.nucleos[i].e, vivas = cs.flatMap((q, j) => (q.length ? [j] : []));
    if (vivas.length <= 2 && vivas[vivas.length - 1] === n && (vivas.length === 1 || vivas[0] === 0)) {
      const izq = prod(C.arbolPoli(cs[n]), pot(y, num(n))), der = vivas.length === 1 ? num(0) : corta(neg(C.arbolPoli(cs[0])));
      if (clave(izq) !== clave(a) || clave(der) !== clave(b)) return paso("pasarSumando", { a: izq, b: der });
    }
  }
  const factores = prod(...vivos.map(({ p: q, k }) => potenciaDe(C, q, k, (r) => C.arbolPoli(r))));
  if (!esCero(b)) return paso("pasarTodo", igualCero(entera));
  if (vivos.length > 1 || (vivos[0].k > 1 && clave(factores) !== clave(a))) return paso("factores", igualCero(factores));
  if (con.length === 1 && A.grado(p, con[0]) === 2) {
    if (clave(a) !== clave(entera)) return paso("pasarTodo", igualCero(entera));
    const i = con[0], [c0, c1, c2] = A.coeficientes(limpio, i).map((q) => C.arbolPoli(q)), y = C.nucleos[i].e, D = corta(menos(pot(c1, num(2)), prod(num(4), c2, c0))), v = letrasDe(D).length ? NaN : evaluar(D);
    const entre = (e: E): string => (e.t === "sum" || latex(e).startsWith("-") ? `\\left(${latex(e)}\\right)` : latex(e)), base = c1.t === "prod" || c1.t === "pot" || (c1.t === "num" && c1.v.d > 1n) ? `\\left(${latex(c1)}\\right)` : entre(c1), puesto = `${latex(y)}=\\frac{-${entre(c1)}\\pm\\sqrt{${base}^{2}-4\\cdot ${entre(c2)}\\cdot ${entre(c0)}}}{2\\cdot ${entre(c2)}}`;
    const raices = v < 0 ? [] : [1, -1].map((s): Igualdad => ({ a: y, b: corta(div(sum(neg(c1), prod(num(s), raiz(D))), prod(num(2), c2))) }));
    return { regla: "formulaCuadratica", ecs: raices, tex: puesto };
  }
  if (con.length === 2) {
    const onda = porFase(C, p, con);
    if (onda) return onda;
    const [s, t] = ["sin", "cos"].map((g) => con.find((i) => C.nucleos[i].origen.tipo === g) ?? -1);
    if (s >= 0 && t >= 0 && p.length === 2 && A.grado(p, s) === 1 && A.grado(p, t) === 1 && p.every((q) => (q.e[s] ?? 0) + (q.e[t] ?? 0) === 1)) {
      const cs = [A.coeficientes(p, t)[1], A.coeficientes(p, s)[1]].map((q) => C.arbolPoli(q)), u = C.nucleos[s].e;
      if (u.t === "fun") return paso("dividirCoseno", { a: fun("tan", u.xs[0]), b: corta(neg(div(cs[0], cs[1]))) });
    }
  }
  return null;
}

/** `a·sin u + b·cos u = c` como `R·sin(u + φ) = c`. */
function porFase(C: Cuerpo, p: Parameters<Cuerpo["arbolPoli"]>[0], con: readonly number[]): Avance {
  const { A } = C, [s, t] = ["sin", "cos"].map((g) => con.find((i) => C.nucleos[i].origen.tipo === g) ?? -1);
  if (s < 0 || t < 0 || A.grado(p, s) !== 1 || A.grado(p, t) !== 1) return null;
  const u = C.nucleos[s].e, w = C.nucleos[t].e, [resto, a] = A.coeficientes(p, s), [c, b] = A.coeficientes(resto, t);
  if (u.t !== "fun" || w.t !== "fun" || clave(u.xs[0]) !== clave(w.xs[0]) || [a, b].some((y) => letrasDe(C.arbolPoli(y)).length) || !c.length) return null;
  const signo = num(evaluar(C.arbolPoli(a)) < 0 ? -1 : 1), [m, n, q] = [a, b, c].map((y) => simple(prod(signo, C.arbolPoli(y)))), R = simple(raiz(sum(pot(m, num(2)), pot(n, num(2)))));
  const fase = simple(prod(num(evaluar(n) < 0 ? -1 : 1), fun("acos", div(m, R))));
  return paso("identidadTrigonometrica", { a: prod(R, fun("sin", sum(u.xs[0], fase))), b: simple(neg(q)) });
}

/** Valores que resuelven la ecuación, uno por solución: cada renglón los tiene que admitir. */
export type Muestra = Readonly<Record<string, number>>;
function admite(p: PasoEcuacion, m: Muestra, k: string): boolean {
  return p.ecs.some(({ a, b }) => {
    const ks = contiene(b, k) ? Array.from({ length: 81 }, (_, i) => i - 40) : [0];
    return ks.some((v) => { const en = { ...m, [k]: v }, [y, z] = [evaluar(a, en), evaluar(b, en)]; return Math.abs(y - z) <= 1e-6 * Math.max(1, Math.abs(y), Math.abs(z)); });
  });
}

export function pasosEcuacion(de: Igualdad, x: string, muestras: readonly Muestra[]): PasoEcuacion[] {
  const k = letraEntera([...letrasDe(de.a), ...letrasDe(de.b)]), sale: PasoEcuacion[] = [];
  const vistos = new Set([igualdadLatex(de)]);
  let ramas: readonly Igualdad[] = [de];
  for (let i = 0; i < TOPE; i++) {
    const avances = ramas.map((r) => avanza(r, x, k)), primero = avances.find((s) => s !== null);
    if (!primero) break;
    // Se adelantan juntas las ramas a las que toca lo mismo; las demás esperan a su renglón.
    const ecs = ramas.flatMap((r, j) => (avances[j]?.regla === primero.regla ? avances[j]!.ecs : [r])).filter((r, j, rs) => rs.findIndex((y) => igualdadLatex(y) === igualdadLatex(r)) === j);
    const nuevo: PasoEcuacion = { regla: primero.regla, ecs }, escrito = pasoLatex(nuevo);
    if (vistos.has(escrito)) break;
    vistos.add(escrito);
    if (ecs.length > RAMAS || !muestras.every((m) => admite(nuevo, m, k))) break;
    const formulas = avances.filter((s) => s?.regla === primero.regla && s.tex);
    for (const s of formulas) sale.push({ regla: primero.regla, ecs, tex: s!.tex });
    if (ecs.length) sale.push(nuevo);
    ramas = ecs;
  }
  while (muestras.length && sale.length && ["pasarTodo", "pasarSumando"].includes(sale[sale.length - 1].regla) && !ramas.every((r) => r.a.t === "sim" && !contiene(r.b, x))) sale.pop();
  return sale;
}
