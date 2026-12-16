// Compatibility validator retained for differential tests and historical callers.
// Production admitted compilation uses CAS/api.compilarRealRapido directly.
import { compilarRealRapido, type FuncionNativa } from "../CAS/api";
import { compilarConParserMathjs } from "./compiladorMathjs";
export { potenciaReal, potenciaPrincipalReal, logaritmoReal } from "../CAS/api";
export type { FuncionNativa } from "../CAS/api";

const PUNTOS_SONDA: readonly number[] = [
  0, 1, -1, 2, -2, 0.5, -0.5, 1.5, -1.5, 2.5, -2.5, 3, -3,
  0.1, -0.1, 0.001, -0.001, 10, -10, 100, -100, 1e6, -1e6, 1e-6, -1e-6,
  Math.PI, -Math.PI, Math.PI / 2, -Math.PI / 2, Math.E, -Math.E,
  0.1 * 30, 1 / 3, -1 / 3, 0.7071067811865476, -1.4142135623730951,
  7.389056098930649, 0.36787944117144233, 123.456, -987.654,
];

function equivalentes(a: unknown, b: number): boolean {
  const va = typeof a === "number" ? a : NaN;
  const naA = Number.isNaN(va), naB = Number.isNaN(b);
  if (naA || naB) return naA && naB;
  if (!Number.isFinite(va) || !Number.isFinite(b)) return va === b; // ±Infinity con signo
  // Tolerancia RELATIVA: ambas rutas hacen la misma aritmética IEEE, pero el orden de las
  // operaciones puede diferir en el último bit (mathjs mete llamadas intermedias).
  return Math.abs(va - b) <= 1e-12 * Math.max(1, Math.abs(va), Math.abs(b));
}

export function compilarNativo(expr: string, variables: readonly string[], referencia: (valores: readonly number[]) => unknown): FuncionNativa | null {
 const candidata = compilarRealRapido(expr, variables) ?? compilarConParserMathjs(expr, variables);
 if (!candidata) return null;
 for (const punto of puntosDeSonda(variables.length)) {
  let esperado: unknown;
  try { esperado = referencia(punto); } catch { esperado = NaN; }
  if (!equivalentes(esperado, candidata(...punto))) return null;
 }
 return candidata;
}

function puntosDeSonda(n: number): number[][] {
  if (n <= 0) return [[]];
  if (n === 1) return PUNTOS_SONDA.map((v) => [v]);
  const puntos: number[][] = [];
  for (const v of PUNTOS_SONDA) puntos.push(new Array<number>(n).fill(v));
  for (let d = 1; d < PUNTOS_SONDA.length; d++) {
    const fila: number[] = [];
    for (let k = 0; k < n; k++) fila.push(PUNTOS_SONDA[(d * (k + 1)) % PUNTOS_SONDA.length]);
    puntos.push(fila);
  }
  return puntos;
}
