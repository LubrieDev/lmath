import { aprox, assert, describe, igual, test } from "../runner";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import { medirArco } from "../../src/geometria/circulos";
import { construir } from "../../src/geometria/construccion";
import type { Figura } from "../../src/geometria/contratos";
import { desarrolloArco, desarrolloInscrito, desarrolloTangencia, tangenciasDe } from "../../src/geometria/desarrolloCirculo";
import { alternarPieza, circulosEditables, DE_CIRCUNFERENCIA, piezasPuestas } from "../../src/geometria/edicionCirculo";
import { crearLector, gradosHacia } from "../../src/geometria/lector";
import { escribirPuntos, leerGeo } from "../../src/geometria/lectura";
import { marcasDe } from "../../src/geometria/marcas";
import { conPiLatex, coordenadaLatex, medidaLatex } from "../../src/geometria/medidaLatex";
import { distancia } from "../../src/geometria/medidas";
import { encuadreDe, etiquetasDe } from "../../src/geometria/renderGeo";
import { entero } from "../../src/geometria/surdo";

const C3 = "circle O: r = 3";
const leida = (s: string) => leerGeo(s);
const figura = (s: string, movidos?: Map<string, readonly string[]>): Figura => {
  const { declaraciones, error } = leida(s);
  igual(error, null, s);
  return construir(declaraciones, crearLector((x) => x, movidos));
};
const en = (f: Figura, n: string): string => { const p = f.puntos.get(n)!.en; return `${coordenadaLatex(p.x)}|${coordenadaLatex(p.y)}`; };
const arco = (s: string) => { const f = figura(s); igual(f.arcos.length, 1, s); return f.arcos[0]; };
const errorDe = (s: string): string | undefined => (leida(s).error ?? construir(leida(s).declaraciones, crearLector((x) => x)).error)?.tipo;

describe("_geo · puntos y arcos de una circunferencia", () => {
  test("un punto dado por su giro tiene coordenadas exactas en los cuatro cuadrantes", () => {
    const f = figura(`${C3}\npoint A: 30°\npoint B: O, 150°\npoint C: 270°\npoint D: -45°\npoint E: 390°`);
    igual(en(f, "A"), "\\frac{3\\sqrt{3}}{2}|1.5");
    igual(en(f, "B"), "-\\frac{3\\sqrt{3}}{2}|1.5");
    igual(en(f, "C"), "0|-3");
    igual(en(f, "D"), "\\frac{3\\sqrt{2}}{2}|-\\frac{3\\sqrt{2}}{2}");
    igual(en(f, "E"), en(f, "A"));
  });
  test("con dos puntos es el arco menor; con tres, el que pasa por el segundo", () => {
    const base = `${C3}\npoint A: 30°\npoint B: 150°\npoint C: 270°\npoint D: 90°\n`;
    igual(arco(`${base}arc AB`).grados.n, 120);
    igual(arco(`${base}arc BA`).grados.n, 120);
    igual(arco(`${base}arc ACB`).grados.n, 240);
    igual(arco(`${base}arc ADB`).grados.n, 120);
    igual(arco(`${base}sector AOB`).grados.n, 120);
  });
  test("la abertura es exacta también con puntos por coordenadas", () => {
    const a = arco(`${C3}\nA = (3, 0)\nB = (\\frac{3}{2}, \\frac{3\\sqrt{3}}{2})\narc AB`);
    igual(medidaLatex(a.grados), "60");
    igual(medidaLatex(medirArco(a).longitud, true), "\\pi \\approx 3.14159");
  });
  test("longitud, área y perímetro de sector y segmento", () => {
    const s = medirArco(arco(`${C3}\nsector O: 0°, 60°`)), g = medirArco(arco(`${C3}\ncircular segment O: 0°, 90°`)), h = medirArco(arco(`${C3}\ncircular segment O: 0°, 270°`));
    igual(conPiLatex(s.area!), "\\frac{3\\pi}{2} \\approx 4.71239");
    igual(conPiLatex(s.perimetro), "\\pi+6 \\approx 9.14159");
    igual(conPiLatex(g.area!), "\\frac{9\\pi}{4}-\\frac{9}{2} \\approx 2.56858");
    igual(medidaLatex(medirArco(arco(`${C3}\ncircular segment O: 20°, 140°`)).cuerda), "3\\sqrt{3} \\approx 5.19615");
    aprox(g.area!.pi.n * Math.PI + g.area!.resto.n + h.area!.pi.n * Math.PI + h.area!.resto.n, 9 * Math.PI, 1e-9);
  });
  test("un arco sin abertura no se entiende, y un punto de fuera se avisa sin tapar la figura", () => {
    igual(errorDe(`${C3}\narc O: 30°, 390°`), "ilegible");
    const f = figura(`${C3}\nA = (1, 1)\nB = (3, 0)\narc AB\nchord AB`);
    igual(f.error, null);
    igual(f.fuera.join(), "A");
    igual(f.arcos.length + f.rectas.length, 0);
  });
  test("sin círculo, o con varios y sin decir cuál, lo explica", () => {
    igual(errorDe("A = (0, 0)\nB = (1, 1)\narc AB"), "sinCirculo");
    igual(errorDe("circle O: r = 1\ncircle Q: r = 2\nsector: 0, 30"), "cualCirculo");
    igual(errorDe("circle O: r = 1\ncircle Q: r = 2\nradius"), "cualCirculo");
    igual(figura("circle O: r = 2\ncircle O: r = 4\nT = (0, 4)\ntangent T").rectas.filter((r) => r.clase === "tangente")[0].circulo!.radio.n, 4);
  });
  test("la corona ordena sus radios y no cuenta como circunferencia", () => {
    const f = figura("annulus O: 4, 2\ncircle Q: r = 1\npoint A: 0°");
    igual([f.circulos[0].radio.n, f.circulos[0].interior!.n].join(), "4,2");
    igual(en(f, "A"), "1|0");
    igual(errorDe("annulus O: 2, 2"), "radio");
  });
});

