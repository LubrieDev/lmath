import { parse, SymbolNode, type MathNode } from "mathjs";
import { simplifyAcotado } from "./simplifyAcotado";
import { mismaFuncion, restriccionesDe } from "../../math/dominio";
import { combinarFracciones, profundidadFraccion } from "./combinarFracciones";
import { conConstantesExactas } from "./constantesExactas";
import { compactarSumasTrigonometricas } from "./sumasTrigonometricas";
import { valorConstanteFactor, type Nodo } from "./nodo";
import { sinParentesisRedundantes } from "../formato";

/** Condiciones estructurales, además de las muestras numéricas: el barrido de una
 * variable no descubre todos los agujeros de (a/b)/(c/d). No se permite perder d≠0.
 * En noCero, un producto/cociente es no nulo si lo son TODOS sus factores. */
function condiciones(expr: string): string | null {
  const restricciones = restriccionesDe(expr);
  if (restricciones === null) return null;
  const claves = new Set<string>();
  const noCero = (n: Nodo): void => {
    if (n.type === "ParenthesisNode") return noCero(n.content);
    if (n.op === "-" && n.args.length === 1) return noCero(n.args[0]);
    if ((n.op === "*" || n.op === "/") && n.args.length === 2) {
      n.args.forEach(noCero); return;
    }
    if (n.op === "^" && n.args.length === 2) {
      const k = valorConstanteFactor(n.args[1]);
      if (k !== null && Number.isInteger(k) && k !== 0) return noCero(n.args[0]);
    }
    try {
      const v: unknown = n.evaluate();
      if (typeof v === "number" && Number.isFinite(v) && v !== 0) return;
    } catch { /* expresión variable: conservar la condición */ }
    claves.add(`noCero:${n.toString()}`);
  };
  for (const r of restricciones) {
    if (r.tipo === "noCero") noCero(parse(r.expr) as unknown as Nodo);
    else claves.add(`${r.tipo}:${r.expr}`);
  }
  return [...claves].sort().join("|");
}

const EVALUACION_EXACTA = new Set(["sqrt", "cbrt", "nthRoot", "abs"]);
/** `simplify` evalúa a decimal toda función de un número: `arcsin(1/3)` volvía como `0.3398…`. */
function conFuncionesConstantes(n: Nodo, transformar: (n: Nodo) => Nodo): Nodo {
  const valores = new Map<string, Nodo>(), nombres = new Map<string, string>();
  const ocultar = (m: Nodo): Nodo => {
    if (m.type !== "FunctionNode" || EVALUACION_EXACTA.has(m.fn?.name) ||
        m.filter((x, path) => x.isSymbolNode === true && path !== "fn" && x.name !== "e" && x.name !== "pi").length) return m.map(ocultar);
    const clave = m.toString(), nombre = nombres.get(clave) ?? `_lmathFuncion${nombres.size}`;
    nombres.set(clave, nombre); valores.set(nombre, m);
    return new SymbolNode(nombre) as unknown as Nodo;
  };
  return transformar(ocultar(n)).transform((m: Nodo) => m.isSymbolNode ? valores.get(m.name) ?? m : m);
}

/** Usa el combinador existente también dentro de argumentos de funciones.
 * Solo fracciones realmente anidadas; no junta sumas ya legibles por sistema.
 * Presupuestos explícitos para no disparar expansión en una pasada de presentación. */
function aplanar(n: Nodo): Nodo {
  if (profundidadFraccion(n) < 2) return n;
  const m = n.map(h => aplanar(h));
  if (m.type !== "OperatorNode" || profundidadFraccion(m) < 2) return m;
  const nodos = m.filter(() => true);
  if (nodos.length > 128 || nodos.some(h => h.op === "^" &&
      Math.abs(valorConstanteFactor(h.args[1]) ?? 0) > 16)) return m;
  try {
    const candidato = sinParentesisRedundantes(conFuncionesConstantes(m, oculta => conConstantesExactas(oculta, h => combinarFracciones(
      simplifyAcotado(combinarFracciones(h) as unknown as MathNode, {}, { fractionsLimit: 1000000000 }) as unknown as Nodo))));
    const original = m.toString(), siguiente = candidato.toString();
    if (profundidadFraccion(candidato) >= profundidadFraccion(m) || siguiente.length > 2 * original.length + 32)
      return m;
    const antes = condiciones(original), despues = condiciones(siguiente);
    return antes !== null && antes === despues && mismaFuncion(original, siguiente) ? candidato : m;
  } catch { return m; }
}

/** Acabado compartido, posterior al álgebra genérica: no vuelve a expandir los
 * productos trigonométricos ni inventa singularidades para acortar una fórmula. */
export function compactarExpresion(n: Nodo): Nodo {
  return compactarSumasTrigonometricas(aplanar(n));
}
