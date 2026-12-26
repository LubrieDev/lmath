import { assert, describe, igual, test } from "../runner";
import { leerDesigualdad } from "../../src/engine/parsing/desigualdad";

const leida = (s: string): string => {
  const d = leerDesigualdad(s);
  return d ? d.cadenas.map(({ lados, signos }) => lados.map((l, i) => l + (signos[i] ? ` ${signos[i]} ` : "")).join("")).join(" ∨ ") : "null";
};

describe("lectura de desigualdades", () => {
  test("cada escritura del signo da el mismo comparador", () => {
    for (const s of ["\\le", "\\leq", "\\leqslant", "<=", "≤"]) igual(leida(`y ${s} 2x+1`), "y <= 2x+1");
    for (const s of ["\\ge", "\\geq", "\\geqslant", ">=", "≥"]) igual(leida(`y ${s} 2x+1`), "y >= 2x+1");
    igual(leida("y \\lt x"), "y < x");
    igual(leida("y \\gt x"), "y > x");
  });
  test("una cadena conserva sus lados y sus signos", () => igual(leida("1 < y \\le x"), "1 < y <= x"));
  test("la disyunción separa cadenas", () => {
    for (const o of ["\\lor", "\\vee", "∨", "or", "\\text{ or }"]) igual(leida(`x < -2 ${o} x > 3`), "x < -2 ∨ x > 3");
    igual(leida("x < 2 or x"), "null");
  });
  test("\\left no es \\le", () => igual(leida("\\left(x-2\\right)^2 > 1"), "\\left(x-2\\right)^2 > 1"));
  test("lo que no es una desigualdad se deja a quien lo lea", () => {
    for (const s of ["y = 2x", "y = x < 3", "0 < x > 5", "y <", "\\frac{1}{2}"]) igual(leida(s), "null");
  });
  test("la restricción de dominio va aparte", () => {
    const d = leerDesigualdad("y < x^2 {0 \\le x \\le 2}");
    assert(d !== null && d.restriccion !== null, "lee el intervalo");
    igual(d!.cadenas[0].lados.join("|"), "y|x^2");
    igual(d!.restriccion!.max, 2);
  });
});
