import { despejarEcuaciones } from "../../CAS/api-legado";
import { simplificarEcuaciones } from "../../CAS/api-legado";
import { esDegenerada, leerConica } from "../../solver/conica";
import { leerDesigualdad } from "../../engine/parsing/desigualdad";
import { esPorTrozos } from "../../engine/parsing/trozos";
import type { AjustesTransformaciones } from "../ajustes";

/** `(x-1)²/9 + (y+1)²/4 = 1` ya es la forma canónica: desarrollarla esconde el centro y los semiejes. */
function esCanonicaEscrita(ecuacion: string): boolean {
  if (!/\)\s*\^\s*\{?\s*2/.test(ecuacion) || /^\s*[xy]\s*=/.test(ecuacion)) return false;
  const conica = leerConica(ecuacion);
  return conica !== null && !esDegenerada(conica);
}

/** Despejar o simplificar partiendo por el `=` estropearía una desigualdad: se queda como se escribió. */
export const salvoDesigualdades = (fn: (ecuaciones: readonly string[]) => string[]) =>
  (ecuaciones: readonly string[]): string[] => ecuaciones.map((ec) => leerDesigualdad(ec) || esPorTrozos(ec) ? ec : fn([ec])[0]);

/**
 * Las transformaciones automáticas de los ajustes, en orden despejar → simplificar, con el mismo
 * pipeline que los botones del panel. Si una lanza se conserva el resultado anterior: nunca rompe
 * el render.
 */
export function baseAutomatica(
  ecuaciones: readonly string[],
  ajustes: AjustesTransformaciones
): readonly string[] {
  let base: readonly string[] = ecuaciones;
  if (ajustes.despejarAuto) {
    try { base = salvoDesigualdades(despejarEcuaciones)(base); } catch { /* conserva el resultado anterior */ }
  }
  // Simplificar no es configurable: todo bloque se muestra simplificado.
  try { base = base.map((ec) => esPorTrozos(ec) || esCanonicaEscrita(ec) || leerDesigualdad(ec) ? ec : simplificarEcuaciones([ec])[0]); } catch { /* conserva el resultado anterior */ }
  return base;
}
