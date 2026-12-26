import { normalizarEntrada } from "../algebra/parser";
import { constNodo, funcNodo, opNodo, simboloNodo, type Nodo } from "../algebra/expr/nodo";
import { compilarFuncion } from "../algebra/evaluador";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { esCero, resta, UNO, type Racional } from "../math/racional";
import { constanteExacta } from "../math/simbolico/constanteExacta";
import { derivadaLatex, derivarExpr } from "../solver/derivar";
import type { Paso } from "./contratos";
import { dependeDe, leerNodo, nodoLatex, sinParentesis } from "./escritura";

const MAX_VUELTAS = 12, MAX_LARGO = 420;
const num = (k: number): Nodo => constNodo(k), D = (u: Nodo): Nodo => funcNodo(simboloNodo("D"), [u]);
const esNumero = (n: Nodo, k: number): boolean => { const q = constanteExacta(n); return q !== null && q.d === 1n && q.n === BigInt(k); };
const menos = (a: Nodo): Nodo => esNumero(a, 0) ? a : opNodo("-", "unaryMinus", [a]);
const mas = (a: Nodo, b: Nodo): Nodo => esNumero(a, 0) ? b : esNumero(b, 0) ? a : opNodo("+", "add", [a, b]);
const restar = (a: Nodo, b: Nodo): Nodo => esNumero(b, 0) ? a : esNumero(a, 0) ? menos(b) : opNodo("-", "subtract", [a, b]);
const por = (a: Nodo, b: Nodo): Nodo => esNumero(a, 0) || esNumero(b, 0) ? num(0) : esNumero(a, 1) ? b : esNumero(b, 1) ? a : opNodo("*", "multiply", [a, b]);
const entre = (a: Nodo, b: Nodo): Nodo => esNumero(a, 0) || esNumero(b, 1) ? a : opNodo("/", "divide", [a, b]);
const elevado = (a: Nodo, k: Nodo): Nodo => esNumero(k, 1) ? a : esNumero(k, 0) ? num(1) : opNodo("^", "pow", [a, k]);
const f1 = (nombre: string, u: Nodo): Nodo => funcNodo(simboloNodo(nombre), [u]);
const ln = (u: Nodo): Nodo => funcNodo(simboloNodo("log"), [u, simboloNodo("e")]);
const deRacional = ({ n, d }: Racional): Nodo => {
  const entero = num(Number(n < 0n ? -n : n)), q = d === 1n ? entero : entre(entero, num(Number(d)));
  return n < 0n ? menos(q) : q;
};
const esE = (n: Nodo): boolean => n.type === "SymbolNode" && n.name === "e";
const esX = (n: Nodo): boolean => n.type === "SymbolNode" && n.name === "x";

/** Derivada respecto de `u` de cada función de la tabla, y su escritura. */
const TABLA: Readonly<Record<string, readonly [string, string, (u: Nodo) => Nodo]>> = {
  sin: ["\\sin ·", "\\cos ·", (u) => f1("cos", u)],
  cos: ["\\cos ·", "-\\sin ·", (u) => menos(f1("sin", u))],
  tan: ["\\tan ·", "\\sec^{2} ·", (u) => elevado(f1("sec", u), num(2))],
  sec: ["\\sec ·", "\\sec ·\\tan ·", (u) => por(f1("sec", u), f1("tan", u))],
  csc: ["\\csc ·", "-\\csc ·\\cot ·", (u) => menos(por(f1("csc", u), f1("cot", u)))],
  cot: ["\\cot ·", "-\\csc^{2} ·", (u) => menos(elevado(f1("csc", u), num(2)))],
  asin: ["\\arcsin ·", "\\frac{1}{\\sqrt{1-·^{2}}}", (u) => entre(num(1), f1("sqrt", restar(num(1), elevado(u, num(2)))))],
  acos: ["\\arccos ·", "-\\frac{1}{\\sqrt{1-·^{2}}}", (u) => menos(entre(num(1), f1("sqrt", restar(num(1), elevado(u, num(2))))))],
  atan: ["\\arctan ·", "\\frac{1}{1+·^{2}}", (u) => entre(num(1), mas(num(1), elevado(u, num(2))))],
  sinh: ["\\sinh ·", "\\cosh ·", (u) => f1("cosh", u)],
  cosh: ["\\cosh ·", "\\sinh ·", (u) => f1("sinh", u)],
  tanh: ["\\tanh ·", "\\frac{1}{\\cosh^{2} ·}", (u) => entre(num(1), elevado(f1("cosh", u), num(2)))],
  sqrt: ["\\sqrt{·}", "\\frac{1}{2\\sqrt{·}}", (u) => entre(num(1), por(num(2), f1("sqrt", u)))],
  exp: ["e^{·}", "e^{·}", (u) => elevado(simboloNodo("e"), u)],
  abs: ["\\left|·\\right|", "\\frac{·}{\\left|·\\right|}", (u) => entre(u, f1("abs", u))],
};