describe("_geo · cuerdas, tangentes y ángulos", () => {
  test("el diámetro completa el punto opuesto", () => {
    igual(en(figura(`${C3}\npoint A: 30°\ndiameter AB`), "B"), "-\\frac{3\\sqrt{3}}{2}|-1.5");
    const f = figura(`${C3}\ndiameter AB`);
    igual(`${en(f, "A")} ${en(f, "B")}`, "-3|0 3|0");
    igual(figura(`${C3}\npoint A: 0°\npoint B: 90°\ndiameter AB`).rectas[0].clase, "cuerda");
    igual(figura(`${C3}\npoint A: 0°\npoint B: 180°\nchord AB`).rectas[0].clase, "diametro");
  });
  test("dos tangentes iguales desde fuera, perpendiculares al radio", () => {
    const f = figura(`${C3}\nP = (5, 0)\ntangents PST`), m = marcasDe(f), [s] = tangenciasDe(f);
    igual(`${en(f, "S")} ${en(f, "T")}`, "1.8|2.4 1.8|-2.4");
    igual(m.rectos.length, 2);
    igual(m.iguales.length, 2);
    igual(medidaLatex(s.longitud), "4");
    igual(medidaLatex(s.cuadrado), "16");
    aprox(distancia(f.puntos.get("P")!.en, f.puntos.get("S")!.en).n, 4, 1e-12);
  });
  test("una sola tangente en un punto de la circunferencia, y ninguna desde dentro", () => {
    const f = figura(`${C3}\npoint T: 45°\ntangent t: T`), t = f.rectas.find((r) => r.clase === "tangente")!;
    igual(`${t.tipo} ${t.nombre}`, "recta t");
    igual(marcasDe(f).rectos.length, 1);
    const g = figura(`${C3}\nP = (1, 0)\ntangents PST\nsegment OS`);
    igual(g.error, null);
    assert(g.avisos.has("sinTangente"), "avisa");
    igual(g.rectas.length, 0);
  });
  test("cortes de una circunferencia con una recta y con otra", () => {
    const f = figura("circle O: r = 5\nP = (-6, 3)\nQ = (6, 3)\nline r: PQ\nintersection MN: r, O");
    igual(`${en(f, "M")} ${en(f, "N")}`, "-4|3 4|3");
    const g = figura(`${C3}\nQ = (4, 0)\ncircle Q: r = 3\nintersection MN: O, Q`);
    igual(`${en(g, "M")} ${en(g, "N")}`, "2|\\sqrt{5} 2|-\\sqrt{5}");
    igual(en(figura(`${C3}\npoint A: 0°\nP = (0, 3)\nintersection B: O, AP\nline AP`), "B") !== "", true);
    igual(figura("circle O: r = 2\nA = (5, 0)\nB = (5, 1)\nintersection P: O, AB").sinToque.join(), "P");
  });
  test("con un solo nombre, el corte es el que aún no tiene letra", () => {
    igual(en(figura(`${C3}\npoint A: 180°\nP = (0, 0)\nintersection B: O, AP`), "B"), "3|0");
  });
  test("el ángulo inscrito es la mitad del arco, y en un diámetro es recto", () => {
    const f = figura(`${C3}\npoint A: 210°\npoint B: 330°\npoint C: 80°\ninscribed angle ACB\nangle AOB`), [c, o] = f.angulos;
    igual(`${c.abarca!.clase} ${c.grados!.n} ${c.abarca!.arco.n}`, "inscrito 60 120");
    igual(`${o.abarca!.clase} ${o.grados!.n}`, "central 120");
    igual(marcasDe(figura(`${C3}\npoint A: 40°\ndiameter AB\npoint C: 110°\nangle ACB`)).rectos.length, 1);
    igual(figura(`${C3}\nA = (1, 0)\nB = (0, 1)\nangle AOB`).angulos[0].abarca, undefined);
  });
  test("el paso a paso termina en el resultado", () => {
    const f = figura(`${C3}\nP = (5, 0)\ntangents PST\npoint A: 210°\npoint B: 330°\npoint C: 80°\nangle ACB\ncircular segment AB`);
    igual(desarrolloArco(f.arcos[0]).map((d) => d.regla).join(), "longitud,area");
    assert(desarrolloArco(f.arcos[0])[1].tex.includes("3\\pi-\\frac{9\\sqrt{3}}{4}"), "segmento");
    assert(desarrolloInscrito(f.angulos[0])[0].tex.includes("\\frac{120^\\circ}{2}=60^\\circ"), "inscrito");
    assert(desarrolloTangencia(tangenciasDe(f)[0], f)[0].tex.includes("5^2-3^2=16"), "tangente");
  });
  test("«radius» dibuja el del círculo cuando el polígono no es regular", () => {
    const f = figura("A = (0, 0)\nB = (4, 0)\nC = (0, 3)\ntriangle ABC\ncircumcircle\nradius");
    igual(f.avisos.size, 0);
    igual(f.rectas.filter((r) => r.clase === "radio").length, 1);
    assert(figura("polygon 6: side = 4\ncircumcircle\nradius").rectas.some((r) => r.clase === "radio" && r.rotulo === "R"), "regular");
  });
});

