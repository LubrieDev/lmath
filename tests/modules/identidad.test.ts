// ─────────────────────────────────────────────
// tests · Comprobar si A = B siempre
// ─────────────────────────────────────────────

import { describe, test, assert, igual } from "../runner";
import { latex } from "../../src/expresiones/escribir";
import { comprobarIdentidad } from "../../src/expresiones/identidad";

const junto = (s: string): string => s.replace(/\\left|\\right|\\,|[{}\s]/g, "");
const CIERTAS: [string, string][] = [
  ["\\frac{1-\\cos 2x}{\\sin 2x}", "\\tan x"], ["\\tan^2x+1", "\\sec^2x"], ["x^2-y^2", "(x-y)(x+y)"], ["\\frac{\\sin x}{1+\\cos x}", "\\frac{1-\\cos x}{\\sin x}"],
  ["\\cosh^2x-\\sinh^2x", "1"], ["\\ln(x^2)", "2\\ln|x|"], ["\\arcsin x+\\arccos x", "\\frac{\\pi}{2}"], ["\\sin^4x+\\cos^4x", "1-\\frac{\\sin^2 2x}{2}"],
  ["\\sin(x+y)\\sin(x-y)", "\\sin^2x-\\sin^2y"], ["\\cos 3x", "4\\cos^3x-3\\cos x"], ["\\sqrt{x^2}", "|x|"], ["(a+b)^3", "a^3+3a^2b+3ab^2+b^3"],
];
const FALSAS: [a: string, b: string, valores: string, izquierda: string, derecha: string][] = [
  ["\\sin 2x", "2\\sin x", "x=\\frac\\pi2", "0", "2"], ["\\sqrt{x^2}", "x", "x=-1", "1", "-1"], ["(x+1)^2", "x^2+1", "x=1", "4", "2"],
  ["\\sqrt{x+y}", "\\sqrt{x}+\\sqrt{y}", "x=1,\\;y=2", "\\sqrt3", "1+\\sqrt2"],
];

describe("Identidades: demostrar", () => {
  for (const [a, b] of CIERTAS) test(`${a} = ${b}`, () => {
    const r = comprobarIdentidad(a, b);
    igual(r.estado, "demostrada");
    assert(r.pasos.length > 0 && latex(r.pasos[r.pasos.length - 1].e) === latex(r.b), `la cadena no llega a B: ${r.pasos.map((p) => latex(p.e)).join(" → ")}`);
  });
  test("se avisa cuando los dos lados no existen en los mismos valores", () => {
    const r = comprobarIdentidad("\\frac{x^2-1}{x-1}", "x+1");
    igual(r.estado, "demostrada"); assert(r.dominiosDistintos, "x = 1"); igual(r.condiciones.map(junto).join(), "x\\ne1");
    assert(comprobarIdentidad("\\ln(x^2)", "2\\ln x").dominiosDistintos, "x < 0");
    assert(!comprobarIdentidad("\\tan^2x+1", "\\sec^2x").dominiosDistintos, "mismo dominio");
  });
});
describe("Identidades: rechazar con un ejemplo", () => {
  for (const [a, b, valores, izquierda, derecha] of FALSAS) test(`${a} ≠ ${b}`, () => {
    const r = comprobarIdentidad(a, b);
    igual(r.estado, "falsa");
    igual([r.ejemplo!.valores, r.ejemplo!.izquierda, r.ejemplo!.derecha].map(junto).join(" | "), [valores, izquierda, derecha].join(" | "));
  });
  test("un lado que no existe nunca no se demuestra ni se rechaza", () => igual(comprobarIdentidad("\\frac{1}{x-x}", "1").estado, "vacia"));
  test("coincidir en los enteros no engaña", () => {
    for (const [a, b] of [["\\sin(\\pi x)", "0"], ["x(x-1)(x-2)(x+1)(x-3)", "0"], ["x^5+\\frac{\\sin(\\pi x)}{1000}", "x^5"]]) igual(comprobarIdentidad(a, b).estado, "falsa", `${a} = ${b}`);
  });
});
describe("Identidades: al azar", () => {
  test("30 desarrollos ciertos y los mismos con un coeficiente cambiado", () => {
    let s = 77;
    const azar = (n: number): number => { s = (s * 1664525 + 1013904223) % 4294967296; return Math.floor((s / 4294967296) * n); };
    const mas = (n: number): string => (n < 0 ? `${n}` : `+${n}`);
    for (let i = 0; i < 30; i++) {
      const [a, b, c, d] = [azar(5) + 1, azar(15) - 7, azar(5) + 1, azar(15) - 7], izq = `(${a}x${mas(b)}y)(${c}x${mas(d)}y)`, der = (medio: number): string => `${a * c}x^2${mas(medio)}xy${mas(b * d)}y^2`;
      igual(comprobarIdentidad(izq, der(a * d + b * c)).estado, "demostrada", izq);
      igual(comprobarIdentidad(izq, der(a * d + b * c + 1)).estado, "falsa", izq);
    }
  });
});
