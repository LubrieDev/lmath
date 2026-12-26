import { aprox, assert, describe, igual, test } from "../runner";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import { construir } from "../../src/geometria/construccion";
import type { Figura } from "../../src/geometria/contratos";
import { colocarEtiquetas } from "../../src/geometria/etiquetas";
import { crearLector, leerValor, redondearCoordenada } from "../../src/geometria/lector";
import { conMovidos, escribirPuntos, leerGeo, leerOpcionesGeo } from "../../src/geometria/lectura";
import { marcasDe } from "../../src/geometria/marcas";
import { anguloEn, area, clasificarPoligono, clasificarTriangulo, distancia, ladosDe, suma } from "../../src/geometria/medidas";
import { encuadreDe, etiquetasDe, letrasDeLados } from "../../src/geometria/renderGeo";
import { alternarNotable, alternarSegunda, notablesDe, notablesPara, type Notable } from "../../src/geometria/edicion";
import { desarrolloPoligono } from "../../src/geometria/desarrolloPoligono";
import { areaPoligono, clasificarCuadrilatero, ladosPoligono, regularDe } from "../../src/geometria/poligonos";
import { ESCRITURA } from "../../src/geometria/resolverPoligono";
import { desarrolloDe } from "../../src/geometria/desarrollo";
import { surdoLatex } from "../../src/geometria/surdo";
import { coordenadaLatex, medidaLatex } from "../../src/geometria/medidaLatex";
import { declaracionALatex } from "../../src/host/analysis/latexGeo";

const figura = (s: string, movidos?: Map<string, readonly [string, string]>): Figura =>
  construir(leerGeo(s).declaraciones, crearLector((x) => x, movidos));
const pts = (f: Figura, nombres: string) => [...nombres].map((n) => f.puntos.get(n)!.en);
const en = (f: Figura, n: string): string => { const p = f.puntos.get(n)!.en; return `${coordenadaLatex(p.x)}|${coordenadaLatex(p.y)}`; };
const marcas = (s: string) => marcasDe(figura(s));
const RECTANGULO = "A = (0, 0)\nB = (4, 0)\nC = (0, 3)\ntriangle ABC";

describe("_geo · números exactos", () => {
  test("lee raíces, fracciones y decimales", () => {
    for (const [s, tex] of [["\\sqrt{12}", "2\\sqrt{3}"], ["\\frac{1}{2}", "\\frac{1}{2}"], ["0.25", "\\frac{1}{4}"], ["1/\\sqrt{2}", "\\frac{\\sqrt{2}}{2}"]] as const)
      igual(surdoLatex(leerValor(s)!), tex, s);
  });
  test("lo que no es suma de raíces queda en decimal", () => {
    const v = leerValor("\\pi")!;
    igual(v.x, null);
    aprox(v.n, Math.PI, 1e-12);
    igual(leerValor("q + 1"), null);
  });
  test("la medida lleva su forma exacta y el decimal", () => {
    igual(medidaLatex(leerValor("6")!), "6");
    igual(medidaLatex(leerValor("6.5")!), "\\frac{13}{2} = 6.5");
    igual(medidaLatex(leerValor("9")!, true), "9\\pi \\approx 28.2743");
    assert(medidaLatex(leerValor("\\pi")!).startsWith("\\approx"), "sin forma exacta");
  });
});

