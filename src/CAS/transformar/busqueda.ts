import { type Expresion } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { comparar } from "../nucleo/orden";
import { type ContextoSimbolico, type MotivoParada, type PasoTransformacion,
  type PresupuestoSimbolico, type ResultadoTransformacion, type Transformacion } from "./contrato";
import { LIMITES_SIMBOLICOS, inspeccionar, presupuestoAdmisible } from "./estructura";
import { type PuntuacionSimbolica, compararPuntuacion, puntuar, medirComplejidad } from "./coste";
import { generarCandidatos, registroTransformaciones } from "./registro";
import { supuestosConsistentes } from "./supuestos";
import { contextoValido, verificarCandidato } from "./verificar";
import { copiarContexto } from "./condiciones";
import { medirDatos } from "./ejecucion/datos";

export interface OpcionesBusqueda {
  readonly presupuesto?: Partial<PresupuestoSimbolico>;
  readonly transformaciones?: readonly Transformacion[];
  readonly cancelado?: () => boolean;
  /** Reloj monotónico inyectable para tests. No se usa para ordenar candidatos. */
  readonly reloj?: () => number;
  /** Reserva una plaza por forma antes de completar el haz por puntuación. */
  readonly diversidad?: boolean;
}
interface Estado {
  readonly e: Expresion;
  readonly score: PuntuacionSimbolica;
  readonly profundidad: number;
  readonly padre?: Estado;
  readonly paso?: PasoTransformacion;
}
const compararEstados = (a: Estado, b: Estado): number =>
  compararPuntuacion(a.score, b.score) || comparar(a.e, b.e);

const formaDe = (e: Expresion): string => {
  const m = medirComplejidad(e);
  return `${e.clase}:${Number(m.divisiones > 0)}:${Number(m.radicales > 0)}:${Number(m.oportunidadesExpansion > 0)}`;
};

function elegirFrontera(estados: Estado[], ancho: number, diversidad: boolean): Estado[] {
  if (!diversidad) return estados.slice(0, ancho);
  const formas = new Set<string>(), elegidos = new Set<Estado>();
  for (const s of estados) {
    const f = formaDe(s.e);
    if (!formas.has(f)) { formas.add(f); elegidos.add(s); }
    if (elegidos.size === ancho) break;
  }
  for (const s of estados) { if (elegidos.size === ancho) break; elegidos.add(s); }
  return [...elegidos].sort(compararEstados);
}

function presupuestoDe(entrada: Partial<PresupuestoSimbolico> = {}): PresupuestoSimbolico {
  const p = { ...LIMITES_SIMBOLICOS, ...entrada };
  // Los proveedores son cooperativos. Estos techos impiden convertir una llamada
  // de biblioteca en recursión o álgebra exacta sin cota mediante opciones enormes.
  if (!presupuestoAdmisible(p)) throw new Error("Presupuesto inválido o fuera de los límites del fragmento inicial");
  return p;
}

/** Biblioteca opt-in: no llama al motor heredado ni cambia consumidores de
 * producción. Cada arista aceptada conserva la función parcial bajo el MISMO
 * contexto. La corrección del resultado se compone siguiendo sus padres. */
