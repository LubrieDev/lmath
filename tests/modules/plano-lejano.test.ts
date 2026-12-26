// ─────────────────────────────────────────────
// tests · Curvas que cambiaban según el encuadre
// ─────────────────────────────────────────────
//
// Valor absoluto pegado a una función, ecuaciones de una sola variable y oscilaciones
// miradas desde muy lejos: el dibujo no puede depender de la suerte del encuadre.

import { describe, test, assert, igual, aprox } from "../runner";
import { TOL_FINAL, TOL_INT } from "./comun";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import { construirObjeto } from "../../src/engine/parsing/construirObjeto";
import { crearProveedor } from "../../src/engine/app/composicion";
import type { Geometria, ObjetoMatematico } from "../../src/engine/contracts";

const PASADAS = [["interactiva", TOL_INT], ["final", TOL_FINAL]] as const;

function dibujar(fuente: string, m: number, tolerancia = TOL_FINAL, semiY = Math.min(m, 4)): Geometria {
  const objeto = construirObjeto(fuente, "p") as ObjetoMatematico;
  return crearProveedor(objeto).geometria(crearViewport([-m, m], [-semiY, semiY], 554, 320, 1), tolerancia);
}
const pares = (p: ArrayLike<number>): [number, number][] => Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i], p[2 * i + 1]]);
const puntosDe = (g: Geometria): number => g.ramas.reduce((n, r) => n + r.puntos.length / 2, 0);

describe("valor absoluto pegado a una función", () => {
  const casos: [string, (x: number) => number][] = [
    ["\\ln|x|", (x) => Math.log(Math.abs(x))], ["2\\ln|x|", (x) => 2 * Math.log(Math.abs(x))],
    ["\\ln\\left|x\\right|", (x) => Math.log(Math.abs(x))], ["\\log_2|x|", (x) => Math.log2(Math.abs(x))],
    ["\\sin|x|", (x) => Math.sin(Math.abs(x))], ["\\ln|\\sin x|", (x) => Math.log(Math.abs(Math.sin(x)))],
    ["\\arcsin|x|", (x) => Math.asin(Math.abs(x))], ["\\sinh|x|", (x) => Math.sinh(Math.abs(x))],
    ["\\exp|x|", (x) => Math.exp(Math.abs(x))], ["\\sqrt|x|", (x) => Math.sqrt(Math.abs(x))],
    ["x|x|", (x) => x * Math.abs(x)], ["\\pi|x|", (x) => Math.PI * Math.abs(x)], ["3|x||x-1|", (x) => 3 * Math.abs(x) * Math.abs(x - 1)],
  ];
  for (const [fuente, valor] of casos)
    test(`y=${fuente} pasa por sus valores a los dos lados del origen`, () => {
      let izquierda = 0, derecha = 0;
      for (const [x, y] of dibujar(`y=${fuente}`, 5).ramas.flatMap((r) => pares(r.puntos))) {
        const v = valor(x);
        if (Math.abs(x) < 0.02 || Math.abs(v) > 3.9 || Math.abs(y) > 3.9) continue;
        assert(Math.abs(y - v) < 1e-9 * (1 + Math.abs(v)), `x=${x}: ${y} y no ${v}`);
        if (x < 0) izquierda++; else derecha++;
      }
      assert(izquierda > 20 && derecha > 20, `${izquierda} y ${derecha} puntos`);
    });
  test("y=\\ln|x| tiene dos ramas", () => igual(dibujar("y=\\ln|x|", 5).ramas.length, 2, "ramas"));
});

describe("ecuaciones de una sola variable", () => {
for (const [nombre, tol] of PASADAS) {
  for (const fuente of ["x(x-1)=0", "x^2-x=0"])
    for (const m of [10, 30, 60, 1000])
      test(`${fuente} son dos rectas a ±${m} (${nombre})`, () => {
        const g = dibujar(fuente, m, tol);
        igual(g.ramas.map((r) => r.puntos[0]).sort((a, b) => a - b).join(), "0,1", "abscisas");
        igual(puntosDe(g), 4, "puntos");
      });
  test(`\\sin(x)=0.5 no pierde rectas (${nombre})`, () => {
    igual(dibujar("\\sin(x)=0.5", 60, tol).ramas.length, 38, "±60");
    igual(dibujar("\\sin(x)=0.5", 5000, tol).ramas.length, 3183, "±5000");
  });
  test(`una raíz que solo se toca también cuenta (${nombre})`, () =>
    igual(dibujar("\\cos(x)^2=1", 20, tol).ramas.length, 13, "kπ en ±20"));
  test(`un polo no es una raíz (${nombre})`, () => {
    igual(dibujar("1/x=0", 10, tol).ramas.length, 0, "1/x");
    igual(dibujar("\\tan(x)=1", 20, tol).ramas.length, 13, "tangente");
  });
  test(`sin solución real no se dibuja nada (${nombre})`, () => {
    igual(dibujar("x^2+1=0", 10, tol).ramas.length, 0, "x²+1");
    igual(dibujar("e^{-x^2}=0", 5, tol).ramas.length, 0, "e^(−x²)");
  });
}
});

const abscisas = (fuente: string, m: number, tol = TOL_FINAL): number[] =>
  dibujar(fuente, m, tol).ramas.filter((r) => r.puntos.length === 4 && r.puntos[0] === r.puntos[2]).map((r) => r.puntos[0]).sort((a, b) => a - b);

function mismas(obtenidas: readonly number[], esperadas: readonly number[], que: string): void {
  const orden = [...esperadas].sort((a, b) => a - b);
  igual(obtenidas.length, orden.length, `${que}: ${obtenidas.map((v) => v.toFixed(5))} y no ${orden.map((v) => v.toFixed(5))}`);
  orden.forEach((v, i) => aprox(obtenidas[i], v, 1e-6 * (1 + Math.abs(v)), que));
}

