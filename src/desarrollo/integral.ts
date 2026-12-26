import { compilarFuncion } from "../algebra/evaluador";
import { normalizarEntrada } from "../algebra/parser";
import { simboloNodo, type Nodo } from "../algebra/expr/nodo";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { derivada, dividir, esNulo, evaluar, grado, normalizar, productoPol, type Polinomio } from "../math/polinomio";
import { absoluto, CERO, cociente, esCero, iguales, negado, producto, rac, resta, signo, suma, UNO, type Racional } from "../math/racional";
import { constanteExacta } from "../math/simbolico/constanteExacta";
import { derivarExpr } from "../solver/derivar";
import { integrarExpr } from "../solver/integrar";
import type { Regla } from "./contratos";
import { dependeDe, leerNodo, nodoLatex, sinParentesis } from "./escritura";
import {
  constante, eElevado, enteroR, factor, fn, inverso, lnDe, nodoDe, nodoPolinomio, NUMERO, polinomioDe, por, productoDe, racionalDe, sumaDe, sumandos, UNIDAD, veces, X,
  type Producto,
} from "./producto";

/** `coef·hecho` ya integrado, o `coef·∫pendiente dx`. */
interface Termino { readonly coef: Producto; readonly hecho?: Producto; readonly pendiente?: Producto }
interface Avance { readonly terminos: readonly Termino[]; readonly formulas: readonly string[]; readonly reglas?: readonly Regla[] }
export interface Vuelta { readonly tex: string; readonly formulas: readonly string[]; readonly reglas?: readonly Regla[] }
export interface Primitiva { readonly F: Nodo; readonly vueltas: readonly Vuelta[] }

const MAX_VUELTAS = 14, MAX_TERMINOS = 14, MEDIO = rac(1n, 2n), DOS = enteroR(2), MENOS = negado(UNO);
const hecho = (p: Producto, coef = UNIDAD): Termino => ({ coef, hecho: p });
const pendiente = (p: Producto, coef = UNIDAD): Termino => ({ coef, pendiente: p });
const tex = (n: Nodo | Producto): string => nodoLatex("fs" in n ? nodoDe(n as Producto) : n as Nodo);
const agrupada = (s: string): string => /^[a-z]$/.test(s) ? s : `\\left(${s}\\right)`;
const uno = (p: Producto): readonly [Nodo, Racional] | null => { if (p.fs.size !== 1) return null; const [f] = p.fs.values(); return [f.base, f.exp]; };
const sinUno = (p: Producto, clave: string): Producto => ({ k: p.k, fs: new Map([...p.fs].filter(([c]) => c !== clave)) });

