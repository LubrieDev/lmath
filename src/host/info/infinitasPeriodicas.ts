// ¿Las soluciones de un sistema se repiten sin fin? Aparte del DOM para poder probarlo.
//
// Que haya una trigonométrica y tres soluciones o más no basta: `y = sin x ∩ y = x/2` tiene
// exactamente tres, porque la otra curva se escapa de la banda [−1, 1]. Se exige además una
// condición NECESARIA: que las soluciones lleguen al borde de lo explorado por los dos lados.
//
// No demuestra infinitud (por muestreo no se puede) y es asimétrico a propósito: puede callarse
// ante un sistema que sí tiene infinitas, y entonces lista las encontradas, que es cierto; pero
// no anuncia infinitas ante uno que tiene tres.

import { DOMINIO_X } from "../../CAS/api-legado";
import type { ResultadoBloque } from "../../CAS/api-legado";

const MIN_PERIODICO = 3;

const BORDE = 0.9;

/**
 * @param resultado   de ahí salen los puntos, si la lista es aproximada (solo entonces puede
 *                    haber periodicidad) y qué variable se barrió, sobre la que se mide el alcance.
 * @param hayTrigonometria  si alguna ecuación del bloque usa una función periódica.
 */
export function infinitasPorPeriodicidad(
  resultado: ResultadoBloque, hayTrigonometria: boolean
): boolean {
  if (resultado.tipo !== "puntos" || !resultado.aproximado || !hayTrigonometria || resultado.exploradas.length===0) return false;
  const puntos = resultado.puntos;
  if (puntos.length < MIN_PERIODICO) return false;

  // La coordenada que se recorrió: con el barrido en y, mirar la x no dice nada del alcance.
  const enY = resultado.exploradas.length > 0 && !resultado.exploradas.includes("x");
  const coordenada = (p: { x: number; y: number }): number => (enY ? p.y : p.x);

  const limite = Math.max(Math.abs(DOMINIO_X[0]), Math.abs(DOMINIO_X[1])) * BORDE;
  return puntos.some((p) => coordenada(p) <= -limite)
    && puntos.some((p) => coordenada(p) >= limite);
}