describe("_geo · mover y editar el círculo", () => {
  test("un punto de la circunferencia se mueve por ella y se guarda en grados", () => {
    const s = `${C3}\npoint A: O, 30° [red]\npoint B: 60`, movidos = new Map([["A", ["90"]], ["B", ["7"]]]);
    igual(en(figura(s, movidos), "A"), "0|3");
    igual(escribirPuntos(s, movidos), `${C3}\npoint A: O, 90° [red]\npoint B: 7°`);
    const c = { en: { x: entero(0), y: entero(0) }, radio: entero(3) };
    igual(gradosHacia([0, 5], c, 0.02), "90");
    igual(gradosHacia([1, -0.0001], c, 0.02), "0");
    igual(gradosHacia([0, -2], c, 0.02), "270");
  });
  test("cada pieza del menú se pone y se quita sin dejar rastro", () => {
    for (const base of [C3, `${C3}\nQ = (6, 0)\ncircle Q: r = 1`, `${C3}\nsquare ABCD: side = 2`]) for (const p of DE_CIRCUNFERENCIA) {
      const paso = (s: string): string => { const f = figura(s); igual(f.error, null, s); return alternarPieza(s, p, leida(s).declaraciones, circulosEditables(f)[0], f); };
      const puesta = paso(base), f = figura(puesta);
      igual([...piezasPuestas(leida(puesta).declaraciones, circulosEditables(f)[0], f)].join(), p, puesta);
      igual(paso(puesta), base, p);
    }
  });
  test("quitar una pieza conserva los puntos que usa otra", () => {
    const s = `${C3}\npoint A: 210°\npoint B: 330°\nchord AB\narc AB`, f = figura(s);
    igual(alternarPieza(s, "cuerda", leida(s).declaraciones, circulosEditables(f)[0], f), `${C3}\npoint A: 210°\npoint B: 330°\narc AB`);
  });
  test("todo cabe en el encuadre y cada arco lleva su medida", () => {
    const f = figura("circle O: r = 3\nP = (9, 0)\ntangents PST\narc O: 90°, 150°"), e = encuadreDe(f, 400, 300, { derecho: 0, inferior: 0 })!, sx = e.semiY * 4 / 3;
    const vp = crearViewport([e.x - sx, e.x + sx], [e.y - e.semiY, e.y + e.semiY], 400, 300, 1);
    assert(etiquetasDe(f, vp, marcasDe(f)).etiquetas.some((x) => x.id.startsWith("o:") && x.tex === "60^\\circ"), "medida del arco");
  });
});
