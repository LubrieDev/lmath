import { parse } from "mathjs";
import type { Nodo } from "../algebra/expr/nodo";
import { entreParentesis } from "./polinomios";

export const leerNodo = (s: string): Nodo => parse(s) as unknown as Nodo;
export const sinParentesis = (n: Nodo): Nodo => n.type === "ParenthesisNode" ? sinParentesis(n.content) : n;
export const dependeDe = (n: Nodo, x = "x"): boolean => n.filter((h) => h.isSymbolNode === true && h.name === x).length > 0;

const SUMA = 0, NEGATIVO = 1, PRODUCTO = 2, FUNCION = 3, POTENCIA = 4, ATOMO = 5;
interface Escrito { readonly s: string; readonly nivel: number }
const FUNCIONES: ReadonlyMap<string, string> = new Map([
  ...["sin", "cos", "tan", "sec", "csc", "cot", "sinh", "cosh", "tanh"].map((f) => [f, `\\${f}`] as const),
  ["asin", "\\arcsin"], ["acos", "\\arccos"], ["atan", "\\arctan"],
]);
const corto = (s: string): boolean => /^(?:[a-zA-Z]|\d+(?:\.\d+)?|\\pi)$/.test(s);
const conArgumento = (nombre: string, a: string): string => corto(a) ? `${nombre} ${a}` : `${nombre}${entreParentesis(a)}`;

/** Lo que se escribe tal cual, sin simplificar: los renglones intermedios de un desarrollo. */
export function nodoLatex(entrada: Nodo | string, nombres: Readonly<Record<string, string>> = {}): string {
  const ver = (n: Nodo): Escrito => {
    switch (n.type) {
      case "ParenthesisNode": return ver(n.content);
      case "ConstantNode": return { s: String(n.value), nivel: Number(n.value) < 0 ? NEGATIVO : ATOMO };
      case "SymbolNode": {
        const puesto = nombres[n.name];
        if (puesto === undefined) return { s: n.name === "pi" ? "\\pi" : n.name, nivel: ATOMO };
        return { s: puesto, nivel: corto(puesto) ? ATOMO : /^\\(?:sqrt|frac)\{[^{}]*\}(?:\{[^{}]*\})?$/.test(puesto) ? PRODUCTO : puesto.startsWith("-") ? NEGATIVO : SUMA };
      }
      case "FunctionNode": return funcion(n);
      default: return operador(n);
    }
  };
  const envuelto = (n: Nodo, minimo: number): string => { const { s, nivel } = ver(n); return nivel < minimo ? entreParentesis(s) : s; };
  const funcion = (n: Nodo): Escrito => {
    const f = n.fn.name, a = n.args[0], s = ver(a).s;
    if (f === "D") return { s: `${entreParentesis(s)}'`, nivel: ATOMO };
    if (f === "sqrt") return { s: `\\sqrt{${s}}`, nivel: ATOMO };
    if (f === "nthRoot") return { s: `\\sqrt[${ver(n.args[1]).s}]{${s}}`, nivel: ATOMO };
    if (f === "abs") return { s: `\\left|${s}\\right|`, nivel: ATOMO };
    if (f === "exp") return { s: `e^{${s}}`, nivel: POTENCIA };
    if (f !== "log") return { s: conArgumento(FUNCIONES.get(f) ?? `\\operatorname{${f}}`, s), nivel: FUNCION };
    const base = n.args[1] ? ver(n.args[1]).s : "10";
    const nombre = base === "e" ? "\\ln" : `\\log_{${base}}`;
    return { s: s.startsWith("\\left|") && s.endsWith("\\right|") && s.indexOf("\\right|") === s.length - 7 ? nombre + s : conArgumento(nombre, s), nivel: FUNCION };
  };
  const factores = (n: Nodo): Nodo[] => n.type === "OperatorNode" && n.op === "*" ? n.args.flatMap(factores) : n.type === "ParenthesisNode" && sinParentesis(n).op === "*" ? factores(sinParentesis(n)) : [n];
  const operador = (n: Nodo): Escrito => {
    const [a, b] = n.args;
    if (n.args.length === 1) return n.op === "-" ? { s: `-${envuelto(a, PRODUCTO)}`, nivel: NEGATIVO } : ver(a);
    if (n.op === "+") return { s: n.args.map((h) => ver(h).s).reduce((x, y) => `${x}${y.startsWith("-") ? "" : "+"}${y}`), nivel: SUMA };
    if (n.op === "-") return { s: `${ver(a).s}-${envuelto(b, PRODUCTO)}`, nivel: SUMA };
    if (n.op === "/") return { s: `\\frac{${ver(a).s}}{${ver(b).s}}`, nivel: PRODUCTO };
    if (n.op === "^") {
      const base = sinParentesis(a), e = ver(b).s, trig = base.type !== "FunctionNode" ? undefined : base.fn.name === "log" && base.args[1]?.name === "e" ? "\\ln" : FUNCIONES.get(base.fn.name);
      if (trig && /^\d+$/.test(e) && !trig.startsWith("\\arc")) return { s: conArgumento(`${trig}^{${e}}`, ver(base.args[0]).s), nivel: FUNCION };
      return { s: `${envuelto(a, ATOMO)}^{${e}}`, nivel: POTENCIA };
    }
    let s = "", previo = ATOMO, fraccionConLetras = false, sustituido = false;
    factores(n).forEach((h, i) => {
      const v = ver(h), t = v.nivel < (i === 0 ? NEGATIVO : PRODUCTO) ? entreParentesis(v.s) : v.s;
      const punto = i > 0 && (/^(?:\d|\\frac)/.test(t) || (previo === FUNCION && !t.startsWith("\\left(")) || /\}'?$/.test(s) && /^\\left\|/.test(t) || fraccionConLetras || i > 0 && sustituido);
      s += `${punto ? "\\cdot " : /\\[a-z]+$/.test(s) && /^[a-z]/.test(t) ? " " : ""}${t}`;
      previo = v.nivel;
      sustituido = h.type === "SymbolNode" && /\d$/.test(nombres[h.name] ?? "");
      fraccionConLetras = sinParentesis(h).op === "/" && /[a-z]/.test(v.s.replace(/\\[a-z]+/g, ""));
    });
    return { s, nivel: s.startsWith("-") ? NEGATIVO : PRODUCTO };
  };
  return ver(typeof entrada === "string" ? leerNodo(entrada) : entrada).s;
}
