import { deMathjs, aMathjs, esExacta, normalizar, indicesExponentesDescendentes, type Expresion } from "../../CAS/api";
import { terminos, type Nodo } from "./nodo";

/** Analyze copies through the CAS; permute the original nodes without rewriting
 * their coefficients, radicals, signs, exclusions or exact exponent notation. */
export function indicesExponentesNodos(nodos: readonly Nodo[], variable?: string): number[] | null {
  const expresiones: Expresion[] = [];
  for (const n of nodos) {
    const e = deMathjs(n);
    if (e === null) return null;
    expresiones.push(normalizar(e));
  }
  return indicesExponentesDescendentes(expresiones, variable);
}

/** Keep a written comparable sum in additive form instead of letting the
 * historical fallback refactor it. Only the existing exact normalizer changes
 * terms; the ordering key supplies no algebraic identity or domain cancellation.
 * Written products are never expanded through this path. */
export function sumaComparableNormalizada(nodo: Nodo): Nodo | null {
  const ts = terminos(nodo);
  if (ts.length < 2 || nodo.filter(() => true).length > 96
      || indicesExponentesNodos(ts.map(t => t.nodo)) === null) return null;
  const e = deMathjs(nodo);
  if (e === null || !esExacta(e)) return null;
  return aMathjs(normalizar(e));
}
