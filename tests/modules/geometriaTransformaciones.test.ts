import { aprox, assert, describe, igual, test } from "../runner";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import { construir } from "../../src/geometria/construccion";
import type { Figura } from "../../src/geometria/contratos";
import { figuraDeTrazo } from "../../src/geometria/desdeTrazo";
import { alternarNotable } from "../../src/geometria/edicion";
import { alternarTransformacion, TRANSFORMACIONES, transformacionesPuestas } from "../../src/geometria/edicionTransformacion";
import { crearLector } from "../../src/geometria/lector";
import { leerGeo } from "../../src/geometria/lectura";
import { marcasDe } from "../../src/geometria/marcas";
import { coordenadaLatex } from "../../src/geometria/medidaLatex";
import { distancia } from "../../src/geometria/medidas";
import { pasosDe } from "../../src/geometria/pasos";
import { coloresDe, etiquetasDe, letrasDeLados } from "../../src/geometria/renderGeo";
import { guiasDe } from "../../src/geometria/transformaciones";
import { ajustarTrazo } from "../../src/solver/ajusteTrazo";
import { seccionesGeo } from "../../src/host/info/geo";

const T = "A = (1, 1)\nB = (4, 1)\nC = (2, 3)\ntriangle ABC";
const lector = (movidos?: Map<string, readonly string[]>) => crearLector((x) => x, movidos);
const figura = (s: string, movidos?: Map<string, readonly string[]>): Figura => {
  const { declaraciones, error } = leerGeo(s);
  igual(error, null, s);
  const f = construir(declaraciones, lector(movidos));
  igual(f.error, null, s);
  return f;
};
const en = (f: Figura, n: string): string => { const p = f.puntos.get(n)!.en; return `${coordenadaLatex(p.x)}|${coordenadaLatex(p.y)}`; };
const errorDe = (s: string): string | undefined => { const l = leerGeo(s); return (l.error ?? construir(l.declaraciones, lector()).error)?.tipo; };