describe("_geo · lectura", () => {
  test("opciones de la cabecera", () => {
    igual(JSON.stringify(leerOpcionesGeo("_geo")), '{"ejes":false,"rejilla":false}');
    igual(JSON.stringify(leerOpcionesGeo("_geo(axes; grid)")), '{"ejes":true,"rejilla":true}');
    igual(leerOpcionesGeo("_geo(foo)"), null);
  });
  test("cada orden y su LaTeX", () => {
    for (const [s, tex] of [
      ["A = (1, \\frac{1}{2})", "A=\\left(1,\\ \\frac{1}{2}\\right)"], ["triangle ABC", "\\triangle ABC"], ["polygon ABCD", "ABCD"],
      ["segment AB", "\\overline{AB}"], ["line r: AB", "r:\\ \\overleftrightarrow{AB}"], ["midpoint M: AB", "\\overline{AM}\\cong \\overline{MB}"],
      ["perpendicular t: P, AB", "P\\in t,\\ t\\perp \\overleftrightarrow{AB}"], ["circle O: r = 3", "\\odot O,\\ r=3"], ["circle O: A", "\\odot O,\\ r=\\overline{OA}"],
      ["angle ABC", "\\angle ABC"], ["intersection P: AB, r", "P=\\overleftrightarrow{AB}\\cap r"],
    ] as const) {
      const { declaraciones, error } = leerGeo(s);
      igual(error, null, s);
      igual(declaracionALatex(declaraciones[0]), tex, s);
    }
  });
  test("señala la línea que no se entiende y el nombre repetido", () => {
    igual(JSON.stringify(leerGeo("A = (0, 0)\ntriangel ABC").error), '{"tipo":"ilegible","linea":"triangel ABC"}');
    igual(leerGeo("triangle ABA").error?.tipo, "ilegible");
    igual(leerGeo("A = (0, 0)\nA = (1, 1)").error?.tipo, "repetido");
  });
  test("guardar cambia solo las coordenadas del punto movido", () => {
    igual(escribirPuntos("A = (0, 0)\n  B = (4,0)  [red]\ntriangle ABC", new Map([["B", ["3.5", "-1"]]])),
      "A = (0, 0)\n  B = (3.5, -1)  [red]\ntriangle ABC");
  });
  test("arrastrar prefiere números redondos", () => {
    igual(redondearCoordenada(2.03, 0.01), "2");
    igual(redondearCoordenada(-0.004, 0.01), "0");
    igual(redondearCoordenada(20.3, 1), "20");
  });
});

describe("_geo · puntos arrastrados", () => {
  test("el resumen enseña cada punto donde está, y los demás como se escribieron", () => {
    const ds = leerGeo("A = (0, 0)\nB = (4, 0)\nsegment AB").declaraciones, ahora = conMovidos(ds, new Map([["B", ["3.5", "-1"]]]));
    igual(JSON.stringify(ahora.map((d) => d.tipo === "punto" ? d.coordenadas : null)), '[["0","0"],["3.5","-1"],null]', "coordenadas");
    assert(ahora[0] === ds[0] && ahora[2] === ds[2], "lo que no se mueve no cambia");
  });
});

describe("_geo · construcción", () => {
  test("el orden de las líneas no importa", () => {
    const f = figura("midpoint M: AB\nA = (0, 0)\nB = (1, 3)");
    igual(f.error, null);
    igual(en(f, "M"), "0.5|1.5");
  });
  test("corte de rectas, y paralelas sin corte", () => {
    const base = "A = (0, 0)\nB = (5, 0)\nC = (7, 3)\nD = (2, 3)\n";
    igual(en(figura(`${base}intersection P: AC, BD`), "P"), "3.5|1.5");
    const f = figura(`${base}intersection P: AB, CD`);
    igual(f.sinCorte.join(), "P");
    igual(f.error, null);
  });
  test("perpendicular y paralela por un punto", () => {
    const f = figura("A = (0, 0)\nB = (4, 2)\nP = (1, 3)\nperpendicular P: AB\nparallel P: AB");
    const [n, p] = f.rectas, d = { x: 4, y: 2 };
    aprox((n.b.x.n - n.a.x.n) * d.x + (n.b.y.n - n.a.y.n) * d.y, 0, 1e-9);
    aprox((p.b.x.n - p.a.x.n) * d.y - (p.b.y.n - p.a.y.n) * d.x, 0, 1e-9);
  });
  test("lo que falta y un radio imposible se nombran", () => {
    const falta = figura("A = (0, 0)\nsegment AB").error;
    assert(falta?.tipo === "desconocido" && falta.nombre === "B", "falta B");
    igual(figura("circle O: r = -1").error?.tipo, "radio");
  });
  test("solo se arrastra lo escrito con números, y mover recalcula", () => {
    const f = figura("A = (0, 0)\nB = (4, 0)\nmidpoint M: AB", new Map([["B", ["6", "2"]]]));
    igual(en(f, "M"), "3|1");
    igual([...f.puntos.values()].filter((p) => p.movible).map((p) => p.nombre).join(""), "AB");
  });
});

