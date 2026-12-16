// aritmetica — las fracciones enteras del despejador
//
// Ayudantes numéricos que comparten las piezas del despeje y las condiciones de dominio:
// leer un exponente `y^{3/2}`, reducir el grado común, escribir `x/2` y no `2x/4`, sacar
// el factor cuadrado de un radicando. Viven aparte porque los comparten y ninguno es dueño.

import { LIMITE_FRACCIONES } from "../../algebra/expr/fracciones";

/** Máximo común divisor de dos enteros (valor absoluto). */
export const mcdEnteros = (a: number, b: number): number => (b === 0 ? Math.abs(a) : mcdEnteros(b, Math.abs(a % b)));

/** Mayor s con s² | g: saca el factor cuadrado del radicando (`√12 = 2√3`, `√(16d) = 4√d`). */
export function mayorCuadrado(g: number): number {
  for (let s = Math.floor(Math.sqrt(g)); s >= 2; s--) if (g % (s * s) === 0) return s;
  return 1;
}

/** Reduce num/den a términos mínimos con den>0. null si den es 0. */
export function normalizarFraccion(num: number, den: number): { num: number; den: number } | null {
  if (den === 0) return null;
  if (den < 0) { num = -num; den = -den; }
  const g = mcdEnteros(Math.abs(num), den) || 1;
  return { num: num / g, den: den / g };
}

/** Fracción exacta `num/den` de un decimal positivo, con el listón común de denominador que
 *  separa la fracción que alguien escribió de la expansión de un decimal. null si no cae en
 *  ninguna. */
export function fraccionSencilla(v: number): { num: number; den: number } | null {
  for (let den = 2; den <= LIMITE_FRACCIONES; den++) {
    const num = v * den;
    if (Math.abs(num - Math.round(num)) <= 1e-9 * Math.max(1, Math.abs(num)))
      return normalizarFraccion(Math.round(num), den);
  }
  return null;
}
