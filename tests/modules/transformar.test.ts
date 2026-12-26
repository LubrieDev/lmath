// ─────────────────────────────────────────────
// tests · Desarrollar, completar el cuadrado, fracciones simples y cambios de forma
// ─────────────────────────────────────────────

import { describe, test, assert, igual } from "../runner";
import { leer } from "../../src/expresiones/arbol";
import { evaluar } from "../../src/expresiones/evaluar";
import { type Transformada } from "../../src/expresiones/simplificar";
import * as T from "../../src/expresiones/transformar";

const junto = (s: string): string => s.replace(/\\left|\\right|\\,|[{}\s]/g, "");
const F = (n: string, d: string): string => `\\frac${n}${d}`;
type Fila = [de: string, a: string, condiciones?: string];
const GRUPOS: [string, (t: string) => Transformada, Fila[]][] = [
  ["desarrollar", T.expandir, [
    ["(x+1)^3", "x^3+3x^2+3x+1"], ["2x(x+1)-(x-1)^2", "x^2+4x-1"], ["(a+b)(a-b)", "a^2-b^2"],
    ["(\\sqrt{x}+1)^2", "x+2\\sqrtx+1", "x\\ge0"], ["\\frac{(x+1)^2}{x}", F("x^2+2x+1", "x"), "x\\ne0"],
  ]],
  ["completar el cuadrado", (t) => T.completarCuadrado(t), [
    ["x^2+6x+5", "(x+3)^2-4"], ["2x^2-8x+3", "2(x-2)^2-5"], ["-x^2+4x", "-(x-2)^2+4"], ["x^2+y^2-4x+6y-3", "(x-2)^2+(y+3)^2-16"],
    ["ax^2+bx+c", `a(x+${F("b", "2a")})^2+${F("4ac-b^2", "4a")}`, "a\\ne0"],
  ]],
  ["juntar en una fracción", T.juntarFraccion, [
    ["\\frac1x+\\frac1y", F("x+y", "xy"), "x\\ne0,y\\ne0"], ["\\frac{2}{x-1}-\\frac{1}{x+1}", F("x+3", "(x-1)(x+1)"), "x\\ne-1,x\\ne1"],
    ["\\frac23+\\frac1x", F("2x+3", "3x"), "x\\ne0"], ["\\frac12+\\frac x3", F("2x+3", "6"), ""],
  ]],
  ["fracciones simples", (t) => T.fraccionesSimples(t), [
    ["\\frac{3x+5}{x^2-1}", `${F("4", "x-1")}-${F("1", "x+1")}`, "x\\ne-1,x\\ne1"],
    ["\\frac{x^3}{x^2-1}", `x+${F("1", "2(x-1)")}+${F("1", "2(x+1)")}`, "x\\ne-1,x\\ne1"],
    ["\\frac{1}{x(x^2+1)}", `${F("1", "x")}-${F("x", "x^2+1")}`, "x\\ne0"],
    ["\\frac{x+2}{(x-1)^2}", `${F("1", "x-1")}+${F("3", "(x-1)^2")}`, "x\\ne1"],
  ]],
  ["a senos y cosenos", T.pasarASenosYCosenos, [["\\sec x-\\cos x", F("\\sin^2x", "\\cosx"), "x\\ne\\frac\\pi2+k\\pi"]]],
  ["abrir ángulos", T.abrirAngulos, [["\\cos 2x", "2\\cos^2x-1"], ["\\sin(x+y)", "\\cosx\\siny+\\sinx\\cosy"]]],
  ["suma a producto", T.sumaAProducto, [["\\sin 5x+\\sin 3x", "2\\sin4x\\cosx"], ["\\cos 5x-\\cos x", "-2\\sin3x\\sin2x"], ["\\cos x+\\cos 3x", "2\\cos2x\\cosx"]]],
  ["producto a suma", T.productoASuma, [["\\sin 3x\\cos x", `${F("\\sin4x", "2")}+${F("\\sin2x", "2")}`]]],
  ["separar logaritmos", T.separarLogaritmos, [
    ["\\ln(x^2)", "2\\ln|x|", "x\\ne0"], ["\\ln(xy)", "\\ln|x|+\\ln|y|", "xy>0"], ["\\ln\\frac{x^2}{y}", "2\\ln|x|-\\lny", "x\\ne0,y>0"], ["\\log_2(4x^3)", "2+3\\log_2x", "x>0"],
  ]],
  ["juntar logaritmos", T.juntarEnUnLogaritmo, [["2\\ln x-\\ln y+3\\ln z", `\\ln${F("x^2z^3", "y")}`, "x>0,y>0,z>0"]]],
];
for (const [nombre, f, filas] of GRUPOS) describe(`Transformar: ${nombre}`, () => {
  for (const [de, a, condiciones = ""] of filas) test(`${de} → ${a}`, () => {
    const r = f(de);
    igual(junto(r.tex), a);
    igual(r.condiciones.map(junto).sort().join(), condiciones);
  });
});