describe("_geo · medidas", () => {
  test("triángulo 3-4-5", () => {
    const v = pts(figura(RECTANGULO), "ABC");
    igual(JSON.stringify(clasificarTriangulo(v)), '{"lados":"escaleno","angulos":"rectangulo"}');
    igual(surdoLatex(suma(ladosDe(v))), "12");
    igual(surdoLatex(area(v)), "6");
    aprox(anguloEn(v[0], v[1], v[2]), Math.PI / 2, 1e-12);
  });
  test("equilátero con vértice irracional", () => {
    const v = pts(figura("A = (0, 0)\nB = (2, 0)\nC = (1, \\sqrt{3})"), "ABC");
    igual(clasificarTriangulo(v)?.lados, "equilatero");
    igual(surdoLatex(area(v)), "\\sqrt{3}");
    igual(surdoLatex(distancia(v[0], v[2])), "2");
  });
  test("tres puntos alineados no son un triángulo", () => {
    igual(clasificarTriangulo(pts(figura("A = (0, 0)\nB = (1, 1)\nC = (2, 2)"), "ABC")), null);
  });
  test("convexo, cóncavo y cruzado", () => {
    const f = figura("A = (0, 0)\nB = (4, 0)\nC = (4, 4)\nD = (0, 4)\nE = (3, 3)");
    igual(clasificarPoligono(pts(f, "ABCD")), "convexo");
    igual(clasificarPoligono(pts(f, "BCDE")), "concavo");
    igual(clasificarPoligono(pts(f, "ACBD")), "cruzado");
  });
});

describe("_geo · marcas y etiquetas", () => {
  test("ángulo recto y mitades iguales", () => {
    const m = marcas(`${RECTANGULO}\nmidpoint M: BC`);
    igual(m.rectos.length, 1);
    igual(m.iguales.length, 2);
  });
  test("un casi recto no lleva marca", () => igual(marcas("A = (0, 0)\nB = (4, 0)\nC = (0.001, 3)\ntriangle ABC").rectos.length, 0));
  test("un paralelogramo lleva dos pares de flechas", () => {
    const m = marcas("A = (0, 0)\nB = (5, 0)\nC = (7, 3)\nD = (2, 3)\npolygon ABCD");
    igual(m.paralelos.length, 4);
    igual(new Set(m.paralelos.map((p) => p.n)).size, 2);
  });
  test("las letras de los lados no compiten con una recta del mismo nombre", () => {
    igual(letrasDeLados(figura(RECTANGULO))?.join(""), "abc");
    igual(letrasDeLados(figura(`${RECTANGULO}\nline a: AB`)), null);
  });
  test("etiquetas dentro del lienzo y sin pisarse", () => {
    for (const [ancho, alto] of [[580, 360], [360, 300]]) {
      const s = `${RECTANGULO}\nmidpoint M: BC\nsegment AM\nangle ABC`, f = figura(s);
      const e = encuadreDe(f, ancho, alto, { derecho: 66, inferior: 34 })!, sx = e.semiY * ancho / alto;
      const vp = crearViewport([e.x - sx, e.x + sx], [e.y - e.semiY, e.y + e.semiY], ancho, alto, 1);
      const { etiquetas, obstaculos } = etiquetasDe(f, vp, marcas(s)), sitios = colocarEtiquetas(etiquetas, obstaculos, { ancho, alto });
      const cajas = etiquetas.map((x) => ({ ...x, ...sitios.get(x.id)! }));
      for (const c of cajas) {
        assert(c.x - c.ancho / 2 >= 0 && c.x + c.ancho / 2 <= ancho && c.y - c.alto / 2 >= 0 && c.y + c.alto / 2 <= alto, `fuera: ${c.id}`);
        for (const d of cajas) if (d !== c)
          assert(Math.abs(c.x - d.x) >= (c.ancho + d.ancho) / 2 || Math.abs(c.y - d.y) >= (c.alto + d.alto) / 2, `${c.id} pisa ${d.id}`);
      }
    }
  });
});

