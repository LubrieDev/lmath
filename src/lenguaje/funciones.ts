import { type E, NUM_E, PI, fun, letrasDe, menos, num, pot, prod } from "../expresiones/arbol";
import { rac } from "../math/racional";
import { DE_CONTINUAS } from "./continuas";
import { DE_ENTEROS, mcd } from "./enteros";
import { Falla } from "./fallas";
import {
  type Numero, type Valor, comparados, deRacional, elevar, entero, entre, exigeEntero, exigeNumero, exigeReal, exigeRacional, logico, mas, modulo, numero, opuesto, por, raizCuadrada, signo, suelo,
} from "./valores";

export type Unidad = "deg" | "rad";
type Funcion = (xs: readonly Valor[], unidad: Unidad) => Valor;
interface Ficha { readonly min: number; readonly max: number; readonly f: Funcion }

const una = (f: (a: Numero, u: Unidad) => Valor): Ficha => ({ min: 1, max: 1, f: ([a], u) => f(exigeNumero(a), u) });
const deReal = (nombre: string): Ficha => una((a) => { if (a.im) throw new Falla("noExiste"); return numero(fun(nombre, a.re), null, a.aprox); });
const GIRO = prod(num(1, 180), PI);
const enRadianes = (e: E, u: Unidad): E => u === "deg" ? prod(e, GIRO) : e;
const circular = (f: string): Ficha => una((a, u) => {
  if (a.im) throw new Falla("noExiste");
  const x = enRadianes(a.re, u);
  if (!letrasDe(x).length && ((f === "tan" || f === "sec") ? signo(fun("cos", x)) === 0 : (f === "cot" || f === "csc") && signo(fun("sin", x)) === 0)) throw new Falla("noExiste");
  return numero(fun(f, x), null, a.aprox);
});
const inversa = (f: string): Ficha => una((a, u) => {
  if (a.im) throw new Falla("noExiste");
  const r = fun(f, a.re);
  return numero(u === "deg" ? prod(num(180), r, pot(PI, num(-1))) : r, null, a.aprox);
});
const plana = (xs: readonly Valor[]): Valor[] => xs.flatMap((x) => x.t === "lista" ? plana(x.xs) : [x]);
/** En una hoja, las celdas vacías y los textos no cuentan. */
const numeros = (xs: readonly Valor[]): Numero[] => plana(xs).filter((x) => x.t !== "vacio" && x.t !== "texto").map(exigeNumero);
const deLista = (f: (ns: Numero[]) => Valor, vacia?: Valor): Ficha => ({ min: 1, max: Infinity, f: (xs) => { const ns = numeros(xs); if (!ns.length) { if (vacia) return vacia; throw new Falla("noExiste"); } return f(ns); } });
const orden = (a: Numero, b: Numero): number => comparados(a, b) ?? 0;
const extremo = (s: 1 | -1): Ficha => deLista((ns) => ns.reduce((a, b) => (orden(b, a) * s > 0 ? b : a)));
const total = (ns: readonly Numero[]): Numero => ns.reduce(mas, entero(0));
const varianza = (ns: readonly Numero[], quita: number): Numero => {
  if (ns.length <= quita) throw new Falla("noExiste");
  const m = entre(total(ns), entero(ns.length));
  return entre(total(ns.map((n) => { const d = mas(n, opuesto(m)); return por(d, d); })), entero(ns.length - quita));
};
const enteros = (xs: readonly Valor[]): bigint[] => numeros(xs).map((n) => { const v = exigeRacional(n); if (v.d !== 1n) throw new Falla("tipo", `${v.n}/${v.d}`); return v.n; });
const TOPE_FACTORIAL = 1200;
export function factorial(v: Valor): Numero {
  if (v.t === "num" && !v.im && letrasDe(v.re).length) return numero(fun("fact", v.re));
  const n = exigeEntero(v, 0, TOPE_FACTORIAL);
  let r = 1n;
  for (let k = 2n; k <= BigInt(n); k++) r *= k;
  return deRacional(rac(r));
}
function variaciones(n: number, k: number): bigint { let r = 1n; for (let i = 0; i < k; i++) r *= BigInt(n - i); return r; }
const MAXIMO_COMBINATORIA = 5000;
const combinatoria = (f: (n: number, k: number) => bigint): Ficha => ({ min: 2, max: 2, f: ([a, b]) => {
  const n = exigeEntero(a, 0, MAXIMO_COMBINATORIA), k = exigeEntero(b, 0, MAXIMO_COMBINATORIA);
  return deRacional(rac(k > n ? 0n : f(n, k)));
} });
const conDecimales = (redondea: (x: Numero) => Numero): Ficha => ({ min: 1, max: 2, f: ([x, n]) => {
  const k = n ? exigeEntero(n, -300, 300) : 0, escala = elevar(entero(10), entero(k));
  return entre(redondea(por(exigeReal(x), escala)), escala);
} });
/** Los empates se alejan del cero, como en una hoja de cálculo. */
const alMasCercano = (x: Numero): Numero => { const s = signo(x.re) < 0, a = suelo(mas(s ? opuesto(x) : x, deRacional(rac(1n, 2n)))); return s ? opuesto(a) : a; };
const logaritmo = (x: Numero, base: E | null): Numero => {
  if (x.im || (!letrasDe(x.re).length && signo(x.re) <= 0)) throw new Falla("noExiste");
  return numero(base ? fun("log", x.re, base) : fun("ln", x.re), null, x.aprox);
};

