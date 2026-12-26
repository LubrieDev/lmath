import { determinante, esCuadrada, esNula, esSingular, identidad, igualesM, multiplicarM, transponer, ampliar, altoDe, type Matriz } from "./matriz";
import type { PiezaPropios } from "./lectura";
import { entero } from "../geometria/surdo";

export const PROPIEDADES = ["nula", "identidad", "diagonal", "simetrica", "antisimetrica", "triangularSuperior", "triangularInferior", "ortogonal", "singular"] as const;
export type Propiedad = typeof PROPIEDADES[number];

/** Las que distinguen a una matriz cuadrada, sin las que ya se siguen de otra. */
export function propiedadesDe(m: Matriz): readonly Propiedad[] {
  if (esNula(m)) return ["nula"];
  if (!esCuadrada(m) || altoDe(m) === 1) return [];
  if (igualesM(m, identidad(altoDe(m)))) return ["identidad"];
  const ceros = (fuera: (i: number, j: number) => boolean): boolean => m.filas.every((f, i) => f.every((v, j) => !fuera(i, j) || v.n === 0));
  const sup = ceros((i, j) => i > j), inf = ceros((i, j) => i < j), tras = transponer(m), salida: Propiedad[] = [];
  if (sup && inf) salida.push("diagonal");
  else if (sup) salida.push("triangularSuperior");
  else if (inf) salida.push("triangularInferior");
  else if (igualesM(m, tras)) salida.push("simetrica");
  else if (m.filas.every((f, i) => f.every((v, j) => Math.abs(v.n + tras.filas[i][j].n) < 1e-12))) salida.push("antisimetrica");
  if (igualesM(multiplicarM(m, tras), identidad(altoDe(m)))) salida.push("ortogonal");
  if (esSingular(m)) salida.push("singular");
  return salida;
}

/** Lo que hace con las áreas una matriz 2×2. */
export const efectoDe = (m: Matriz): "aplasta" | "conserva" | "invierte" => { const d = determinante(m).n; return esSingular(m) ? "aplasta" : d > 0 ? "conserva" : "invierte"; };

/** `P` y `D` con `A = P D P⁻¹`, o `null` si no hay bastantes vectores propios reales. */
export function diagonalizar(p: PiezaPropios): { readonly p: Matriz; readonly d: Matriz } | null {
  const pares = p.propios.valores.flatMap((v) => v.vectores.map((x) => ({ x, v: v.valor.re })));
  if (pares.length !== altoDe(p.de)) return null;
  const juntas = pares.map((q) => q.x).reduce((a, b) => ({ filas: ampliar(a, b).filas }));
  return { p: juntas, d: { filas: pares.map((q, i) => pares.map((_, j) => i === j ? q.v : entero(0))) } };
}
