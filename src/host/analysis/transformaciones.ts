import { despejarEcuaciones } from "../../CAS/api-legado";
import { simplificarEcuaciones } from "../../CAS/api-legado";
import type { AjustesTransformaciones } from "../ajustes";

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
    try { base = despejarEcuaciones(base); } catch { /* conserva el resultado anterior */ }
  }
  // Simplificar no es configurable: todo bloque se muestra simplificado.
  try { base = simplificarEcuaciones(base); } catch { /* conserva el resultado anterior */ }
  return base;
}
