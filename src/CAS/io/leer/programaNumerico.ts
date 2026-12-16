import type { Racional } from "../../../math/racional";

/** Operational IR: written association, unary signs and direct division survive
 * exact AST construction. This is numerical preparation, not symbolic algebra. */
export type ProgramaNumerico =
  | { readonly clase: "numero"; readonly valor: number }
  | { readonly clase: "nombre"; readonly nombre: string }
  | { readonly clase: "unaria"; readonly operador: "+" | "-"; readonly argumento: ProgramaNumerico }
  | { readonly clase: "binaria"; readonly operador: "+" | "-" | "*" | "/" | "^" | "mod";
      readonly izquierda: ProgramaNumerico; readonly derecha: ProgramaNumerico;
      readonly fraccionEscrita?: boolean; readonly exponenteExacto?: Racional }
  | { readonly clase: "funcion"; readonly nombre: string; readonly argumentos: readonly ProgramaNumerico[] };

/** Private parse annotations retain operands before exact constructors flatten. */
export type InstruccionNumerica =
  | { readonly clase: "numero"; readonly valor: number }
  | { readonly clase: "unaria"; readonly operador: "+" | "-"; readonly argumento: import("../../nucleo/expresion").Expresion }
  | { readonly clase: "binaria"; readonly operador: "+" | "-" | "*" | "/" | "^";
      readonly izquierda: import("../../nucleo/expresion").Expresion; readonly derecha: import("../../nucleo/expresion").Expresion;
      readonly fraccionEscrita?: boolean };
