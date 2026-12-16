// `simplify` / `derivative` de mathjs con presupuesto DETERMINISTA
//
// `simplify` (mathjs) empareja cada regla contra sumas y productos APLANADOS y, como son
// conmutativos, prueba sus combinaciones de operandos: el coste crece de forma
// superexponencial con el nº de operandos de la mayor suma o producto, no con el tamaño del
// texto. Medido (2026-11-30, Node 22, portátil):
//
//     y² − (x−1)(x−2)…(x−k)      k=8: 0,3 s   k=10: 4 s    k=12: 57 s   k=16: minutos
//     d/dx (x−1)(x−2)…(x−k)      k=10: 2,5 s  k=12: 18 s
//     Σ sin²(ix)+cos²(ix), 16 pares: > 15 s
//
// y no consulta ningún reloj, así que ni el plazo de seguridad del CAS ni el de 24 ms que
// había antes podían cortarlo: bloqueaba el hilo de Obsidian al dibujar `_derivate`, al
// simplificar un bloque o al abrir el ⓘ de una curva implícita.
//
// Esta guarda mide el árbol ANTES de llamar a mathjs y, si pasa del presupuesto, devuelve la
// MISMA expresión sin simplificar. Es siempre la misma función —solo menos pulida—, así que
// ningún llamador puede publicar nada falso por ello: los que buscaban una cancelación no la
// encuentran y se quedan con su forma anterior o con «no se pudo». Degradación honesta, no
// congelación. Es determinista —la misma entrada se rechaza en cualquier máquina—, como
// `LIMITE_EXPANSION` para `rationalize` (ver `expansion.ts`).

import { derivative, parse, simplify, type MathNode } from "mathjs";

/**
 * Presupuesto. `operandos`: el máximo de operandos de una suma (±) o un producto (×, ÷)
 * aplanados; con las reglas por defecto el coste se duplica, más o menos, por cada operando
 * más. `nodos`: los árboles medianos con cocientes anidados (las derivadas de un cociente)
 * son caros aunque ninguna cadena sea larga.
 *
 * Calibrado (2026-11-30) registrando las 4470 llamadas reales a `simplify` de un corpus de
 * 2745 entradas (las de simplificar, despejar, derivar, los ⓘ y las integrales): con 12 y 250
 * solo se rechazan llamadas que ya tardaban ≥ 100 ms, ninguna rápida. Lo que queda por encima
 * de 1 s son cocientes medianos en el ⓘ de una implícita, que se calcula en el worker.
 */
export const LIMITE_SIMPLIFY = { operandos: 12, nodos: 250 };

export interface MedidaSimplify { readonly operandos: number; readonly nodos: number }

type NodoLibre = MathNode & { type: string; op?: string; args?: MathNode[]; content?: MathNode };

const sinParentesis = (n: NodoLibre): NodoLibre =>
  n.type === "ParenthesisNode" && n.content ? sinParentesis(n.content as NodoLibre) : n;

/** "+" para sumas y restas binarias, "*" para productos y cocientes; null en otro caso. */
function grupo(n: NodoLibre): "+" | "*" | null {
  const m = sinParentesis(n);
  if (m.type !== "OperatorNode" || m.args?.length !== 2) return null;
  return m.op === "+" || m.op === "-" ? "+" : m.op === "*" || m.op === "/" ? "*" : null;
}

/** Mide el árbol en una sola pasada (lineal): nodos y operandos de la mayor cadena aplanada. */
export function medirSimplify(raiz: MathNode): MedidaSimplify {
  let nodos = 0, operandos = 0;
  // Cada nodo devuelve cuántos operandos aporta a la cadena de su padre si es del mismo grupo.
  const visitar = (n: NodoLibre, grupoPadre: "+" | "*" | null): number => {
    nodos++;
    const m = sinParentesis(n);
    if (m !== n) nodos++;
    const g = grupo(m);
    let propios = 1;
    if (g !== null) {
      propios = visitar(m.args![0] as NodoLibre, g) + visitar(m.args![1] as NodoLibre, g);
      if (g !== grupoPadre) operandos = Math.max(operandos, propios);
    } else {
      for (const h of hijos(m)) visitar(h, null);
    }
    return g !== null && g === grupoPadre ? propios : 1;
  };
  visitar(raiz as NodoLibre, null);
  return { operandos, nodos };
}

function hijos(n: NodoLibre): NodoLibre[] {
  const r: NodoLibre[] = [];
  (n as unknown as { forEach(f: (h: MathNode) => void): void }).forEach((h) => r.push(h as NodoLibre));
  return r;
}

export function dentroDePresupuesto(m: MedidaSimplify): boolean {
  return m.operandos <= LIMITE_SIMPLIFY.operandos && m.nodos <= LIMITE_SIMPLIFY.nodos;
}

/**
 * Observador opcional de cada llamada (medida, si se simplificó, ms). Solo lo instalan las
 * sondas de calibración (`tmp/riesgo`); en producción es null y no se mide ningún tiempo.
 */
export const observadorSimplify: { f: ((m: MedidaSimplify, simplificada: boolean, ms: number, nodo: MathNode) => void) | null } = { f: null };

function simplificarMedido(nodo: MathNode, resto: unknown[]): MathNode {
  const medida = medirSimplify(nodo), cabe = dentroDePresupuesto(medida);
  const t0 = observadorSimplify.f ? performance.now() : 0;
  const r = cabe ? (simplify as unknown as (...a: unknown[]) => MathNode)(nodo, ...resto) : nodo.cloneDeep();
  observadorSimplify.f?.(medida, cabe, performance.now() - t0, nodo);
  return r;
}

/** `simplify` de mathjs con la misma firma; fuera de presupuesto, la expresión sin simplificar. */
export function simplifyAcotado(expr: MathNode | string, ...resto: unknown[]): MathNode {
  return simplificarMedido(typeof expr === "string" ? parse(expr) : expr, resto);
}
/** Las reglas por defecto, para quien las extiende (`[...simplify.rules, …]`). */
simplifyAcotado.rules = (simplify as unknown as { rules: unknown[] }).rules;

/**
 * `derivative` de mathjs. Con `simplify` (el valor por defecto de mathjs), mathjs deriva y
 * después simplifica el resultado; aquí se hace lo mismo, pero si la derivada cruda pasa del
 * presupuesto se devuelve SIN simplificar —es la misma función, solo menos pulida—, que es lo
 * que ya hacen los llamadores con `simplify: false`.
 */
export function derivativeAcotado(expr: MathNode | string, variable: string,
  opciones: { simplify?: boolean } = {}): MathNode {
  const cruda = derivative(expr, variable, { simplify: false });
  return opciones.simplify === false ? cruda : simplificarMedido(cruda, []);
}