const TRIANGULO = "A = (0, 0)\nB = (6, 0)\nC = (2, 4)\ntriangle ABC";
const CONCAVO = "A = (0, 0)\nB = (4, 0)\nC = (4, 3)\nD = (2, 1)\nE = (0, 3)\npolygon ABCDE";
const errorDe = (s: string): string => { const f = figura(s), e = leerGeo(s).error ?? f.error; return e ? `${e.tipo}${"motivo" in e ? `/${e.motivo}: ${e.detalle}` : ""}` : "ninguno"; };
const ladosDatos = (s: string): string => figura(s).poligonos[0].resuelto!.lados.map((v) => surdoLatex(v) ?? v.n.toFixed(4)).join(" ");
const angulosDatos = (s: string): string => figura(s).poligonos[0].resuelto!.angulos.map((v) => v.n.toFixed(2)).join(" ");

describe("_geo · puntos y círculos notables", () => {
  test("centros exactos", () => {
    const f = figura(`${TRIANGULO}\ncircumcenter O\ncentroid G\northocenter H`);
    igual(f.error, null);
    igual(en(f, "O"), "3|1");
    igual(en(f, "G"), "\\frac{8}{3}|\\frac{4}{3}");
    igual(en(f, "H"), "2|2");
  });
  test("3-4-5: radios 5/2 y 1, y exincentros", () => {
    const f = figura(`${RECTANGULO}\nincenter I\nincircle\ncircumcircle\nexcenter E: A\nexcircle A\nnine-point circle`);
    igual(f.error, null);
    igual(en(f, "I"), "1|1");
    igual(f.circulos.map((c) => surdoLatex(c.radio)).join(" "), "1 \\frac{5}{2} 6 \\frac{5}{4}");
    igual(f.circulos[0].centro, "I");
    igual(en(f, "E"), "6|6");
  });
  test("el incentro equidista de los lados y cada exincentro también", () => {
    const f = figura("A = (0, 0)\nB = (7, 1)\nC = (2, 5)\ntriangle ABC\nincenter I\nexcenter E: B");
    const [a, b, c, i, e] = pts(f, "ABCIE"), d = (p: typeof a, q: typeof a, r: typeof a) => 2 * area([p, q, r]).n / distancia(q, r).n;
    for (const p of [i, e]) { aprox(d(p, a, b), d(p, b, c), 1e-9); aprox(d(p, b, c), d(p, c, a), 1e-9); }
  });
  test("racionaliza divisores de tres raíces", () => {
    const f = figura("A = (0, 0)\nB = (1, 1)\nC = (3, 0)\ntriangle ABC\nincenter I"), i = f.puntos.get("I")!.en;
    assert(i.x.x !== null, "la abscisa es exacta");
    const [a, b, c] = pts(f, "ABC"), [x, y, z] = [distancia(b, c).n, distancia(c, a).n, distancia(a, b).n];
    aprox(i.x.n, (y * b.x.n + z * c.x.n + x * a.x.n) / (x + y + z), 1e-9);
  });
  test("obtusángulo: el pie de la altura cae fuera y se prolongan el lado y la altura", () => {
    const f = figura("A = (0, 0)\nB = (4, 0)\nC = (6, 3)\ntriangle ABC\naltitudes\northocenter H");
    igual(f.rectas.filter((r) => r.clase === "altura").length, 3);
    igual(f.rectas.filter((r) => r.clase === "prolongacion").length, 5);
  });
  test("una sola línea puede nombrar su pie, aunque ya esté declarado", () => {
    igual(en(figura(`${TRIANGULO}\naltitude CD`), "D"), "2|0");
    const f = figura(`${TRIANGULO}\nmidpoint M: AB\nmedian CM`);
    igual(f.error, null);
    igual(f.mitades.length, 1);
    igual(errorDe(`${TRIANGULO}\nmidpoint M: AB\naltitude CM`), "repetido");
  });
  test("mediatriz de cualquier segmento y paralelas medias", () => {
    const f = figura("A = (0, 0)\nB = (4, 2)\nperpendicular bisector m: AB");
    igual(f.error, null);
    igual(f.rectas[0].nombre, "m");
    igual(figura(`${TRIANGULO}\nmidsegments`).rectas.length, 3);
    igual(figura(`${TRIANGULO}\nmidsegment A`).mitades.length, 2);
  });
  test("hay que decir de qué triángulo si hay varios, y que exista", () => {
    const dos = `${TRIANGULO}\nD = (9, 9)\ntriangle ABD`;
    igual(errorDe(`${dos}\ncircumcenter O`), "cualTriangulo");
    igual(errorDe(`${dos}\ncircumcenter O: BDA`), "ninguno");
    igual(errorDe("A = (0, 0)\ncircumcircle"), "sinPoligono");
    igual(errorDe("A = (0, 0)\nmedians"), "sinTriangulo");
    igual(errorDe(`${TRIANGULO}\naltitude P`), "desconocido");
  });
  test("triángulo plano: avisa y conserva el baricentro", () => {
    const f = figura("A = (0, 0)\nB = (1, 1)\nC = (2, 2)\ntriangle ABC\ncircumcenter O\ncentroid G\nsegment OA");
    igual(f.error, null);
    assert(f.avisos.has("alineados") && f.puntos.has("G") && !f.puntos.has("O"), "solo baricentro");
  });
  test("el equilátero no tiene recta de Euler", () => {
    assert(figura("triangle ABC: a = 2, b = 2, c = 2\neuler line").avisos.has("euler"), "avisa");
    igual(figura(`${TRIANGULO}\nEuler line`).rectas.length, 1);
  });
  test("las bisectrices marcan mitades iguales de cada ángulo", () => {
    const m = marcas(`${TRIANGULO}\nbisectors`);
    igual(m.arcos.filter((a) => a.raya).length, 6);
    igual(new Set(m.arcos.map((a) => a.n)).size, 3);
  });
});

