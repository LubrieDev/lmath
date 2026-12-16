import { type Expresion } from "../nucleo/expresion";
import { type Racional } from "../../math/racional";

/** Fragmento: escalares reales exactos, potencias racionales reales, potenciaReal
 * principal, log con base explícita y funciones unarias declaradas. No interpreta
 * flotantes ni ramas complejas. La notación se resuelve antes de entrar aquí. */
export type Propiedad = "positivo" | "noNegativo" | "negativo" | "noPositivo" | "noCero" | "cero" | "entero";
export interface SupuestoSimbolo { readonly simbolo: string; readonly propiedad: Propiedad }
export type Consulta = Propiedad | "definida" | "continua" | "derivable" | "analitica";
export type OperadorSupuesto = "=" | "!=" | "<" | "<=" | ">" | ">=";
export interface ExtremoExacto { readonly valor: Racional; readonly cerrado: boolean }
export interface IntervaloExacto { readonly inferior?: ExtremoExacto; readonly superior?: ExtremoExacto }
export type FormulaSupuestos =
  | { readonly tipo: "comparacion"; readonly izquierda: Expresion; readonly operador: OperadorSupuesto; readonly derecha: Expresion }
  | ({ readonly tipo: "intervalo"; readonly simbolo: string } & IntervaloExacto)
  | { readonly tipo: "y" | "o"; readonly condiciones: readonly FormulaSupuestos[] };
export type Dictamen = "demostrado" | "refutado" | "desconocido";
export type UsoSimbolico = "presentar" | "expandir" | "factorizar" | "integrar" | "derivar" | "resolver" | "sistema" | "desigualdad" | "limite" | "evaluar";
export interface ContextoSimbolico {
  readonly uso: UsoSimbolico;
  readonly variable: string;
  readonly supuestos: readonly SupuestoSimbolo[];
  readonly condiciones?: FormulaSupuestos;
}

/** El certificado nombra una inferencia del verificador, no contiene un booleano
 * de confianza escrito por el generador. La ruta se refiere al AST de origen. */
export type Ley = "estructura" | "distributiva" | "factor-comun" | "cuadrado-suma"
  | "cancelar-inversos" | "raiz-cuadrado" | "modulo-signo"
  | "paridad-funcion" | "modulo-algebra" | "pitagorica" | "hiperbolica"
  | "logaritmo-cuadrado" | "composicion-exp-log" | "cuadrado-raiz" | "valor-notable" | "composicion-inversa";
export interface Propuesta {
  readonly transformacion: string;
  readonly ley: Ley;
  readonly ruta: readonly number[];
  readonly resultado: Expresion;
  /** Testigo local antes de que los constructores aplanen el ancestro n-ario.
   * El verificador comprueba tanto este nodo como la sustitución completa. */
  readonly subresultado?: Expresion;
}
export interface EvidenciaPaso {
  readonly ley: Ley;
  readonly ruta: readonly number[];
  readonly supuestos: readonly SupuestoSimbolo[];
  readonly condiciones?: FormulaSupuestos;
  readonly relacion: "igualdad-de-funciones-parciales-reales";
}
export type Validacion =
  | { readonly estado: "demostrada"; readonly evidencia: EvidenciaPaso }
  | { readonly estado: "rechazada"; readonly motivo: string };

export interface Transformacion {
  readonly id: string;
  readonly version: number;
  readonly ley: Ley;
  readonly familia: "estructura" | "algebra" | "dominio";
  readonly patron: string;
  readonly condiciones: string;
  readonly riesgo: "certificada-en-fragmento";
  readonly coste: number;
  readonly crecimiento: "reduce" | "neutro" | "puede-crecer";
  readonly usos: readonly UsoSimbolico[];
  readonly inversa?: Ley;
  readonly prioridad: number;
  readonly coincide: (e: Expresion) => boolean;
}

export interface PresupuestoSimbolico {
  readonly milisegundos: number;
  readonly candidatos: number;
  readonly expansiones: number;
  readonly profundidad: number;
  readonly ancho: number;
  readonly nodos: number;
  readonly profundidadAST: number;
  readonly bits: number;
  readonly estados: number;
  readonly crecimiento: number;
  /** Peso conservador de estados/trazas retenidos; no heap físico. */
  readonly bytesRetenidos: number;
}
export type MotivoParada = "agotado" | "presupuesto" | "cancelado" | "entrada-no-soportada" | "supuestos-inconsistentes";
export interface PasoTransformacion {
  readonly origen: Expresion;
  readonly propuesta: Propuesta;
  readonly evidencia: EvidenciaPaso;
}
export interface ResultadoTransformacion {
  readonly expresion: Expresion;
  readonly contexto: ContextoSimbolico;
  readonly pasos: readonly PasoTransformacion[];
  readonly parada: MotivoParada;
  readonly limite?: string;
  readonly estadisticas: {
    readonly candidatos: number;
    readonly verificados: number;
    readonly duplicados: number;
    readonly rechazados: number;
    readonly expansiones: number;
    readonly estados: number;
    readonly bytesRetenidos: number;
    readonly fronteraMaxima: number;
    readonly formasMaximas: number;
    readonly milisegundos: number;
  };
}
