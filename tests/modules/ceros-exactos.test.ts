// ─────────────────────────────────────────────
// tests · Ceros exactos de una expresión
// ─────────────────────────────────────────────
//
// La referencia es un barrido de la función escrita en JavaScript: cada cambio de signo ha de estar en la
// lista, y cada valor de la lista ha de anular la función.

import { describe, test, assert, igual } from "../runner";
import { leer } from "../../src/expresiones/arbol";
import { ceros } from "../../src/expresiones/ceros";
import { evaluar } from "../../src/expresiones/evaluar";

const CASOS: [string, (x: number) => number][] = [
  ["x^4-5x^2+6", (x) => x ** 4 - 5 * x * x + 6], ["x^3-2", (x) => x ** 3 - 2], ["x^2-x-1", (x) => x * x - x - 1],
  ["\\sqrt{x+7}-x-1", (x) => Math.sqrt(x + 7) - x - 1], ["\\sqrt{x}+\\sqrt{x+5}-5", (x) => Math.sqrt(x) + Math.sqrt(x + 5) - 5],
  ["|2x+1|-|x-4|", (x) => Math.abs(2 * x + 1) - Math.abs(x - 4)], ["4^x-6\\cdot 2^x+8", (x) => 4 ** x - 6 * 2 ** x + 8],
  ["2^x-3^{x-1}", (x) => 2 ** x - 3 ** (x - 1)], ["\\ln x+\\ln(x-1)-\\ln 6", (x) => Math.log(x) + Math.log(x - 1) - Math.log(6)],
  ["2\\sin x-1", (x) => 2 * Math.sin(x) - 1], ["\\sin 2x-\\cos x", (x) => Math.sin(2 * x) - Math.cos(x)], ["\\sin x+\\cos x", (x) => Math.sin(x) + Math.cos(x)],
  ["\\cos 2x-\\frac12", (x) => Math.cos(2 * x) - 0.5], ["3\\sin x+4\\cos x-2", (x) => 3 * Math.sin(x) + 4 * Math.cos(x) - 2],
];

describe("Ceros: ni falta ni sobra ninguno entre −12 y 12", () => {
  for (const [tex, f] of CASOS) test(tex, () => {
    const r = ceros(leer(tex).e, "x"), dados: number[] = [];
    assert(r.completo && !r.todos, "lista incompleta");
    for (const z of r.ceros) {
      assert(z.v !== null, "sin forma exacta");
      const n = evaluar(z.v!), p = z.periodo ? evaluar(z.periodo) : 0;
      for (let k = p ? -40 : 0; k <= (p ? 40 : 0); k++) if (Math.abs(n + k * p) < 12) dados.push(n + k * p);
    }
    for (const x of dados) assert(Math.abs(f(x)) < 1e-8, `sobra ${x}`);
    dados.sort((a, b) => a - b);
    for (let i = 1; i < dados.length; i++) assert(dados[i] - dados[i - 1] > 1e-7, `repetido ${dados[i]}`);
    let hallados = 0;
    for (let x = -12.0037; x < 12; x += 0.0051) {
      const a = f(x), b = f(x + 0.0051);
      if (!Number.isFinite(a) || !Number.isFinite(b) || a * b > 0) continue;
      hallados++;
      assert(dados.some((d) => d >= x - 1e-9 && d <= x + 0.0051 + 1e-9), `falta el de ${x}`);
    }
    assert(hallados > 0, "el barrido no encontró nada: el caso no prueba nada");
  });
});

describe("Ceros: respuestas que no son una lista", () => {
  test("√x+2 no tiene: 4 es una solución falsa", () => { const r = ceros(leer("\\sqrt{x}+2").e, "x"); igual(r.ceros.length, 0); assert(r.completo, "completa"); igual(r.falsos.map((z) => z.n).join(), "4"); });
  test("x−x se anula en todas partes", () => assert(ceros(leer("x-x").e, "x").todos, "todos"));
  test("e^x−x−2 no se sabe resolver: lo dice", () => assert(!ceros(leer("e^x-x-2").e, "x").completo, "no puede darse por completa"));
});
