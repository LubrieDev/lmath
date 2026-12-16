import { type Expresion, simbolo } from "../nucleo/expresion";
import { type ContextoSimbolico, type PasoTransformacion, type FormulaSupuestos } from "./contrato";
import { contextoValido, verificarTrayectoria } from "./verificar";
import { supuestosConsistentes } from "./supuestos";
import { inspeccionar, LIMITES_SIMBOLICOS } from "./estructura";
import { equivalentesAlfa, ErrorAmbito, type TerminoSimbolico, sustituirLibres, validarAmbito, variablesLibres } from "./ambitos";
import { copiarContexto } from "./condiciones";
import { FalloProveedor, RecursosExactos } from "./exactos/recursos";
import { negado } from "../../math/racional";

/** Los predicados son verdaderos solo donde AMBOS miembros están definidos.
 * Un sistema es una conjunción; restricciones conserva los agujeros originales. */
export interface PredicadoSimbolico {
  readonly operador: "=" | "!=" | "<" | "<=" | ">" | ">=";
  readonly izquierda: TerminoSimbolico;
  readonly derecha: TerminoSimbolico;
}
export interface ProblemaSoluciones {
  readonly tipo: "soluciones";
  /** Tupla ordenada de coordenadas, no parámetros sustituibles. Universo real. */
  readonly incognitas: readonly string[];
  readonly predicados: readonly PredicadoSimbolico[];
  readonly restricciones: readonly PredicadoSimbolico[];
}
export interface VecindadLocal {
  readonly variable: string;
  readonly punto: Expresion;
  readonly radio: Expresion;
  readonly lado: "ambos" | "izquierda" | "derecha";
  readonly perforada: boolean;
}
export type PeticionRelacion =
  | { readonly tipo: "expresiones"; readonly original: TerminoSimbolico; readonly resultado: TerminoSimbolico }
  | { readonly tipo: "soluciones"; readonly original: ProblemaSoluciones; readonly resultado: ProblemaSoluciones }
  | { readonly tipo: "local"; readonly original: Expresion; readonly resultado: Expresion; readonly vecindad: VecindadLocal };
export type PruebaTermino = { readonly tipo: "alfa" }
  | { readonly tipo: "trayectoria"; readonly pasos: readonly PasoTransformacion[] };
export interface PruebaPredicado { readonly izquierda: PruebaTermino; readonly derecha: PruebaTermino }
/** Las etiquetas segregan capacidades: no se convierte una prueba local ni una
 * equivalencia de soluciones en una igualdad global de funciones parciales. */
export type CertificadoRelacion =
  | { readonly tipo: "expresiones"; readonly prueba: PruebaTermino }
  | { readonly tipo: "soluciones"; readonly predicados: readonly PruebaPredicado[]; readonly restricciones: readonly PruebaPredicado[] }
  | { readonly tipo: "local"; readonly pasos: readonly PasoTransformacion[] };
export type ValidacionRelacion = { readonly estado: "demostrada"; readonly relacion: "expresiones" | "soluciones"; readonly contexto: ContextoSimbolico }
  | { readonly estado: "demostrada"; readonly relacion: "local"; readonly contexto: ContextoSimbolico; readonly vecindad: VecindadLocal }
  | { readonly estado: "desconocida" | "rechazada"; readonly motivo: string };

function validarProblema(p: ProblemaSoluciones): void {
  if (p.tipo !== "soluciones" || !p.incognitas.length || p.incognitas.length > 64 ||
      p.incognitas.some(v => !v.length) || new Set(p.incognitas).size !== p.incognitas.length ||
      p.predicados.length + p.restricciones.length > 128)
    throw new ErrorAmbito("no-soportado", "Problema de soluciones inválido");
  for (const r of [...p.predicados, ...p.restricciones]) {
    if (!["=", "!=", "<", "<=", ">", ">="].includes(r.operador)) throw new ErrorAmbito("no-soportado", "Predicado desconocido");
    validarAmbito(r.izquierda); validarAmbito(r.derecha);
  }
}

/** Las incógnitas permanecen como coordenadas; el resto son parámetros libres.
 * No cuantifica ni sustituye automáticamente los supuestos del consumidor. */
export function parametrosDelProblema(p: ProblemaSoluciones): readonly string[] {
  validarProblema(p);
  const r = new Set<string>();
  for (const q of [...p.predicados, ...p.restricciones])
    for (const t of [q.izquierda, q.derecha])
      for (const v of variablesLibres(t)) if (!p.incognitas.includes(v)) r.add(v);
  return [...r];
}

/** Especialización sintáctica, NO certificado de igualdad de soluciones con el
 * problema paramétrico original. El llamador debe especializar/verificar aparte
 * sus supuestos. Las imágenes no pueden depender de las coordenadas resueltas. */
export function especializarProblema(p: ProblemaSoluciones, valores: ReadonlyMap<string, TerminoSimbolico>): ProblemaSoluciones {
  validarProblema(p);
  if (valores.size > 256) throw new ErrorAmbito("presupuesto", "Demasiados parámetros");
  for (const [nombre, imagen] of valores) {
    if (!nombre.length || p.incognitas.includes(nombre) || variablesLibres(imagen).some(v => p.incognitas.includes(v)))
      throw new ErrorAmbito("no-soportado", "La especialización altera las coordenadas del problema");
  }
  const cambiar = (r: PredicadoSimbolico): PredicadoSimbolico => ({ ...r,
    izquierda: sustituirLibres(r.izquierda, valores), derecha: sustituirLibres(r.derecha, valores) });
  return { ...p, incognitas: [...p.incognitas], predicados: p.predicados.map(cambiar), restricciones: p.restricciones.map(cambiar) };
}

