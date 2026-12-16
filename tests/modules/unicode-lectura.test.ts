import { describe, test, assert, igual, aprox } from "../runner";
import {
  leerEntradaSimbolica, expresionExactaTexto, expresionExactaLatex,
  iguales, normalizar, compilarRealRapido,
} from "../../src/CAS/api";
import { tokenizar } from "../../src/CAS/io/leer/lexico";

const casos: readonly (readonly [string, string])[] = [
  ["√(x²)", "sqrt(x^2)"], ["∛x", "nthRoot(x,3)"], ["∜x", "nthRoot(x,4)"],
  ["√2", "sqrt(2)"], ["√π", "sqrt(pi)"], ["√pi", "sqrt(pi)"],
  ["√0.5", "sqrt(0.5)"], ["√123.125", "sqrt(123.125)"],
  ["√(1e-3)", "sqrt(1e-3)"], ["√(.5)", "sqrt(.5)"],
  ["√(2.)", "sqrt(2.)"], ["√(½)", "sqrt(1/2)"],
  ["2√(x+1)", "2*sqrt(x+1)"], ["√(x)*√(x)", "sqrt(x)*sqrt(x)"],
  ["∛(-8)", "nthRoot(-8,3)"], ["∜(-16)", "nthRoot(-16,4)"],
  ["√(1/x)", "sqrt(1/x)"], ["1/∛x", "1/nthRoot(x,3)"],
  ["√(0.12345678901234567890123456789)", "sqrt(0.12345678901234567890123456789)"],
  ["√(9007199254740993)", "sqrt(9007199254740993)"],
  ["√∛(x)", "sqrt(nthRoot(x,3))"], ["√(√(x+1)+1)", "sqrt(sqrt(x+1)+1)"],
  ["⌊x⌋", "floor(x)"], ["⌈x⌉", "ceil(x)"], ["2⌊x+1⌋", "2*floor(x+1)"],
  ["⌊x+⌈x/2⌉⌋", "floor(x+ceil(x/2))"], ["⌈⌊x⌋+1/2⌉", "ceil(floor(x)+1/2)"],
  ["⌊√(x²)⌋", "floor(sqrt(x^2))"], ["√(⌈x⌉)", "sqrt(ceil(x))"],
  ["⌊1/x⌋", "floor(1/x)"], ["⌈1/(x-1)⌉", "ceil(1/(x-1))"],
  ["√(sin(90))", "sqrt(sin(90))"],
];

describe("Lector propio: alias Unicode acotados", () => {
  for (const [source, expected] of casos) test("AST exacto y evaluación: " + source, () => {
    for (const profile of ["matematico", "lmath"] as const) {
      const a = leerEntradaSimbolica(source, profile), b = leerEntradaSimbolica(expected, profile);
      assert(a !== null && b !== null, source + " (" + profile + ")");
      assert(iguales(a!.expresion, b!.expresion), "mismo AST, sin normalizar exclusiones");
      igual(a!.procedencia.texto, source, "se conserva el texto de procedencia");
      const text = expresionExactaTexto(a!.expresion), f = compilarRealRapido(text, ["x"], "dominio");
      const g = compilarRealRapido(expresionExactaTexto(b!.expresion), ["x"], "dominio");
      assert(f !== null && g !== null, "compilación propia");
      for (const x of [-8, -2.25, -1, -0.125, 0, 0.125, 0.5, 1, 2.25, 8]) {
        const u = f!(x), v = g!(x);
        assert(Object.is(u, v) || Number.isNaN(u) && Number.isNaN(v), "mismo valor/dominio en x=" + x);
      }
      const back = leerEntradaSimbolica(expresionExactaLatex(a!.expresion), profile);
      assert(back !== null && iguales(normalizar(a!.expresion), normalizar(back!.expresion)), "LaTeX mostrado releíble sin pérdida");
    }
  });
  test("raíces reales y escalones: controles independientes", () => {
    for (const [source, oracle] of [
      ["√(x²)", (x: number) => Math.abs(x)],
      ["∛x", (x: number) => Math.cbrt(x)],
      ["∜x", (x: number) => x < 0 ? NaN : Math.sqrt(Math.sqrt(x))],
      ["⌊x⌋", (x: number) => Math.floor(x)], ["⌈x⌉", (x: number) => Math.ceil(x)],
    ] as const) {
      const parsed = leerEntradaSimbolica(source, "matematico"); assert(parsed !== null, source);
      const f = compilarRealRapido(expresionExactaTexto(parsed!.expresion), ["x"], "dominio"); assert(f !== null, source + " compilable");
      for (const x of [-8, -2.25, -1, -0.125, 0, 0.125, 0.5, 1, 2.25, 8]) {
        const expected = oracle(x);
        if (Number.isNaN(expected)) assert(Number.isNaN(f!(x)), source + " sin valor real");
        else aprox(f!(x), expected, 1e-12);
      }
    }
  });
  test("el perfil sigue distinguiendo grados y radianes dentro de radicales", () => {
    const value = (profile: "lmath" | "matematico") => {
      const a = leerEntradaSimbolica("√(sin(90))", profile); assert(a !== null, profile + " legible");
      return compilarRealRapido(expresionExactaTexto(a!.expresion), [])!();
    };
    aprox(value("lmath"), 1, 1e-12);
    aprox(value("matematico"), Math.sqrt(Math.sin(90)), 1e-12);
  });
  test("delimitadores incompletos o cruzados no inventan expresiones", () => {
    for (const source of ["⌊x", "⌈x", "⌊x⌉", "⌈x⌋", "⌊x⌊x⌋", "⌋x", "⌉x", "⌊⌋", "√", "√()", "√(x]",
      String.raw`\lfloor x`, String.raw`\lceil x`, String.raw`\lfloor x\rceil`])
      for (const profile of ["lmath", "matematico"] as const)
        igual(leerEntradaSimbolica(source, profile), null, source);
  });
  test("las abreviaturas de radicales no comprobadas requieren agrupar el radicando", () => {
    for (const source of ["√xy", "√x²", "√x^2^3", "√sin x", "√(x)^2", "√1e-3", "√.5", "√2.", "√½"])
      for (const profile of ["lmath", "matematico"] as const)
        igual(leerEntradaSimbolica(source, profile), null, source);
    // Un exponente exterior se expresa agrupando la raíz; no se pierde ese caso.
    const a = leerEntradaSimbolica("(√(x))^2", "matematico"), b = leerEntradaSimbolica("sqrt(x)^2", "matematico");
    assert(a !== null && b !== null && iguales(a!.expresion, b!.expresion), "potencia exterior explícita");
  });
  test("los tokens conservan posiciones del texto original", () => {
    const ts = tokenizar("  ⌊x⌋+√(x)", true);
    igual(ts[0].desde, 2); igual(ts[2].desde, 4); igual(ts[4].desde, 6);
    igual(ts[4].texto, "√");
  });
});
