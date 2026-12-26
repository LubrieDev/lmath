// ─────────────────────────────────────────────
// tests · Factorización exacta con varias letras
// ─────────────────────────────────────────────
//
// El valor esperado es el producto del que se parte: hay que recuperarlo entero y con tantos factores,
// por lo menos, como los que se multiplicaron.

import { describe, test, assert, igual } from "../runner";
import { Anillo, type Poli } from "../../src/expresiones/polinomios";
import { rac } from "../../src/math/racional";

let semilla = 9;
const azar = (): number => (semilla = (semilla * 1664525 + 1013904223) % 4294967296) / 4294967296;
const entero = (m: number): number => Math.floor(azar() * (2 * m + 1)) - m;

function alAzar(A: Anillo, grado: number): Poli {
  const ts: { e: number[]; c: ReturnType<typeof rac> }[] = [];
  const recorrer = (e: number[], queda: number): void => {
    if (e.length === A.n) { if (azar() < 0.6) ts.push({ e, c: rac(BigInt(entero(6))) }); return; }
    for (let k = 0; k <= queda; k++) recorrer([...e, k], queda - k);
  };
  recorrer([], grado);
  return A.primitivo(A.normal(ts)).p;
}

describe("factorizar con varias letras", () => {
  const formas: readonly (readonly [number, readonly number[]])[] = [
    [2, [1, 1, 2]], [2, [2, 2]], [2, [1, 2, 3]], [2, [2, 2, 3]], [3, [1, 1]], [3, [1, 1, 2]], [3, [2, 2]], [4, [1, 2]], [5, [1, 1, 1]],
  ];
  for (const [letras, grados] of formas) test(`${letras} letras, grados ${grados.join(", ")}`, () => {
    for (let i = 0; i < 12; i++) {
      const A = new Anillo(letras), fs = grados.map((g) => alAzar(A, g)).filter((f) => f.length > 0 && !A.esConstante(f));
      const p = fs.reduce((a, b) => A.producto(a, b), A.uno()), r = A.factorizar(p);
      assert(r.completa, `caso ${i}: incompleta`);
      assert(A.igual(r.factores.reduce((a, f) => A.producto(a, A.potencia(f.p, f.k)), A.constante(r.contenido)), p), `caso ${i}: el producto no es el de partida`);
      assert(r.factores.reduce((s, f) => s + f.k, 0) >= fs.length, `caso ${i}: ${r.factores.length} factores de ${fs.length}`);
    }
  });

  test("lo irreducible se queda entero", () => {
    const A = new Anillo(2), x = A.variable(0), y = A.variable(1), k = (n: number): Poli => A.constante(rac(BigInt(n)));
    const cuadrado = (p: Poli): Poli => A.producto(p, p);
    const circulo = (r: number): Poli => A.resta(A.suma(cuadrado(x), cuadrado(y)), k(r));
    for (const p of [circulo(1), A.resta(cuadrado(x), A.escala(cuadrado(y), rac(2n))), A.resta(cuadrado(y), A.suma(A.potencia(x, 3), x)), A.resta(A.producto(x, y), k(1))]) {
      const r = A.factorizar(p);
      igual(r.factores.length, 1); igual(r.completa, true);
    }
    igual(A.factorizar(A.producto(cuadrado(circulo(2)), circulo(3))).factores.map((f) => f.k).sort().join(), "1,2");
  });
});