function probarTermino(a: TerminoSimbolico, b: TerminoSimbolico, prueba: PruebaTermino, c: ContextoSimbolico): boolean {
  if (prueba.tipo === "alfa") return equivalentesAlfa(a, b);
  // No bajar una trayectoria a un cuerpo ligado con supuestos del ámbito exterior.
  return prueba.tipo === "trayectoria" && a.tipo === "escalar" && b.tipo === "escalar" &&
    verificarTrayectoria(a.expresion, { expresion: b.expresion, pasos: prueba.pasos }, c);
}

export function contextoDeVecindad(v: VecindadLocal, c: ContextoSimbolico): ContextoSimbolico | null {
  if (!v.variable.length || v.variable !== c.variable || !["ambos", "izquierda", "derecha"].includes(v.lado) ||
      typeof v.perforada !== "boolean" || !inspeccionar(v.punto, LIMITES_SIMBOLICOS).valida ||
      !inspeccionar(v.radio, LIMITES_SIMBOLICOS).valida || v.punto.clase !== "literal" || v.radio.clase !== "literal" ||
      v.punto.numero.clase !== "racional" || v.radio.numero.clase !== "racional" || v.radio.numero.valor.n <= 0n) return null;
  try {
    const r = new RecursosExactos({ presupuesto: { bits: 4096 } });
    const centro = r.entrada(v.punto.numero.valor), radio = r.entrada(v.radio.numero.valor);
    const condiciones: FormulaSupuestos[] = [{ tipo: "intervalo", simbolo: v.variable,
      inferior: { valor: v.lado === "derecha" ? centro : r.suma(centro, negado(radio)), cerrado: v.lado === "derecha" && !v.perforada },
      superior: { valor: v.lado === "izquierda" ? centro : r.suma(centro, radio), cerrado: v.lado === "izquierda" && !v.perforada } }];
    if (v.perforada) condiciones.push({ tipo: "comparacion", izquierda: simbolo(v.variable), operador: "!=", derecha: v.punto });
    if (c.condiciones) condiciones.push(c.condiciones);
    return { ...c, condiciones: { tipo: "y", condiciones } };
  } catch (error) { if (error instanceof FalloProveedor) return null; throw error; }
}

/** Verificador conservador de relaciones distintas, sin scoring ni muestreo.
 * La petición y el contexto vienen del consumidor, no del certificado externo.
 * Rechazar un certificado NO demuestra que la relación sea matemáticamente falsa. */
export function verificarRelacion(p: PeticionRelacion, certificado: CertificadoRelacion | undefined,
  c: ContextoSimbolico): ValidacionRelacion {
  const rechazar = (motivo: string): ValidacionRelacion => ({ estado: "rechazada", motivo });
  if (!contextoValido(c) || !supuestosConsistentes(c)) return rechazar("Contexto inválido o inconsistente");
  if (!certificado) return { estado: "desconocida", motivo: "Falta un certificado de esta relación" };
  if (p.tipo !== certificado.tipo) return rechazar("El certificado corresponde a otra relación");
  let valida = false;
  try {
    if (p.tipo === "expresiones" && certificado.tipo === "expresiones") {
      validarAmbito(p.original); validarAmbito(p.resultado);
      valida = probarTermino(p.original, p.resultado, certificado.prueba, c);
    } else if (p.tipo === "soluciones" && certificado.tipo === "soluciones") {
      validarProblema(p.original); validarProblema(p.resultado);
      if (p.original.incognitas.length !== p.resultado.incognitas.length ||
          p.original.incognitas.some((v, i) => v !== p.resultado.incognitas[i])) return rechazar("Cambian las coordenadas del conjunto de soluciones");
      const lista = (a: readonly PredicadoSimbolico[], b: readonly PredicadoSimbolico[], ps: readonly PruebaPredicado[]): boolean =>
        a.length === b.length && a.length === ps.length && a.every((r, i) => r.operador === b[i].operador &&
          probarTermino(r.izquierda, b[i].izquierda, ps[i].izquierda, c) && probarTermino(r.derecha, b[i].derecha, ps[i].derecha, c));
      valida = lista(p.original.predicados, p.resultado.predicados, certificado.predicados) &&
        lista(p.original.restricciones, p.resultado.restricciones, certificado.restricciones);
    } else if (p.tipo === "local" && certificado.tipo === "local") {
      const local = contextoDeVecindad(p.vecindad, c);
      if (!local || !contextoValido(local) || !supuestosConsistentes(local)) return rechazar("Vecindad no soportada o contexto local inconsistente");
      valida = verificarTrayectoria(p.original, { expresion: p.resultado, pasos: certificado.pasos }, local);
    }
  } catch (e) {
    if (!(e instanceof ErrorAmbito)) throw e;
    return rechazar(e.message);
  }
  if (!valida) return rechazar("El certificado no demuestra la relación solicitada");
  const contexto = copiarContexto(c);
  return p.tipo === "local" ? { estado: "demostrada", relacion: "local", contexto, vecindad: { ...p.vecindad } }
    : { estado: "demostrada", relacion: p.tipo, contexto };
}
