import { type E, esNum, neg, negadoDe } from "../expresiones/arbol";
import { latex, partes, simboloLatex } from "../expresiones/escribir";
import { esEntero, type Racional } from "../math/racional";
import { type Nodo, nombreCelda } from "./arbol";
import type { Unidad } from "./funciones";
import { type Numero, type Valor, enDecimal, mantisa } from "./valores";

const CIFRAS = 12, EXPONENTE_LARGO = 15, EXPONENTE_CORTO = -6;
/** `x1` se lee x₁; `ans` y los nombres de varias letras van en redonda. */
export const nombreTex = (n: string): string => simboloLatex(n.replace(/^([A-Za-z])(\d+)$/, "$1_$2"));

/** `texto` se puede volver a escribir; `exacto`: no se ha redondeado nada. */
export function decimal(v: Racional, cifras = CIFRAS): { tex: string; texto: string; exacto: boolean } {
  const { m, e } = mantisa(v, cifras), exacto = e >= 0 ? v.d === 1n && v.n === m * 10n ** BigInt(e) : v.n * 10n ** BigInt(-e) === m * v.d;
  if (m === 0n) return { tex: "0", texto: "0", exacto: true };
  const s = (m < 0n ? -m : m).toString(), signo = m < 0n ? "-" : "", orden = e + s.length - 1, limpia = s.replace(/0+$/, "");
  if (orden >= EXPONENTE_LARGO || orden < EXPONENTE_CORTO) {
    const base = signo + limpia[0] + (limpia.length > 1 ? `.${limpia.slice(1)}` : "");
    return { tex: `${base}\\cdot 10^{${orden}}`, texto: `${base}e${orden}`, exacto };
  }
  const cuerpo = orden < 0 ? `0.${"0".repeat(-orden - 1)}${limpia}` : limpia.length <= orden + 1 ? limpia.padEnd(orden + 1, "0") : `${limpia.slice(0, orden + 1)}.${limpia.slice(orden + 1)}`;
  return { tex: signo + cuerpo, texto: signo + cuerpo, exacto };
}

/** `a + bi` con cada parte ya escrita. */
function conImaginaria(re: string | null, im: string, negativa: boolean, unidad: string): string {
  const b = im === "1" ? unidad.replace(/^(?:\*|\\,)/, "") : `${im}${unidad}`;
  return re === null ? (negativa ? "-" : "") + b : `${re}${negativa ? "-" : "+"}${b}`;
}
const LARGO_ENTERO = 40;
const esLargo = (e: E): boolean => e.t === "num" && (String(e.v.n).length > LARGO_ENTERO || String(e.v.d).length > LARGO_ENTERO / 2);

export interface Escrito { readonly tex: string; readonly texto: string; /** Falta si el exacto ya es ese decimal. */ readonly aprox?: { readonly tex: string; readonly texto: string } }
export function escribirNumero(n: Numero): Escrito {
  const negativo = (e: E): boolean => negadoDe(e) !== null, im = n.im && (negativo(n.im) ? neg(n.im) : n.im), hayRe = !n.im || !esNum(n.re, 0);
  const conDecimales = (): { tex: string; texto: string; exacto: boolean } => {
    const re = decimal(enDecimal(n.re));
    if (!im) return re;
    const b = decimal(enDecimal(im)), junta = (x: string, y: string, u: string): string => conImaginaria(hayRe ? x : null, y, negativo(n.im!), u);
    return { tex: junta(re.tex, b.tex, "i"), texto: junta(re.texto, b.texto, "*i"), exacto: re.exacto && b.exacto };
  };
  if (n.aprox) { const d = conDecimales(); return { tex: `\\approx ${d.tex}`, texto: d.texto }; }
  const letras = (): boolean => { try { enDecimal(n.re); if (n.im) enDecimal(n.im); return false; } catch { return true; } };
  if (n.condiciones || letras()) {
    const agrupada = im && (im.t === "sum" ? `\\left(${latex(im)}\\right)` : latex(im));
    return im ? { tex: conImaginaria(hayRe ? latex(n.re) : null, agrupada!, negativo(n.im!), "\\,i"), texto: conImaginaria(hayRe ? aTextoPlano(n.re) : null, suelta(im) ? aTextoPlano(im) : `(${aTextoPlano(im)})`, negativo(n.im!), "*i") } : { tex: latex(n.re), texto: aTextoPlano(n.re) };
  }
  const d = conDecimales();
  if (esLargo(n.re) || (im && esLargo(im))) return { tex: `${d.exacto ? "" : "\\approx "}${d.tex}`, texto: d.texto };
  const tex = im ? conImaginaria(hayRe ? latex(n.re) : null, latex(im), negativo(n.im!), "\\,i") : latex(n.re);
  const texto = im ? conImaginaria(hayRe ? aTextoPlano(n.re) : null, (suelta(im) ? aTextoPlano(im) : `(${aTextoPlano(im)})`), negativo(n.im!), "*i") : aTextoPlano(n.re);
  const entero = n.re.t === "num" && esEntero(n.re.v) && (!im || (im.t === "num" && esEntero(im.v)));
  return entero ? { tex, texto } : { tex, texto, aprox: { tex: `${d.exacto ? "=" : "\\approx "}${d.tex}`, texto: d.texto } };
}

