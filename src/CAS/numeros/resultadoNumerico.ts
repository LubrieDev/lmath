/** Operational binary64 observations with no certified error bound; never
 * certificates of the original real domain or correct final rounding. */
export type CausaIncidenciaNumerica = "division-por-cero" | "potencia-en-cero" | "polo-numerico"
  | "resultado-indeterminado" | "desbordamiento";
export interface IncidenciaNumerica {
  readonly causa: CausaIncidenciaNumerica;
  readonly operacion: string;
}
export type ResultadoEvaluacionNumerica =
  | { readonly estado: "aproximado"; readonly valor: number; readonly advertencias: readonly IncidenciaNumerica[] }
  | { readonly estado: "rechazo-numerico" | "rango-no-resuelto" | "indeterminado"; readonly incidencias: readonly IncidenciaNumerica[] }
  | { readonly estado: "entrada-invalida"; readonly motivo: "aridad" | "valor-no-finito" };
export type FuncionNumericaDiagnosticada = (...valores: number[]) => ResultadoEvaluacionNumerica;

export function resultadoNumerico(valor: number, incidencias: readonly IncidenciaNumerica[]): ResultadoEvaluacionNumerica {
  if (incidencias.some(i => i.causa === "division-por-cero" || i.causa === "potencia-en-cero" || i.causa === "polo-numerico"))
    return { estado: "rechazo-numerico", incidencias };
  const rango = incidencias.some(i => i.causa === "desbordamiento");
  if (!Number.isFinite(valor) || incidencias.some(i => i.causa === "resultado-indeterminado"))
    return { estado: rango ? "rango-no-resuelto" : "indeterminado", incidencias };
  return { estado: "aproximado", valor, advertencias: incidencias };
}