const derivadas = new Map<string, Producto | null>();
function derivar(u: Nodo): Producto | null {
  const c = u.toString();
  if (!derivadas.has(c)) {
    if (derivadas.size > 200) derivadas.clear();
    const p = polinomioDe(u), d = p ? null : derivarExpr(c)?.replace(/^dom\((.*),\s*x\)$/, "$1");
    derivadas.set(c, p ? productoDe(nodoPolinomio(derivada(p))) : d && !/dom\(|potencia/.test(d) ? productoDe(leerNodo(d)) : null);
  }
  return derivadas.get(c) ?? null;
}
const PUNTOS = [-2.37, -1.41, -0.77, -0.29, 0.23, 0.61, 0.89, 1.37, 2.71, 4.13];
/** `a/b` si es un número racional sencillo en todos los puntos donde existen los dos. */
function razon(a: Producto, b: Producto): Racional | null {
  const directo = por(a, inverso(b));
  if (directo.fs.size === 0) return directo.k;
  const f = compilarFuncion(nodoDe(directo).toString(), "x"), vs = PUNTOS.map((x) => f(x)).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (vs.length < 3 || vs.some((v) => Math.abs(v - vs[0]) > 1e-9 * (1 + Math.abs(vs[0])))) return null;
  for (let d = 1; d <= 60; d++) if (Math.abs(vs[0] * d - Math.round(vs[0] * d)) < 1e-9 * d) return rac(BigInt(Math.round(vs[0] * d)), BigInt(d));
  return null;
}
const lineal = (u: Nodo): { a: Racional; b: Racional } | null => {
  const p = polinomioDe(u);
  return p && grado(p) === 1 ? { a: p[1], b: p[0] ?? CERO } : null;
};
const funcion = (n: Nodo, ...nombres: string[]): Nodo | null => n.type === "FunctionNode" && nombres.includes(n.fn.name) && (n.args.length === 1 || (n.fn.name === "log" && n.args[1]?.name === "e")) ? sinParentesis(n.args[0]) : null;
const exponenteDe = (n: Nodo): { base: Nodo; e: Nodo } | null =>
  n.type === "OperatorNode" && n.op === "^" && !dependeDe(n.args[0]) && dependeDe(n.args[1]) ? { base: sinParentesis(n.args[0]), e: sinParentesis(n.args[1]) } : null;
const absoluta = (u: Nodo): Nodo => {
  const p = polinomioDe(u), siempre = p && grado(p) === 2 && signo(p[2]) > 0 && signo(resta(producto(p[1], p[1]), producto(enteroR(4), producto(p[0], p[2])))) < 0;
  return siempre || exponenteDe(u) || (funcion(u, "cosh") !== null) ? u : fn("abs", u);
};

/** Una fila de la tabla: `∫ T(u)·u′ dx = G(u)`, con `u` escrita en la regla. */
interface Fila { readonly u: Nodo; readonly G: Producto; readonly de: string; readonly a: string }
function enTabla(base: Nodo, exp: Racional): Fila[] {
  const filas: Fila[] = [], ln = (u: Nodo): Producto => factor(lnDe(absoluta(u)));
  if (iguales(exp, UNO)) {
    const simples: [string, (u: Nodo) => Producto, string, string][] = [
      ["sin", (u) => veces(factor(fn("cos", u)), MENOS), "\\sin ·", "-\\cos ·"], ["cos", (u) => factor(fn("sin", u)), "\\cos ·", "\\sin ·"],
      ["tan", (u) => veces(ln(fn("cos", u)), MENOS), "\\tan ·", "-\\ln\\left|\\cos ·\\right|"], ["cot", (u) => ln(fn("sin", u)), "\\cot ·", "\\ln\\left|\\sin ·\\right|"],
      ["sec", (u) => ln(sumaDe([factor(fn("sec", u)), factor(fn("tan", u))])), "\\sec ·", "\\ln\\left|\\sec ·+\\tan ·\\right|"],
      ["csc", (u) => veces(ln(sumaDe([factor(fn("csc", u)), factor(fn("cot", u))])), MENOS), "\\csc ·", "-\\ln\\left|\\csc ·+\\cot ·\\right|"],
      ["sinh", (u) => factor(fn("cosh", u)), "\\sinh ·", "\\cosh ·"], ["cosh", (u) => factor(fn("sinh", u)), "\\cosh ·", "\\sinh ·"], ["tanh", (u) => ln(fn("cosh", u)), "\\tanh ·", "\\ln\\cosh ·"],
    ];
    for (const [f, G, de, a] of simples) { const u = funcion(base, f); if (u) filas.push({ u, G: G(u), de, a }); }
    const q = exponenteDe(base);
    if (q) filas.push(q.base.name === "e" ? { u: q.e, G: factor(base), de: "e^{·}", a: "e^{·}" } : { u: q.e, G: por(factor(base), inverso(factor(lnDe(q.base)))), de: "a^{·}", a: "\\frac{a^{·}}{\\ln a}" });
  }
  if (iguales(exp, DOS) || iguales(exp, enteroR(-2))) {
    const directa = signo(exp) > 0, sec = funcion(base, directa ? "sec" : "cos"), csc = funcion(base, directa ? "csc" : "sin");
    if (sec) filas.push({ u: sec, G: factor(fn("tan", sec)), de: "\\sec^{2} ·", a: "\\tan ·" });
    if (csc) filas.push({ u: csc, G: veces(factor(fn("cot", csc)), MENOS), de: "\\csc^{2} ·", a: "-\\cot ·" });
  }
  const dentro = sinParentesis(base);
  filas.push(iguales(exp, MENOS)
    ? { u: dentro, G: ln(dentro), de: "\\frac{1}{·}", a: "\\ln\\left|·\\right|" }
    : { u: dentro, G: veces(factor(dentro, suma(exp, UNO)), cociente(UNO, suma(exp, UNO))), de: "·^{n}", a: "\\frac{·^{n+1}}{n+1}" });
  if (iguales(exp, MENOS) || iguales(exp, negado(MEDIO))) filas.push(...cuadraticas(dentro, exp));
  return filas;
}
/** `1/(u²+a²)` y `1/√(a²−u²)`, con `u²` escrito como cuadrado de algo que no es un polinomio. */
function cuadraticas(suma2: Nodo, exp: Racional): Fila[] {
  const ts = sumandos(suma2);
  if (ts.length !== 2 || polinomioDe(suma2)) return [];
  const k = ts.map((t) => constanteExacta(t.n)), i = k.findIndex((q) => q !== null), c = k[i];
  if (!c || i < 0 || !iguales(producto(c, ts[i].k), UNO)) return [];
  const otro = ts[1 - i], p = productoDe(otro.n), f = uno(p);
  if (!f || !iguales(p.k, UNO)) return [];
  const e = exponenteDe(f[0]), raiz = e && iguales(f[1], UNO) ? (() => { const m = productoDe(e.e); return m.k.n % 2n === 0n ? eElevado(nodoDe(veces(m, MEDIO))) : null; })() : iguales(f[1], DOS) ? f[0] : null;
  if (!raiz) return [];
  if (iguales(exp, MENOS) && signo(otro.k) > 0 && iguales(otro.k, UNO)) return [{ u: raiz, G: factor(fn("atan", raiz)), de: "\\frac{1}{1+·^{2}}", a: "\\arctan ·" }];
  if (!iguales(exp, MENOS) && iguales(otro.k, MENOS)) return [{ u: raiz, G: factor(fn("asin", raiz)), de: "\\frac{1}{\\sqrt{1-·^{2}}}", a: "\\arcsin ·" }];
  return [];
}
const deTabla = (de: string, a: string, u: Nodo, du: Producto): string[] => {
  const v = u.name === "x" ? "x" : "u", pon = (s: string): string => s.replace(/\\([a-z]+) ·/g, `\\$1 ${v}`).replace(/·/g, v);
  if (v === "x") return [`\\int ${pon(de)}\\,dx=${pon(a)}`];
  return [`\\int ${pon(de)}\\,u'\\,dx=${pon(a)}`, `u=${tex(u)},\\ u'=${tex(du)}`];
};

/** `∫ T(u)·u′ dx`: una fila de la tabla en `u = g(x)`, con el resto igual a `u′` salvo un número. */
function porTabla(h: Producto): Avance | null {
  const candidatas: { f: Fila; k: Racional; du: Producto; orden: number }[] = [];
  for (const [c, { base, exp }] of h.fs) {
    const resto = sinUno(h, c);
    for (const f of enTabla(base, exp)) {
      if (f.u.name === "x" && resto.fs.size > 0) continue;
      const du = derivar(f.u);
      if (!du || esCero(du.k)) continue;
      const l = lineal(f.u), k = l && resto.fs.size === 0 ? cociente(UNO, l.a) : l ? null : razon(resto, du);
      if (k && !esCero(k)) candidatas.push({ f, k, du, orden: f.u.name === "x" ? 0 : l ? 1 : f.de === "·^{n}" ? 3 : 2 });
    }
    if (iguales(exp, UNO)) continue;
    const du = derivar(base), k = du && !esCero(du.k) && base.name !== "x" && exp.d === 1n && signo(exp) > 0 ? razon(sinUno(h, c), por(factor(base, resta(exp, UNO)), du)) : null;
    if (k && exp.n === 2n && du) candidatas.push({ f: { u: base, G: veces(factor(base, DOS), MEDIO), de: "·", a: "\\frac{·^{2}}{2}" }, k, du, orden: 4 });
  }
  const mejor = candidatas.sort((a, b) => a.orden - b.orden)[0];
  if (!mejor) return null;
  const { f, k, du } = mejor;
  return { terminos: [hecho(veces(f.G, k))], formulas: deTabla(f.de, f.a, f.u, du) };
}

const primitivo = (p: Polinomio): Polinomio => {
  const d = p.reduce((m, k) => m * k.d, 1n), ns = p.map((k) => k.n * (d / k.d)), mcd = (a: bigint, b: bigint): bigint => b === 0n ? (a < 0n ? -a : a) : mcd(b, a % b);
  const g = ns.reduce(mcd, 0n) * (ns[ns.length - 1] < 0n ? -1n : 1n);
  return ns.map((n) => rac(n / g));
};
/** `Q` como producto de lineales y cuadráticas irreducibles con coeficientes enteros. */
function factorizar(Q: Polinomio): { f: Polinomio; n: number }[] | null {
  const r: { f: Polinomio; n: number }[] = [];
  let q = primitivo(normalizar(Q));
  const meter = (f: Polinomio): void => { const igual = r.find((g) => g.f.length === f.length && g.f.every((k, i) => iguales(k, f[i]))); if (igual) igual.n++; else r.push({ f, n: 1 }); };
  while (grado(q) > 0) {
    if (esCero(q[0])) { meter([CERO, UNO]); q = normalizar(q.slice(1)); continue; }
    const c = absoluto(q[0]).n, a = q[q.length - 1].n;
    if (c > 100000n || a > 2000n) return null;
    let raiz: Racional | null = null;
    for (let d = 1n; d <= a && !raiz; d++) if (a % d === 0n) for (let n = 1n; n <= c && !raiz; n++) if (c % n === 0n) for (const s of [1n, -1n]) if (esCero(evaluar(q, rac(s * n, d)))) { raiz = rac(s * n, d); break; }
    if (raiz) { const f = [rac(-raiz.n), rac(raiz.d)]; meter(f); q = primitivo(dividir(q, f).coc); continue; }
    if (grado(q) !== 2 || signo(resta(producto(q[1], q[1]), producto(enteroR(4), producto(q[0], q[2])))) > 0) return null;
    meter(q); break;
  }
  return r;
}
function resolverLineal(m: Racional[][]): Racional[] | null {
  const n = m.length;
  for (let c = 0; c < n; c++) {
    const p = m.findIndex((f, i) => i >= c && !esCero(f[c]));
    if (p < 0) return null;
    [m[c], m[p]] = [m[p], m[c]];
    const inv = cociente(UNO, m[c][c]);
    m[c] = m[c].map((v) => producto(v, inv));
    m.forEach((f, i) => { if (i !== c && !esCero(f[c])) { const k = f[c]; m[i] = f.map((v, j) => resta(v, producto(k, m[c][j]))); } });
  }
  return m.map((f) => f[n]);
}
const pot = (p: Polinomio, n: number): Polinomio => Array.from({ length: n }).reduce<Polinomio>((r) => productoPol(r, p), [UNO]);
const cocientePol = (P: Polinomio, Q: Polinomio, n = 1): Producto => por(productoDe(nodoPolinomio(P)), factor(nodoPolinomio(Q), enteroR(-n)));

function racional(h: Producto): Avance | null {
  const r = racionalDe(h);
  if (!r || grado(r.Q) < 1) return null;
  const { P, Q } = r;
  if (grado(P) >= grado(Q)) {
    const { coc, resto } = dividir(P, Q);
    const ts = [...coc.map((k, i) => veces(factor(X, enteroR(i)), k)).reverse(), ...(esNulo(resto) ? [] : [cocientePol(resto, Q)])].filter((p) => !esCero(p.k));
    return { terminos: ts.map((p) => pendiente(p)), reglas: ["division"], formulas: [`${tex(h)}=${nodoLatex(sumaDe(ts))}`] };
  }
  const fs = factorizar(Q);
  if (!fs) return null;
  if (fs.length === 1 && fs[0].n === 1 && grado(fs[0].f) === 2) return cuadratica(P, Q);
  if (fs.some(({ f, n }) => grado(f) === 2 && n > 1)) return null;
  const base: { num: Polinomio; f: Polinomio; n: number }[] = fs.flatMap(({ f, n }) => grado(f) === 2 ? [{ num: [CERO, UNO], f, n: 1 }, { num: [UNO], f, n: 1 }] : Array.from({ length: n }, (_, i) => ({ num: [UNO], f, n: i + 1 })));
  const columnas = base.map(({ num, f, n }) => dividir(productoPol(num, Q), pot(f, n)).coc), N = grado(Q);
  const xs = resolverLineal(Array.from({ length: N }, (_, i) => [...columnas.map((c) => c[i] ?? CERO), P[i] ?? CERO]));
  if (!xs) return null;
  const ts: Producto[] = [];
  for (let i = 0; i < base.length; i++) {
    const { f, n } = base[i];
    if (grado(f) === 2) { const num = normalizar([xs[i + 1], xs[i]]); if (!esNulo(num)) ts.push(cocientePol(num, f)); i++; }
    else if (!esCero(xs[i])) ts.push(veces(factor(nodoPolinomio(f), enteroR(-n)), xs[i]));
  }
  if (ts.length === 0 || (ts.length === 1 && base.length === 1)) return null;
  return { terminos: ts.map((p) => pendiente(p)), reglas: ["fraccionesSimples"], formulas: [`${tex(h)}=${nodoLatex(sumaDe(ts))}`] };
}
/** `(αx+β)/(ax²+bx+c)` sin raíces reales: la parte de `Q′/Q` y un arco tangente. */
function cuadratica(P: Polinomio, Q: Polinomio): Avance {
  const [c, b, a] = Q, k = cociente(P[1] ?? CERO, producto(DOS, a)), resto = resta(P[0] ?? CERO, producto(k, b));
  const log = por(productoDe(nodoPolinomio(derivada(Q))), factor(nodoPolinomio(Q), MENOS));
  if (!esCero(k)) {
    const ts = [veces(log, k), ...(esCero(resto) ? [] : [veces(factor(nodoPolinomio(Q), MENOS), resto)])];
    return { terminos: ts.map((p) => pendiente(p)), reglas: ["identidad"], formulas: [`${tex(cocientePol(P, Q))}=${nodoLatex(sumaDe(ts))}`] };
  }
  const h = cociente(b, producto(DOS, a)), a2 = resta(cociente(c, a), producto(h, h)), u = nodoPolinomio([h, UNO]), radio = raizNodo(a2);
  const G = por(inverso(radio), factor(fn("atan", nodoDe(por(productoDe(u), inverso(radio))))));
  const cuadrado = esCero(h) ? "" : `${nodoLatex(nodoPolinomio(Q))}=${iguales(a, UNO) ? "" : tex(NUMERO(a))}${iguales(a, UNO) ? "" : "\\left["}${agrupada(nodoLatex(u))}^{2}+${tex(NUMERO(a2))}${iguales(a, UNO) ? "" : "\\right]"}`;
  return {
    terminos: [hecho(veces(G, cociente(resto, a)))], ...(cuadrado ? { reglas: ["completarCuadrado"] as const } : {}),
    formulas: [...(cuadrado ? [cuadrado] : []), iguales(a2, UNO) && esCero(h) ? "\\int \\frac{1}{x^{2}+1}\\,dx=\\arctan x" : `\\int \\frac{u'}{u^{2}+a^{2}}\\,dx=\\frac{1}{a}\\arctan\\frac{u}{a}`, ...(esCero(h) ? [] : [`u=${nodoLatex(u)}`]), ...(iguales(a2, UNO) ? [] : [`a=${tex(radio)}`])],
  };
}
/** `√q` con el cuadrado fuera: `√12` es `2√3`. */
function raizNodo(q: Racional): Producto {
  let n = q.n * q.d, fuera = 1n;
  for (let p = 2n; p * p <= n && p < 2000n; p++) while (n % (p * p) === 0n) { n /= p * p; fuera *= p; }
  return veces(n === 1n ? UNIDAD : factor(leerNodo(String(n)), MEDIO), rac(fuera, q.d));
}

const escritaU = (f: string, u: Nodo): Producto => factor(fn(f, u));
const doble = (u: Nodo, k: number): Nodo => { const p = polinomioDe(u); return p ? nodoPolinomio(p.map((c) => producto(c, enteroR(k)))) : nodoDe(veces(productoDe(u), enteroR(k))); };
/** Potencias de una misma función trigonométrica o el producto `sin^m·cos^n`. */
function trigonometrica(h: Producto): Avance | null {
  const f = uno(h);
  if (f && f[1].d === 1n && f[1].n >= 2n && f[1].n <= 12n) {
    const n = Number(f[1].n), s = funcion(f[0], "sin"), c = funcion(f[0], "cos"), u = s ?? c, t = funcion(f[0], "tan"), ct = funcion(f[0], "cot");
    if (t || ct) {
      const v = (t ?? ct)!, [a, b, ta, tb] = t ? ["tan", "sec", "\\tan", "\\sec"] : ["cot", "csc", "\\cot", "\\csc"];
      return { terminos: [pendiente(por(factor(fn(a, v), enteroR(n - 2)), factor(fn(b, v), DOS))), pendiente(factor(fn(a, v), enteroR(n - 2)), NUMERO(MENOS))], reglas: ["identidad"], formulas: [`${ta}^{2} u=${tb}^{2} u-1`] };
    }
    const l = u && lineal(u);
    if (!u || !l) return null;
    const nombre = s ? "\\sin" : "\\cos";
    if (n === 2) return { terminos: [pendiente(UNIDAD, NUMERO(MEDIO)), pendiente(escritaU("cos", doble(u, 2)), NUMERO(s ? negado(MEDIO) : MEDIO))], reglas: ["identidad"], formulas: [`${nombre}^{2} u=\\frac{1${s ? "-" : "+"}\\cos 2u}{2}`] };
    const G = por(factor(fn(s ? "sin" : "cos", u), enteroR(n - 1)), escritaU(s ? "cos" : "sin", u));
    return {
      terminos: [hecho(veces(G, cociente(s ? MENOS : UNO, producto(l.a, enteroR(n))))), pendiente(factor(f[0], enteroR(n - 2)), NUMERO(rac(BigInt(n - 1), BigInt(n))))],
      formulas: [`\\int ${nombre}^{n} u\\;u'\\,dx=${s ? "-" : ""}\\frac{${nombre}^{n-1} u\\,${s ? "\\cos" : "\\sin"} u}{n}+\\frac{n-1}{n}\\int ${nombre}^{n-2} u\\;u'\\,dx`, `n=${n}`],
    };
  }
  const cuadrado = [...h.fs].find(([, x]) => iguales(x.exp, DOS) && funcion(x.base, "sin", "cos"));
  if (cuadrado && h.fs.size > 1 && polinomioDe(nodoDe(sinUno(h, cuadrado[0])))) {
    const resto = sinUno(h, cuadrado[0]), base = cuadrado[1].base, seno = base.fn.name === "sin";
    return { terminos: [pendiente(resto, NUMERO(MEDIO)), pendiente(por(resto, escritaU("cos", doble(base.args[0], 2))), NUMERO(seno ? negado(MEDIO) : MEDIO))], reglas: ["identidad"], formulas: [`${seno ? "\\sin" : "\\cos"}^{2} u=\\frac{1${seno ? "-" : "+"}\\cos 2u}{2}`] };
  }
  if (h.fs.size !== 2) return null;
  const fs = [...h.fs.values()], sen = fs.find((x) => funcion(x.base, "sin")), cos = fs.find((x) => funcion(x.base, "cos"));
  if (!sen || !cos || sen.base.args[0].toString() !== cos.base.args[0].toString() || [sen, cos].some((x) => x.exp.d !== 1n || x.exp.n < 1n || x.exp.n > 8n)) return null;
  const u = sinParentesis(sen.base.args[0]), m = Number(sen.exp.n), n = Number(cos.exp.n);
  const impar = n % 2 === 1 ? { f: "cos", g: "sin", n, otro: m, de: "\\cos^{2} u=1-\\sin^{2} u" } : m % 2 === 1 ? { f: "sin", g: "cos", n: m, otro: n, de: "\\sin^{2} u=1-\\cos^{2} u" } : null;
  if (impar) return {
    terminos: [pendiente(por(factor(fn(impar.g, u), enteroR(impar.otro)), factor(fn(impar.f, u), enteroR(impar.n - 2)))), pendiente(por(factor(fn(impar.g, u), enteroR(impar.otro + 2)), factor(fn(impar.f, u), enteroR(impar.n - 2))), NUMERO(MENOS))],
    reglas: ["identidad"], formulas: [impar.de],
  };
  return {
    terminos: [pendiente(por(factor(fn("sin", u), enteroR(m)), factor(fn("cos", u), enteroR(n - 2)))), pendiente(por(factor(fn("sin", u), enteroR(m + 2)), factor(fn("cos", u), enteroR(n - 2))), NUMERO(MENOS))],
    reglas: ["identidad"], formulas: ["\\cos^{2} u=1-\\sin^{2} u"],
  };
}

function porPartes(h: Producto): Avance | null {
  const fs = [...h.fs].map(([c, f]) => ({ c, ...f }));
  const algebraico = (p: Producto): boolean => [...p.fs.values()].every((f) => f.base.name === "x" || polinomioDe(f.base) !== null && f.exp.d === 1n && signo(f.exp) > 0);
  let u: Producto | null = null, dv: Producto | null = null, v: Producto | null = null;
  const inversa = fs.find((f) => f.exp.d === 1n && f.exp.n > 0n && ((funcion(f.base, "log", "atan", "asin", "acos") !== null)));
  if (inversa) {
    const resto = sinUno(h, inversa.c), p = polinomioDe(nodoDe(resto)), x = uno(resto);
    if (inversa.exp.n > 1n && funcion(inversa.base, "log") === null) return null;
    u = factor(inversa.base, inversa.exp); dv = resto;
    if (resto.fs.size === 0) v = factor(X);
    else if (x && x[0].name === "x" && !iguales(x[1], MENOS)) v = veces(factor(X, suma(x[1], UNO)), cociente(UNO, suma(x[1], UNO)));
    else if (p) v = factor(nodoPolinomio([CERO, ...p.map((k, i) => cociente(k, enteroR(i + 1)))]));
  } else {
    const t = fs.find((f) => {
      const q = exponenteDe(f.base), w = iguales(f.exp, UNO) ? q?.e ?? funcion(f.base, "sin", "cos", "sinh", "cosh") : iguales(f.exp, DOS) ? funcion(f.base, "sec", "csc") : null;
      return w && lineal(w) && algebraico(sinUno(h, f.c)) && polinomioDe(nodoDe(sinUno(h, f.c)));
    });
    if (!t || fs.length < 2) return null;
    u = sinUno(h, t.c); dv = factor(t.base, t.exp);
    const g = porTabla(dv)?.terminos[0]; v = g?.hecho ?? null;
  }
  const du = u && derivar(nodoDe(u));
  if (!u || !dv || !v || !du) return null;
  const queda = por(v, du), partes = [...queda.fs.values()].length === 0 ? pendiente(UNIDAD, NUMERO(negado(queda.k))) : pendiente({ k: UNO, fs: queda.fs }, NUMERO(negado(queda.k)));
  return { terminos: [hecho(por(u, v)), partes], reglas: ["porPartes"], formulas: ["\\int u\\,v'\\,dx=u\\,v-\\int u'\\,v\\,dx", `u=${tex(u)},\\ v'=${tex(dv)},\\ v=${tex(v)}`] };
}
/** `e^{ax}·sin bx`: dos veces por partes devuelve la misma integral; se da ya despejada. */
function ciclica(h: Producto): Avance | null {
  if (h.fs.size !== 2) return null;
  const bases = [...h.fs.values()];
  if (bases.some((f) => !iguales(f.exp, UNO))) return null;
  const e = bases.map((f) => exponenteDe(f.base)).find((q) => q?.base.name === "e"), t = bases.find((f) => funcion(f.base, "sin", "cos"));
  const a = e && lineal(e.e)?.a, w = t && sinParentesis(t.base.args[0]), b = w && lineal(w)?.a;
  if (!a || !b || !w || !t) return null;
  const s = t.base.fn.name === "sin", n = suma(producto(a, a), producto(b, b));
  const dentro = s ? [veces(escritaU("sin", w), a), veces(escritaU("cos", w), negado(b))] : [veces(escritaU("cos", w), a), veces(escritaU("sin", w), b)];
  return {
    terminos: [hecho(veces(por(factor(eElevado(e!.e)), factor(sumaDe(dentro))), cociente(UNO, n)))], reglas: ["porPartes"],
    formulas: [s ? "\\int e^{ax}\\sin bx\\,dx=\\frac{e^{ax}\\left(a\\sin bx-b\\cos bx\\right)}{a^{2}+b^{2}}" : "\\int e^{ax}\\cos bx\\,dx=\\frac{e^{ax}\\left(a\\cos bx+b\\sin bx\\right)}{a^{2}+b^{2}}"],
  };
}
/** Raíces de `k ± x²`, sueltas o en el denominador. */
function raizCuadratica(h: Producto): Avance | null {
  const f = uno(h), p = f && polinomioDe(f[0]);
  if (!f || !p || grado(p) !== 2 || !esCero(p[1]) || absoluto(f[1]).d !== 2n || absoluto(f[1]).n !== 1n) return null;
  const m = absoluto(p[2]), b = raizNodo(m), arriba = signo(f[1]) > 0, c = p[0], x = factor(X), bx = por(b, x);
  const menosX = signo(p[2]) < 0, R = factor(f[0], MEDIO);
  if (menosX && signo(c) <= 0) return null;
  if (!menosX && esCero(c)) return null;
  const G = menosX
    ? por(factor(fn("asin", nodoDe(por(bx, inverso(raizNodo(c)))))), inverso(b))
    : por(factor(lnDe(signo(c) > 0 ? sumaDe([bx, R]) : fn("abs", sumaDe([bx, R])))), inverso(b));
  const letra = menosX ? "a^{2}-x^{2}" : signo(c) > 0 ? "x^{2}+a^{2}" : "x^{2}-a^{2}", g = menosX ? "\\arcsin\\frac{x}{a}" : "\\ln\\left|x+\\sqrt{·}\\right|".replace("·", letra);
  const signoC = menosX || signo(c) > 0 ? "+" : "-";
  return {
    terminos: arriba ? [hecho(veces(por(x, R), MEDIO)), hecho(veces(G, producto(c, MEDIO)))] : [hecho(G)],
    formulas: [arriba ? `\\int \\sqrt{${letra}}\\,dx=\\frac{x}{2}\\sqrt{${letra}}${signoC}\\frac{a^{2}}{2}${g}` : `\\int \\frac{1}{\\sqrt{${letra}}}\\,dx=${g}`],
  };
}
/** `x·√(x+1)`: el polinomio se reescribe en potencias de lo que está bajo la raíz. */
function enPotenciasDe(h: Producto): Avance | null {
  const r = [...h.fs].find(([, f]) => f.exp.d !== 1n && lineal(f.base) && f.base.name !== "x"), p = r && polinomioDe(nodoDe(sinUno(h, r[0])));
  if (!r || !p || h.fs.size < 2) return null;
  const u = polinomioDe(r[1].base)!, ks: Racional[] = [];
  for (let q: Polinomio = p; !esNulo(q);) { const { coc, resto } = dividir(q, u); ks.push(resto[0] ?? CERO); q = coc; }
  const ts = ks.map((k, i) => veces(factor(r[1].base, enteroR(i)), k)).reverse().filter((t) => !esCero(t.k));
  return { terminos: ts.map((t) => pendiente(por(t, factor(r[1].base, r[1].exp)))), reglas: ["identidad"], formulas: [`u=${tex(r[1].base)},\\ x=${tex(veces(factor(sumaDe([factor(simboloNodo("u")), NUMERO(negado(u[0] ?? CERO))])), cociente(UNO, u[1])))}`] };
}
/** `1/(u²+a²)ⁿ`: baja un grado cada vez hasta el arco tangente. */
function potenciaCuadratica(h: Producto): Avance | null {
  const f = uno(h), q = f && polinomioDe(f[0]), n = f ? -Number(f[1].n) : 0;
  if (!f || !q || f[1].d !== 1n || n < 2 || n > 6 || grado(q) !== 2 || !iguales(q[2], UNO)) return null;
  const m = producto(q[1], MEDIO), a2 = resta(q[0], producto(m, m)), k = producto(enteroR(2 * (n - 1)), a2);
  if (signo(a2) <= 0) return null;
  const u = nodoPolinomio([m, UNO]);
  return {
    terminos: [hecho(veces(por(productoDe(u), factor(f[0], enteroR(1 - n))), cociente(UNO, k))), pendiente(factor(f[0], enteroR(1 - n)), NUMERO(cociente(enteroR(2 * n - 3), k)))],
    formulas: ["\\int \\frac{u'}{\\left(u^{2}+a^{2}\\right)^{n}}\\,dx=\\frac{u}{2\\left(n-1\\right)a^{2}\\left(u^{2}+a^{2}\\right)^{n-1}}+\\frac{2n-3}{2\\left(n-1\\right)a^{2}}\\int \\frac{u'}{\\left(u^{2}+a^{2}\\right)^{n-1}}\\,dx", `u=${tex(u)},\\ a^{2}=${tex(NUMERO(a2))},\\ n=${n}`],
  };
}
const esSuma = (n: Nodo): boolean => sumandos(n).length > 1;
function desarrollar(h: Producto): Avance | null {
  const p = polinomioDe(nodoDe(h));
  if (p && h.fs.size > 0 && !(h.fs.size === 1 && uno(h)![0].name === "x"))
    return { terminos: p.map((k, i) => pendiente(factor(X, enteroR(i)), NUMERO(k))).reverse().filter((t) => !esCero(t.coef.k)), reglas: ["desarrollar"], formulas: [] };
  for (const [c, f] of h.fs) {
    if (!esSuma(f.base) || f.exp.d !== 1n || f.exp.n < 1n || f.exp.n > 4n) continue;
    const resto = por(sinUno(h, c), factor(f.base, resta(f.exp, UNO)));
    return { terminos: sumandos(f.base).map(({ k, n }) => pendiente(veces(por(productoDe(n), resto), k))), reglas: ["desarrollar"], formulas: [] };
  }
  return null;
}
function delMotor(h: Producto): Avance | null {
  const F = integrarExpr(nodoDe(h).toString());
  return F ? { terminos: [hecho(productoDe(leerNodo(F)))], reglas: ["primitiva"], formulas: [] } : null;
}

const mismo = (a: Avance, h: Producto): boolean => a.terminos.length === 1 && a.terminos[0].pendiente !== undefined && tex(a.terminos[0].pendiente) === tex(h);
function regla(h: Producto, conMotor: boolean): Avance | null {
  if (h.fs.size === 0) return { terminos: [hecho(veces(factor(X), h.k))], formulas: ["\\int c\\,dx=c\\,x"] };
  for (const r of [porTabla, racional, desarrollarPolinomio, trigonometrica, raizCuadratica, enPotenciasDe, potenciaCuadratica, porPartes, ciclica, desarrollar, ...(conMotor ? [delMotor] : [])]) {
    const a = r(h);
    if (a && !mismo(a, h)) return a;
  }
  return null;
}
const desarrollarPolinomio = (h: Producto): Avance | null => polinomioDe(nodoDe(h)) ? desarrollar(h) : null;

/** Saca de la integral lo que no depende de `x` y separa las sumas. */
function repartir(t: Termino): Termino[] {
  if (!t.pendiente) return [t];
  const f = uno(t.pendiente);
  if (f && iguales(f[1], UNO) && esSuma(f[0])) return sumandos(f[0]).flatMap(({ k, n }) => repartir(pendiente(veces(productoDe(n), producto(k, t.pendiente!.k)), t.coef)));
  const [fijo, movil] = constante(t.pendiente);
  return [pendiente(movil, por(t.coef, fijo))];
}
/** Junta los términos iguales: `x − x/2` es `x/2`. */
function reunir(ts: readonly Termino[]): Termino[] {
  const r = new Map<string, Termino>();
  ts.forEach((t) => {
    const base = t.hecho ? por(t.coef, t.hecho) : t.coef, clave = `${t.hecho ? "F" : "I"}${[...base.fs].map(([c, f]) => `${c}^${f.exp.n}/${f.exp.d}`).sort().join("*")}|${t.pendiente ? tex(t.pendiente) : ""}`, previo = r.get(clave);
    const k = suma(base.k, previo ? (previo.hecho ?? previo.coef).k : CERO), junto = { k, fs: base.fs };
    r.set(clave, t.hecho ? hecho(junto) : pendiente(t.pendiente!, junto));
  });
  return [...r.values()].filter((t) => !esCero((t.hecho ?? t.coef).k));
}
function escribir(ts: readonly Termino[], x: string): string {
  if (ts.length === 0) return "0";
  return ts.map((t, i) => {
    const p = t.hecho ?? t.coef, positivo = { k: absoluto(p.k), fs: p.fs }, n = nodoLatex(nodoDe(positivo), { x });
    const cuerpo = t.pendiente ? `${iguales(positivo.k, UNO) && p.fs.size === 0 ? "" : n}\\int ${t.pendiente.fs.size === 0 ? "" : `${enIntegral(t.pendiente, x)}\\,`}d${x}` : n;
    return `${signo(p.k) < 0 ? "-" : i ? "+" : ""}${cuerpo}`;
  }).join("");
}
const enIntegral = (p: Producto, x: string): string => { const n = nodoDe(p), s = nodoLatex(n, { x }); return esSuma(n) ? `\\left(${s}\\right)` : s; };

/** `F′ = f` donde las dos existen: ningún desarrollo sale de aquí sin pasar por esta cuenta. */
export function esPrimitiva(F: Nodo, f: string, extra: readonly number[] = []): boolean {
  const g = compilarFuncion(F.toString(), "x"), h = compilarFuncion(f, "x");
  let bien = 0;
  for (const x of [...PUNTOS, ...extra]) {
    const e = 1e-4 * (1 + Math.abs(x)), [m2, m1, p1, p2, y] = [g(x - 2 * e), g(x - e), g(x + e), g(x + 2 * e), h(x)].map((v) => typeof v === "number" ? v : NaN);
    const d = (m2 - 8 * m1 + 8 * p1 - p2) / (12 * e);
    if (!Number.isFinite(d) || !Number.isFinite(y)) continue;
    if (Math.abs(d - y) > 1e-5 * (1 + Math.abs(y))) return false;
    bien++;
  }
  return bien >= 2;
}

/** Una primitiva regla a regla, o `null` si estas reglas no llegan. */
export function integrarPorPasos(integrando: string, { x = "x", conMotor = false, muestras = [] as readonly number[] } = {}): Primitiva | null {
  const norm = insertarProductoImplicito(normalizarEntrada(integrando)), vueltas: Vuelta[] = [];
  if (/dom\(|D\(/.test(norm)) return null;
  let ts = [pendiente(productoDe(leerNodo(norm)))];
  const partidos = reunir(ts.flatMap(repartir));
  if (escribir(partidos, x) !== escribir(ts, x)) {
    const formulas = [...(partidos.length > 1 ? ["\\int\\left(f\\pm g\\right)dx=\\int f\\,dx\\pm\\int g\\,dx"] : []), ...(partidos.some((t) => !iguales(absoluto(t.coef.k), UNO) || t.coef.fs.size > 0) ? ["\\int c\\,f\\,dx=c\\int f\\,dx"] : [])];
    vueltas.push({ tex: escribir(partidos, x), formulas });
  }
  ts = partidos;
  while (ts.some((t) => t.pendiente)) {
    if (vueltas.length > MAX_VUELTAS || ts.length > MAX_TERMINOS) return null;
    const formulas = new Set<string>(), reglas = new Set<Regla>(), nuevos: Termino[] = [];
    for (const t of ts) {
      if (!t.pendiente) { nuevos.push(t); continue; }
      const a = regla(t.pendiente, conMotor);
      if (!a) return null;
      a.formulas.forEach((f) => formulas.add(f)); a.reglas?.forEach((r) => reglas.add(r));
      for (const n of a.terminos) nuevos.push(...repartir({ ...n, coef: por(t.coef, n.coef) }));
    }
    ts = reunir(nuevos);
    vueltas.push({ tex: escribir(ts, x), formulas: [...formulas], ...(reglas.size ? { reglas: [...reglas] } : {}) });
  }
  const F = sumaDe(ts.map((t) => t.hecho!));
  return esPrimitiva(F, norm, muestras) ? { F, vueltas } : null;
}