describe("_geo · transformaciones", () => {
  test("traslada por un par o por el vector que une dos puntos", () => {
    const f = figura(`${T}\ntranslate ABC: (3, -1/2)`);
    igual(en(f, "A'"), "4|0.5"); igual(en(f, "C'"), "5|2.5");
    igual(en(figura(`${T}\ntranslate ABC: AB`), "C'"), "5|3");
  });
  test("gira con coordenadas exactas, también hacia atrás y sin escribir el origen", () => {
    igual(en(figura(`${T}\nrotate ABC: O, 90°`), "B'"), "-1|4");
    igual(en(figura(`${T}\nrotate ABC: O, -90°`), "B'"), "1|-4");
    igual(en(figura(`${T}\nrotate ABC: O, 270°`), "B'"), "1|-4");
    igual(en(figura(`${T}\nrotate ABC: A, 60°`), "B'"), "2.5|1+\\frac{3\\sqrt{3}}{2}");
  });
  test("refleja en un eje, en una recta con nombre, en dos puntos y en un punto", () => {
    igual(en(figura(`${T}\nreflect ABC: x`), "C'"), "2|-3");
    igual(en(figura(`${T}\nreflect ABC: y-axis`), "C'"), "-2|3");
    igual(en(figura(`${T}\nP = (0, 0)\nQ = (1, 1)\nline r: PQ\nreflect ABC: r`), "B'"), "1|4");
    igual(en(figura(`${T}\nreflect ABC: AB`), "C'"), "2|-1");
    igual(en(figura(`${T}\nreflect ABC: B`), "A'"), "7|1");
  });
  test("una homotecia multiplica las longitudes, y con razón negativa cambia de lado", () => {
    const f = figura(`${T}\ndilate ABC: O, 3/2`), [p, q] = f.poligonos;
    aprox(distancia(q.vertices[0], q.vertices[1]).n, 1.5 * distancia(p.vertices[0], p.vertices[1]).n, 1e-12);
    igual(en(figura(`${T}\ndilate ABC: O, k = -2`), "B'"), "-8|-2");
  });
  test("transforma puntos, segmentos y círculos", () => {
    igual(figura("A = (1, 2)\ntranslate A: (1, 1)").poligonos.length, 0);
    const s = figura("A = (1, 2)\nB = (3, 2)\nsegment AB\nrotate AB: O, 180°").rectas;
    igual(s.length, 2); igual(s[1].extremos?.join(""), "A'B'");
    const c = figura("O = (1, 1)\ncircle O: r = 2\ndilate circle O: O, -3\ntranslate circle O to P: (5, 0)").circulos;
    igual(c.map((x) => x.radio.n).join(), "2,6,2"); igual(c[2].centro, "P");
    igual(figura("circle O: r = 2\ntranslate circle O: (5, 0)\npoint A: 30°\ntangent A").rectas.filter((r) => r.clase === "tangente").length, 1);
  });
  test("cada imagen repetida lleva una prima más, o el nombre que se le dé", () => {
    const f = figura(`${T}\ntranslate ABC: (5, 0)\nreflect ABC: x\nrotate A'B'C': O, 180°\nreflect ABC to DEF: y`);
    igual(f.transformaciones.map((t) => t.imagen.join("")).join(" "), "A'B'C' A''B''C'' A'''B'''C''' DEF".replace("A'''B'''C'''", "A'''B'''C'''"));
    igual(f.poligonos.length, 5);
  });
  test("lo que no dice de qué figura es se refiere a la original; la imagen se nombra", () => {
    const f = figura(`${T}\ntranslate ABC: (6, 0)\ncircumcircle\ncircumcenter P: A'B'C'\ncircumcenter O`);
    igual(f.circulos.length, 1);
    aprox(f.puntos.get("P")!.en.x.n, f.puntos.get("O")!.en.x.n + 6, 1e-12);
    igual(letrasDeLados(f)?.join(""), "abc");
  });
  test("la imagen no repite marcas, salvo el ángulo recto", () => {
    const base = "A = (0, 0)\nB = (3, 0)\nC = (0, 3)\ntriangle ABC", sola = marcasDe(figura(base)), con = marcasDe(figura(`${base}\ntranslate ABC: (5, 0)`));
    igual(con.iguales.length, sola.iguales.length); igual(con.arcos.length, sola.arcos.length); igual(con.rectos.length, 2);
  });
  test("mover un vértice mueve su imagen, y un punto que no se mueve no se rotula dos veces", () => {
    igual(en(figura(`${T}\nreflect ABC: y`, new Map([["A", ["0.5", "1"]]])), "A'"), "-0.5|1");
    const f = figura(`${T}\nrotate ABC: A, 90°`), { etiquetas } = etiquetasDe(f, crearViewport([-3, 7], [-2, 5.5], 400, 300, 1), marcasDe(f));
    assert(!etiquetas.some((e) => e.id === "p:A'"), "A' no se rotula sobre A");
    assert(etiquetas.some((e) => e.tex === "90^\\circ"), "el giro lleva su ángulo");
  });
  test("avisa de lo que no se puede transformar", () => {
    igual(errorDe(`${T}\nrotate ABC: P, 90°`), "desconocido");
    igual(errorDe(`${T}\ndilate ABC: O, 0`), "ilegible");
    igual(errorDe(`${T}\ntranslate ABC: 3`), "ilegible");
    igual(errorDe(`${T}\nreflect ABC to DE: x`), "ilegible");
    igual(errorDe(`${T}\nreflect ABX: x`), "desconocido");
    igual(errorDe("P = (1, 1)\ntranslate circle P: (1, 0)"), "sinCirculo");
  });
  test("las guías de cada clase", () => {
    const g = (s: string) => guiasDe(figura(`${T}\n${s}`).transformaciones[0]);
    igual(g("translate ABC: (3, 0)").tramos.filter((x) => x.flecha).length, 3);
    igual(g("rotate ABC: A, 90°").tramos.length, 2);
    igual(g("reflect ABC: AB").tramos.length, 1);
    igual(g("rotate ABC: O, 0°").arco, null);
  });
  test("el panel da la regla general y no repite la figura transformada", () => {
    const f = figura(`${T}\nrotate ABC: O, 90°\ndilate ABC: O, 2`), s = seccionesGeo(f, coloresDe(f), String), texto = JSON.stringify(s);
    assert(texto.includes("(x,\\\\ y)\\\\to\\\\left(-y,\\\\ x\\\\right)"), texto.slice(0, 1500));
    assert(texto.includes("\\\\times 4"), "el área se multiplica por k²");
    igual(s.filter((x) => x.titulo === "\\triangle A'B'C'").length, 0);
  });
  test("el menú pone cada transformación y la quita con lo que depende de ella", () => {
    const f = figura(T), [p] = f.poligonos;
    for (const c of TRANSFORMACIONES) {
      const puesta = alternarTransformacion(T, c, leerGeo(T).declaraciones, p), g = figura(puesta), ds = leerGeo(puesta).declaraciones;
      assert(transformacionesPuestas(ds, g.poligonos[0]).has(c), c);
      igual(alternarTransformacion(`${puesta}\ncircumcenter Q: A'B'C'\nsegment QA`, c, leerGeo(`${puesta}\ncircumcenter Q: A'B'C'\nsegment QA`).declaraciones, g.poligonos[0]), T, c);
    }
    igual(alternarNotable(`${T}\nreflect ABC: x`, "baricentro", p, [p.nombres]), `${T}\nreflect ABC: x\ncentroid G`);
  });
});