class SinRegla extends Error {}

function derivador(usadas: Set<string>) {
  const cadena = ([de, a]: readonly [string, string, unknown] | readonly [string, string], u: Nodo): void => {
    const v = esX(u) ? "x" : "u";
    usadas.add(`\\left(${de.replace(/·/g, v)}\\right)'=${v === "u" ? `u'\\cdot ` : ""}${v === "u" && a.startsWith("-") ? `\\left(${a.replace(/·/g, v)}\\right)` : a.replace(/·/g, v)}`);
  };
  const interior = (u: Nodo): Nodo => esX(sinParentesis(u)) ? num(1) : lineal(u);
  /** Sumas y constantes salen fuera; lo demás queda pendiente como `D(u)`. */
  const lineal = (entrada: Nodo): Nodo => {
    const n = sinParentesis(entrada);
    if (!dependeDe(n)) { usadas.add("\\left(c\\right)'=0"); return num(0); }
    if (esX(n)) { usadas.add("\\left(x\\right)'=1"); return num(1); }
    if (n.type !== "OperatorNode") return D(n);
    if (n.args.length === 1) return n.op === "-" ? menos(lineal(n.args[0])) : lineal(n.args[0]);
    if (n.op === "+" || n.op === "-") {
      usadas.add("\\left(u\\pm v\\right)'=u'\\pm v'");
      return n.op === "-" ? restar(lineal(n.args[0]), lineal(n.args[1])) : n.args.map(lineal).reduce(mas);
    }
    if (n.op === "/" && !dependeDe(n.args[1])) { usadas.add("\\left(c\\,u\\right)'=c\\,u'"); return entre(lineal(n.args[0]), n.args[1]); }
    if (n.op === "*") {
      const fs = factores(n), fijos = fs.filter((f) => !dependeDe(f)), moviles = fs.filter((f) => dependeDe(f));
      if (fijos.length > 0) { usadas.add("\\left(c\\,u\\right)'=c\\,u'"); return por(fijos.reduce(por), lineal(moviles.reduce(por))); }
    }
    return D(n);
  };
  const potencia = (base: Nodo, k: Nodo, q: Racional | null): Nodo => {
    usadas.add(esX(sinParentesis(base)) ? "\\left(x^{n}\\right)'=n\\,x^{n-1}" : "\\left(u^{n}\\right)'=n\\,u^{n-1}\\cdot u'");
    const bajado = q ? deRacional(resta(q, UNO)) : restar(k, num(1));
    return por(por(q ? deRacional(q) : k, elevado(base, bajado)), interior(base));
  };
  const regla = (n: Nodo): Nodo => {
    if (n.type === "FunctionNode") {
      const f = n.fn.name, u = sinParentesis(n.args[0]);
      if (f === "log" && n.args[1] && !dependeDe(n.args[1])) {
        const natural = esE(sinParentesis(n.args[1]));
        cadena(natural ? ["\\ln ·", "\\frac{1}{·}"] : ["\\log_{a} ·", "\\frac{1}{·\\ln a}"], u);
        return entre(interior(u), natural ? u : por(u, ln(n.args[1])));
      }
      if (f === "nthRoot" && n.args[1] && !dependeDe(n.args[1])) { const k = constanteExacta(n.args[1]); if (k && !esCero(k)) return potencia(u, n.args[1], { n: k.d, d: k.n }); }
      const t = n.args.length === 1 ? TABLA[f] : undefined;
      if (!t) throw new SinRegla(f);
      cadena(t, u);
      const du = interior(u), fuera = t[2](u), cociente = sinParentesis(fuera);
      return cociente.op === "/" && esNumero(cociente.args[0], 1) ? entre(du, cociente.args[1]) : por(fuera, du);
    }
    if (n.op === "*") {
      const [a, ...resto] = factores(n), b = resto.reduce(por);
      usadas.add("\\left(u\\,v\\right)'=u'v+u\\,v'");
      return mas(por(lineal(a), b), por(a, lineal(b)));
    }
    if (n.op === "/") {
      const [a, b] = n.args.map(sinParentesis);
      if (!dependeDe(a)) { usadas.add("\\left(\\frac{c}{v}\\right)'=-\\frac{c\\,v'}{v^{2}}"); return menos(entre(por(a, lineal(b)), elevado(b, num(2)))); }
      usadas.add("\\left(\\frac{u}{v}\\right)'=\\frac{u'v-u\\,v'}{v^{2}}");
      return entre(restar(por(lineal(a), b), por(a, lineal(b))), elevado(b, num(2)));
    }
    if (n.op !== "^") throw new SinRegla(n.op);
    const [base, k] = n.args.map(sinParentesis);
    if (!dependeDe(k)) return potencia(base, k, constanteExacta(k));
    if (!dependeDe(base)) {
      cadena(esE(base) ? ["e^{·}", "e^{·}"] : ["a^{·}", "a^{·}\\ln a"], k);
      return por(esE(base) ? n : por(n, ln(base)), interior(k));
    }
    usadas.add("\\left(u^{v}\\right)'=u^{v}\\left(v\\ln u\\right)'");
    return por(n, D(por(k, ln(base))));
  };
  return { lineal, regla };
}
function factores(n: Nodo): Nodo[] {
  const m = sinParentesis(n);
  return m.type === "OperatorNode" && m.op === "*" ? m.args.flatMap(factores) : [m];
}
const pendiente = (n: Nodo): boolean => n.type === "FunctionNode" && n.fn.name === "D";

/** Una vuelta: cada `D(u)` pendiente avanza una regla. */
function avanzar(n: Nodo, usadas: Set<string>): Nodo {
  const { lineal, regla } = derivador(usadas);
  const ir = (m: Nodo): Nodo => {
    if (pendiente(m)) { const l = lineal(m.args[0]); return pendiente(l) ? regla(sinParentesis(l.args[0])) : l; }
    if (m.type === "ParenthesisNode") return ir(m.content);
    if (m.type !== "OperatorNode" || m.filter(pendiente).length === 0) return m;
    const h = m.args.map(ir);
    return m.op === "*" ? h.reduce(por) : m.op === "+" ? h.reduce(mas) : m.op === "/" ? entre(h[0], h[1]) : m.op === "-" ? (h.length === 1 ? menos(h[0]) : restar(h[0], h[1])) : m.map((_, i) => h[Number(/\d+/.exec(i)?.[0])]);
  };
  return ir(n);
}

const MUESTRAS = [-7.3, -3.1, -1.47, -0.83, -0.39, 0.17, 0.41, 0.73, 1.19, 2.27, 3.61, 6.7];
/** Las dos dan lo mismo donde ambas existen; el dominio lo lleva la que da el motor. */
export function coinciden(a: string, b: string): boolean {
  const fa = compilarFuncion(a, "x"), fb = compilarFuncion(b, "x");
  let comunes = 0;
  for (const x of MUESTRAS) {
    const p = fa(x), q = fb(x);
    if (typeof p !== "number" || typeof q !== "number" || !Number.isFinite(p) || !Number.isFinite(q)) continue;
    if (Math.abs(p - q) > 1e-7 * (1 + Math.abs(q))) return false;
    comunes++;
  }
  return comunes >= 2;
}

export const comparable = (tex: string): string => tex.replace(/\\left|\\right|\\cdot|\\,|[\s{}()]/g, "");

/** `f'(x)` regla a regla; el último renglón es siempre la derivada que da el motor. */
export function desarrollarDerivada(f: string): Paso[] {
  const norm = insertarProductoImplicito(normalizarEntrada(f)), resultado = derivarExpr(f), n = leerNodo(norm), final = derivadaLatex([f]);
  const inicio: Paso = { tex: `f\\left(x\\right)=${nodoLatex(n)}` };
  if (!resultado) return [inicio, { tex: "", aviso: "sinForma" }];
  const pasos: Paso[] = [], alinear = "=";
  let actual = D(n), vueltas = 0;
  try {
    while (actual.filter(pendiente).length > 0 || pendiente(actual)) {
      if (++vueltas > MAX_VUELTAS) throw new SinRegla();
      const usadas = new Set<string>();
      actual = avanzar(actual, usadas);
      const tex = nodoLatex(actual);
      if (tex.length > MAX_LARGO * 3) throw new SinRegla();
      pasos.push({ formulas: [...usadas].filter((u, _, todas) => u !== "\\left(c\\right)'=0" || todas.length === 1), tex: `${vueltas === 1 ? "f'\\left(x\\right)=" : alinear}${tex}` });
    }
    if (!coinciden(actual.toString(), resultado)) throw new SinRegla();
  } catch {
    return [inicio, { reglas: ["derivada"], tex: final, aviso: "salto" }];
  }
  const ultimo = pasos[pasos.length - 1], igual = ultimo && comparable(ultimo.tex.replace(/^=/, "f'\\left(x\\right)=")) === comparable(final);
  return [inicio, ...(igual ? pasos.slice(0, -1) : pasos), igual ? { ...ultimo, tex: final } : { reglas: ["simplificar"], tex: final }];
}
