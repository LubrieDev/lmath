import { medirLamina, nombreDeImagen, opcionesGuardadas, repartirFilas } from "../../src/host/ui/medidasLamina";
import { buscarPlegado, conNota, huella, huellasDe, type Plegado } from "../../src/host/plegados";
import { formaLatex } from "../../src/complejos/latex";
import { deBinomica } from "../../src/complejos/numero";
import { deRacional, valor } from "../../src/geometria/surdo";
import { rac } from "../../src/math/racional";
import { assert, describe, igual, test } from "../runner";

describe("exportar una imagen", () => {
  test("las piezas se reparten en filas sin pasarse, y una enorme va sola", () => {
    igual(JSON.stringify(repartirFilas([100, 100, 100, 900, 50], 320, 10)), "[[0,1,2],[3],[4]]", "tres de 100 con dos huecos caben en 320");
    igual(JSON.stringify(repartirFilas([100, 100, 101], 320, 10)), "[[0,1],[2]]", "un píxel de más baja de fila");
    igual(repartirFilas([], 320, 10).length, 0, "sin piezas no hay filas");
  });
  test("la proporción se cumple y el plano conserva su parte", () => {
    for (const [p, razon] of [["16:9", 16 / 9], ["4:3", 4 / 3], ["1:1", 1]] as const) for (const resto of [0, 60, 300]) {
      const m = medirLamina(p, 36, { ancho: 500, alto: 280 }, () => resto);
      assert(Math.abs(m.ancho / m.alto - razon) < 0.003, `${p} con ${resto}: ${m.ancho}×${m.alto}`);
      assert(m.planoAlto >= m.alto * 0.45, `${p} con ${resto}: el plano mide ${m.planoAlto} de ${m.alto}`);
      igual(Math.round(m.planoAlto + resto + 112), m.alto, "no sobra ni falta alto");
    }
  });
  test("en automático el plano sale como en la nota", () => {
    const m = medirLamina("auto", 0, { ancho: 500, alto: 280 }, () => 40);
    igual(`${m.planoAncho}×${m.planoAlto} en ${m.ancho}×${m.alto}`, "500×280 en 540×360", "medidas");
  });
  test("sin plano la lámina mide lo que las fórmulas, y con proporción fija crece hasta que caben", () => {
    const m = medirLamina("auto", 0, { ancho: 500, alto: 280 }, () => 300, true);
    igual(`${m.ancho}×${m.alto}, plano ${m.planoAlto}`, "540×340, plano 0", "automático");
    for (const resto of [100, 1500]) {
      const f = medirLamina("16:9", 36, { ancho: 500, alto: 280 }, () => resto, true);
      assert(f.planoAlto >= 0 && Math.abs(f.ancho / f.alto - 16 / 9) < 0.003, `${resto}: ${f.ancho}×${f.alto}`);
    }
  });
  test("lo guardado se valida campo a campo y el título no se recuerda", () => {
    const o = opcionesGuardadas({ titulo: "x", tema: "oscuro", fondo: "rosa", escala: 4, formula: "sí", proporcion: "1:1" });
    igual(JSON.stringify(o), JSON.stringify({ titulo: "", formula: true, tema: "oscuro", fondo: "neutro", proporcion: "1:1", escala: 4 }), "opciones");
    igual(opcionesGuardadas(null).escala, 3, "sin nada guardado");
  });
  test("el nombre del archivo vale para el sistema y para un enlace", () => {
    igual(nombreDeImagen("  Área: a/b [1] #2 "), "Área a b 1 2.png", "caracteres prohibidos");
    igual(nombreDeImagen("..."), "lmath.png", "solo puntos");
    igual(nombreDeImagen(""), "lmath.png", "vacío");
  });
});

describe("la fórmula apartada se recuerda", () => {
  const nota = "```_graph\ny = x\n```\n\n```_geo\nA = (0, 0)\n```\n\n```_graph\ny = x\n```\n\n> ```_graph\n> y = 2x\n> ```\n";
  const hs = huellasDe(nota, "graph").map((b) => b.h);
  test("cada bloque de la nota tiene su huella, también en una cita", () => {
    igual(hs.join(), [huella("y = x"), huella("y = x"), huella("y = 2x")].join(), "huellas");
  });
  const segundo: Plegado = { m: "graph", h: hs[1], n: 1, i: 1 };
  test("dos bloques iguales no se confunden", () => {
    igual(String([0, 1, 2].map((i) => buscarPlegado([segundo], "graph", hs, i) !== null)), "false,true,false", "solo el segundo");
    assert(buscarPlegado([segundo], "geo", hs, 1) === null, "otro tipo de bloque");
  });
  test("sigue al bloque cuando se mueve y cuando se edita", () => {
    const tercero: Plegado = { m: "graph", h: hs[2], n: 0, i: 2 };
    assert(buscarPlegado([tercero], "graph", [hs[2], hs[0]], 0) !== null, "movido al principio");
    assert(buscarPlegado([tercero], "graph", [hs[0], hs[1], huella("y = 3x")], 2) !== null, "editado en su sitio");
    assert(buscarPlegado([tercero], "graph", [hs[2], hs[0], huella("y = 3x")], 2) === null, "el original sigue en la nota");
  });
  test("se guardan las 300 notas más recientes", () => {
    let todos = {};
    for (let i = 0; i < 305; i++) todos = conNota(todos, `${i}.md`, [segundo]);
    const rutas = Object.keys(todos);
    igual(`${rutas.length} ${rutas[0]}`, "300 5.md", "las cinco primeras se olvidan");
    igual(Object.keys(conNota(todos, "7.md", [])).length, 299, "una nota sin nada apartado no ocupa");
  });
});

describe("un complejo se escribe de una sola manera", () => {
  test("no mezcla una fracción con un decimal", () => {
    const { tex } = formaLatex(deBinomica(valor(0, deRacional(rac(-3n, 5n))), valor(0.9123)), "binomica");
    assert(!tex.includes("\\frac"), tex);
  });
  test("con las dos partes exactas conserva las fracciones", () => {
    const { tex } = formaLatex(deBinomica(valor(0, deRacional(rac(-3n, 5n))), valor(0, deRacional(rac(4n, 5n)))), "binomica");
    assert(tex.includes("\\frac"), tex);
  });
});
