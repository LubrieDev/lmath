import { FalloProveedor, RecursosExactos, type OpcionesExactas, type EstadisticasExactas } from "../transformar/exactos/recursos";

/** Completion of a bounded operation, not a mathematical certificate by itself.
 * The payload retains its own exactness, domain and completeness contract. */
export type ResultadoOperacionExacta<T> =
  | { readonly estado: "calculado"; readonly valor: T; readonly estadisticas: Readonly<EstadisticasExactas> }
  | { readonly estado: "presupuesto" | "cancelado" | "no-soportado" | "entrada-invalida"; readonly motivo: string;
      readonly estadisticas: Readonly<EstadisticasExactas> };

/** Reuses the existing shared session without constructing a polynomial service.
 * Only declared capability failures are caught; caller/programming errors escape.
 * A child cannot reset its parent's budget, clock or persistent failure. */
export function ejecutarConRecursos<T>(opciones: OpcionesExactas, f: (r: RecursosExactos) => T): ResultadoOperacionExacta<T> {
  let r: RecursosExactos | undefined = opciones.recursos;
  try {
    r = new RecursosExactos(opciones);
    const valor = f(r);
    r.paso(0);
    return { estado: "calculado", valor, estadisticas: { ...r.estadisticas } };
  } catch (e) {
    if (!(e instanceof FalloProveedor)) throw e;
    return { estado: e.estado, motivo: e.motivo,
      estadisticas: r ? { ...r.estadisticas } : { operaciones: 0, celdas: 0, bitsMaximos: 0 } };
  }
}
