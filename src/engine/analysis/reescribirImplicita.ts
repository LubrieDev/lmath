// Ecuaciones equivalentes más fáciles de trazar. `sin(xy) = 1` solo toca el cero, sin cruzarlo, y `tan(xy) = 1/2`
// salta de signo en cada polo: seguidas tal cual, la primera sale vacía y la segunda llena de curvas falsas.

import { type E, PI, clave, conHijos, contiene, hijos, div, esNum, fun, igualE, leer, letrasDe, menos, neg, NoLegible, num, poner, pot, prod, sim, sum } from "../../expresiones/arbol";
import { recta, simple } from "../../expresiones/ceros";
import { condicionesDe, hechosDe } from "../../expresiones/condicionesEscritas";
import { Cuerpo } from "../../expresiones/cuerpo";
import { latex } from "../../expresiones/escribir";
import { evaluar } from "../../expresiones/evaluar";
import { signoDe } from "../../expresiones/fino";
import { intentar } from "../../expresiones/formas";
import { LimitePolinomios } from "../../expresiones/polinomios";
import { normalizarEntrada } from "../../algebra/parser";
import { crearFuncionReal } from "../fields/funcionRealMathjs";
import { insertarProductoImplicito } from "../parsing/productoImplicito";
import { separarRestriccion } from "../parsing/restriccionDominio";
import type { SeparacionTrigY } from "./separarImplicita";
import { enUnaCantidad } from "./unaCantidad";

export interface Reescrita {
  /** Juntas son la curva entera; con `anadir`, solo lo que el trazado de la original no ve. */
  readonly piezas: readonly string[];
  readonly anadir: boolean;
  /** `T(m·y + n·x) = g(x)`: infinitas ramas iguales, una por vuelta. */
  /** Las piezas se recortan a donde la ecuación escrita se cumple; `nulos` son sus denominadores. */
  readonly contraste?: { readonly nulos: readonly ((x: number, y: number) => number)[] };
  readonly periodica: { readonly separacion: SeparacionTrigY; readonly transpuesta: boolean } | null;
}

type Nombre = "sin" | "cos" | "tan" | "cot";
interface Onda { readonly f: Nombre; readonly u: E; readonly n: number; readonly abs: boolean; /** `1/tan u` no existe donde `cot u` vale cero. */ readonly inversa?: boolean }

const VARIABLES = ["x", "y"] as const;
const deXY = (e: E): boolean => VARIABLES.some((v) => contiene(e, v));
const MEDIO_PI = div(PI, num(2));
const mitad = (e: E): E => simple(div(e, num(2)));
const terminos = (e: E): readonly E[] => (e.t === "sum" ? e.xs : [e]);
const factores = (e: E): readonly E[] => (e.t === "prod" ? e.xs : [e]);

function ondaDe(e: E): Onda | null {
  if (e.t === "pot" && e.e.t === "num" && e.e.v.d === 1n && Math.abs(Number(e.e.v.n)) <= 16) {
    const o = ondaDe(e.b), k = Number(e.e.v.n);
    if (!o) return null;
    if (k > 0) return { ...o, n: o.n * k };
    return o.f === "tan" || o.f === "cot" ? { ...o, f: o.f === "tan" ? "cot" : "tan", n: -o.n * k, inversa: true } : null;
  }
  if (e.t !== "fun") return null;
  if (e.f === "abs") { const o = ondaDe(e.xs[0]); return o && { ...o, abs: true }; }
  return (e.f === "sin" || e.f === "cos" || e.f === "tan" || e.f === "cot") && deXY(e.xs[0]) ? { f: e.f, u: e.xs[0], n: 1, abs: false } : null;
}

