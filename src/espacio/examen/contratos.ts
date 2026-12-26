import type { Aviso, NombreCorte, NombreCuadrica, Paso } from "../../desarrollo/contratos";
import type { Vec3 } from "../contratos";

/** Lo que el cuadro ⓘ puede decir de una escena; cada uno tiene su nombre en los catálogos. */
export const ROTULOS_EXAMEN = [
  "tipo", "canonica", "centro", "vertice", "radio", "semiejes", "eje", "vectorNormal", "distanciaOrigen", "minimo", "maximo", "silla", "noDecide", "sinDerivada", "criticos",
  "longitud", "componentes", "modulo", "unitario", "punto", "planoTangente", "rectaNormal", "escalar", "vectorial", "angulo", "area", "distancia",
  "ecuacion", "cartesiana", "cilindricas", "esfericas", "vectorDirector", "parametricas", "simetrica", "radios", "altura", "generatriz", "arista", "areaBase", "areaBaseMenor",
  "areaLateral", "areaTotal", "volumen", "caras", "aristas", "vertices", "corte", "pie", "plano", "proyeccion",
  "gradiente", "direccional", "tangenteUnitario", "normalPrincipal", "binormal", "curvatura", "torsion", "divergencia", "rotacional", "potencial", "maximoLigado", "minimoLigado", "areaSuperficie", "areaRegion",
] as const;
export type RotuloExamen = typeof ROTULOS_EXAMEN[number];

/** `tex` nombra la fila en fórmula, y `rotulo`, en palabras. */
export interface Dato { readonly rotulo?: RotuloExamen; readonly tex?: string; readonly valor?: string; readonly figura?: NombreCuadrica; readonly corte?: NombreCorte; readonly aviso?: Aviso }
export interface SeccionExamen {
  readonly clase: "objeto" | "tangente" | "pareja";
  /** El lugar del objeto o de la tangente en la escena. */
  readonly indice: number;
  /** Los dos objetos que se comparan. */
  readonly titulo?: string;
  /** Los lugares en la escena de los objetos que se cortan o se miden, para nombrarlos como están escritos. */
  readonly entre?: readonly number[];
  readonly datos: readonly Dato[];
}
export interface Examen {
  readonly secciones: readonly SeccionExamen[];
  readonly pasos: readonly Paso[];
  /** Los puntos críticos que caen en la caja, para señalarlos en el dibujo. */
  readonly marcas: readonly Vec3[];
  /** Las ecuaciones de los planos, listas para un bloque `_matrix`; vacío si no forman un sistema exacto. */
  readonly sistema: readonly string[];
}
