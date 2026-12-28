import { parse, type ConstantNode, type FunctionNode, type MathNode, type OperatorNode, type ParenthesisNode, type SymbolNode } from "mathjs";
import { normalizarEntrada, sinUnidadAngular } from "../algebra/parser";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { type Racional, CERO, UNO, aNumero, cociente, desdeDecimal, esCero, esEntero, negado, potencia, producto, rac, suma } from "../math/racional";
import { noTras } from "../algebra/patronAislado";

/** Sin resta ni división: son sumar el opuesto y elevar a −1. El orden es el que se escribió. */
export type E =
  | { readonly t: "num"; readonly v: Racional }
  | { readonly t: "sim"; readonly s: string }
  | { readonly t: "sum"; readonly xs: readonly E[] }
  | { readonly t: "prod"; readonly xs: readonly E[] }
  | { readonly t: "pot"; readonly b: E; readonly e: E }
  | { readonly t: "fun"; readonly f: string; readonly xs: readonly E[] };

export class NoLegible extends Error {}

export const num = (n: number | bigint | Racional, d = 1): E => ({ t: "num", v: typeof n === "object" ? n : rac(BigInt(n), BigInt(d)) });
export const sim = (s: string): E => ({ t: "sim", s });
export const fun = (f: string, ...xs: E[]): E => ({ t: "fun", f, xs });
export const NUM_E = sim("e"), PI = sim("pi"), UN = num(1), CER = num(0), MENOS = num(-1);

export const esNum = (e: E, v?: number): e is E & { t: "num" } => e.t === "num" && (v === undefined || (e.v.d === 1n && e.v.n === BigInt(v)));

export function sum(...xs: E[]): E {
  let k = CERO, sitio = -1;
  const ys: E[] = [];
  for (const x of xs) for (const y of x.t === "sum" ? x.xs : [x]) if (y.t === "num") { k = suma(k, y.v); if (sitio < 0) sitio = ys.length; } else ys.push(y);
  if (!esCero(k)) ys.splice(sitio, 0, num(k));
  return ys.length === 0 ? CER : ys.length === 1 ? ys[0] : { t: "sum", xs: ys };
}
export function prod(...xs: E[]): E {
  let k = UNO;
  const ys: E[] = [];
  for (const x of xs) for (const y of x.t === "prod" ? x.xs : [x]) if (y.t === "num") k = producto(k, y.v); else ys.push(y);
  // 0·(1/0) no es 0: al sustituir un valor excluido, la división por cero se conserva.
  if (esCero(k)) return ys.some((y) => y.t === "pot" && esNum(y.b, 0) && y.e.t === "num" && y.e.v.n < 0n) ? { t: "prod", xs: [CER, ...ys] } : CER;
  if (k.n !== 1n || k.d !== 1n) ys.unshift(num(k));
  return ys.length === 0 ? UN : ys.length === 1 ? ys[0] : { t: "prod", xs: ys };
}
export function pot(b: E, e: E): E {
  if (e.t === "num") {
    if (esNum(e, 1)) return b;
    if (esNum(b, 1)) return UN;
    if (b.t === "num" && esEntero(e.v) && !esCero(b.v) && Math.abs(aNumero(e.v)) <= 64) return num(potencia(e.v.n < 0n ? cociente(UNO, b.v) : b.v, Math.abs(Number(e.v.n))));
    // Ni (x²)^(1/2) es x, ni (√x)² y 1/(1/x) existen donde existe x.
    if (b.t === "pot" && b.e.t === "num" && esEntero(e.v) && esEntero(b.e.v) && b.e.v.n > 0n) return pot(b.b, num(producto(b.e.v, e.v)));
  }
  return { t: "pot", b, e };
}
export const neg = (a: E): E => prod(MENOS, a);
export const menos = (a: E, b: E): E => sum(a, neg(b));
export const inv = (a: E): E => pot(a, MENOS);
export const div = (a: E, b: E): E => prod(a, inv(b));
export const raiz = (a: E, q = 2): E => pot(a, num(1, q));

export const hijos = (e: E): readonly E[] => e.t === "pot" ? [e.b, e.e] : e.t === "num" || e.t === "sim" ? [] : e.xs;
export function conHijos(e: E, f: (x: E) => E): E {
  switch (e.t) {
    case "num": case "sim": return e;
    case "sum": return sum(...e.xs.map(f));
    case "prod": return prod(...e.xs.map(f));
    case "pot": return pot(f(e.b), f(e.e));
    default: return { t: "fun", f: e.f, xs: e.xs.map(f) };
  }
}
export function recorrer(e: E, f: (x: E) => void): void { f(e); for (const h of hijos(e)) recorrer(h, f); }