/** `sin u / cos u` es `tan u`. */
function conTangentes(e: E): E {
  const y = conHijos(e, conTangentes);
  if (y.t !== "prod") return y;
  const con = (f: string, k: number): E | undefined => y.xs.find((x) => k > 0 ? x.t === "fun" && x.f === f : x.t === "pot" && esNum(x.e, -1) && x.b.t === "fun" && x.b.f === f);
  for (const [arriba, abajo, da] of [["sin", "cos", "tan"], ["cos", "sin", "cot"]] as const) {
    const a = con(arriba, 1), b = con(abajo, -1);
    if (a?.t === "fun" && b?.t === "pot" && b.b.t === "fun" && igualE(a.xs[0], b.b.xs[0])) return prod(...y.xs.filter((x) => x !== a && x !== b), fun(da, a.xs[0]));
  }
  return y;
}

interface Aislada { readonly o: Onda; readonly coef: E; readonly resto: E }
/** `coef·T(u)ⁿ + resto`, con la onda en un solo término. */
function aislar(e: E): Aislada | null {
  const ts = terminos(e), con = ts.flatMap((t) => { const f = factores(t).find((x) => ondaDe(x) !== null); return f ? [{ t, f }] : []; });
  if (con.length !== 1) return null;
  const [{ t, f }] = con;
  return { o: ondaDe(f)!, coef: prod(...factores(t).filter((x) => x !== f)), resto: sum(...ts.filter((x) => x !== t)) };
}

/** `T(u) = c`, sin polos ni tangencias. `null`: el trazado ya la sigue bien. */
function deValor({ f, u, n, abs, inversa }: Onda, c: E): E[] | null {
  const par = abs || n % 2 === 0, v = evaluar(c);
  if (!Number.isFinite(v)) return null;
  if (signoDe(c) === 0 && inversa) return [];
  if (f === "tan" || f === "cot") {
    if (par && v < 0) return [];
    const t = n === 1 ? c : simple(v < 0 ? neg(pot(neg(c), num(1, n))) : pot(c, num(1, n)));
    const angulo = (w: E): E => (f === "tan" ? fun("atan", w) : menos(MEDIO_PI, fun("atan", w)));
    return (par && v !== 0 ? [t, neg(t)] : [t]).map((w) => fun("sin", menos(u, simple(angulo(w)))));
  }
  const uno = signoDe(menos(c, num(1))) === 0, menosUno = signoDe(sum(c, num(1))) === 0;
  if (par && signoDe(c) === 0) return [fun(f, u)];
  if (par) return uno ? [fun(f === "sin" ? "cos" : "sin", u)] : null;
  if (!uno && !menosUno) return null;
  if (f === "cos") return [fun(uno ? "sin" : "cos", mitad(u))];
  return [fun("sin", sum(mitad(u), prod(num(uno ? -1 : 1, 4), PI)))];
}

const conTangente = (e: E): boolean => { const o = ondaDe(e); return !!o && !o.abs && (o.f === "tan" || o.f === "cot"); };
/** Con varias tangentes, se multiplica por sus denominadores: `tan A = tan B` es `sin(A − B) = 0`. */
function sinTangentes(e: E): E[] | null {
  const ts = terminos(e), angulos = new Map<string, { u: E; f: "tan" | "cot"; n: number }>();
  const suyas = ts.map((t) => factores(t).filter(conTangente).map((x) => ondaDe(x)!));
  if (ts.some((t) => factores(t).some((x) => !conTangente(x) && algunaTangente(x)))) return null;
  for (const o of suyas.flat()) { const k = `${o.f} ${clave(o.u)}`, y = angulos.get(k); angulos.set(k, { u: o.u, f: o.f as "tan" | "cot", n: Math.max(y?.n ?? 0, o.n) }); }
  if (!angulos.size) return null;
  if (ts.length === 2 && suyas.every((os) => os.length === 1 && os[0].n === 1)) {
    const [k, l] = ts.map((t) => simple(prod(...factores(t).filter((x) => !conTangente(x))))), [[a], [b]] = suyas;
    const signo = igualE(k, l) ? 1 : clave(simple(sum(k, l))) === "0" ? -1 : 0;
    if (signo && !deXY(k)) return [a.f === b.f ? fun("sin", simple(sum(a.u, prod(num(signo), b.u)))) : fun("cos", simple(sum(a.u, prod(num(-signo), b.u))))];
  }
  const partes = (f: "tan" | "cot"): readonly ["sin" | "cos", "sin" | "cos"] => (f === "tan" ? ["sin", "cos"] : ["cos", "sin"]);
  return [sum(...ts.map((t, i) => prod(...factores(t).filter((x) => !conTangente(x)), ...[...angulos.values()].flatMap(({ u, f, n }) => {
    const [s, c] = partes(f), k = suyas[i].filter((o) => o.f === f && igualE(o.u, u)).reduce((m, o) => m + o.n, 0);
    return [[s, k], [c, n - k]].flatMap(([g, m]) => (m ? [m === 1 ? fun(g as string, u) : pot(fun(g as string, u), num(m as number))] : []));
  }))))];
}
const conInversa = (e: E): boolean => ondaDe(e)?.inversa === true || hijos(e).some(conInversa);
const algunaTangente = (e: E): boolean => (e.t === "fun" && (e.f === "tan" || e.f === "cot")) || hijos(e).some(algunaTangente);

