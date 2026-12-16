import { type Expresion, simbolosDe } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { type ContextoSimbolico, type Dictamen, type FormulaSupuestos, type MotivoParada, type UsoSimbolico } from "./contrato";
import { buscarTransformacion, type OpcionesBusqueda } from "./busqueda";
import { copiarContexto, analizarSupuestos } from "./condiciones";
import { contextoValido, consultarSupuesto } from "./verificar";
import { supuestosConsistentes } from "./supuestos";
import { type TerminoSimbolico, terminoEscalar, ErrorAmbito, validarAmbito } from "./ambitos";
import { type ProblemaSoluciones, type VecindadLocal, type CertificadoRelacion, type PeticionRelacion,
  type PruebaTermino, type PruebaPredicado, contextoDeVecindad, parametrosDelProblema, verificarRelacion } from "./problemas";

export type PerfilPreparacion = "derivacion" | "ecuacion" | "sistema" | "desigualdad" | "limite" | "integracion";
export type PeticionPreparacion =
  | { readonly tipo: "derivacion" | "integracion"; readonly expresion: Expresion; readonly variable: string }
  | { readonly tipo: "ecuacion" | "sistema" | "desigualdad"; readonly problema: ProblemaSoluciones }
  | { readonly tipo: "limite"; readonly expresion: Expresion; readonly vecindad: VecindadLocal };
export interface ObligacionPreparacion {
  readonly tipo: "entorno-abierto-en-variable" | "derivabilidad-local" | "continuidad-local";
  readonly dictamen: Dictamen;
}
export interface OpcionesPreparacion {
  readonly busqueda?: OpcionesBusqueda;
  /** Cota total de llamadas al buscador para todos los miembros/restricciones. */
  readonly busquedas?: number;
}
export type ResultadoPreparacion =
  | { readonly estado: "rechazada"; readonly motivo: string }
  | { readonly estado: "preparada" | "parcial" | "requiere-condiciones";
      readonly alcance: "preparacion";
      readonly salida: PeticionPreparacion;
      readonly contexto: ContextoSimbolico;
      readonly certificado: CertificadoRelacion;
      readonly obligaciones: readonly ObligacionPreparacion[];
      readonly paradas: readonly MotivoParada[];
      readonly conservados: number };

function uso(tipo: PerfilPreparacion): UsoSimbolico {
  switch (tipo) {
    case "derivacion": return "derivar";
    case "integracion": return "integrar";
    case "ecuacion": return "resolver";
    default: return tipo;
  }
}
function contextoPerfil(s: PeticionPreparacion, c: ContextoSimbolico): ContextoSimbolico | null {
  if (!contextoValido(c) || !supuestosConsistentes(c)) return null;
  const perfil = { ...c, uso: uso(s.tipo) };
  if (s.tipo === "derivacion" || s.tipo === "integracion") {
    if (s.variable !== c.variable) return null;
    validarAmbito(terminoEscalar(s.expresion));
  } else if (s.tipo === "limite") {
    validarAmbito(terminoEscalar(s.expresion));
    if (!s.vecindad.perforada || !contextoDeVecindad(s.vecindad, perfil)) return null;
  } else if ("problema" in s) {
    parametrosDelProblema(s.problema); // valida el objeto completo, incluidos ámbitos
    if (!s.problema.incognitas.includes(c.variable)) return null;
    const ps = s.problema.predicados;
    if (!ps.length) return null;
    if (s.tipo !== "sistema" && (ps.length !== 1 || s.problema.incognitas.length !== 1)) return null;
    if (s.tipo === "desigualdad" ? !["<", "<=", ">", ">="].includes(ps[0].operador) : ps.some(p => p.operador !== "=")) return null;
  } else return null;
  return copiarContexto(perfil);
}

/** Una hipótesis sobre el parámetro a no restringe las variaciones de x. Las
 * restricciones estrictas/disequaciones afines definen abiertos; igualdades,
 * integridad y extremos cerrados en x no autorizan esta inferencia suficiente. */
function abiertoEnVariable(c: ContextoSimbolico): boolean {
  // La estrictitud solo basta para las funciones afines totales admitidas por
  // E12, no para una condición arbitraria con un dominio parcial.
  if (c.condiciones && analizarSupuestos(c).estado !== "compatible") return false;
  if (c.supuestos.some(s => s.simbolo === c.variable && !["positivo", "negativo", "noCero"].includes(s.propiedad))) return false;
  function abierta(f: FormulaSupuestos): boolean {
    if (f.tipo === "intervalo") return f.simbolo !== c.variable || (!f.inferior?.cerrado && !f.superior?.cerrado);
    if (f.tipo === "comparacion") return (!simbolosDe(f.izquierda).includes(c.variable) && !simbolosDe(f.derecha).includes(c.variable)) ||
      ["<", ">", "!="].includes(f.operador);
    return f.condiciones.every(abierta);
  }
  return !c.condiciones || abierta(c.condiciones);
}
function obligaciones(s: PeticionPreparacion, c: ContextoSimbolico): readonly ObligacionPreparacion[] {
  if (s.tipo !== "derivacion" && s.tipo !== "integracion") return [];
  return [
    { tipo: "entorno-abierto-en-variable", dictamen: abiertoEnVariable(c) ? "demostrado" : "desconocido" },
    { tipo: s.tipo === "derivacion" ? "derivabilidad-local" : "continuidad-local",
      dictamen: consultarSupuesto(s.expresion, s.tipo === "derivacion" ? "derivable" : "continua", c) },
  ];
}
function mismaVecindad(a: VecindadLocal, b: VecindadLocal): boolean {
  return a.variable === b.variable && a.lado === b.lado && a.perforada === b.perforada && iguales(a.punto, b.punto) && iguales(a.radio, b.radio);
}
function relacionPreparada(a: PeticionPreparacion, b: PeticionPreparacion): PeticionRelacion | null {
  if (a.tipo !== b.tipo) return null;
  if ((a.tipo === "derivacion" || a.tipo === "integracion") && (b.tipo === "derivacion" || b.tipo === "integracion"))
    return a.variable === b.variable ? { tipo: "expresiones", original: terminoEscalar(a.expresion), resultado: terminoEscalar(b.expresion) } : null;
  if (a.tipo === "limite" && b.tipo === "limite") {
    if (!mismaVecindad(a.vecindad, b.vecindad)) return null;
    return { tipo: "local", original: a.expresion, resultado: b.expresion, vecindad: a.vecindad };
  }
  return "problema" in a && "problema" in b ? { tipo: "soluciones", original: a.problema, resultado: b.problema } : null;
}