const TEXTOS = new WeakMap<object, string>();
export function clave(e: E): string {
  let s = TEXTOS.get(e);
  if (s === undefined) {
    s = e.t === "num" ? `${e.v.n}${e.v.d === 1n ? "" : `/${e.v.d}`}` : e.t === "sim" ? e.s
      : e.t === "pot" ? `^(${clave(e.b)},${clave(e.e)})` : `${e.t === "sum" ? "+" : e.t === "prod" ? "*" : e.f}(${e.xs.map(clave).join()})`;
    TEXTOS.set(e, s);
  }
  return s;
}
export const igualE = (a: E, b: E): boolean => clave(a) === clave(b);

const CONSTANTES = new Set(["pi", "e"]);
export function letrasDe(e: E): string[] {
  const s = new Set<string>();
  recorrer(e, (x) => { if (x.t === "sim" && !CONSTANTES.has(x.s)) s.add(x.s); });
  return [...s].sort();
}
/** Las que suelen ser incógnita, delante. */
export const porIncognita = (ls: readonly string[]): string[] => { const p = (l: string): number => { const i = "xyzt".indexOf(l); return i < 0 ? 9 : i; }; return [...ls].sort((a, b) => p(a) - p(b)); };
export const contiene = (e: E, letra: string): boolean => letrasDe(e).includes(letra);
export function poner(e: E, letra: string, valor: E): E {
  return e.t === "sim" ? (e.s === letra ? valor : e) : conHijos(e, (x) => poner(x, letra, valor));
}

/** Lo escrito que limita el dominio y no se ve en el árbol: un exponente decimal solo admite bases no negativas. */
export interface Leida { readonly e: E; readonly noNegativos: readonly E[] }

export const GRIEGAS: ReadonlySet<string> = new Set(["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta", "iota", "kappa", "lambda", "mu", "nu", "xi", "pi", "rho", "sigma", "tau", "phi", "chi", "psi", "omega",
  "Gamma", "Delta", "Theta", "Lambda", "Xi", "Pi", "Sigma", "Phi", "Psi", "Omega", "varphi", "varepsilon", "vartheta"]);