/** `|g| = 0` y `g² = 0`: la curva `g = 0` tocada sin cruzarla. */
function sinDoblar(e: E): E | null {
  if (e.t === "fun" && e.f === "abs") return sinDoblar(e.xs[0]) ?? e.xs[0];
  if (e.t === "pot" && e.e.t === "num" && e.e.v.n > 0n && (e.e.v.d !== 1n || e.e.v.n > 1n)) return sinDoblar(e.b) ?? e.b;
  if (e.t !== "prod") return null;
  const con = e.xs.filter(deXY);
  return con.length === 1 ? sinDoblar(con[0]) : null;
}

/** `cos √(x+y) = 1` también se cumple en el borde `x + y = 0`, y ahí la curva acaba. */
function bordeDeRaiz({ f, u }: Onda, c: E): E | null {
  const r = factores(u).find((x) => x.t === "pot" && x.e.t === "num" && x.e.v.d % 2n === 0n && x.e.v.n > 0n && deXY(x));
  if (r?.t !== "pot" || factores(u).some((x) => x !== r && deXY(x)) || f === "cot") return null;
  return signoDe(menos(c, num(f === "cos" ? 1 : 0))) === 0 ? r.b : null;
}

/** `sin A = ±sin B` y sus parecidas son dos familias que se cruzan. */
function deIguales(e: E): E[] | null {
  const ts = terminos(e);
  if (ts.length !== 2) return null;
  const partes = ts.map((t) => { const fs = factores(t), f = fs.find((x) => ondaDe(x) !== null); return f && { o: ondaDe(f)!, k: simple(prod(...fs.filter((x) => x !== f))) }; });
  const [p, q] = partes;
  if (!p || !q || [p, q].some(({ o }) => o.n !== 1 || o.abs || (o.f !== "sin" && o.f !== "cos"))) return null;
  const opuestos = clave(simple(sum(p.k, q.k))) === "0";
  if (deXY(p.k) || (!opuestos && !igualE(p.k, q.k))) return null;
  const enCoseno = (o: Onda): E => (o.f === "cos" ? o.u : menos(MEDIO_PI, o.u)), seno = p.o.f === "sin" && q.o.f === "sin";
  const [a, b] = seno ? [p.o.u, q.o.u] : [enCoseno(p.o), enCoseno(q.o)], s = mitad(sum(a, b)), d = mitad(menos(a, b));
  return seno ? (opuestos ? [fun("sin", d), fun("cos", s)] : [fun("sin", s), fun("cos", d)]) : opuestos ? [fun("sin", s), fun("sin", d)] : [fun("cos", s), fun("cos", d)];
}

const enX = (e: E, y: "x" | "y"): E => (y === "x" ? e : conHijos(e.t === "sim" ? (e.s === "x" ? sim("y") : e.s === "y" ? sim("x") : e) : e, (h) => enX(h, y)));