describe("_geo · resolver triángulos", () => {
  test("LAL exacto", () => {
    igual(ladosDatos("triangle ABC: a = 5, b = 6, C = 60°"), "5 6 \\sqrt{31}");
    igual(en(figura("triangle ABC: a = 5, b = 6, C = 60^\\circ"), "A"), "2|3\\sqrt{3}");
  });
  test("LLL, ALA, LAA y ángulos en radianes", () => {
    igual(angulosDatos("triangle ABC: a = 3, b = 4, c = 5"), "36.87 53.13 90.00");
    igual(ladosDatos("triangle ABC: a = 2, B = 45, C = 90"), "2 2 2\\sqrt{2}");
    igual(ladosDatos("triangle ABC: a = 2, A = 30, B = 45"), "2 2\\sqrt{2} \\sqrt{2}+\\sqrt{6}");
    igual(angulosDatos("triangle ABC: AB = 2, AC = 2, A = \\frac{\\pi}{3}"), "60.00 60.00 60.00");
  });
  test("los lados medidos en la figura son los pedidos", () => {
    for (const s of ["a = 5, b = 6, C = 37°", "a = 7, b = 5, c = 4", "c = 3, A = 20°, B = 130°", "a = 6, b = 5, A = 100°", "a = 5, b = 7, A = 40°", "b = 5, c = 7, B = 40°, second", "a = 4, c = 9, B = 90°"]) {
      const f = figura(`triangle ABC: ${s}`), p = f.poligonos[0], v = p.vertices, r = p.resuelto!;
      igual(f.error, null, s);
      [0, 1, 2].forEach((k) => {
        aprox(distancia(v[(k + 1) % 3], v[(k + 2) % 3]).n, r.lados[k].n, 1e-9);
        aprox(anguloEn(v[k], v[(k + 1) % 3], v[(k + 2) % 3]) * 180 / Math.PI, r.angulos[k].n, 1e-7);
      });
    }
  });
  test("LLA con dos soluciones", () => {
    const s = "triangle ABC: a = 5, b = 7, A = 40°", f = figura(s), otro = construir(leerGeo(s).declaraciones, { ...crearLector((x) => x), otroTriangulo: true });
    assert(f.avisos.has("dos"), "avisa");
    igual(f.poligonos[0].resuelto!.angulos[1].n < 90, true);
    igual(otro.poligonos[0].resuelto!.angulos[1].n > 90, true);
    igual(alternarSegunda(s, ["A", "B", "C"]), `${s}, second`);
    igual(alternarSegunda(`${s}, second [dashed]`, ["A", "B", "C"]), `${s} [dashed]`);
    igual(figura(`${s}, second`).poligonos[0].resuelto!.angulos[1].n.toFixed(6), otro.poligonos[0].resuelto!.angulos[1].n.toFixed(6));
    assert(!figura("triangle ABC: a = 1, b = 2, A = 30°").avisos.has("dos"), "tangente: solo uno");
  });
  test("dice por qué no se puede", () => {
    igual(errorDe("triangle ABC: a = 5, b = 6, c = 12"), "triangulo/desigualdad: 5 + 6 < 12");
    igual(errorDe("triangle ABC: a = 5, b = 7, c = 12"), "triangulo/desigualdad: 5 + 7 = 12");
    igual(errorDe("triangle ABC: a = 5, A = 100, B = 90"), "triangulo/angulos: A + B = 190°");
    igual(errorDe("triangle ABC: a = 3, b = 6, A = 40"), "triangulo/corto: a = 3 < b · sin A = 3.8567");
    igual(errorDe("triangle ABC: a = 3, b = 6, A = 120"), "triangulo/corto: a = 3 ≤ b = 6");
    igual(errorDe("triangle ABC: A = 60, B = 60, C = 60"), "triangulo/datos: ");
    igual(errorDe("triangle ABC: a = 5, b = 6"), "triangulo/datos: ");
    igual(errorDe("triangle ABC: a = -5, b = 6, c = 7"), "triangulo/positivo: a = -5");
    igual(errorDe("triangle ABC: q = 5"), "ilegible");
    igual(errorDe("A = (0, 0)\ntriangle ABC: a = 3, b = 4, c = 5"), "repetido");
  });
  test("lo dado se marca aunque las coordenadas no sean exactas", () => {
    igual(marcas("triangle ABC: b = 5, c = 5, A = 37°").iguales.length, 2);
    igual(marcas("triangle ABC: b = 5, c = 3, A = 90").rectos.length, 1);
    igual(marcas("triangle ABC: a = 5, B = 37, A = 90").rectos.length, 1);
  });
  test("el desarrollo va de la fórmula al resultado", () => {
    const f = figura("triangle ABC: a = 5, b = 6, C = 60°\ncircumcircle"), d = desarrolloDe(f.poligonos[0], f);
    igual(d.map((x) => x.regla).join(), "cosenos,cosenos,suma,area,circunscrito");
    assert(d[0].tex.includes("c^2&=a^2+b^2-2ab\\cos C") && d[0].tex.includes("\\sqrt{31}"), d[0].tex);
    const g = figura(RECTANGULO);
    igual(desarrolloDe(g.poligonos[0], g).map((x) => x.regla).join(), "pitagoras,area");
  });
});

