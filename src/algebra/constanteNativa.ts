// Compatibility admission, not a second evaluator. Numerical algorithms and
// the operational IR stay behind the mathematical facade.
import { leerProgramaNumerico, leerProgramaNumericoAcotado, LIMITES_LECTURA_NUMERICA,
  compilarProgramaReal, compilarProgramaRealDiagnosticado, ejecutarConRecursos,
  type ProgramaNumerico, type FuncionNativa, type FuncionNumericaDiagnosticada,
  type OpcionesExactas, type ResultadoOperacionExacta } from "../CAS/api";

function esLiteralConSigno(n: ProgramaNumerico): boolean {
  while (n.clase === "unaria") n = n.argumento;
  return n.clase === "numero";
}

/** The native backend currently uses exact closed-power metadata. A computed
 * exponent can differ from historical binary64 association. Keep that family
 * on its existing route until its contract has been decided separately. */
function exponentesEscritos(programa: ProgramaNumerico, paso?: () => void): boolean {
  const pila = [programa];
  while (pila.length) {
    paso?.();
    const n = pila.pop()!;
    if (n.clase === "binaria") {
      if (n.operador === "^" && !n.fraccionEscrita && !esLiteralConSigno(n.derecha)) return false;
      pila.push(n.izquierda, n.derecha);
    } else if (n.clase === "unaria") pila.push(n.argumento);
    else if (n.clase === "funcion") pila.push(...n.argumentos);
  }
  return true;
}

/** Already-normalized input, empty scope. null means NOT ADMITTED, not a real
 * domain rejection. An admitted closure returning NaN must not trigger fallback.
 * Finite binary64 evaluation is neither exact algebra nor a domain certificate. */
export function prepararConstanteNativa(texto: string): FuncionNativa | null {
  const programa = leerProgramaNumerico(texto);
  return programa && exponentesEscritos(programa) ? compilarProgramaReal(programa, [], "finito") : null;
}

/** Same conservative admission with explicit numerical guards/range outcomes.
 * Compensated overflow may return an approximate value plus observations;
 * rejection/indeterminacy never authorizes a compatibility retry. */
export function prepararConstanteDiagnosticada(texto: string): FuncionNumericaDiagnosticada | null {
  const r = prepararConstanteDiagnosticadaAcotada(texto);
  return r.estado === "calculado" ? r.valor : null;
}

/** Reading, compatibility admission and compilation share one bounded session.
 * Validate caller requests before applying the unchanged reader ceilings. Only
 * no-soportado can authorize the historical compatibility route. */
export function prepararConstanteDiagnosticadaAcotada(texto: string, opciones: OpcionesExactas = {}): ResultadoOperacionExacta<FuncionNumericaDiagnosticada> {
  const exterior = ejecutarConRecursos({ ...opciones, presupuesto: { ...LIMITES_LECTURA_NUMERICA, ...opciones.presupuesto } }, padre =>
    ejecutarConRecursos({ recursos: padre, presupuesto: LIMITES_LECTURA_NUMERICA }, r => {
      const lectura = leerProgramaNumericoAcotado(texto, { recursos: r });
      if (lectura.estado !== "calculado") return lectura;
      if (!exponentesEscritos(lectura.valor, () => r.paso()))
        return { estado: "no-soportado", motivo: "exponente calculado fuera de admisión compatible" } as const;
      const f = compilarProgramaRealDiagnosticado(lectura.valor, []);
      return f ? { estado: "calculado", valor: f } as const
        : { estado: "no-soportado", motivo: "programa fuera del compilador real" } as const;
    }));
  if (exterior.estado !== "calculado") return exterior;
  const interior = exterior.valor;
  if (interior.estado !== "calculado") return interior;
  return { ...interior.valor, estadisticas: exterior.estadisticas };
}