function enRamas({ o, coef, resto }: Aislada): Reescrita["periodica"] {
  if (o.n !== 1 || o.abs) return null;
  for (const v of ["y", "x"] as const) {
    const otra = v === "y" ? "x" : "y", r = recta(o.u, v), s = r && !deXY(r.a) ? recta(r.b, otra) : null;
    if (!r || !s || deXY(s.a) || deXY(s.b) || contiene(coef, v) || contiene(resto, v)) continue;
    const g = simple(div(neg(resto), coef)), m = evaluar(r.a), pendiente = evaluar(s.a), corte = evaluar(s.b);
    if (!deXY(g) || ![m, pendiente, corte].every(Number.isFinite) || !m || !pendiente) continue;
    const f = crearFuncionReal(insertarProductoImplicito(normalizarEntrada(latex(enX(g, otra)))));
    return { separacion: { tipo: o.f, g: (x) => f.eval(x), angulo: { m, pendiente, corte } }, transpuesta: v === "x" };
  }
  return null;
}

/** `4 = 2²`: el exponente que lleva una base a la otra. */
function vecesElLogaritmo(base: E, otra: E): E | null {
  const v = Math.log(evaluar(otra)) / Math.log(evaluar(base));
  for (let d = 1; d <= 6; d++) { const k = num(Math.round(v * d), d); if (Number.isFinite(v) && v !== 0 && igualE(simple(pot(base, k)), simple(otra))) return k; }
  return null;
}
/** `b^n = 1` y `b^n = b`: rectas que el trazado confunde con los saltos de la potencia en `b = 0`. */
function dePotencia(a: E, b: E): string[] | null {
  const fija = (e: E): boolean => e.t === "pot" && !letrasDe(e.b).length && evaluar(e.b) > 0 && deXY(e.e);
  if (a.t === "pot" && fija(a) && (esNum(b, 1) || (b.t === "pot" && fija(b)))) {
    const k = b.t === "pot" ? vecesElLogaritmo(a.b, b.b) : null;
    if (b.t !== "pot") return factoresDe(a.e);
    if (k) return factoresDe(menos(a.e, prod(k, b.e))) ?? [`${latex(a.e)}=${latex(prod(k, b.e))}`];
  }
  if (b.t === "pot" && fija(b) && esNum(a, 1)) return factoresDe(b.e);
  for (const [p, c] of [[a, b], [b, a]] as const) {
    if (p.t !== "pot" || !deXY(p.b) || !deXY(p.e) || ondaDe(p)) continue;
    const base = simple(p.b), n = simple(p.e), cero = (e: E): string[] => sinFactoresDe(e, base).map((q) => `${latex(q)}=0`);
    if (esNum(c, 1)) return [...cero(menos(base, num(1))), ...cero(n)];
    if (igualE(c, p.b)) {
      const letra = VARIABLES.find((v) => contiene(n, v) && !VARIABLES.some((w) => w !== v && contiene(n, w))), r = letra && recta(n, letra);
      const desde = r ? evaluar(div(neg(r.b), r.a)) : NaN, sube = r ? evaluar(r.a) > 0 : true;
      return [...cero(menos(base, num(1))), ...cero(menos(n, num(1))), ...(Number.isFinite(desde) ? [`${latex(base)}=0 {${letra} ${sube ? ">" : "<"} ${desde}}`] : [])];
    }
    if (p.b.t === "sim" && p.e.t === "sim" && igualE(c, p.e)) return [`${p.b.s}=${p.e.s}^{\\frac{1}{${p.e.s}}}`];
  }
  return null;
}
/** `2^{xy} = 1` es `xy = 0`, con sus dos rectas; al despejar la y se perdía `x = 0`. */
function factoresDe(e: E): string[] | null {
  if (condicionesDe(e).length) return null;
  const { C, fs: [f] } = Cuerpo.de([e], hechosDe([]), { abrir: false }), qs = C.A.factorizar(f.n).factores.map(({ p }) => C.arbolPoli(p)).filter(deXY);
  return qs.length ? qs.map((q) => `${latex(q)}=0`) : null;
}
/** Los factores de `e` que no anulan la base: con base cero, `0^0` no vale 1. */
function sinFactoresDe(e: E, base: E): E[] {
  const { C, fs: [f, b] } = Cuerpo.de([e, base], hechosDe([]), { abrir: false });
  return C.A.factorizar(f.n).factores.filter(({ p }) => !C.A.divide(b.n, p)).map(({ p }) => C.arbolPoli(p)).filter(deXY);
}

