// ─────────────────────────────────────────────
// tests · Simplificar con condiciones
// ─────────────────────────────────────────────
//
// Lo esperado está calculado a mano. Las expresiones al azar se construyen dos veces: en LaTeX y como
// función de JavaScript. Lo que se compara es esa función con el resultado escrito y vuelto a leer.

import { describe, test, assert, igual } from "../runner";
import { clave, leer } from "../../src/expresiones/arbol";
import { latex } from "../../src/expresiones/escribir";
import { evaluar } from "../../src/expresiones/evaluar";
import { simplificar } from "../../src/expresiones/simplificar";
import { leerEntradaSimbolica, verificarIgualdadReal } from "../../src/CAS/api";

const junto = (s: string): string => s.replace(/\\left|\\right|\\,|[{}\s]/g, "");
const PI = "\\frac{\\pi}{2}+k\\pi";

const TABLA: [string, string, string[]][] = [
  ["\\frac{x^2-9}{x+3}", "x-3", ["x\\ne -3"]],
  ["\\frac{x^2-5x+6}{x^2-4}", "\\frac{x-3}{x+2}", ["x\\ne -2", "x\\ne 2"]],
  ["\\frac{x^3-8}{x-2}", "x^2+2x+4", ["x\\ne 2"]],
  ["\\frac{\\frac{1}{x}-\\frac{1}{y}}{x-y}", "-\\frac{1}{xy}", ["x\\ne 0", "y\\ne 0", "x\\ne y"]],
  ["\\frac{2x}{4x^2}", "\\frac{1}{2x}", ["x\\ne 0"]],
  ["\\frac{1}{1+\\sqrt{2}}", "\\sqrt{2}-1", []],
  ["\\frac{1}{\\sqrt{3}-\\sqrt{2}}", "\\sqrt{2}+\\sqrt{3}", []],
  ["\\sqrt{5+2\\sqrt{6}}", "\\sqrt{2}+\\sqrt{3}", []],
  ["\\frac{x-1}{\\sqrt{x}-1}", "\\sqrt{x}+1", ["x\\ge 0", "x\\ne 1"]],
  ["x^{1/2}\\cdot x^{3/2}", "x^2", ["x\\ge 0"]],
  ["e^{2\\ln x}", "x^2", ["x> 0"]],
  ["\\ln x+\\ln 2", "\\ln 2x", ["x> 0"]],
  ["1-\\sin^2 x", "\\cos^2 x", []],
  ["\\cos^4x-\\sin^4x", "\\cos{2x}", []],
  ["\\frac{\\sin 2x}{\\cos x}", "2\\sin x", [`x\\ne ${PI}`]],
  ["\\tan x\\cdot\\cot x", "1", ["x\\ne \\frac{k\\pi}{2}"]],
  ["\\frac{1}{1-\\sin x}+\\frac{1}{1+\\sin x}", "2\\sec^2 x", [`x\\ne ${PI}`]],
  ["\\frac{n!}{(n-1)!}", "n", ["n\\in\\mathbb{Z}", "n\\ge 1"]],
  ["\\frac{16-6\\sqrt{21}}{50}", "\\frac{8-3\\sqrt{21}}{25}", []],
  ["\\sqrt{x^2}", "|x|", []],
  ["\\frac{\\ln x}{\\ln x-1}\\cdot\\frac{1}{\\ln x}", "\\frac{1}{\\ln x-1}", ["x> 0", "x\\ne 1", "x\\ne e"]],
  ["\\frac{\\sqrt{x+1}}{x+1}", "\\frac{1}{\\sqrt{x+1}}", ["x> -1"]],
  ["\\cos^2\\frac{x}{2}-\\sin^2\\frac{x}{2}", "\\cos x", []],
];

describe("Simplificar: la tabla, con sus condiciones", () => {
  for (const [de, a, condiciones] of TABLA) test(`${de} → ${a}`, () => {
    const r = simplificar(de);
    igual(junto(r.tex), junto(a));
    igual(r.condiciones.map(junto).join(" ; "), condiciones.map(junto).join(" ; "));
  });
  test("el último renglón de los pasos es el resultado", () => {
    for (const [de] of TABLA) { const r = simplificar(de); if (r.cambia) igual(r.pasos.length ? clave(r.pasos[r.pasos.length - 1].e) : "", clave(r.e)); }
  });
});

describe("Simplificar: lo que no existe y lo que no se toca", () => {
  for (const de of ["\\frac{1}{x-x}", "\\ln(-x^2)", "\\sqrt{x-3}+\\sqrt{1-x}", "\\sqrt{-x^2-1}"]) test(`${de} no existe para ningún número real`, () => assert(simplificar(de).vacia, "debía ser vacía"));
  test("√(−x²) solo existe en 0: no es vacía", () => { const r = simplificar("\\sqrt{-x^2}"); assert(!r.vacia, "existe en 0"); igual(r.condiciones.map(junto).join(), "x=0"); });
  test("0/0 no se convierte en 0", () => assert(simplificar("\\frac{0}{x-x}").vacia, "0/0"));
  test("una raíz sin forma exacta lleva ≈", () => assert(simplificar("\\frac{x^3-x-1}{x^3-x-1}").condiciones[0].includes("\\approx"), "falta ≈"));
  test("√(x²) no pasa a x, ni ln x² a 2 ln x", () => {
    assert(junto(simplificar("\\sqrt{x^2}").tex) !== "x", "√(x²)");
    assert(!junto(simplificar("\\ln(x^2)").tex).includes("2\\lnx"), "2 ln x");
  });
});