describe("_geo · añadir y quitar con un toque", () => {
  const toque = (s: string, n: Notable): string => { const { poligonos } = figura(s); return alternarNotable(s, n, poligonos[0], poligonos.map((p) => p.nombres)); };
  const puestos = (s: string) => { const { poligonos } = figura(s); return notablesDe(leerGeo(s).declaraciones, poligonos[0], poligonos.map((p) => p.nombres)); };
  test("ida y vuelta, en cada clase de figura", () => {
    for (const base of [TRIANGULO, "polygon 6: side = 4", "polygon 3: side = 2", "square ABCD: side = 4", "rhombus ABCD: AB = 4, A = 60°", "trapezoid ABCD: AB = 8, CD = 4, height = 3", "rectangle ABCD: AB = 6, BC = 4"]) {
      for (const n of notablesPara(figura(base).poligonos[0])) {
        const con = toque(base, n);
        igual(errorDe(con), "ninguno", con);
        igual(figura(con).avisos.size, 0, con);
        assert(puestos(con).has(n), `${base} · ${n}`);
        igual(toque(con, n), base, n);
      }
    }
  });
  test("elige una letra libre, completa lo que falta y no borra un centro en uso", () => {
    igual(toque(`O = (9, 9)\n${TRIANGULO}`, "circunscrito").split("\n").slice(-2).join("|"), "circumcenter O_1|circumcircle");
    igual(toque(`${TRIANGULO}\ncircumcenter P`, "circunscrito"), `${TRIANGULO}\ncircumcenter P\ncircumcircle`);
    igual(toque(`${TRIANGULO}\ncircumcenter P\ncircumcircle\nsegment PA`, "circunscrito"), `${TRIANGULO}\ncircumcenter P\nsegment PA`);
    igual(toque(`${TRIANGULO}\nD = (9, 9)\ntriangle ABD`, "altura").split("\n").pop(), "altitudes: ABC");
  });
  test("solo se ofrece lo que la figura tiene", () => {
    const de = (s: string): string => notablesPara(figura(s).poligonos[0]).join();
    igual(de("rectangle ABCD: AB = 6, BC = 4"), "diagonal,altura,circunscrito,interior,exterior");
    igual(de("rhombus ABCD: AB = 4, A = 60°"), "diagonal,altura,inscrito,interior,exterior");
    igual(de(CONCAVO), "diagonal,interior,exterior");
  });
});