/** Curvas `v = g(t)` en las que un valor absoluto toca el cero sin cruzarlo, en el trozo en que lo hace: `x = 0` en `|xy| = x`. */
function deTangencia(e: E, todas: boolean): string[] {
  const { C, fs: [f] } = Cuerpo.de([e], hechosDe(condicionesDe(e)), { abrir: false });
  let p = f.n, habia = false;
  for (;;) {
    const i = C.nucleos.findIndex((k, j) => k.origen.tipo === "abs" && C.A.grado(p, j) > 0);
    if (i < 0) break;
    habia = true; p = C.norma(p, i);
  }
  if (!habia) return [];
  return C.A.factorizar(p).factores.flatMap(({ p: q }) => {
    const L = C.arbolPoli(q);
    for (const v of ["y", "x"] as const) {
      const r = deXY(L) && contiene(L, v) ? recta(L, v) : null;
      if (!r || deXY(r.a)) continue;
      const otra = v === "y" ? "x" : "y", valor = simple(div(neg(r.b), r.a));
      return dondeSeCumple(simple(poner(e, v, valor)), otra).filter(({ en }) => todas || !cruza(e, v, valor, otra, en)).map(({ d }) => `${v}=${latex(valor)}${d}`);
    }
    return [];
  });
}

/** Si cambia de signo al cruzarla, el trazado normal ya la encuentra. */
function cruza(e: E, v: "x" | "y", valor: E, otra: "x" | "y", en: number): boolean {
  const n = evaluar(valor, { [otra]: en }), [a, b] = [n - 1e-4, n + 1e-4].map((y) => evaluar(e, { [v]: y, [otra]: en }));
  return a * b < 0;
}
const absolutos = (e: E): E[] => [...(e.t === "fun" && e.f === "abs" ? [e.xs[0]] : []), ...hijos(e).flatMap(absolutos)];
/** Los tramos de `t` en los que `h(t)` vale cero siempre, escritos como restricción. */
function dondeSeCumple(h: E, t: "x" | "y"): { readonly d: string; /** Un punto de dentro. */ readonly en: number }[] {
  if (esNum(h, 0)) return [{ d: "", en: 1.2345 }];
  const dentro = absolutos(h), cortes: { n: number; tex: string }[] = [];
  for (const w of dentro) {
    if (!deXY(w)) continue;
    const r = recta(w, t);
    if (!r || deXY(r.a) || deXY(r.b)) return [];
    const c = simple(div(neg(r.b), r.a)), n = evaluar(c);
    if (!Number.isFinite(n)) return [];
    if (!cortes.some((o) => Math.abs(o.n - n) < 1e-9)) cortes.push({ n, tex: latex(c) });
  }
  cortes.sort((a, b) => a.n - b.n);
  const conSigno = (e: E, m: number): E => { const y = conHijos(e, (x) => conSigno(x, m)); return y.t === "fun" && y.f === "abs" ? (evaluar(y.xs[0], { [t]: m }) < 0 ? neg(y.xs[0]) : y.xs[0]) : y; };
  return Array.from({ length: cortes.length + 1 }, (_, i) => i).flatMap((i) => {
    const a = cortes[i - 1], b = cortes[i], m = a && b ? (a.n + b.n) / 2 : a ? a.n + 1 : b ? b.n - 1 : 0;
    if (!esNum(simple(conSigno(h, m)), 0)) return [];
    const d = a && b ? ` {${a.tex} \\le ${t} \\le ${b.tex}}` : a ? ` {${t} \\ge ${a.tex}}` : b ? ` {${t} \\le ${b.tex}}` : "";
    return d ? [{ d, en: m }] : [];
  });
}

