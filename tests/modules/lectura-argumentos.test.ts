// ─────────────────────────────────────────────
// tests · Hasta dónde llega el argumento de una función
// ─────────────────────────────────────────────
//
// `\cos\frac{x}{2}` se leía como `cos(x)/2`. La referencia es `Math`, no otra escritura del mismo lector.

import { describe, test, assert } from "../runner";
import { construirObjetosEscena } from "../../src/engine/app/composicion";
import { leer } from "../../src/expresiones/arbol";
import { evaluar } from "../../src/expresiones/evaluar";
import { normalizarEntrada } from "../../src/algebra/parser";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { compile } from "mathjs";

const G = Math.PI / 180;
const CASOS: [string, (x: number) => number][] = [
  ["\\cos2x", (x) => Math.cos(2 * x)], ["\\sin3x", (x) => Math.sin(3 * x)], ["\\ln2x", (x) => Math.log(2 * x)], ["\\sqrt3x", (x) => Math.sqrt(3) * x],
  ["\\cos\\frac{x}{2}", (x) => Math.cos(x / 2)], ["\\ln\\frac{x}{2}", (x) => Math.log(x / 2)], ["\\sin\\frac{\\pi}{2}x", (x) => Math.sin(Math.PI / 2 * x)],
  ["\\cos^2\\frac{x}{2}", (x) => Math.cos(x / 2) ** 2], ["\\sin^2\\sqrt{x}", (x) => Math.sin(Math.sqrt(x)) ** 2], ["\\frac\\pi2+x", (x) => Math.PI / 2 + x],
  ["\\sin^2 30+x", (x) => Math.sin(30 * G) ** 2 + x], ["\\cos^{2} 45+x", (x) => Math.cos(45 * G) ** 2 + x], ["\\cos^2 2x", (x) => Math.cos(2 * x) ** 2],
];
const PUNTOS = [0.37, 1.93, 4.71, 7.13];

describe("Lectura: el argumento de una función", () => {
  for (const [tex, f] of CASOS) test(tex, () => {
    const c = compile(insertarProductoImplicito(normalizarEntrada(tex))), e = leer(tex).e;
    for (const x of PUNTOS) {
      const v = f(x), w = Number(c.evaluate({ x })), z = evaluar(e, { x });
      assert(Math.abs(v - w) < 1e-9, `lector común en ${x}: ${v} y ${w}`);
      assert(Math.abs(v - z) < 1e-9, `lector del álgebra en ${x}: ${v} y ${z}`);
    }
  });
  test("una curva escrita así se puede construir", () => assert(construirObjetosEscena("y=\\cos\\frac{x}{2}").length === 1, "sin objeto"));
});
