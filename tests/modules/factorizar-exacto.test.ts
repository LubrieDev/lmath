// ─────────────────────────────────────────────
// tests · Factorizar una expresión escrita
// ─────────────────────────────────────────────
//
// Al azar se parte de los factores: se multiplican aquí con enteros y se comprueba que vuelven todos.

import { describe, test, assert, igual } from "../runner";
import { type E, leer } from "../../src/expresiones/arbol";
import { evaluar } from "../../src/expresiones/evaluar";
import { factorizar, factorizarMas } from "../../src/expresiones/factorizar";

const junto = (s: string): string => s.replace(/\\left|\\right|\\,|[{}\s]/g, "");
const TABLA: [string, string, string?][] = [
  ["6x^2+11x-10", "(3x-2)(2x+5)"],
  ["x^4-16", "(x-2)(x+2)(x^2+4)", "diferenciaCuadrados"],
  ["x^3+x^2-x-1", "(x-1)(x+1)^2"],
  ["x^4+4", "(x^2-2x+2)(x^2+2x+2)"],
  ["2x^3-8x", "2x(x-2)(x+2)", "factorComun"],
  ["x^3-8", "(x-2)(x^2+2x+4)", "diferenciaCubos"],
  ["8x^3+27y^3", "(2x+3y)(4x^2-6xy+9y^2)", "sumaCubos"],
  ["4x^2-12xy+9y^2", "(2x-3y)^2", "trinomioCuadrado"],
  ["x^2-xy-6y^2", "(x-3y)(x+2y)", "trinomio"],
  ["ax+ay+bx+by", "(a+b)(x+y)", "agrupar"],
  ["x^3-6x^2+11x-6", "(x-1)(x-2)(x-3)", "raizRacional"],
  ["-x^2+5x-6", "-(x-2)(x-3)"],
  ["e^{2x}-1", "(e^x-1)(e^x+1)"],
  ["2\\cos^2x-\\cos x-1", "(\\cosx-1)(2\\cosx+1)"],
];

describe("Factorizar: la tabla", () => {
  for (const [de, a, regla] of TABLA) test(`${de} → ${a}`, () => {
    const r = factorizar(de);
    igual(junto(r.tex), a);
    if (regla) assert(r.pasos.some((p) => p.regla === regla), `sin «${regla}»: ${r.pasos.map((p) => p.regla).join()}`);
  });
  test("cancelar un factor conserva la condición", () => {
    const r = factorizar("\\frac{x^2-1}{x^2+3x+2}");
    igual(junto(r.tex), "\\fracx-1x+2");
    igual(r.condiciones.map(junto).sort().join(), "x\\ne-1,x\\ne-2");
  });
  test("lo que no se puede con racionales se dice, y con radicales o complejos se separa", () => {
    for (const de of ["x^2+1", "x^2-2", "x^5-x-1"]) { const r = factorizar(de); assert(!r.cambia && r.notas.includes("irreducible"), de); }
    igual(junto(factorizarMas("x^2+1", true).tex), "(x-i)(x+i)");
    igual(junto(factorizarMas("x^2-2", false).tex), "(x-\\sqrt2)(x+\\sqrt2)");
    assert(factorizarMas("x^5-x-1", false).notas.includes("sinFormaExacta"), "x⁵−x−1");
  });
  test("un factor que sale de dos sitios se escribe una vez", () => {
    igual(junto(factorizar("\\sin 2x\\cos x").tex), "2\\cos^2x\\sinx");
    igual(junto(factorizar("\\sin^2 2x\\cos x").tex), "4\\cos^3x\\sin^2x");
    igual(junto(factorizarMas("\\sin 2x\\cos x", false).tex), "2\\cos^2x\\sinx");
  });
});

describe("Factorizar: productos al azar", () => {
  let s = 20261224;
  const azar = (n: number): number => { s = (s * 1664525 + 1013904223) % 4294967296; return Math.floor((s / 4294967296) * n); };
  const mcd = (a: number, b: number): number => (b ? mcd(b, a % b) : Math.abs(a));
  const recta = (): [number, number] => { for (;;) { const a = 1 + azar(4), b = azar(19) - 9; if (b && mcd(a, b) === 1) return [b, a]; } };
  const por = (p: number[], q: number[]): number[] => { const r = Array<number>(p.length + q.length - 1).fill(0); p.forEach((a, i) => q.forEach((b, j) => { r[i + j] += a * b; })); return r; };
  const escrito = (p: number[]): string => p.map((c, k) => (c ? `${c < 0 ? "-" : "+"}${Math.abs(c)}${k ? `x^{${k}}` : ""}` : "")).reverse().join("").replace(/^\+/, "");
  /** Grados de los factores con letra, repetidos según su exponente. */
  const cuantos = (e: E): number => (e.t === "prod" ? e.xs.reduce((n, x) => n + cuantos(x), 0) : e.t === "pot" && e.e.t === "num" ? Number(e.e.v.n) * cuantos(e.b) : e.t === "num" ? 0 : 1);
  test("40 productos de rectas recuperan todas sus rectas", () => {
    for (let i = 0; i < 40; i++) {
      const rectas = Array.from({ length: 2 + azar(4) }, recta), p = rectas.reduce(por, [1]), de = escrito(p), r = factorizar(de);
      igual(cuantos(r.e), rectas.length, `${de} → ${r.tex}`);
      const vuelto = leer(r.tex).e;
      for (const x of [-2.37, 0.413, 1.79]) {
        const v = p.reduceRight((t, c) => t * x + c, 0);
        assert(Math.abs(evaluar(vuelto, { x }) - v) <= 1e-8 * Math.max(1, Math.abs(v)), `${de} → ${r.tex}`);
      }
    }
  });
});