const FUNCIONES: Readonly<Record<string, string>> = {
  abs: "abs", sin: "sin", cos: "cos", tan: "tan", cot: "cot", sec: "sec", csc: "csc", asin: "asin", acos: "acos", atan: "atan", acot: "acot", asec: "asec", acsc: "acsc",
  sinh: "sinh", cosh: "cosh", tanh: "tanh", coth: "coth", sech: "sech", csch: "csch", asinh: "asinh", acosh: "acosh", atanh: "atanh",
};
/** Hay algún número donde no existe. */
const puedeFaltar = (e: E): boolean => (e.t === "fun" && e.f !== "sin" && e.f !== "cos" && e.f !== "abs") || (e.t === "pot" && !(e.e.t === "num" && esEntero(e.e.v) && e.e.v.n > 0n)) || hijos(e).some(puedeFaltar);
/** mathjs guarda los números como `double`: los de más cifras viajan con nombre, que el usuario no puede escribir. */
const CIFRAS_SEGURAS = 15, LITERAL = noTras(/[\w.]/, /(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g), LARGO = /^largo_(\d+)$/;
function apartarLargos(expr: string, largos: Racional[]): string {
  return expr.replace(LITERAL, (m) => {
    const v = m.replace(/[eE].*$|\D/g, "").length > CIFRAS_SEGURAS ? desdeDecimal(m) : null;
    return v ? `(largo_${largos.push(v) - 1})` : m;
  });
}
const deLargo = (n: MathNode, largos: readonly Racional[]): Racional | null => { const m = n.type === "SymbolNode" ? LARGO.exec((n as SymbolNode).name) : null; return m ? largos[Number(m[1])] ?? null : null; };
const esDecimal = (n: MathNode, largos: readonly Racional[]): boolean => n.type === "ParenthesisNode" ? esDecimal((n as ParenthesisNode).content, largos)
  : deLargo(n, largos) ? !esEntero(deLargo(n, largos)!) : n.type === "ConstantNode" ? !Number.isInteger((n as ConstantNode).value) : n.type === "OperatorNode" && (n as OperatorNode).fn as string === "unaryMinus" && esDecimal((n as OperatorNode).args[0], largos);

function convertir(n: MathNode, noNegativos: E[], largos: readonly Racional[]): E {
  const c = (x: MathNode): E => convertir(x, noNegativos, largos), largo = deLargo(n, largos);
  if (largo) return num(largo);
  switch (n.type) {
    case "ParenthesisNode": return c((n as ParenthesisNode).content);
    case "ConstantNode": {
      const v = desdeDecimal(String((n as ConstantNode).value));
      if (!v) throw new NoLegible();
      return num(v);
    }
    case "SymbolNode": {
      const { name } = n as SymbolNode;
      if (!/^[A-Za-z](?:_[A-Za-z0-9]+)?$/.test(name) && !GRIEGAS.has(name.split("_")[0])) throw new NoLegible(name);
      return sim(name);
    }
    case "OperatorNode": {
      const { fn, args } = n as unknown as { fn: string; args: MathNode[] };
      const xs = args.map(c), [a, b] = xs;
      switch (fn) {
        case "add": return sum(...xs);
        case "subtract": return menos(a, b);
        // 0·(1/x) sigue sin existir en 0: el cero no borra los demás factores.
        case "multiply": return xs.some((x) => esNum(x, 0)) && xs.some(puedeFaltar) ? { t: "prod", xs } : prod(...xs);
        case "divide": return esNum(a, 0) && b.t !== "num" ? { t: "prod", xs: [a, inv(b)] } : a.t === "num" && b.t === "num" && !esCero(b.v) ? num(cociente(a.v, b.v)) : div(a, b);
        case "unaryMinus": return neg(a);
        case "unaryPlus": return a;
        case "factorial": return fun("fact", a);
        case "pow":
          if (esDecimal(args[1], largos) && !(a.t === "num" && a.v.n >= 0n)) noNegativos.push(a);
          return pot(a, b);
      }
      throw new NoLegible();
    }
    case "FunctionNode": {
      const f = n as FunctionNode, nombre = f.fn.name, xs = f.args.map(c), [a, b] = xs;
      if (nombre === "sqrt") return raiz(a);
      if (nombre === "cbrt") return raiz(a, 3);
      if (nombre === "exp") return pot(NUM_E, a);
      if (nombre === "ln") return fun("ln", a);
      if (nombre === "log10") return fun("log", a, num(10));
      if (nombre === "log") return !b || (b.t === "sim" && b.s === "e") ? fun("ln", a) : fun("log", a, b);
      if (nombre === "nthRoot" && (!b || (b.t === "num" && esEntero(b.v) && b.v.n > 1n))) return pot(a, num(rac(1n, b ? b.v.n : 2n)));
      if (nombre === "factorial") return fun("fact", a);
      if ((nombre === "max" || nombre === "min") && xs.length)
        return xs.reduce((p, q) => prod(num(rac(1n, 2n)), sum(p, q, nombre === "max" ? fun("abs", menos(p, q)) : neg(fun("abs", menos(p, q))))));
      if (nombre in FUNCIONES && xs.length === 1) return fun(FUNCIONES[nombre], a);
      throw new NoLegible(nombre);
    }
  }
  throw new NoLegible(n.type);
}

export function leerNormalizada(expr: string): Leida {
  const noNegativos: E[] = [], largos: Racional[] = [];
  let arbol: MathNode;
  try { arbol = parse(apartarLargos(insertarProductoImplicito(expr), largos)); } catch { throw new NoLegible(expr); }
  return { e: convertir(arbol, noNegativos, largos), noNegativos };
}
const ESCRITURA: ReadonlySet<string> = new Set((
  "frac dfrac tfrac cfrac sqrt left right cdot times div ast star bullet log ln exp operatorname mathrm mathit mathbf mathop limits nolimits displaystyle textstyle scriptstyle quad qquad vert lvert rvert mid " +
  "big Big bigg Bigg bigl bigr Bigl Bigr biggl biggr Biggl Biggr arcsin arccos arctan arccot arcsec arccsc arsinh arcosh artanh arcsinh arccosh arctanh").split(" "));
/** El normalizador deja pasar una orden que no conoce como si fueran letras: `\foo x` sería f·o·o·x. */
function exigeConocidas(escrito: string): void {
  const tex = sinUnidadAngular(escrito);
  for (const [, nombre] of tex.matchAll(/\\operatorname\*?\s*\{\s*([a-zA-Z]{2,})\s*\}/g)) if (!ESCRITURA.has(nombre) && !(nombre in FUNCIONES)) throw new NoLegible(nombre);
  for (const [, orden] of tex.matchAll(/\\([a-zA-Z]+)/g)) if (!ESCRITURA.has(orden) && !GRIEGAS.has(orden) && !(orden in FUNCIONES)) throw new NoLegible(orden);
}
/** Lee LaTeX, o la escritura de la caja de `_graph`; lanza `NoLegible` si algo queda fuera. */
export function leer(tex: string): Leida { exigeConocidas(tex); return leerNormalizada(normalizarEntrada(tex)); }

export const negadoDe = (e: E): E | null => {
  if (e.t === "num") return e.v.n < 0n ? num(negado(e.v)) : null;
  if (e.t === "prod" && e.xs[0].t === "num" && e.xs[0].v.n < 0n) return neg(e);
  return null;
};