/** `sec xy = 2` salta de +∞ a −∞ donde el coseno es cero; `1 − 2cos xy = 0`, no. */
const entreOndas = (e: E): boolean => letrasDe(e).length === 2 && ((e.t === "fun" && (e.f === "sec" || e.f === "csc")) || (e.t === "pot" && e.e.t === "num" && e.e.v.n < 0n && e.b.t === "fun" && (e.b.f === "sin" || e.b.f === "cos")) || hijos(e).some(entreOndas));

/** Factores escritos o escondidos, como `x` en `x sin(x+y) = x`. Con dominio propio, un factor podría salirse de él. */
function enFactores(e: E): E[] | null {
  if (condicionesDe(e).some((c) => c.tipo !== "noNulo")) return null;
  const { C, fs: [f] } = Cuerpo.de([e], hechosDe(condicionesDe(e)), { abrir: false }), { factores: qs } = C.A.factorizar(f.n);
  const es = qs.map(({ p }) => sinDoblar(C.arbolPoli(p)) ?? C.arbolPoli(p)).filter(deXY);
  if (es.length < 2 && !entreOndas(e) && !qs.some(({ k }) => k > 1)) return null;
  const nulos = condicionesDe(e).map((c) => c.e);
  // Un factor que anula un denominador no es solución: `x tan x = 0` no pasa por los polos.
  return es.filter((q) => !nulos.some((d) => intentar(() => { const { C: D, fs: [a, b] } = Cuerpo.de([d, q], hechosDe([]), { abrir: false }); return D.A.divide(a.n, b.n); })));
}

/**
 * Las curvas que juntas contienen la solución, quitando valores absolutos y raíces: `|x|cos(xy) = x` está en
 * `x = 0`, `cos(xy) = 1` y `cos(xy) = −1`. Solo cuando una de ellas es una recta, que es lo que se pierde al despejar.
 */
function descomponer(e: E): E[] | null {
  const { C, fs: [f] } = Cuerpo.de([e], hechosDe(condicionesDe(e)), { abrir: false });
  let p = f.n;
  for (;;) {
    const i = C.nucleos.findIndex((k, j) => k.origen.tipo === "abs" && C.A.grado(p, j) > 0);
    if (i < 0) break;
    p = C.norma(p, i);
  }
  if (!p.length) return null;
  const es = new Map(C.A.factorizar(p).factores.map(({ p: q }) => sinDoblar(C.arbolPoli(q)) ?? C.arbolPoli(q)).filter(deXY).map((q) => [clave(q), q]));
  return es.size > 1 && [...es.values()].some((q) => letrasDe(q).length === 1) ? [...es.values()] : null;
}

const CACHE = new Map<string, Reescrita | null>();
export function reescribirImplicita(fuente: string): Reescrita | null {
  const guardada = CACHE.get(fuente);
  if (guardada !== undefined) return guardada;
  let sale: Reescrita | null = null;
  try { sale = calcular(fuente); } catch (x) { if (!(x instanceof NoLegible) && !(x instanceof LimitePolinomios)) throw x; }
  if (CACHE.size >= 128) CACHE.clear();
  CACHE.set(fuente, sale);
  return sale;
}