describe("_geo · paso a paso", () => {
  const pasos = (s: string) => { const { declaraciones } = leerGeo(s), f = figura(s); return { f, pasos: pasosDe(declaraciones, f, lector()) }; };
  test("junta los puntos dados y acaba en la figura completa", () => {
    const { f, pasos: p } = pasos(`${T}\nmedians\ncentroid G\nreflect ABC: x`);
    igual(p.map((x) => x.nuevas.length).join(), "3,1,1,1,1");
    igual(p[0].figura.poligonos.length, 0); igual(p[1].figura.poligonos.length, 1);
    igual(p[4].figura.puntos.size, f.puntos.size);
  });
  test("lo escrito antes de sus puntos espera por ellos", () => {
    const { pasos: p } = pasos("segment AB\nA = (0, 0)\nB = (1, 1)");
    igual(p.map((x) => x.nuevas.map((d) => d.tipo).join("+")).join(), "punto+punto,segmento");
    igual(pasos("circumcenter O\nA = (0, 0)\nB = (4, 0)\nC = (0, 3)\ntriangle ABC").pasos.length, 1);
  });
  test("los colores no cambian de un paso a otro", () => {
    const { f, pasos: p } = pasos("O = (0, 0)\ncircle O: r = 3\npoint A: 0°\npoint B: 90°\npoint C: 200°\ntriangle ABC");
    const [final] = coloresDe(f).circulos;
    igual(p.filter((x) => x.figura.circulos.length).every((x) => coloresDe(x.figura).circulos[0] === final), true);
  });
});

describe("_geo · figuras dibujadas a mano", () => {
  const vista = { domX: [-8, 8], domY: [-6, 6] } as const;
  const trazo = (v: readonly (readonly [number, number])[]): [number, number][] => v.flatMap(([x, y], i) => {
    const [p, q] = v[(i + 1) % v.length];
    return Array.from({ length: 30 }, (_, k): [number, number] => [x + (p - x) * k / 30 + 0.03 * Math.sin(7 * k + i), y + (q - y) * k / 30 + 0.03 * Math.cos(5 * k)]);
  });
  const lineas = (v: readonly (readonly [number, number])[]): string => {
    const c = ajustarTrazo(trazo(v), vista).find((x) => x.figura);
    assert(c?.figura !== undefined, "se reconoce la figura");
    return figuraDeTrazo(c!.figura!).join("\n");
  };
  test("un triángulo y un cuadrilátero, con sus vértices en orden", () => {
    const t = lineas([[4, 0], [1, 4], [-2, 0]]);
    assert(/^A = \(-2, 0\)\nB = \(4, 0\)\nC = \(1, 4\)\ntriangle ABC$/.test(t), t);
    const q = lineas([[-3, 2], [3, 2], [3, -2], [-3, -2]]);
    assert(q.startsWith("A = (-3, -2)\nB = (3, -2)") && q.endsWith("quadrilateral ABCD"), q);
    igual(figura(q).poligonos.length, 1);
  });
  test("una circunferencia", () => {
    const c = ajustarTrazo(Array.from({ length: 80 }, (_, k): [number, number] => [1 + 3 * Math.cos(k * Math.PI / 40), 3 * Math.sin(k * Math.PI / 40)]), vista)[0];
    igual(figuraDeTrazo(c.figura!).join("\n"), "O = (1, 0)\ncircle O: r = 3");
  });
});
