import { parse } from "mathjs";
import { valorConstanteEstable } from "./valorConstante";
import type { Nodo } from "./nodo";

export interface DiagnosticoConstante { etiqueta: string; detalle: string }
const cache = new Map<string, DiagnosticoConstante | null>();
const constantes = new Set(["pi", "e", "tau", "phi", "Infinity", "NaN"]);

/** Examina primero los hijos: 1/(0^-1) no es cero y 0*sqrt(-1) no es real.
 * Diagnostica subexpresiones constantes y operadores con parámetros constantes
 * inválidos (raíz de índice cero); los polos de x se tratan aparte. */
export function diagnosticarConstantes(norm: string): DiagnosticoConstante | null {
  if (cache.has(norm)) return cache.get(norm)!;
  let fallo: DiagnosticoConstante | null = null;
  const valores = new Map<Nodo,unknown>();
  const cero = (n: Nodo): boolean => valores.get(n) === 0 ||
    (n.type === "ParenthesisNode" && cero(n.content)) ||
    (n.op === "*" && n.args.some(cero));
  const visitar = (n: Nodo): boolean => {
    if (n.isSymbolNode && !constantes.has(n.name)) return false;
    let constante = true;
    n.forEach((h, path) => { if (path !== "fn" && !visitar(h)) constante = false; });
    // El índice cero invalida la raíz para cualquier radicando, aunque este
    // dependa de x. Se lee el índice del AST, no el NaN de una muestra.
    if (!fallo && n.type === "FunctionNode" && n.fn?.name === "nthRoot" &&
        n.args.length === 2 && cero(n.args[1]))
      fallo = { etiqueta: "Indefinida", detalle: "La expresión no está definida en ℝ." };
    if (!fallo && n.op === "/" && cero(n.args[1])) fallo = cero(n.args[0])
      ? { etiqueta: "Indeterminada", detalle: "La expresión produce una forma indeterminada." }
      : { etiqueta: "Indefinida", detalle: "La expresión no está definida en ℝ." };
    if (!constante || fallo) return constante;
    if (n.type === "ParenthesisNode") { valores.set(n,valores.get(n.content)); return true; }
    const v = valorConstanteEstable(n);
    valores.set(n,v);
    if (typeof v === "number" && Number.isFinite(v)) return true;
    if (v === Infinity || v === -Infinity)
      fallo = { etiqueta: "Indefinida", detalle: "La expresión no está definida en ℝ." };
    else if (typeof v !== "number" || (n.op === "^" && n.args[0].evaluate() < 0))
      fallo = { etiqueta: "No definida en ℝ", detalle: "La expresión produce valores complejos y no puede representarse en el plano real." };
    else fallo = { etiqueta: "Indeterminada", detalle: "La expresión produce una forma indeterminada." };
    return true;
  };
  try { visitar(parse(norm) as unknown as Nodo); } catch { /* el lector informa entradas inválidas */ }
  if (cache.size >= 64) cache.delete(cache.keys().next().value!);
  cache.set(norm, fallo);
  return fallo;
}