describe("_geo · polígonos regulares", () => {
  const regular = (s: string) => { const r = regularDe(figura(s).poligonos[0]); assert(r !== null, s); return r!; };
  test("de un dato salen los otros dos, exactos cuando los hay", () => {
    const h = regular("polygon 6: side = 4");
    igual([h.lado, h.radio, h.apotema].map((v) => medidaLatex(v)).join("|"), "4|4|2\\sqrt{3} \\approx 3.4641");
    igual(medidaLatex(areaPoligono(figura("hexagon: side = 4").poligonos[0])), "24\\sqrt{3} \\approx 41.5692");
    for (let n = 3; n <= 24; n++) for (const clase of ["side", "radius", "apothem"]) {
      const r = regular(`polygon ${n}: ${clase} = 3`), g = Math.PI / n;
      aprox(r.lado.n, 2 * r.radio.n * Math.sin(g), 1e-12);
      aprox(r.apotema.n, r.radio.n * Math.cos(g), 1e-12);
      igual({ side: r.lado, radius: r.radio, apothem: r.apotema }[clase]!.n, 3);
    }
  });
  test("un cuadrado y un triángulo equilátero por coordenadas también lo son", () => {
    assert(regularDe(figura("A = (0, 0)\nB = (4, 1)\nsquare ABCD").poligonos[0]) !== null, "cuadrado");
    assert(regularDe(figura("rectangle ABCD: AB = 6, BC = 4").poligonos[0]) === null, "rectángulo");
  });
  test("apotema con su ángulo recto, radio, diagonales y ángulos", () => {
    igual(marcas("polygon 5: side = 2\napothem").rectos.length, 1);
    igual(figura("polygon 7: side = 2\ndiagonals").rectas.filter((r) => r.clase === "diagonal").length, 14);
    igual(figura("polygon 5: side = 2\ninterior angles").angulos.map((a) => a.letra).join(), Array(5).fill("108^\\circ").join());
    igual(figura("polygon 8: side = 2\ncentral angle").angulos.length, 1);
    igual(figura(`${CONCAVO}\ninterior angles`).angulos.filter((a) => a.mayor).length, 1);
  });
  test("el desarrollo parte del dato escrito", () => {
    const reglas = (s: string): string => { const f = figura(s); return desarrolloPoligono(f.poligonos[0], f).map((d) => d.regla).join(); };
    igual(reglas("polygon 5: side = 2"), "central,interior,apotema,radio,perimetro,area");
    igual(reglas("polygon 5: radius = 2"), "central,interior,lado,apotema,perimetro,area");
    igual(reglas("polygon 5: apothem = 2"), "central,interior,lado,radio,perimetro,area");
  });
  test("lo que no se puede formar se explica", () => {
    igual(errorDe("polygon 2: side = 1"), "poligono/lados: 2");
    igual(errorDe("polygon 25: side = 1"), "poligono/lados: 25");
    assert(errorDe("polygon 6: side = -1").startsWith("poligono/positivo"), "lado negativo");
    igual(errorDe("diagonals"), "sinPoligono");
    igual(errorDe("square ABCD: side = 2\npolygon 5: side = 2\ndiagonals"), "cualPoligono");
  });
});

