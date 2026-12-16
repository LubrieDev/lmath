// Constantes que resultan ser racionales EXACTOS (PURO)
//
// `nthRoot(64, 3)` es 4. `√(16/9)` es 4/3. `8^(2/3)` es 4. Son racionales escritos con radicales,
// y el lector de polinomios los rechazaba a todos por la forma en que están escritos: veía un
// `FunctionNode` y devolvía `null`, así que `y^{3/2} = 8` —cuyo despeje es exactamente
// `y = nthRoot(8², 3)`— salía del motor como `3.9999999999999996` en vez de como `4`.
//
// Este módulo cierra esa fuga con una regla general y no con una lista de casos: **un subárbol
// SIN VARIABLES se intenta evaluar en ℚ**, y si se consigue, el resultado es un coeficiente más.
//
// ── Dónde está la honestidad ──────────────────────────────────────────────────────────────
// Toda la evaluación es aritmética exacta sobre enteros grandes; no interviene ni un `double`.
// Una raíz solo se acepta cuando la raíz entera EXISTE de verdad (se comprueba elevando y
// comparando), así que `√2` no se convierte en 1.41…: se declara no representable y la expresión
// entera vuelve a ser `null`, exactamente como antes. Este módulo solo puede convertir `null` en
// un valor exacto; nunca al revés, y nunca en uno aproximado.
//
// ── Alcance ──────────────────────────────────────────────────────────────────────────────
// Las cuatro operaciones, el opuesto, el valor absoluto, potencias de exponente entero y raíces
// de índice entero (`sqrt`, `cbrt`, `nthRoot`, y `^(p/q)` como raíz q-ésima de la potencia p).
// `pi` y `e` quedan fuera a propósito: son irracionales y no hay ningún racional que los
// represente, así que devolver `null` es la única respuesta cierta.

import {
  type Racional, cociente, desdeDecimal, desdeNumero, esCero, negado,
  producto, resta, signo, suma,
} from "../racional";
import type { Nodo } from "../../algebra/expr/nodo";
import { exponenteRacional as fraccionEscrita } from "../../algebra/potenciaRacional";

import { potenciaRacionalExacta, raizRacional } from "./aritmeticaConstante";
export { raizEnteraK } from "./aritmeticaConstante";

/**
 * El racional EXACTO que vale este subárbol, o `null` si no lo hay.
 *
 * `null` cubre dos cosas distintas que aquí dan igual: que la expresión dependa de una variable,
 * y que su valor sea irracional. En los dos casos la respuesta correcta es la misma —no hay un
 * racional que poner en su lugar— y quien llama sigue por donde iba.
 */
export function constanteExacta(nodo: Nodo): Racional | null {
  switch (nodo.type) {
    case "ParenthesisNode":
      return constanteExacta(nodo.content);

    case "ConstantNode": {
      const v = nodo.value;
      if (typeof v !== "number" || !Number.isFinite(v)) return null;
      // El TEXTO del número, no su valor en coma flotante: quien escribe `0.1` quiere el décimo.
      return desdeDecimal(String(v)) ?? desdeNumero(v);
    }

    // Un símbolo es una variable (x, y) o una constante irracional (pi, e): ninguno es racional.
    case "SymbolNode":
      return null;

    case "OperatorNode": {
      if (nodo.op === "-" && nodo.args.length === 1) {
        const a = constanteExacta(nodo.args[0]);
        return a === null ? null : negado(a);
      }
      if (nodo.op === "+" && nodo.args.length === 1) return constanteExacta(nodo.args[0]);
      if (nodo.args.length !== 2) return null;
      const a = constanteExacta(nodo.args[0]);
      if (a === null) return null;
      if (nodo.op === "^") {
        const e = constanteExacta(nodo.args[1]);
        // El evaluador real solo extiende las bases negativas a fracciones
        // escritas, nunca a un exponente decimal (p. ej. (-32)^0.2).
        if (a.n < 0n && e && e.d !== 1n && !fraccionEscrita(nodo.args[1])) return null;
        return e === null ? null : potenciaRacionalExacta(a, e);
      }
      const b = constanteExacta(nodo.args[1]);
      if (b === null) return null;
      switch (nodo.op) {
        case "+": return suma(a, b);
        case "-": return resta(a, b);
        case "*": return producto(a, b);
        case "/": return esCero(b) ? null : cociente(a, b);
        default: return null;
      }
    }

    case "FunctionNode": {
      const nombre = nodo.fn?.name;
      const args = nodo.args;
      if (nombre === "sqrt" && args.length === 1) {
        const a = constanteExacta(args[0]);
        return a === null ? null : raizRacional(a, 2);
      }
      if (nombre === "cbrt" && args.length === 1) {
        const a = constanteExacta(args[0]);
        return a === null ? null : raizRacional(a, 3);
      }
      if (nombre === "nthRoot" && args.length === 2) {
        const a = constanteExacta(args[0]);
        const k = constanteExacta(args[1]);
        if (a === null || k === null || k.d !== 1n) return null;
        return raizRacional(a, Number(k.n));
      }
      if (nombre === "abs" && args.length === 1) {
        const a = constanteExacta(args[0]);
        return a === null ? null : (signo(a) < 0 ? negado(a) : a);
      }
      if (nombre === "unaryMinus" && args.length === 1) {
        const a = constanteExacta(args[0]);
        return a === null ? null : negado(a);
      }
      return null;
    }

    default:
      return null;
  }
}