const suelta = (e: E): boolean => e.t === "sim" || (e.t === "num" && esEntero(e.v) && e.v.n >= 0n) || (e.t === "fun" && e.f !== "fact") || (e.t === "pot" && e.e.t === "num" && e.e.v.n === 1n);
/** Lo mismo en el lenguaje de la calculadora: al leerlo sale la misma expresión. */
export function aTextoPlano(e: E): string {
  const p = (x: E): string => suelta(x) ? aTextoPlano(x) : `(${aTextoPlano(x)})`, factor = (x: E): string => x.t === "pot" ? aTextoPlano(x) : p(x);
  switch (e.t) {
    case "num": return esEntero(e.v) ? String(e.v.n) : `${e.v.n}/${e.v.d}`;
    case "sim": return e.s;
    case "sum": return e.xs.map((x, i) => { const m = negadoDe(x); return m ? `-${m.t === "sum" ? p(m) : aTextoPlano(m)}` : (i ? "+" : "") + aTextoPlano(x); }).join("");
    case "prod": {
      const signo = negadoDe(e), [arriba, abajo] = partes(signo ?? e), factores = arriba.t === "prod" ? arriba.xs.map(factor).join("*") : factor(arriba);
      return `${signo ? "-" : ""}${factores}${esNum(abajo, 1) ? "" : `/${factor(abajo)}`}`;
    }
    case "pot": return e.e.t === "num" && e.e.v.n === 1n && e.e.v.d === 2n ? `sqrt(${aTextoPlano(e.b)})` : e.e.t === "num" && e.e.v.n === 1n ? `root(${aTextoPlano(e.b)}, ${e.e.v.d})` : `${p(e.b)}^${p(e.e)}`;
    default: return e.f === "fact" ? `${p(e.xs[0])}!` : `${e.f}(${e.xs.map(aTextoPlano).join(", ")})`;
  }
}

export function escribirValor(v: Valor): Escrito {
  switch (v.t) {
    case "num": return escribirNumero(v);
    case "texto": return { tex: `\\text{${v.v.replace(/[\\{}$%#&_^~]/g, " ")}}`, texto: v.v };
    case "logico": return { tex: v.v === null ? "?" : `\\text{${v.v}}`, texto: v.v === null ? "?" : String(v.v) };
    case "vacio": return { tex: "", texto: "" };
    case "lista": { const xs = v.xs.map(escribirValor); return { tex: xs.map((x) => x.tex).join(",\\; "), texto: xs.map((x) => x.texto).join(", ") }; }
  }
}