describe("Transformar: lo que no procede", () => {
  test("se dice, y la expresión se queda como estaba", () => {
    for (const r of [T.completarCuadrado("x+1"), T.fraccionesSimples("\\frac{1}{x+1}"), T.pasarASenosYCosenos("\\sin x"), T.sumaAProducto("\\sin x+\\cos x"), T.abrirAngulos("\\cos(x-3)"), T.separarLogaritmos("\\ln x")])
      assert(!r.cambia && r.notas.includes("noAplica"), r.tex);
  });
  test("dividir por la diferencia de dos letras exige que sean distintas", () => assert(T.fraccionesSimples("\\frac{1}{(x-a)(x-b)}", "x").condiciones.map(junto).includes("a\\neb"), "falta a ≠ b"));
});

describe("Transformar: al azar", () => {
  let s = 41;
  const azar = (n: number): number => { s = (s * 1664525 + 1013904223) % 4294967296; return Math.floor((s / 4294967296) * n); };
  const cerca = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
  const mas = (n: number): string => (n < 0 ? `${n}` : `+${n}`);
  test("40 sumas de fracciones, juntadas a mano, vuelven a sus numeradores", () => {
    for (let i = 0; i < 40; i++) {
      const polos = [...new Set(Array.from({ length: 2 + azar(3) }, () => azar(13) - 6))], cs = polos.map(() => azar(9) + 1);
      if (polos.length < 2) continue;
      const cadaUno = (x: number): number => cs.reduce((t, c, j) => t + c / (x - polos[j]), 0);
      const arriba = cs.map((c, j) => c + polos.filter((_, k) => k !== j).map((r) => `(x${mas(-r)})`).join("")).join("+"), de = `\\frac{${arriba}}{${polos.map((r) => `(x${mas(-r)})`).join("")}}`;
      const r = T.fraccionesSimples(de, "x"), tex = junto(r.tex);
      polos.forEach((p, j) => assert(tex.includes(`\\frac${cs[j]}x${p ? mas(-p) : ""}`), `${de} → ${r.tex}`));
      for (const x of [-7.31, 0.427, 8.13]) assert(cerca(evaluar(leer(r.tex).e, { x }), cadaUno(x)), `${de} → ${r.tex}`);
    }
  });
  test("40 cuadrados completados tienen el vértice de −b/2a", () => {
    for (let i = 0; i < 40; i++) {
      const a = (azar(5) + 1) * (azar(2) ? 1 : -1), b = 2 * azar(12) + 1, c = azar(21) - 10, r = T.completarCuadrado(`${a}x^2${mas(b)}x${mas(c)}`), v = leer(r.tex).e;
      assert(r.cambia, r.tex);
      const h = -b / (2 * a);
      assert(cerca(evaluar(v, { x: h }), c - (b * b) / (4 * a)), r.tex);
      for (const x of [-1.37, 2.71]) assert(cerca(evaluar(v, { x }), a * x * x + b * x + c), r.tex);
    }
  });
  test("sumas de senos y cosenos con ángulos al azar", () => {
    for (let i = 0; i < 30; i++) {
      const m = azar(7) + 1, n = m + azar(6) + 1, f = azar(2) ? "sin" : "cos", signo = azar(2) ? 1 : -1, g = Math[f as "sin" | "cos"];
      const r = T.sumaAProducto(`\\${f}(${m}x)${signo > 0 ? "+" : "-"}\\${f}(${n}x)`), v = leer(r.tex).e;
      assert(r.cambia, r.tex);
      for (const x of [-1.37, 0.73, 2.9]) assert(cerca(evaluar(v, { x }), g(m * x) + signo * g(n * x)), r.tex);
    }
  });
});