describe("_geo · cuadriláteros", () => {
  const tipo = (s: string) => clasificarCuadrilatero(figura(s).poligonos[0]);
  const lados = (s: string): string => ladosPoligono(figura(s).poligonos[0]).map((v) => String(+v.n.toFixed(6))).join();
  test("se construyen por sus datos", () => {
    igual(lados("square ABCD: AC = 6").split(",")[0], "4.242641");
    igual(lados("rectangle ABCD: AB = 3, AC = 5"), "3,4,3,4");
    igual(lados("rhombus ABCD: AC = 8, BD = 6"), "5,5,5,5");
    igual(lados("trapezoid ABCD: AB = 9, CD = 4, BC = 4, DA = 3"), "9,4,4,3");
    igual(lados("kite ABCD: AB = 3, BC = 5, BD = 4"), "3,5,5,3");
    igual(medidaLatex(areaPoligono(figura("rhombus ABCD: AB = 5, height = 4").poligonos[0])), "20");
    igual(medidaLatex(areaPoligono(figura("parallelogram ABCD: AB = 6, BC = 4, A = 60°").poligonos[0])), "12\\sqrt{3} \\approx 20.7846");
  });
  test("los lados dados y los dibujados coinciden", () => {
    for (const { orden, datos } of Object.values(ESCRITURA)) {
      const p = figura(`${orden} ABCD: ${datos}`).poligonos[0];
      ladosPoligono(p).forEach((l, i) => aprox(l.n, distancia(p.vertices[i], p.vertices[(i + 1) % 4]).n, 1e-9));
    }
  });
  test("se clasifican también por coordenadas", () => {
    for (const [c, { orden, datos }] of Object.entries(ESCRITURA)) igual(tipo(`${orden} ABCD: ${datos}`), c === "trapecio" ? "isosceles" : c);
    igual(tipo("trapezoid ABCD: AB = 8, CD = 3, DA = 4, A = 90°"), "rectangular");
    igual(tipo("A = (0, 0)\nB = (4, 0)\nC = (5, 3)\nD = (1, 3)\npolygon ABCD"), "paralelogramo");
    igual(tipo("A = (0, 0)\nB = (5, 0)\nC = (6, 3)\nD = (1, 4)\nquadrilateral ABCD"), "cualquiera");
  });
  test("las diagonales de un rombo se cortan en ángulo recto y las de un rectángulo no", () => {
    igual(marcas("rhombus ABCD: AB = 4, A = 60°\ndiagonals").rectos.length, 1);
    igual(marcas("rectangle ABCD: AB = 6, BC = 4\ndiagonals").rectos.length, 4);
  });
  test("la altura cae fuera de la base corta con su prolongación", () => {
    igual(figura("trapezoid ABCD: AB = 4, CD = 8, height = 3\nheights").rectas.map((r) => r.clase).join(), "altura,prolongacion");
  });
  test("datos de menos, de más o contradictorios", () => {
    const motivo = (s: string) => { const e = construir(leerGeo(s).declaraciones, crearLector((x) => x)).error; return e?.tipo === "poligono" ? e.motivo : null; };
    igual(motivo("rhombus ABCD: AB = 3"), "datos");
    igual(motivo("square ABCD: AB = 3, BC = 4"), "datos");
    igual(motivo("rectangle ABCD: AB = 5, AC = 3"), "contradiccion");
    igual(motivo("rhombus ABCD: AB = 3, height = 4"), "contradiccion");
    igual(motivo("rhombus ABCD: AB = 3, A = 190"), "angulos");
  });
  test("lo que esa figura no tiene se avisa sin borrar el dibujo", () => {
    igual([...figura("A = (0, 0)\nB = (5, 0)\nC = (6, 3)\nD = (1, 4)\nquadrilateral ABCD\napothem\nheight\ncircumcircle\nincircle").avisos].sort().join(), "sinAltura,sinCircunscrito,sinInscrito,sinRegular");
  });
});