export const FUNCIONES: ReadonlyMap<string, Ficha> = new Map(Object.entries({
  sqrt: una(raizCuadrada), cbrt: una((a) => elevar(a, deRacional(rac(1n, 3n)))),
  root: { min: 2, max: 2, f: ([a, n]) => elevar(exigeNumero(a), deRacional(rac(1n, BigInt(exigeEntero(n, 1, 1000))))) },
  abs: una(modulo), exp: una((a) => { if (a.im) throw new Falla("noExiste"); return numero(pot(NUM_E, a.re), null, a.aprox); }),
  ln: una((a) => logaritmo(a, null)), log2: una((a) => logaritmo(a, num(2))),
  log: { min: 1, max: 2, f: ([x, b]) => {
    const base = b ? exigeReal(b) : entero(10);
    if (!letrasDe(base.re).length && (signo(base.re) <= 0 || signo(menos(base.re, num(1))) === 0)) throw new Falla("noExiste");
    return base.re.t === "sim" && base.re.s === "e" ? logaritmo(exigeNumero(x), null) : logaritmo(exigeNumero(x), base.re);
  } },
  sin: circular("sin"), cos: circular("cos"), tan: circular("tan"), cot: circular("cot"), sec: circular("sec"), csc: circular("csc"),
  asin: inversa("asin"), acos: inversa("acos"), atan: inversa("atan"), acot: inversa("acot"),
  sinh: deReal("sinh"), cosh: deReal("cosh"), tanh: deReal("tanh"), asinh: deReal("asinh"), acosh: deReal("acosh"), atanh: deReal("atanh"),
  sign: una((a) => entero(signo(exigeReal(a).re))),
  floor: conDecimales(suelo), ceil: conDecimales((x) => opuesto(suelo(opuesto(x)))), round: conDecimales(alMasCercano),
  trunc: conDecimales((x) => signo(x.re) < 0 ? opuesto(suelo(opuesto(x))) : suelo(x)),
  mod: { min: 2, max: 2, f: ([a, b]) => { const x = exigeReal(a), y = exigeReal(b); return mas(x, opuesto(por(y, suelo(entre(x, y))))); } },
  gcd: { min: 1, max: Infinity, f: (xs) => deRacional(rac(enteros(xs).reduce(mcd, 0n))) },
  lcm: { min: 1, max: Infinity, f: (xs) => deRacional(rac(enteros(xs).reduce((a, b) => (a && b ? a / mcd(a, b) * b * (a * b < 0n ? -1n : 1n) : 0n), 1n))) },
  nCr: combinatoria((n, k) => variaciones(n, Math.min(k, n - k)) / variaciones(Math.min(k, n - k), Math.min(k, n - k))), nPr: combinatoria(variaciones),
  ...DE_ENTEROS, ...DE_CONTINUAS,
  factorial: { min: 1, max: 1, f: ([a]) => factorial(a) },
  sum: deLista(total, entero(0)), product: deLista((ns) => ns.reduce(por, entero(1)), entero(1)), min: extremo(-1), max: extremo(1),
  mean: deLista((ns) => entre(total(ns), entero(ns.length))),
  median: deLista((ns) => { const o = [...ns].sort(orden), m = o.length >> 1; return o.length % 2 ? o[m] : entre(mas(o[m - 1], o[m]), entero(2)); }),
  count: { min: 1, max: Infinity, f: (xs) => entero(plana(xs).filter((x) => x.t === "num").length) },
  var: deLista((ns) => varianza(ns, 1)), stdev: deLista((ns) => raizCuadrada(varianza(ns, 1))),
  varp: deLista((ns) => varianza(ns, 0)), stdevp: deLista((ns) => raizCuadrada(varianza(ns, 0))),
  re: una((a) => ({ ...a, im: null })), im: una((a) => numero(a.im ?? num(0), null, a.aprox)), conj: una((a) => ({ ...a, im: a.im && numero(menos(num(0), a.im)).re })),
  isnumber: { min: 1, max: 1, f: ([a]) => logico(a.t === "num") }, isreal: { min: 1, max: 1, f: ([a]) => logico(a.t === "num" && !a.im) },
  decimal: { min: 1, max: 1, f: ([a]) => { const n = exigeNumero(a); return n.re.t === "num" && !n.im ? n : numero(n.re, n.im, true); } },
} satisfies Record<string, Ficha>));