const RELACIONES: Readonly<Record<string, string>> = { "=": "=", "!=": "\\ne ", "<": "<", "<=": "\\le ", ">": ">", ">=": "\\ge ", and: "\\;\\land\\;", or: "\\;\\lor\\;" };
const COMPARACIONES: ReadonlySet<string> = new Set(["=", "!=", "<", "<=", ">", ">="]);
const CON_ORDEN: ReadonlySet<string> = new Set(["sin", "cos", "tan", "cot", "sec", "csc", "sinh", "cosh", "tanh", "coth", "ln", "max", "min", "gcd"]);
const INVERSAS: ReadonlyMap<string, string> = new Map([["asin", "\\arcsin"], ["acos", "\\arccos"], ["atan", "\\arctan"]]);
type EscrituraDe = readonly [cuantos: number, tex: (xs: readonly string[], cerrados: readonly string[]) => string];
const DE_ENTEROS_TEX: Readonly<Record<string, EscrituraDe | undefined>> = {
  totient: [1, ([n]) => `\\varphi\\left(${n}\\right)`], mobius: [1, ([n]) => `\\mu\\left(${n}\\right)`], fibonacci: [1, ([n]) => `F_{${n}}`],
  egcd: [2, ([a, b]) => `\\gcd\\left(${a},\\,${b}\\right)`], modinv: [2, ([, m], [a]) => `${a}^{-1}\\bmod ${m}`], powmod: [3, ([, n, m], [a]) => `${a}^{${n}}\\bmod ${m}`],
  cfrac: [1, ([x]) => x],
  jacobi: [2, ([a, n]) => `\\left(\\frac{${a}}{${n}}\\right)`],
};
const nivel = (n: Nodo): number => {
  if (n.t === "op") return { or: 0, and: 1, "=": 2, "!=": 2, "<": 2, "<=": 2, ">": 2, ">=": 2, "+": 3, "-": 3, "*": 4, "/": 6, "^": 5 }[n.op];
  return n.t === "neg" ? 3 : n.t === "no" ? 1 : 6;
};
/** Cómo se escribe un nodo que el lenguaje común no conoce; `null` si no es suyo. */
export type EscrituraPropia = (n: Nodo, escribe: (m: Nodo) => string) => string | null;
/** Lo que se ha escrito, sin calcular nada. */
export function nodoLatex(n: Nodo, unidad: Unidad = "rad", propia?: EscrituraPropia): string {
  const x = (m: Nodo): string => nodoLatex(m, unidad, propia), suya = propia?.(n, x);
  if (typeof suya === "string") return suya;
  const p = (m: Nodo, minimo: number): string => nivel(m) < minimo ? `\\left(${x(m)}\\right)` : x(m);
  switch (n.t) {
    case "num": return /[eE]/.test(n.escrito) ? n.escrito.replace(/[eE]\+?(-?\d+)/, "\\cdot 10^{$1}") : n.escrito;
    case "texto": return `\\text{${n.v.replace(/[\\{}$%#&_^~]/g, " ")}}`;
    case "nombre": return nombreTex(n.n);
    case "celda": return `\\mathrm{${nombreCelda(n.c.col, n.c.fila)}}`;
    case "rango": return `\\mathrm{${nombreCelda(n.a.col, n.a.fila)}{:}${nombreCelda(n.b.col, n.b.fila)}}`;
    case "neg": return `-${p(n.a, 4)}`;
    case "no": return `\\lnot ${p(n.a, 6)}`;
    case "fact": return `${p(n.a, 6)}!`;
    case "porcentaje": return `${p(n.a, 6)}\\%`;
    case "grados": return `${p(n.a, 6)}^{\\circ}`;
    case "op": {
      if (n.op === "/") return `\\frac{${x(n.a)}}{${x(n.b)}}`;
      if (n.op === "^") return `${n.a.t === "op" || n.a.t === "neg" || n.a.t === "llama" ? `\\left(${x(n.a)}\\right)` : x(n.a)}^{${x(n.b)}}`;
      if (n.op === "*") {
        const a = p(n.a, 4), b = p(n.b, 5), junto = n.b.t === "nombre" || (n.b.t === "llama" && n.b.f === "sqrt") || b.startsWith("\\left(") || (n.b.t === "op" && n.b.op === "^" && n.b.a.t === "nombre");
        return junto && !(n.a.t === "nombre" && n.a.n.length > 1) ? `${a}${/[a-zA-Z]$/.test(a) && /^[a-zA-Z]/.test(b) ? "\\," : ""}${b}` : `${a}\\cdot ${b}`;
      }
      if (n.op === "+" || n.op === "-") return `${x(n.a)}${n.op}${p(n.b, n.op === "-" ? 4 : 3).replace(/^-.*/, "\\left($&\\right)")}`;
      // `0 < x < 3` se lee como dos comparaciones que comparten el del medio.
      const [previa, sigue] = [n.a.t === "op" && n.a.op === "and" ? n.a.b : n.a, n.b];
      if (n.op === "and" && previa.t === "op" && sigue.t === "op" && COMPARACIONES.has(previa.op) && COMPARACIONES.has(sigue.op) && x(previa.b) === x(sigue.a)) return `${x(n.a)}${RELACIONES[sigue.op]}${p(sigue.b, 3)}`;
      return `${p(n.a, 3)}${RELACIONES[n.op]}${p(n.b, 3)}`;
    }
    case "llama": {
      const dentro = n.xs.map(x).join(",\\,");
      if (n.f === "sqrt" && n.xs.length === 1) return `\\sqrt{${dentro}}`;
      if (n.f === "cbrt" && n.xs.length === 1) return `\\sqrt[3]{${dentro}}`;
      if (n.f === "root" && n.xs.length === 2) return `\\sqrt[${x(n.xs[1])}]{${x(n.xs[0])}}`;
      const suya = DE_ENTEROS_TEX[n.f];
      if (suya?.[0] === n.xs.length) return suya[1](n.xs.map(x), n.xs.map((m) => p(m, 6)));
      if (n.f === "fromcfrac") { const [entera, ...demas] = n.xs.map(x); return `\\left[${entera}${demas.length ? `;\\,${demas.join(",\\,")}` : ""}\\right]`; }
      if (n.f === "abs") return `\\left|${dentro}\\right|`;
      if (n.f === "log" && n.xs.length === 2) return `\\log_{${x(n.xs[1])}}\\left(${x(n.xs[0])}\\right)`;
      return `${INVERSAS.get(n.f) ?? (n.f === "log" ? "\\log" : CON_ORDEN.has(n.f) ? `\\${n.f}` : n.f.length === 1 ? n.f : `\\operatorname{${n.f}}`)}\\left(${dentro}\\right)`;
    }
  }
}
