import { assert, describe, igual, test } from "../runner";
import { asirMedidas, conMedidas, escribirMedidas } from "../../src/geometria/arrastreMedidas";
import { construir } from "../../src/geometria/construccion";
import type { Figura } from "../../src/geometria/contratos";
import { crearLector } from "../../src/geometria/lector";
import { leerGeo } from "../../src/geometria/lectura";

const lector = crearLector((s) => s), POR_PIXEL = 0.02;
const leer = (s: string) => {
  const { declaraciones, error } = leerGeo(s);
  igual(error, null, s);
  const f = construir(declaraciones, lector);
  igual(f.error, null, s);
  return { declaraciones, f };
};
const sitio = (f: Figura, k: number) => { const { x, y } = f.poligonos[0].vertices[k]; return { x: x.n, y: y.n }; };

const FIGURAS = [
  "triangle ABC: a = 5, b = 6, C = 60°", "triangle ABC: a = 3, b = 4, c = 5", "triangle ABC: A = 40°, B = 65°, c = 7",
  "triangle ABC: a = 5, b = 6, A = 40°", "triangle ABC: AB = 6, BC = \\sqrt{8}, B = \\pi/4", "square ABCD: side = 4", "rectangle ABCD: AB = 6, BC = 4",
  "rhombus ABCD: AB = 4, A = 60°", "parallelogram ABCD: AB = 6, BC = 4, A = 60°", "trapezoid ABCD: AB = 8, CD = 4, height = 3",
  "kite ABCD: AB = 3, BC = 5, BD = 4", "hexagon: apothem = 2", "polygon ABCDE: side = 3", "polygon 7: radius = 3",
];

describe("_geo — arrastrar una figura dada por sus medidas", () => {
  test("cada vértice sigue al puntero y lo guardado se vuelve a leer", () => {
    for (const s of FIGURAS) {
      const { declaraciones, f } = leer(s);
      f.poligonos[0].nombres.forEach((nombre, k) => {
        assert(f.puntos.get(nombre)!.movible, `${s}: ${nombre}`);
        const mover = asirMedidas(declaraciones[0], k, lector)!;
        for (const [dx, dy] of [[0.6, 0], [0, 0.6], [-0.6, 0], [0.4, -0.4]]) {
          const r = mover(dx, dy, POR_PIXEL)!, nuevo = escribirMedidas(s, declaraciones, new Map([[0, r.textos]]));
          const p = sitio(leer(nuevo).f, k), q = sitio(f, k);
          assert(Math.hypot(p.x + r.corrida[0] - q.x - dx, p.y + r.corrida[1] - q.y - dy) <= 19 * POR_PIXEL, `${s} → ${nuevo}: ${nombre}`);
        }
      });
    }
  });
  test("mover el vértice de arriba no mueve la base", () => {
    const { declaraciones } = leer(FIGURAS[0]), r = asirMedidas(declaraciones[0], 0, lector)!(0.5, 0.5, POR_PIXEL)!;
    const f = leer(escribirMedidas(FIGURAS[0], declaraciones, new Map([[0, r.textos]]))).f, antes = leer(FIGURAS[0]).f;
    for (const k of [1, 2]) {
      const p = sitio(f, k), q = sitio(antes, k);
      assert(Math.hypot(p.x + r.corrida[0] - q.x, p.y + r.corrida[1] - q.y) <= 19 * POR_PIXEL, String(k));
    }
  });
  test("solo cambian las medidas: lo demás de la nota queda como estaba", () => {
    const cuerpo = "square PQRS: side = 4\n  triangle ABC:  a = 5,  b = 6, C = 60° \naltitudes: ABC", nota = `n = 3\n${cuerpo}`, { declaraciones } = leer(cuerpo);
    igual(escribirMedidas(nota, declaraciones, new Map([[1, ["4.5", "7", "50°"]]])), nota.replace("a = 5", "a = 4.5").replace("b = 6", "b = 7").replace("60°", "50°"));
  });
  test("lo que depende de un parámetro se mueve con su mando", () => {
    const { declaraciones } = leerGeo("square ABCD: side = k"), conK = crearLector((x) => x.replace("k", "3"));
    igual(construir(declaraciones, conK).puntos.get("A")!.movible, false);
  });
  test("sin cambios devuelve las mismas declaraciones", () => {
    const { declaraciones } = leer(FIGURAS[0]);
    assert(conMedidas(declaraciones, new Map()) === declaraciones, "distintas");
  });
});

describe("_geo — copias de un polígono regular", () => {
  test("su circunferencia inscrita y la circunscrita van en la copia, no en el original", () => {
    for (const orden of ["incircle", "circumcircle"]) {
      const { f } = leer(`polygon ABCDE: side = 3\ntranslate ABCDE: (7, 2)\n${orden}: A'B'C'D'E'`), [c] = f.circulos;
      assert(Math.hypot(c.en.x.n - 7, c.en.y.n - 2) < 1e-9, `${orden}: ${c.en.x.n}, ${c.en.y.n}`);
    }
  });
});