describe("Escribir: lo escrito vuelve a leerse igual", () => {
  const en = { x: 0.37, y: 1.21, a: 2.3 };
  const casos: [string, number][] = [
    ["a-(y-x)", 2.3 - (1.21 - 0.37)], ["\\sqrt{2}-(\\tan x-e^{x})", Math.SQRT2 - (Math.tan(0.37) - Math.exp(0.37))], ["-(1-\\sqrt{2})", Math.SQRT2 - 1],
    ["-(x+y)^2", -((0.37 + 1.21) ** 2)], ["-2(x-y)", -2 * (0.37 - 1.21)], ["(-x)^2", 0.37 ** 2], ["\\frac{a}{x-(y-a)}", 2.3 / (0.37 - (1.21 - 2.3))], ["2^{-(x-y)}", 2 ** (1.21 - 0.37)],
    ["\\ln(a-(y-x))", Math.log(2.3 - (1.21 - 0.37))], ["(a-(x+y))x", (2.3 - (0.37 + 1.21)) * 0.37],
  ];
  for (const [tex, v] of casos) test(tex, () => { const w = evaluar(leer(latex(leer(tex).e)).e, en); assert(Math.abs(w - v) < 1e-9, `${latex(leer(tex).e)}: ${v} y ${w}`); });
});

type F = (x: number, y: number) => number;
let semilla = 0;
const azar = (): number => (semilla = (semilla * 1664525 + 1013904223) % 4294967296) / 4294967296;
const uno = <T>(xs: readonly T[]): T => xs[Math.floor(azar() * xs.length)];
/** El texto y su función, a la vez. */
function alAzar(k: number): [string, F] {
  if (k <= 0) return uno<() => [string, F]>([() => ["x", (x) => x], () => ["y", (_, y) => y], () => { const n = 1 + Math.floor(azar() * 6); return [`${n}`, () => n]; }, () => { const n = 1 + Math.floor(azar() * 5); return [`(x-${n})`, (x) => x - n]; }])();
  const [s, f] = alAzar(k - 1), [t, g] = alAzar(k - 1);
  return uno<() => [string, F]>([
    () => [`(${s}+${t})`, (x, y) => f(x, y) + g(x, y)], () => [`(${s}-${t})`, (x, y) => f(x, y) - g(x, y)],
    () => [`(${s})\\cdot(${t})`, (x, y) => f(x, y) * g(x, y)], () => [`\\frac{${s}}{${t}}`, (x, y) => g(x, y) === 0 ? NaN : f(x, y) / g(x, y)],
    () => [`(${s})^{2}`, (x, y) => f(x, y) ** 2], () => [`\\sqrt{${s}}`, (x, y) => Math.sqrt(f(x, y))], () => [`\\sqrt{(${s})^{2}}`, (x, y) => Math.abs(f(x, y))],
    () => [`\\ln(${s})`, (x, y) => f(x, y) > 0 ? Math.log(f(x, y)) : NaN], () => [`e^{${s}}`, (x, y) => Math.exp(f(x, y))],
    () => [`\\sin(x+${s})`, (x, y) => Math.sin(x + f(x, y))], () => [`\\cos(x-${s})`, (x, y) => Math.cos(x - f(x, y))], () => [`\\left|${s}\\right|`, (x, y) => Math.abs(f(x, y))],
  ])();
}

describe("Simplificar: expresiones al azar contra su función en JavaScript", () => {
  for (const inicio of [11, 12, 13]) test(`semilla ${inicio}: 60 expresiones`, () => {
    semilla = inicio;
    let comparados = 0;
    for (let i = 0; i < 60; i++) {
      const [s, f] = alAzar(1 + (i % 2)), r = simplificar(s), escrito = leer(r.tex).e, pasos = r.pasos.map((p) => p.e);
      for (let j = 0; j < 40; j++) {
        const x = (azar() - 0.4) * 9 + 0.0137, y = (azar() - 0.4) * 7 + 0.0071, v = f(x, y);
        if (!Number.isFinite(v) || Math.abs(v) > 1e7) continue;
        assert(!r.vacia, `${s} existe en ${x}, ${y}`);
        for (const e of [escrito, ...pasos]) { const w = evaluar(e, { x, y }); assert(Math.abs(w - v) <= 1e-6 * Math.max(1, Math.abs(v)), `${s} → ${r.tex} en (${x}, ${y}): ${v} y ${w}`); }
        comparados++;
      }
    }
    assert(comparados > 800, `solo se compararon ${comparados} puntos`);
  });
});

describe("Simplificar: el verificador del CAS está de acuerdo", () => {
  const cas = (a: string, b: string): boolean => {
    const p = leerEntradaSimbolica(a, "lmath"), q = leerEntradaSimbolica(b, "lmath");
    return Boolean(p && q && verificarIgualdadReal(p.expresion, q.expresion, { uso: "evaluar", variable: "x", supuestos: [] }));
  };
  // Para el CAS dos expresiones con distinto dominio no son iguales: se compara sin la división.
  for (const [n, d] of [["2x", "4x^2"], ["x^2-9", "x+3"], ["x^3-8", "x-2"], ["x^2-5x+6", "x^2-4"]]) test(`${n} entre ${d}`, () => {
    const r = simplificar(`\\frac{${n}}{${d}}`), [, a, b] = /^\\frac\{(.*)\}\{(.*)\}$/.exec(r.tex) ?? ["", r.tex, "1"];
    assert(r.cambia && cas(`(${n})(${b})`, `(${a})(${d})`), `el CAS no confirma ${r.tex}`);
  });
  test("y rechaza una igualdad falsa", () => assert(!cas("x^2-9", "(x+3)(x+3)"), "la dio por buena"));
});