function calcular(fuente: string): Reescrita | null {
  const { expr, restriccion, ilegible } = separarRestriccion(fuente), lados = expr.split("=");
  if (ilegible || lados.length !== 2 || !/sin|cos|tan|cot|sec|csc|sqrt|√|ln|log|exp|\^|\||abs|vert/.test(expr)) return null;
  const [a, b] = lados.map((l) => leer(l).e), e = sum(a, ...terminos(b).map(neg));
  if (letrasDe(e).join() !== "x,y") return null;
  const cola = restriccion ? ` ${restriccion.texto}` : "", todas = (piezas: readonly string[], anadir = false): Reescrita => ({ piezas: piezas.map((p) => `${p}${cola}`), anadir, periodica: null });
  const deArboles = (es: readonly E[]): Reescrita | null => {
    const vivas = es.filter((x) => deXY(simple(x)) || signoDe(simple(x)) !== 0);
    // Un factor que vale cero siempre: se cumple en todo el plano y no hay curva que partir.
    return vivas.length < es.length ? null : todas(vivas.filter((x) => deXY(simple(x))).map((x) => `${latex(x)}=0`));
  };
  if (!restriccion) { const ps = dePotencia(a, b); if (ps) return todas(ps); }
  const desdoblada = sinDoblar(simple(e));
  if (desdoblada && deXY(desdoblada)) return deArboles([desdoblada]);
  const conOndas = /sin|cos|tan|cot|sec|csc/.test(expr), simplificada = conTangentes(e), directa = aislar(simplificada);
  const cantidad = directa && !deXY(directa.coef) && !deXY(directa.resto) ? null : intentar(() => enUnaCantidad(e));
  if (cantidad) return todas(cantidad.map((x) => `${latex(x)}=0`));
  const nulos = condicionesDe(e).filter((c) => c.tipo === "noNulo" && deXY(c.e)).map((c) => (x: number, y: number) => evaluar(c.e, { x, y }));
  const contrastada = (es: readonly E[] | null): Reescrita | null => { const y = es && deArboles(es); return y && { ...y, contraste: { nulos } }; };
  const partida = contrastada((conOndas ? intentar(() => enFactores(e)) : null) ?? intentar(() => descomponer(e)));
  if (partida) return partida;
  // Dividir entre un coeficiente que se anula, o tocar el cero sin cruzarlo, pierde estas curvas.
  const r = deOndas(simplificada, restriccion !== null), rectas = intentar(() => deTangencia(e, r !== null || /sin|cos|tan|cot/.test(expr))) ?? [];
  if (r === null) return rectas.length ? todas(rectas, true) : null;
  if ("separacion" in r) return { piezas: rectas, anadir: false, periodica: r };
  const base = deArboles(r.piezas);
  return base && { ...base, ...(conInversa(simplificada) ? { contraste: { nulos } } : {}), anadir: r.anadir, piezas: [...base.piezas, ...rectas.map((p) => `${p}${cola}`)] };
}

function deOndas(ondas: E, acotada: boolean): { readonly piezas: readonly E[]; readonly anadir: boolean } | NonNullable<Reescrita["periodica"]> | null {
  const solo = (piezas: readonly E[] | null) => piezas && { piezas, anadir: false };
  const iguales = deIguales(ondas);
  if (iguales) return solo(iguales);
  const sola = aislar(ondas);
  if (!sola) return letrasDe(ondas).length === 2 && terminos(ondas).some((t) => factores(t).some((x) => conTangente(x) && letrasDe(ondaDe(x)!.u).length === 2)) ? solo(sinTangentes(ondas)) : null;
  if (!deXY(sola.coef) && !deXY(sola.resto)) {
    const c = simple(div(neg(sola.resto), sola.coef)), v = deValor(sola.o, c), borde = bordeDeRaiz(sola.o, c);
    return borde ? { piezas: [...(v ?? []), borde], anadir: v === null } : solo(v);
  }
  // Con una sola letra dentro ya hay trazados propios para `tan y = g(x)` y `tan x + g(y) = 0`.
  if (letrasDe(sola.o.u).length < 2) return null;
  const periodica = acotada ? null : enRamas(sola);
  if (periodica) return periodica;
  return sola.o.f === "tan" || sola.o.f === "cot" ? solo(sinTangentes(ondas)) : null;
}