/** Comprueba el resultado completo y las obligaciones desde la petición y el
 * contexto del consumidor. No certifica una derivada, primitiva, solución o
 * valor de límite, ni confía en puntuaciones, metadatos o supuestos del resultado. */
export function verificarPreparacion(s: PeticionPreparacion, resultado: ResultadoPreparacion, contexto: ContextoSimbolico): boolean {
  if (resultado.estado === "rechazada" || resultado.alcance !== "preparacion") return false;
  try {
    const c = contextoPerfil(s, contexto);
    if (!c) return false;
    const relacion = relacionPreparada(s, resultado.salida);
    if (!relacion || verificarRelacion(relacion, resultado.certificado, c).estado !== "demostrada") return false;
    const os = obligaciones(s, c);
    if (os.length !== resultado.obligaciones.length || os.some((o, i) => o.tipo !== resultado.obligaciones[i].tipo || o.dictamen !== resultado.obligaciones[i].dictamen)) return false;
    return resultado.estado !== "preparada" || os.every(o => o.dictamen === "demostrado");
  } catch (e) { if (e instanceof ErrorAmbito) return false; throw e; }
}

export function prepararOperacion(s: PeticionPreparacion, contexto: ContextoSimbolico, opciones: OpcionesPreparacion = {}): ResultadoPreparacion {
  const maximo = opciones.busquedas ?? 16;
  if (!Number.isSafeInteger(maximo) || maximo < 0 || maximo > 256) return { estado: "rechazada", motivo: "Presupuesto de preparación inválido" };
  try {
    const c = contextoPerfil(s, contexto);
    if (!c) return { estado: "rechazada", motivo: "Petición, perfil o contexto incompatible" };
    const local = s.tipo === "limite" ? contextoDeVecindad(s.vecindad, c) : c;
    if (!local || !contextoValido(local) || !supuestosConsistentes(local)) return { estado: "rechazada", motivo: "Contexto local incompatible" };
    let llamadas = 0, conservados = 0;
    const paradas: MotivoParada[] = [];
    const transformar = (t: TerminoSimbolico): { termino: TerminoSimbolico; prueba: PruebaTermino } => {
      if (t.tipo !== "escalar" || llamadas >= maximo) {
        conservados++; return { termino: t, prueba: { tipo: "alfa" } };
      }
      llamadas++;
      const r = buscarTransformacion(t.expresion, local, opciones.busqueda);
      paradas.push(r.parada);
      return { termino: terminoEscalar(r.expresion), prueba: { tipo: "trayectoria", pasos: r.pasos } };
    };
    let salida: PeticionPreparacion, certificado: CertificadoRelacion;
    if (s.tipo === "derivacion" || s.tipo === "integracion" || s.tipo === "limite") {
      const r = transformar(terminoEscalar(s.expresion));
      if (r.termino.tipo !== "escalar") throw new Error("Preparación escalar produjo una ligadura");
      salida = { ...s, expresion: r.termino.expresion };
      certificado = s.tipo === "limite" ? { tipo: "local", pasos: r.prueba.tipo === "trayectoria" ? r.prueba.pasos : [] }
        : { tipo: "expresiones", prueba: r.prueba };
    } else if ("problema" in s) {
      const prepararLista = (ps: ProblemaSoluciones["predicados"]): { predicados: ProblemaSoluciones["predicados"]; pruebas: PruebaPredicado[] } => {
        const pruebas: PruebaPredicado[] = [];
        const predicados = ps.map(p => {
          const a = transformar(p.izquierda), b = transformar(p.derecha);
          pruebas.push({ izquierda: a.prueba, derecha: b.prueba });
          return { operador: p.operador, izquierda: a.termino, derecha: b.termino };
        });
        return { predicados, pruebas };
      };
      const ps = prepararLista(s.problema.predicados), rs = prepararLista(s.problema.restricciones);
      salida = { ...s, problema: { tipo: "soluciones", incognitas: [...s.problema.incognitas], predicados: ps.predicados, restricciones: rs.predicados } };
      certificado = { tipo: "soluciones", predicados: ps.pruebas, restricciones: rs.pruebas };
    } else return { estado: "rechazada", motivo: "Perfil desconocido" };
    const os = obligaciones(s, c);
    const estado = conservados || paradas.some(p => p !== "agotado") ? "parcial"
      : os.some(o => o.dictamen !== "demostrado") ? "requiere-condiciones" : "preparada";
    const resultado: ResultadoPreparacion = { estado, alcance: "preparacion", salida, certificado, contexto: c, obligaciones: os, paradas, conservados };
    if (!verificarPreparacion(s, resultado, c)) return { estado: "rechazada", motivo: "La preparación no supera la verificación final" };
    return resultado;
  } catch (e) { if (e instanceof ErrorAmbito) return { estado: "rechazada", motivo: e.message }; throw e; }
}
