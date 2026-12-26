// Constantes escritas con funciones (`cos(π/6)`, `|−1/3|`, `ln(1/e)`) llevadas a su valor exacto. El
// valor numérico solo propone el candidato: cada paso se comprueba antes de sustituirlo.

import { FunctionNode, ParenthesisNode, parse, type MathNode } from "mathjs";
import { leerEntradaSimbolica, verificarIgualdadReal } from "../CAS/api";

const SENOS = ["0", "(sqrt(6)-sqrt(2))/4", "1/2", "sqrt(2)/2", "sqrt(3)/2", "(sqrt(6)+sqrt(2))/4", "1"];

/** `sin(kπ/12)`. */
function seno(k: number): string {
  const n = ((k % 24) + 24) % 24, m = n % 12, valor = SENOS[m <= 6 ? m : 12 - m];
  return n > 12 && valor !== "0" ? `-(${valor})` : valor;
}

const DIRECTAS: Readonly<Record<string, (k: number) => string | null>> = {
  sin: seno,
  cos: (k) => seno(k + 6),
  tan: (k) => (seno(k + 6) === "0" ? null : `(${seno(k)})/(${seno(k + 6)})`),
  sec: (k) => (seno(k + 6) === "0" ? null : `1/(${seno(k + 6)})`),
  csc: (k) => (seno(k) === "0" ? null : `1/(${seno(k)})`),
  cot: (k) => (seno(k) === "0" ? null : `(${seno(k + 6)})/(${seno(k)})`),
};
const INVERSAS: Readonly<Record<string, string>> = { asin: "sin", acos: "cos", atan: "tan" };

function iguales(a: string, b: string): boolean {
  const p = leerEntradaSimbolica(a, "lmath"), q = leerEntradaSimbolica(b, "lmath");
  return Boolean(p && q && verificarIgualdadReal(p.expresion, q.expresion, { uso: "evaluar", variable: "x", supuestos: [] }));
}

function valorDe(n: MathNode): number {
  try { const v: unknown = n.compile().evaluate({}); return typeof v === "number" ? v : NaN; } catch { return NaN; }
}

/** El entero `k` con `v = k·unidad`, si está a un redondeo. */
const multiplo = (v: number, unidad: number): number | null => {
  const k = Math.round(v / unidad);
  return Math.abs(k) < 1e6 && Math.abs(v - k * unidad) <= 1e-12 * Math.max(1, Math.abs(v)) ? k : null;
};

function reducirFuncion(nombre: string, args: readonly MathNode[]): string | null {
  const [arg] = args, texto = `(${arg.toString()})`, v = valorDe(arg);
  if (!Number.isFinite(v)) return null;
  // `dom(valor, guarda)`: el valor, allí donde la guarda existe.
  if (nombre === "dom") return args.length === 2 && Number.isFinite(valorDe(args[1])) ? texto : null;
  if (nombre === "abs") {
    if (Math.abs(v) > 1e-9) return v < 0 ? `-${texto}` : texto;
    return iguales(texto, "0") ? "0" : null;
  }
  if (nombre === "sign") return Math.abs(v) > 1e-9 ? String(Math.sign(v)) : null;
  if (nombre === "exp") return `e^${texto}`;
  const directa = DIRECTAS[nombre];
  if (directa) {
    const k = multiplo(v, Math.PI / 12);
    return k !== null && iguales(texto, `${k}*pi/12`) ? directa(k) : null;
  }
  const inversa = INVERSAS[nombre];
  if (inversa) {
    const k = multiplo({ asin: Math.asin, acos: Math.acos, atan: Math.atan }[nombre as "asin"](v), Math.PI / 12);
    const vuelta = k === null ? null : DIRECTAS[inversa](k);
    return vuelta !== null && iguales(texto, vuelta) ? `${k}*pi/12` : null;
  }
  if (nombre === "log") {
    const base = args[1] ? `(${args[1].toString()})` : "e", b = args[1] ? valorDe(args[1]) : Math.E;
    if (!(v > 0 && b > 0 && b !== 1)) return null;
    const k = multiplo(Math.log(v) / Math.log(b), 1 / 12);
    return k !== null && Math.abs(k) <= 240 && iguales(texto, `${base}^(${k}/12)`) ? `${k}/12` : null;
  }
  return null;
}

/** La misma constante sin las funciones que se saben evaluar. */
export function reducirConstante(expr: string): string {
  try {
    const reducir = (n: MathNode): MathNode => {
      const con = n.map(reducir), { type, fn, args } = con as unknown as { type: string; fn: { name?: string }; args: MathNode[] };
      if (type !== "FunctionNode" || !(con instanceof FunctionNode) || args.length === 0) return con;
      const sale = reducirFuncion(fn.name ?? "", args);
      return sale === null ? con : new ParenthesisNode(parse(sale));
    };
    return reducir(parse(expr)).toString();
  } catch { return expr; }
}

/** Si se demuestra que las dos constantes valen lo mismo. */
export const mismaConstante = (a: string, b: string): boolean => iguales(reducirConstante(a), reducirConstante(b));
