import { constNodo, funcNodo, opNodo, simboloNodo, type Nodo } from "../algebra/expr/nodo";
import { grado, NULO, normalizar, productoPol, sumaPol, escalarPol, type Polinomio } from "../math/polinomio";
import { absoluto, CERO, cociente, esCero, iguales, negado, potencia, producto, rac, signo, suma, UNO, type Racional } from "../math/racional";
import { constanteExacta } from "../math/simbolico/constanteExacta";
import { dependeDe, sinParentesis } from "./escritura";

/** `k·∏ base^exp`: la forma en que se multiplican, se cancelan y se escriben los factores. */
export interface Producto { readonly k: Racional; readonly fs: ReadonlyMap<string, { readonly base: Nodo; readonly exp: Racional }> }

export const NUMERO = (k: Racional): Producto => ({ k, fs: new Map() });
export const UNIDAD = NUMERO(UNO);
export const enteroR = (n: number): Racional => rac(BigInt(n));
export const X: Nodo = simboloNodo("x");
export const numero = (q: Racional): Nodo => {
  const n = constNodo(Number(absoluto(q).n)), r = q.d === 1n ? n : opNodo("/", "divide", [n, constNodo(Number(q.d))]);
  return signo(q) < 0 ? opNodo("-", "unaryMinus", [r]) : r;
};
export const fn = (f: string, u: Nodo): Nodo => funcNodo(simboloNodo(f), [u]);
export const lnDe = (u: Nodo): Nodo => funcNodo(simboloNodo("log"), [u, simboloNodo("e")]);
export const potenciaDe = (u: Nodo, q: Racional): Nodo =>
  iguales(q, UNO) ? u : iguales(q, rac(1n, 2n)) ? fn("sqrt", u) : opNodo("^", "pow", [u, numero(q)]);
export const eElevado = (u: Nodo): Nodo => opNodo("^", "pow", [simboloNodo("e"), u]);

export const factor = (base: Nodo, exp: Racional = UNO): Producto => esCero(exp) ? UNIDAD : { k: UNO, fs: new Map([[base.toString(), { base, exp }]]) };
export function por(...ps: readonly Producto[]): Producto {
  const fs = new Map<string, { base: Nodo; exp: Racional }>();
  let k = UNO;
  for (const p of ps) {
    k = producto(k, p.k);
    for (const [c, f] of p.fs) {
      const exp = suma(fs.get(c)?.exp ?? CERO, f.exp);
      if (esCero(exp)) fs.delete(c); else fs.set(c, { base: f.base, exp });
    }
  }
  return { k, fs };
}
export const veces = (p: Producto, k: Racional): Producto => ({ k: producto(p.k, k), fs: p.fs });
export const elevar = (p: Producto, n: number): Producto => ({
  k: n < 0 ? cociente(UNO, potencia(p.k, -n)) : potencia(p.k, n), fs: new Map([...p.fs].map(([c, f]) => [c, { base: f.base, exp: producto(f.exp, enteroR(n)) }])),
});
export const inverso = (p: Producto): Producto => elevar(p, -1);

