import { type Expresion, contieneSimbolo, esExacta, simbolosDe, recorrer,
  CERO_E, UNO_E, racional, suma as sumaE, producto as productoE } from "../nucleo/expresion";
import { type Racional, rac, suma, producto, comparar } from "../../math/racional";
import { ordenar } from "../nucleo/orden";
import { iguales } from "../nucleo/igualdad";
import { compararRealesConRecursos } from "../numeros/evaluacionReal";
import { RecursosExactos, FalloProveedor } from "../transformar/exactos/recursos";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

// These are ordering keys only, never rewrite rules or tests for like terms.
// The caller supplies normalized exact exponents. In particular sqrt(x^2)
// stays opaque: its real value is |x|, so it is not identified with x.
function exponente(e: Expresion, variable: string, limite: { nodos: number }): Expresion | null {
  if (--limite.nodos < 0) return null;
  if (!contieneSimbolo(e, variable)) return CERO_E;
  if (e.clase === "simbolo") return UNO_E;
  if (e.clase === "producto") {
    let grado: Expresion = CERO_E;
    for (const f of e.factores) {
      const g = exponente(f, variable, limite);
      if (g === null) return null;
      const a = racionalLiteral(grado), b = racionalLiteral(g);
      if (a && b) {
        const q = suma(a, b); if (!acotado(q)) return null;
        grado = racional(q);
      } else if (b?.n !== 0n) grado = a?.n === 0n ? g : sumaE([grado, g]);
    }
    return grado;
  }
  if (e.clase === "potencia") {
    if (e.base.clase === "simbolo" && e.base.nombre === variable)
      return simbolosDe(e.exponente).length === 0 ? e.exponente : null;
    const q = racionalLiteral(e.exponente);
    // Integer outer powers do not introduce an unproved fractional-power law.
    if (q === null || q.d !== 1n) return null;
    const g = exponente(e.base, variable, limite);
    if (g === null) return null;
    const a = racionalLiteral(g);
    if (a === null) return productoE([g, racional(q)]);
    const grado = producto(a, q);
    return acotado(grado) ? racional(grado) : null;
  }
  if (e.clase === "aplicacion") {
    const indice = e.funcion === "sqrt" && e.args.length === 1 ? rac(2n)
      : e.funcion === "cbrt" && e.args.length === 1 ? rac(3n)
      : e.funcion === "nthRoot" && e.args.length === 2 ? racionalLiteral(e.args[1]) : null;
    if (indice === null || indice.d !== 1n || indice.n === 0n) return null;
    // Ignore variable-independent coefficients only in the ordering key. The
    // original root and its complete domain remain in the permuted term.
    let u = e.args[0];
    if (u.clase === "producto") {
      const variables = u.factores.filter(f => contieneSimbolo(f, variable));
      if (variables.length !== 1) return null;
      u = variables[0];
    }
    if (u.clase === "simbolo" && u.nombre === variable) return racional(rac(1n, indice.n));
    // The existing normalizer writes x^(p/2), odd positive p, as sqrt(x^p).
    if (e.funcion === "sqrt" && u.clase === "potencia"
        && u.base.clase === "simbolo" && u.base.nombre === variable) {
      const p = racionalLiteral(u.exponente);
      if (p !== null && p.d === 1n && p.n > 0n && p.n % 2n === 1n) return racional(rac(p.n, 2n));
    }
  }
  return null;
}

function acotado(q: Racional): boolean {
  return q.n.toString(2).length <= 4096 && q.d.toString(2).length <= 4096;
}
function racionalLiteral(e: Expresion): Racional | null {
  return e.clase === "literal" && e.numero.clase === "racional" && acotado(e.numero.valor)
    ? e.numero.valor : null;
}

/** Stable permutation for comparable powers, preserving the caller's tie-breaker.
 * Without an explicit variable, requires exactly one free symbol in the sum.
 * Unknown powers/functions, mixed variables and bounded analysis failures return
 * null: the caller retains its existing deterministic order. No term is changed.
 */
export function indicesExponentesDescendentes(es: readonly Expresion[], variable?: string): number[] | null {
  if (es.length < 2 || es.length > 512 || !es.every(esExacta)) return null;
  let escalar = true;
  for (const e of es) recorrer(e, n => { if (["familia", "rama", "condicionado"].includes(n.clase)) escalar = false; });
  if (!escalar) return null;
  if (variable === undefined) {
    const variables = new Set(es.flatMap(simbolosDe));
    if (variables.size !== 1) return null;
    variable = variables.values().next().value;
  }
  if (variable === undefined) return null;
  const grados = es.map(e => exponente(e, variable, { nodos: 512 }));
  if (grados.some(g => g === null)) return null;
  let recursos: RecursosExactos | undefined, desconocida = false;
  try {
    const indices = es.map((_, i) => i).sort((a, b) => {
      if (desconocida) return 0;
      const x = grados[b]!, y = grados[a]!, qx = racionalLiteral(x), qy = racionalLiteral(y);
      if (qx && qy) return comparar(qx, qy);
      if (iguales(x, y)) return 0;
      // Certified disjoint real bounds establish order without replacing an
      // exact exponent by a decimal. Overlap never establishes equality.
      recursos ??= new RecursosExactos({ presupuesto: { operaciones: 12000, celdas: 8000, bits: 4096, milisegundos: plazoSeguridad(24) } });
      const c = compararRealesConRecursos(x, y, recursos);
      if (c === undefined) desconocida = true;
      return c ?? 0;
    });
    // Discard the entire tentative permutation if any comparison is unknown;
    // treating unknown pairs as ties could violate comparator transitivity.
    return desconocida ? null : indices;
  } catch (error) {
    if (error instanceof FalloProveedor) return null;
    throw error;
  }
}

/** Canonical sums retain the existing structural order as their secondary key. */
export function ordenarSumandos(es: readonly Expresion[]): Expresion[] {
  const secundaria = ordenar(es), indices = indicesExponentesDescendentes(secundaria);
  // Preserve the existing scalar/constant convention when there is no pair
  // of variable-dependent terms to compare (also used by domain certificates).
  const variables = new Set(es.flatMap(simbolosDe));
  const variable = variables.size === 1 ? variables.values().next().value : undefined;
  if (indices === null || variable === undefined || es.filter(e => contieneSimbolo(e, variable)).length < 2) return secundaria;
  return indices.map(i => secundaria[i]);
}
