/** Pasada estructural determinista, opt-in. No invoca registro, scoring ni
 * búsqueda. Cada reemplazo se verifica contra la misma base de confianza que
 * los candidatos; el agotamiento jamás se etiqueta como normalización completa. */
import { type Expresion } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { LimiteExacto } from "../numeros/error";
import { type ContextoSimbolico, type PasoTransformacion, type PresupuestoSimbolico } from "./contrato";
import { enRuta, inspeccionar, LIMITES_SIMBOLICOS, posiciones, presupuestoAdmisible, reemplazar } from "./estructura";
import { normalizarNodoEstructural } from "./inferencias";
import { contextoValido, verificarCandidato } from "./verificar";
import { supuestosConsistentes } from "./supuestos";
import { copiarContexto } from "./condiciones";

export interface ResultadoNormalizacion {
  readonly expresion: Expresion;
  readonly contexto: ContextoSimbolico;
  readonly pasos: readonly PasoTransformacion[];
  readonly estado: "normalizado" | "presupuesto" | "cancelado" | "entrada-no-soportada" | "supuestos-inconsistentes";
  readonly limite?: string;
  readonly intentos: number;
}
export interface OpcionesNormalizacion {
  readonly presupuesto?: Partial<PresupuestoSimbolico>;
  readonly cancelado?: () => boolean;
  readonly reloj?: () => number;
}

export function normalizarEstructural(original: Expresion, contexto: ContextoSimbolico,
  opciones: OpcionesNormalizacion = {}): ResultadoNormalizacion {
  const p = { ...LIMITES_SIMBOLICOS, ...opciones.presupuesto };
  if (!presupuestoAdmisible(p)) throw new RangeError("Presupuesto de normalización inválido");
  if (!contextoValido(contexto)) throw new RangeError("Contexto de normalización inválido");
  const c = copiarContexto(contexto);
  const reloj = opciones.reloj ?? (() => performance.now()), inicio = reloj();
  const pasos: PasoTransformacion[] = [];
  let actual = original, intentos = 0;
  const terminar = (estado: ResultadoNormalizacion["estado"], limite?: string): ResultadoNormalizacion =>
    ({ expresion: actual, contexto: c, pasos, estado, limite, intentos });
  const interrupcion = (): ResultadoNormalizacion | null => {
    if (opciones.cancelado?.()) return terminar("cancelado");
    if (reloj() - inicio >= p.milisegundos) return terminar("presupuesto", "tiempo");
    return null;
  };
  const inicial = interrupcion(); if (inicial) return inicial;
  if (!supuestosConsistentes(c)) return terminar("supuestos-inconsistentes");
  const entrada = inspeccionar(original, p);
  if (!entrada.valida) return terminar(["nodos", "profundidadAST", "bits"].includes(entrada.motivo)
    ? "presupuesto" : "entrada-no-soportada", entrada.motivo);

  // Pasadas de abajo arriba y derecha a izquierda. Al reemplazar un hijo y
  // aplanar su padre no se desplazan los hermanos aún pendientes a su izquierda.
  // Se exige una pasada sin cambios para declarar punto fijo. Incluso ante un
  // defecto de terminación, el número de intentos corta el trabajo y la traza.
  for (;;) {
    let cambio = false;
    const rutas = [...posiciones(actual)].reverse();
    for (const ruta of rutas) {
      const corte = interrupcion(); if (corte) return corte;
      if (intentos >= p.candidatos) return terminar("presupuesto", "intentos");
      intentos++;
      const sub = enRuta(actual, ruta);
      if (!sub) continue;
      let n: Expresion | null;
      try { n = normalizarNodoEstructural(sub, c, p); }
      catch (error) {
        if (error instanceof LimiteExacto) return terminar("presupuesto", error.operacion);
        throw error;
      }
      if (n === null || iguales(n, sub)) continue;
      const resultado = reemplazar(actual, ruta, n);
      const medida = inspeccionar(resultado, p);
      if (!medida.valida) return terminar("presupuesto", medida.motivo);
      const propuesta = { transformacion: "normalizacion-estructural", ley: "estructura" as const, ruta, resultado };
      const validacion = verificarCandidato(actual, propuesta, c, p);
      if (validacion.estado !== "demostrada")
        throw new Error(`Fallo interno de normalización: ${validacion.motivo}`);
      pasos.push({ origen: actual, propuesta, evidencia: validacion.evidencia });
      actual = resultado;
      cambio = true;
    }
    if (!cambio) return terminar("normalizado");
  }
}