export function productoDe(entrada: Nodo): Producto {
  const n = sinParentesis(entrada), q = constanteExacta(n);
  if (q) return NUMERO(q);
  if (n.type === "OperatorNode") {
    if (n.op === "*") return por(...n.args.map(productoDe));
    if (n.op === "/") return por(productoDe(n.args[0]), inverso(productoDe(n.args[1])));
    if (n.args.length === 1) return n.op === "-" ? veces(productoDe(n.args[0]), negado(UNO)) : productoDe(n.args[0]);
    if (n.op === "^") {
      const e = constanteExacta(n.args[1]);
      if (e && e.d === 1n && absoluto(e).n < 40n) return elevar(productoDe(n.args[0]), Number(e.n));
      if (e) return factor(sinParentesis(n.args[0]), e);
    }
  }
  if (n.type === "FunctionNode") {
    if (n.fn.name === "sqrt") return raizDe(n.args[0], rac(1n, 2n));
    if (n.fn.name === "exp") return factor(eElevado(n.args[0]));
    const k = n.fn.name === "nthRoot" && n.args[1] ? constanteExacta(n.args[1]) : null;
    if (k && k.d === 1n && k.n > 0n) return raizDe(n.args[0], rac(1n, k.n));
  }
  return factor(n);
}
/** `√x³` se lee `x^{3/2}`; con más de un factor el radicando no se parte. */
function raizDe(dentro: Nodo, q: Racional): Producto {
  const p = productoDe(dentro);
  if (p.fs.size !== 1 || !iguales(p.k, UNO)) return factor(sinParentesis(dentro), q);
  const [{ base, exp }] = [...p.fs.values()];
  return exp.d === 1n && exp.n % 2n === 0n ? factor(sinParentesis(dentro), q) : factor(base, producto(exp, q));
}
export function nodoDe(p: Producto): Nodo {
  const peso = (n: Nodo): number => n.type === "SymbolNode" ? (n.name === "x" ? 1 : 0) : n.type === "FunctionNode" ? 3 : 2;
  const fs = [...p.fs.values()].sort((a, b) => peso(a.base) - peso(b.base)), arriba: Nodo[] = [], abajo: Nodo[] = [], { n, d } = absoluto(p.k);
  for (const { base, exp } of fs) (signo(exp) > 0 ? arriba : abajo).push(potenciaDe(base, absoluto(exp)));
  if (n !== 1n || arriba.length === 0) arriba.unshift(constNodo(Number(n)));
  if (d !== 1n) abajo.unshift(constNodo(Number(d)));
  const junta = (ns: Nodo[]): Nodo => ns.length === 1 ? ns[0] : opNodo("*", "multiply", ns);
  const r = abajo.length ? opNodo("/", "divide", [junta(arriba), junta(abajo)]) : junta(arriba);
  return signo(p.k) < 0 ? opNodo("-", "unaryMinus", [r]) : r;
}
export function sumaDe(ps: readonly Producto[]): Nodo {
  const vivos = ps.filter((p) => !esCero(p.k));
  if (vivos.length === 0) return constNodo(0);
  return vivos.slice(1).reduce((s, p) => signo(p.k) < 0
    ? opNodo("-", "subtract", [s, nodoDe(veces(p, negado(UNO)))]) : opNodo("+", "add", [s, nodoDe(p)]), nodoDe(vivos[0]));
}
/** Los sumandos de una suma escrita, con su signo. */
export function sumandos(entrada: Nodo, k: Racional = UNO): { k: Racional; n: Nodo }[] {
  const n = sinParentesis(entrada);
  if (n.type !== "OperatorNode") return [{ k, n }];
  if (n.op === "+") return n.args.flatMap((h) => sumandos(h, k));
  if (n.op === "-") return n.args.length === 1 ? sumandos(n.args[0], negado(k)) : [...sumandos(n.args[0], k), ...sumandos(n.args[1], negado(k))];
  return [{ k, n }];
}

const MAX_GRADO = 12;
export function polinomioDe(entrada: Nodo): Polinomio | null {
  const n = sinParentesis(entrada), q = constanteExacta(n);
  if (q) return normalizar([q]);
  if (n.type === "SymbolNode") return n.name === "x" ? [CERO, UNO] : null;
  if (n.type !== "OperatorNode") return null;
  const a = polinomioDe(n.args[0]);
  if (!a) return null;
  if (n.args.length === 1) return n.op === "-" ? escalarPol(a, negado(UNO)) : a;
  if (n.op === "^") {
    const e = constanteExacta(n.args[1]);
    if (!e || e.d !== 1n || e.n < 0n || Number(e.n) * Math.max(1, grado(a)) > MAX_GRADO) return null;
    let r: Polinomio = [UNO];
    for (let i = 0; i < Number(e.n); i++) r = productoPol(r, a);
    return r;
  }
  if (n.op === "/") { const d = constanteExacta(n.args[1]); return d && !esCero(d) ? escalarPol(a, cociente(UNO, d)) : null; }
  const otros = n.args.slice(1).map(polinomioDe);
  if (otros.some((p) => p === null)) return null;
  const resto = otros as Polinomio[];
  if (n.op === "+") return resto.reduce(sumaPol, a);
  if (n.op === "-") return sumaPol(a, escalarPol(resto[0], negado(UNO)));
  return n.op === "*" ? resto.reduce(productoPol, a) : null;
}
export const nodoPolinomio = (p: Polinomio): Nodo =>
  sumaDe(normalizar(p).map((k, i) => veces(factor(X, enteroR(i)), k)).reverse());

/** Numerador y denominador, si los dos son polinomios. */
export function racionalDe(p: Producto): { P: Polinomio; Q: Polinomio; factoresQ: { f: Polinomio; n: number }[] } | null {
  let P: Polinomio = [p.k], Q: Polinomio = [UNO];
  const factoresQ: { f: Polinomio; n: number }[] = [];
  for (const { base, exp } of p.fs.values()) {
    const b = polinomioDe(base), n = Math.abs(Number(exp.n));
    if (!b || exp.d !== 1n || n * grado(b) > MAX_GRADO) return null;
    let t: Polinomio = [UNO];
    for (let i = 0; i < n; i++) t = productoPol(t, b);
    if (signo(exp) > 0) P = productoPol(P, t); else { Q = productoPol(Q, t); factoresQ.push({ f: b, n }); }
  }
  return { P, Q, factoresQ };
}
export const constante = (p: Producto): [Producto, Producto] => {
  const fijos = [...p.fs].filter(([, f]) => !dependeDe(f.base)), moviles = [...p.fs].filter(([, f]) => dependeDe(f.base));
  return [{ k: p.k, fs: new Map(fijos) }, { k: UNO, fs: new Map(moviles) }];
};
export { NULO };
