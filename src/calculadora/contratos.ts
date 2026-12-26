import { CODIGOS_FALLA, type CodigoFalla } from "../lenguaje/fallas";
import type { Unidad } from "../lenguaje/funciones";

export interface PeticionCalculadora {
  readonly entrada: string;
  readonly unidad: Unidad;
  /** Nombre y valor empaquetado; `ans` es uno más. */
  readonly nombres: readonly (readonly [string, string])[];
}
export interface Cuenta {
  readonly entrada: string;
  readonly tex: string;
  readonly texto: string;
  readonly aprox?: { readonly tex: string; readonly texto: string };
  readonly nombre?: string;
  /** El resultado es la solución de lo escrito, no algo igual a ello. */
  readonly deduce?: true;
  readonly valor: string;
}
export type RespuestaCalculadora = { readonly falla: CodigoFalla; readonly dato: string } | Cuenta;

const texto = (v: unknown, largo = 32768): boolean => typeof v === "string" && v.length <= largo;
export function esRespuestaCalculadora(v: unknown): v is RespuestaCalculadora {
  if (!v || typeof v !== "object") return false;
  const r = v as Record<string, unknown>;
  if ("falla" in r) return (CODIGOS_FALLA as readonly unknown[]).includes(r.falla) && texto(r.dato);
  const a = r.aprox as Record<string, unknown> | undefined;
  return texto(r.entrada) && texto(r.tex) && texto(r.texto) && texto(r.valor) && (r.nombre === undefined || texto(r.nombre, 200)) && (r.deduce === undefined || r.deduce === true) && (a === undefined || (texto(a?.tex) && texto(a?.texto)));
}