describe("rectas de varios factores", () => {
  const PI = Math.PI;
  const conocidas: [string, number, number[]][] = [
    ["x\\sin(x)=0", 10, [-3, -2, -1, 0, 1, 2, 3].map((k) => k * PI)],
    ["\\sin(x)\\sin(2x)=0", 4, [-2, -1, 0, 1, 2].map((k) => (k * PI) / 2)],
    ["e^{2(x-5)}-2.001e^{x-5}+1.001=0", 100, [5, 5 + Math.log(1.001)]],
    ["e^{2x}-3e^x+2=0", 10, [0, Math.LN2]],
    ["\\sqrt{x-1}(x-5)=0", 10, [1, 5]],
    ["\\arcsin(x)-\\frac{\\pi}{2}=0", 3, [1]],
    ["x\\ln(x)=0", 10, [1]],
    ["(x-1)\\ln(x-1)=0", 10, [2]],
    ["\\ln(x)^2=1", 10, [1 / Math.E, Math.E]],
  ];
  for (const [fuente, m, esperadas] of conocidas)
    test(`${fuente} a ±${m}`, () => { for (const [n, tol] of PASADAS) mismas(abscisas(fuente, m, tol), esperadas, n); });

  test("un factor que vale cero siempre no deja solo las rectas del otro", () => {
    for (const fuente of ["(x-x)y=0", "\\sin(0)(y-1)=0", "(x-x)(x-1)=0", "x=x"]) igual(dibujar(fuente, 5).ramas.length, 0, fuente);
  });
  test("solo es exacta la recta que sale de los coeficientes", () => {
    igual([...new Set(dibujar("x^2-2=0", 5).ramas.map((r) => r.calidad))].join(), "exacta", "polinomio");
    igual([...new Set(dibujar("\\ln(x)^2=1", 5).ramas.map((r) => r.calidad))].join(), "best-effort", "muestreo");
  });
  test("la restricción se cumple y una imposible no deja nada", () => {
    mismas(abscisas("x^2=2 {x>0}", 5), [Math.SQRT2], "x>0");
    igual(dibujar("x^2=2 {3<y<1}", 5).ramas.length, 0, "3<y<1");
    igual(dibujar("\\sin(x)=0.5 {4<x<2}", 5).ramas.length, 0, "4<x<2");
  });

  // Las raíces de cada pieza están escritas a mano; el programa no interviene en lo esperado.
  const PIEZAS: [string, (m: number) => number[]][] = [
    ["x", () => [0]], ["(x-1)", () => [1]], ["(x+2.37)", () => [-2.37]], ["(x^2-2)", () => [-Math.SQRT2, Math.SQRT2]],
    ["(x^3-3)", () => [Math.cbrt(3)]], ["(x^2+1)", () => []], ["(x^2-2.001x+1.001)", () => [1, 1.001]], ["(e^x-2)", () => [Math.LN2]],
    ["(e^{x}+1)", () => []], ["(|x|-3)", () => [-3, 3]], ["(2^x-8)", () => [3]],
    ["\\sin(x)", (m) => Array.from({ length: 41 }, (_, k) => (k - 20) * PI).filter((v) => Math.abs(v) <= m)],
    ["(\\cos(x)-1)", (m) => Array.from({ length: 21 }, (_, k) => (k - 10) * 2 * PI).filter((v) => Math.abs(v) <= m)],
  ];
  test("300 productos al azar: no falta, no sobra y no se repite ninguna", () => {
    let s = 20261224;
    const azar = (n: number): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return Math.floor((s / 4294967296) * n); };
    for (let i = 0; i < 300; i++) {
      const m = [7, 13, 41][azar(3)], elegidas = Array.from({ length: 1 + azar(3) }, () => PIEZAS[azar(PIEZAS.length)]);
      const esperadas = elegidas.flatMap(([, r]) => r(m)).sort((a, b) => a - b).filter((v, k, t) => k === 0 || v - t[k - 1] > 1e-9);
      const fuente = `${elegidas.map(([t]) => t).join("")}=0`;
      mismas(abscisas(fuente, m, i % 2 ? TOL_FINAL : TOL_INT), esperadas, `${fuente} a ±${m}`);
    }
  });
});

describe("oscilación vista desde muy lejos", () => {
for (const fuente of ["y=\\sin(x)", "y=|\\sin x|", "y=\\sin(3x)+\\cos(7x)"])
  test(`${fuente} no pasa de 20 000 puntos en ningún encuadre`, () => {
    let peor = 0, donde = 0;
    for (let e = 1; e <= 7.0001; e += 0.05)
      for (const [, tol] of PASADAS) {
        const n = puntosDe(dibujar(fuente, 10 ** e, tol, 3));
        if (n > peor) { peor = n; donde = 10 ** e; }
      }
    assert(peor < 20_000, `${peor} puntos a ±${donde}`);
  });
test("el encuadre donde el paso coincidía con el periodo da la banda entera", () => {
  const g = dibujar("y=\\sin(x)", 554 * Math.PI * 524, TOL_FINAL, 3);
  let lo = Infinity, hi = -Infinity;
  for (const r of g.ramas) for (let i = 1; i < r.puntos.length; i += 2) { lo = Math.min(lo, r.puntos[i]); hi = Math.max(hi, r.puntos[i]); }
  assert(lo < -0.99 && hi > 0.99, `banda ${lo}…${hi}`);
  assert(g.ramas.some((r) => r.calidad === "incierta"), "no es una banda");
});
});