export function buscarTransformacion(original: Expresion, contexto: ContextoSimbolico,
  opciones: OpcionesBusqueda = {}): ResultadoTransformacion {
  const p = presupuestoDe(opciones.presupuesto);
  if (!contextoValido(contexto)) throw new Error("Contexto simbólico inválido");
  const c = copiarContexto(contexto);
  const reloj = opciones.reloj ?? (() => performance.now());
  const inicio = reloj();
  if (!Number.isFinite(inicio)) throw new Error("Reloj inválido");
  let ultimo = inicio;
  const ahora = (): number => {
    const t = reloj();
    if (!Number.isFinite(t) || t < ultimo) throw new Error("Reloj no monótono");
    ultimo = t; return t;
  };
  const estadisticas = { candidatos: 0, verificados: 0, duplicados: 0, rechazados: 0, expansiones: 0, estados: 1,
    bytesRetenidos: 0, fronteraMaxima: 0, formasMaximas: 0, milisegundos: 0 };
  let parada: MotivoParada = "agotado", limite: string | undefined;
  // No medir ni recorrer recursivamente una entrada antes de comprobar sus límites.
  let mejor: Estado = { e: original, score: [0, 0, 0], profundidad: 0 };
  const terminar = (): ResultadoTransformacion => {
    const pasos: PasoTransformacion[] = [];
    for (let s: Estado | undefined = mejor; s?.paso; s = s.padre) pasos.push(s.paso);
    return { expresion: mejor.e, contexto: c, pasos: pasos.reverse(), parada, limite,
      estadisticas: { ...estadisticas, milisegundos: ahora() - inicio } };
  };
  const detener = (razon: MotivoParada, por?: string): false => { parada = razon; limite = por; return false; };
  const continuar = (): boolean => {
    if (opciones.cancelado?.()) return detener("cancelado");
    if (ahora() - inicio >= p.milisegundos) return detener("presupuesto", "tiempo");
    return true;
  };
  const generarDentroDelPresupuesto = (): boolean => continuar() &&
    (estadisticas.candidatos < p.candidatos || detener("presupuesto", "candidatos"));
  if (!continuar()) return terminar();
  if (!supuestosConsistentes(c)) { detener("supuestos-inconsistentes"); return terminar(); }
  if (!continuar()) return terminar();
  const inspeccion = inspeccionar(original, p);
  if (!inspeccion.valida) {
    detener(["nodos", "profundidadAST", "bits"].includes(inspeccion.motivo) ? "presupuesto" : "entrada-no-soportada", inspeccion.motivo);
    return terminar();
  }
  const registro = registroTransformaciones(opciones.transformaciones);
  try { estadisticas.bytesRetenidos = medirDatos({ original, contexto: c }, p.bytesRetenidos); }
  catch { detener("presupuesto", "bytesRetenidos"); return terminar(); }
  mejor = { e: original, score: puntuar(original, c), profundidad: 0 };
  const visitados = new Map<number, Expresion[]>([[original.hash, [original]]]);
  let frontera = [mejor];
  estadisticas.fronteraMaxima = 1; estadisticas.formasMaximas = 1;
  let poda: string | undefined;
  busqueda: while (frontera.length) {
    const siguientes: Estado[] = [];
    for (const estado of frontera) {
      if (!continuar()) break busqueda;
      if (estado.profundidad >= p.profundidad) { poda ??= "profundidad"; continue; }
      if (estadisticas.expansiones >= p.expansiones) { detener("presupuesto", "expansiones"); break busqueda; }
      estadisticas.expansiones++;
      for (const propuesta of generarCandidatos(estado.e, c, p, registro, generarDentroDelPresupuesto)) {
        estadisticas.candidatos++;
        if (!continuar()) break busqueda;
        const medida = inspeccionar(propuesta.resultado, p);
        if (!medida.valida || medida.nodos > inspeccion.nodos * p.crecimiento) {
          estadisticas.rechazados++; poda ??= medida.valida ? "crecimiento" : medida.motivo; continue;
        }
        const validacion = verificarCandidato(estado.e, propuesta, c, p);
          if (!continuar()) break busqueda;
        if (validacion.estado !== "demostrada") { estadisticas.rechazados++; continue; }
        estadisticas.verificados++;
        const bucket = visitados.get(propuesta.resultado.hash) ?? [];
        if (bucket.some(v => iguales(v, propuesta.resultado))) { estadisticas.duplicados++; continue; }
        if (estadisticas.estados >= p.estados) { detener("presupuesto", "estados"); break busqueda; }
        const siguiente: Estado = { e: propuesta.resultado, score: puntuar(propuesta.resultado, c),
          profundidad: estado.profundidad + 1, padre: estado,
          paso: { origen: estado.e, propuesta, evidencia: validacion.evidencia } };
          let peso: number;
          try { peso = medirDatos({ e: siguiente.e, score: siguiente.score, paso: siguiente.paso,
            profundidad: siguiente.profundidad }, p.bytesRetenidos - estadisticas.bytesRetenidos); }
          catch { detener("presupuesto", "bytesRetenidos"); break busqueda; }
          if (!continuar()) break busqueda;
          estadisticas.bytesRetenidos += peso;
        bucket.push(siguiente.e); visitados.set(siguiente.e.hash, bucket); estadisticas.estados++;
        // Aceptación final y aceptación para explorar son decisiones diferentes.
        if (compararEstados(siguiente, mejor) < 0) mejor = siguiente;
        siguientes.push(siguiente);
      }
      if (parada !== "agotado") break busqueda;
    }
    siguientes.sort(compararEstados);
    if (siguientes.length > p.ancho) poda ??= "ancho";
      frontera = elegirFrontera(siguientes, p.ancho, opciones.diversidad ?? true);
      estadisticas.fronteraMaxima = Math.max(estadisticas.fronteraMaxima, frontera.length);
      estadisticas.formasMaximas = Math.max(estadisticas.formasMaximas, new Set(frontera.map(s => formaDe(s.e))).size);
  }
  if (parada === "agotado") continuar();
  if (parada === "agotado" && poda) detener("presupuesto", poda);
  return terminar();
}
