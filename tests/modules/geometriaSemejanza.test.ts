import { aprox, assert, describe, igual, test } from "../runner";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import { construir } from "../../src/geometria/construccion";
import type { ComparacionFigura, Figura } from "../../src/geometria/contratos";
import { comparacionLatex, pruebaDe, pruebaTales } from "../../src/geometria/desarrolloComparacion";
import { alternarComparacion, alternarPareja, comparables, parejasPuestas } from "../../src/geometria/edicionRelacion";
import { crearLector } from "../../src/geometria/lector";
import { leerGeo } from "../../src/geometria/lectura";
import { marcasDe } from "../../src/geometria/marcas";
import { medidaLatex } from "../../src/geometria/medidaLatex";
import { distancia } from "../../src/geometria/medidas";
import { pasosDe } from "../../src/geometria/pasos";
import { coloresDe, etiquetasDe, letrasDeLados } from "../../src/geometria/renderGeo";
import { t } from "../../src/i18n";
import { notaComparacion } from "../../src/host/info/geoRelaciones";
import { seccionesGeo } from "../../src/host/info/geo";

const lector = () => crearLector((x) => x);
const figura = (s: string): Figura => {
  const { declaraciones, error } = leerGeo(s);
  igual(error, null, s);
  const f = construir(declaraciones, lector());
  igual(f.error, null, s);
  return f;
};
const errorDe = (s: string): string | undefined => { const l = leerGeo(s); return (l.error ?? construir(l.declaraciones, lector()).error)?.tipo; };
const comparacion = (s: string): ComparacionFigura => figura(s).comparaciones[0];
const pares = (c: ComparacionFigura): string => c.a.map((n, i) => n + c.b[i]).join(" ");
const datos = (a: string, b: string, orden = "congruent"): ComparacionFigura => comparacion(`triangle ABC: ${a}\ntriangle DEF: ${b}\n${orden} ABC, DEF`);
const TRES = "A = (0, 0)\nB = (4, 0)\nC = (0, 3)\ntriangle ABC\n";

describe("_geo · congruencia y semejanza", () => {
  test("da el criterio que basta con los datos escritos", () => {
    igual(datos("a = 5, b = 6, c = 7", "d = 5, e = 6, f = 7").criterio, "LLL");
    igual(datos("a = 5, b = 6, C = 60°", "d = 5, e = 6, F = 60°").criterio, "LAL");
    igual(datos("A = 40°, B = 60°, c = 7", "D = 40°, E = 60°, f = 7").criterio, "ALA");
    igual(datos("A = 40°, B = 60°, a = 7", "D = 40°, E = 60°, d = 7").criterio, "AAL");
    igual(datos("C = 90°, c = 5, a = 3", "F = 90°, f = 5, d = 3").criterio, "HC");
    igual(datos("A = 40°, B = 60°, c = 7", "D = 40°, E = 60°, f = 10", "similar").criterio, "AA");
    igual(datos("a = 5, b = 6, C = 60°", "d = 10, e = 12, F = 60°", "similar").criterio, "LAL");
    igual(datos("a = 3, b = 4, c = 5", "d = 6, e = 8, f = 10", "similar").criterio, "LLL");
  });
  test("busca la correspondencia aunque los vértices no estén en orden", () => {
    const c = comparacion(`${TRES}D = (10, 0)\nE = (10, 6)\nF = (18, 0)\ntriangle DEF\nsimilar ABC, DEF`);
    igual(pares(c), "AD BF CE"); igual(medidaLatex(c.razon!), "2");
    igual(comparacionLatex(c), "\\triangle ABC\\sim \\triangle DFE");
  });
  test("con datos distintos del mismo triángulo sigue reconociéndolo", () => {
    const c = datos("a = 3, b = 4, C = 90°", "d = 3, e = 4, f = 5");
    igual(c.relacion, "congruentes"); igual(c.criterio, "LLL"); igual(medidaLatex(c.ladosA[0]), "5");
  });
  test("lo que no se cumple se explica sin romper el bloque", () => {
    const no = datos("a = 5, b = 6, c = 7", "d = 5, e = 6, f = 8"), solo = datos("a = 3, b = 4, c = 5", "d = 6, e = 8, f = 10");
    igual(no.relacion, null); igual(notaComparacion(no), t().geo.sinRelacion.congruentes); assert(comparacionLatex(no).includes("\\ncong"), comparacionLatex(no));
    assert(pruebaDe(no)!.includes("\\neq"), "razones distintas");
    igual(solo.relacion, "semejantes"); igual(notaComparacion(solo), t().geo.sinRelacion.soloSemejantes);
    igual(notaComparacion(datos("a = 5, b = 6, c = 7", "d = 5, e = 6, f = 7")), null);
  });
  test("un triángulo plano no es semejante a nada", () => {
    igual(comparacion("A = (0, 0)\nB = (1, 0)\nC = (2, 0)\ntriangle ABC\nD = (0, 1)\nE = (1, 1)\nF = (2, 1)\ntriangle DEF\nsimilar ABC, DEF").relacion, null);
  });
  test("crea la figura congruente o semejante al lado, con sus medidas exactas", () => {
    const f = figura("triangle ABC: a = 5, b = 6, C = 60°\nsimilar ABC to DEF: k = 3/2"), c = f.comparaciones[0];
    igual(medidaLatex(c.razon!), "\\frac{3}{2} = 1.5"); igual(medidaLatex(c.ladosB[0]), "\\frac{3 \\sqrt{31}}{2} \\approx 8.35165".replace("3 \\sqrt", "3\\sqrt"));
    const derecha = Math.max(...f.poligonos[0].vertices.map((v) => v.x.n)), izquierda = Math.min(...f.poligonos[1].vertices.map((v) => v.x.n));
    assert(izquierda > derecha, `${izquierda} > ${derecha}`);
    igual(figura(`${TRES}congruent ABC to DEF`).comparaciones[0].relacion, "congruentes");
    aprox(distancia(figura(`${TRES}similar ABC to DEF: DE = 6`).puntos.get("D")!.en, figura(`${TRES}similar ABC to DEF: DE = 6`).puntos.get("E")!.en).n, 6, 1e-9);
  });
  test("dos triángulos dados por sus medidas no se pisan, tampoco paso a paso", () => {
    const s = "triangle ABC: a = 5, b = 6, C = 60°\ntriangle DEF: d = 5, e = 6, F = 60°\ncongruent ABC, DEF", f = figura(s);
    const antes = pasosDe(leerGeo(s).declaraciones, f, lector());
    igual(antes.length, 3);
    aprox(antes[1].figura.puntos.get("D")!.en.x.n, f.puntos.get("D")!.en.x.n, 1e-12);
    assert(f.puntos.get("E")!.en.x.n > f.puntos.get("C")!.en.x.n, "a la derecha");
  });
  test("vale para la imagen de una transformación y para cuadriláteros", () => {
    igual(comparacion(`${TRES}rotate ABC to DEF: O, 90°\ncongruent ABC, DEF`).relacion, "congruentes");
    const c = comparacion("rectangle ABCD: AB = 4, BC = 2\nrectangle EFGH: EF = 3, FG = 6\nsimilar ABCD, EFGH");
    igual(c.relacion, "semejantes"); igual(medidaLatex(c.razon!), "\\frac{3}{2} = 1.5"); igual(c.criterio, null);
    igual(comparacion("rectangle ABCD: AB = 4, BC = 2\nrhombus EFGH: EF = 4, E = 60°\nsimilar ABCD, EFGH").relacion, null);
    igual(comparacion("square ABCD: side = 2\nrhombus EFGH: EF = 4, E = 60°\nsimilar ABCD, EFGH").relacion, null, "lados proporcionales, ángulos no");
  });
  test("marca solo lo que usa el criterio", () => {
    const f = figura("triangle ABC: a = 5, b = 6, C = 60°\ntriangle DEF: d = 5, e = 6, F = 60°\ncongruent ABC, DEF"), m = marcasDe(f);
    igual(m.iguales.length, 4); igual(m.arcos.length, 2);
    const s = marcasDe(figura("triangle ABC: a = 5, b = 6, c = 7\nsimilar ABC to DEF: k = 2"));
    igual(s.iguales.length, 0); igual(s.arcos.map((a) => a.n).sort().join(""), "112233");
  });
  test("en semejanza los lados llevan su medida en vez de su letra", () => {
    const f = figura("triangle ABC: a = 5, b = 6, c = 7\nsimilar ABC to DEF: k = 2"), vp = crearViewport([-5, 30], [-5, 15], 700, 400, 1);
    igual(letrasDeLados(f), null);
    igual(etiquetasDe(f, vp, marcasDe(f)).etiquetas.filter((e) => e.id.startsWith("s:")).map((e) => e.tex).join(" "), "7 5 6 14 10 12");
  });
  test("las líneas que no se entienden se avisan", () => {
    for (const s of ["similar ABC", "similar ABC, DE", "similar ABC to DEF", "congruent ABC to DEF: k = 2", "similar ABC to DEF: XY = 3", "similar ABC to ABD: k = 2"]) igual(errorDe(TRES + s), "ilegible", s);
    igual(errorDe(`${TRES}similar ABC to DEF: k = 0`), "ilegible"); igual(errorDe(`${TRES}congruent ABC, DEF`), "desconocido");
    igual(errorDe(`${TRES}D = (9, 9)\ncongruent ABC to DEF`), "repetido");
  });
});

describe("_geo · Tales y división de un segmento", () => {
  test("la paralela corta los dos lados en la misma razón", () => {
    const f = figura("triangle ABC: a = 6, b = 5, c = 4\nthales DE: 2/3"), s = f.tales[0];
    igual(s.figura.join(""), "ABC"); igual(s.lados.map((l) => l.n).join(), "4,5,6");
    aprox(distancia(f.puntos.get("D")!.en, f.puntos.get("E")!.en).n, 4, 1e-9);
    igual(marcasDe(f).paralelos.length, 2);
    assert(pruebaTales(s)[0].includes("\\frac{AD}{DB}&=\\frac{AE}{EC}"), pruebaTales(s)[0]); assert(pruebaTales(s)[0].endsWith("&=2\\end{aligned}"), pruebaTales(s)[0]);
  });
  test("el primer vértice manda y la paralela puede quedar fuera", () => {
    const f = figura(`${TRES}thales DE: BCA, 2`);
    igual(f.tales[0].figura.join(""), "BCA");
    igual(f.rectas.filter((r) => r.clase === "prolongacion").length, 2);
    assert(!pruebaTales(f.tales[0]).join().includes("-"), "medidas positivas");
  });
  test("divide un segmento en la razón pedida", () => {
    const f = figura("A = (0, 0)\nB = (10, 5)\nsegment AB\ndivide P: AB, 2:3");
    igual(medidaLatex(f.puntos.get("P")!.en.x), "4"); igual(medidaLatex(f.puntos.get("P")!.en.y), "2");
  });
  test("pide un triángulo y una razón que se pueda usar", () => {
    igual(errorDe("A = (0, 0)\nthales DE: 1/2"), "sinTriangulo"); igual(errorDe(`${TRES}thales DE: 1`), "ilegible"); igual(errorDe(`${TRES}divide P: AB, 2:-2`), "ilegible");
  });
  test("la altura sobre la hipotenusa trae las relaciones métricas", () => {
    const con = (s: string) => { const f = figura(s); return JSON.stringify(seccionesGeo(f, coloresDe(f), String)); };
    assert(con(`${TRES}altitude AD`).includes("h^2&=m"), "con altura"); assert(!con(TRES).includes("h^2&=m"), "sin altura");
  });
});

describe("_geo · menú de relaciones", () => {
  const probar = (s: string, cual: "congruentes" | "semejantes" | "tales"): string => {
    const ds = leerGeo(s).declaraciones, f = figura(s);
    return alternarPareja(s, cual, ds, f.poligonos[0], f);
  };
  test("añade y quita sin dejar restos", () => {
    const s = TRES.trimEnd();
    for (const c of ["congruentes", "semejantes", "tales"] as const) {
      const con = probar(s, c), f = figura(con);
      igual([...parejasPuestas(leerGeo(con).declaraciones, f.poligonos[0], f)].join(), c, con);
      igual(probar(con, c), s, c);
    }
    assert(!probar(`${s}\nE = (9, 9)`, "congruentes").includes("to DEF"), "letras libres");
  });
  test("comparar escribe la relación verdadera", () => {
    const s = "triangle ABC: a = 3, b = 4, c = 5\ntriangle DEF: d = 8, e = 6, f = 10", ds = leerGeo(s).declaraciones, f = figura(s), [p, q] = f.poligonos;
    igual(comparables(p, f).length, 1);
    const con = alternarComparacion(s, ds, p, q);
    assert(con.endsWith("\nsimilar ABC, EDF"), con);
    igual(alternarComparacion(con, leerGeo(con).declaraciones, p, q), s);
  });
  test("el panel cuenta el criterio y la prueba", () => {
    const f = figura("triangle ABC: a = 5, b = 6, C = 60°\ntriangle DEF: d = 5, e = 6, F = 60°\ncongruent ABC, DEF"), [s, homologos, prueba] = seccionesGeo(f, coloresDe(f), String);
    igual(s.titulo, "\\triangle ABC\\cong \\triangle DEF"); assert(s.filas.some((x) => x.prosa === t().geo.criterios.LAL), "LAL");
    assert(homologos.plegable === true && homologos.filas.length === 6, "tres ángulos y tres lados");
    assert(prueba.plegable === true && prueba.filas[0].valor!.includes("\\angle C&=\\angle F=60^\\circ"), prueba.filas[0].valor!);
  });
  test("con tres triángulos dice cuáles son congruentes y por qué queda fuera el otro", () => {
    const f = figura("triangle ABC: a = 4, b = 3, C = 90°\ntriangle DEF: d = 4, e = 3, F = 90°\ntriangle GHI: h = 4, i = 3, H = 90°\ncongruent ABC, DEF, GHI");
    igual(f.comparaciones.map((c) => c.relacion === "congruentes").join(), "true,false");
    const fuera = f.comparaciones[1];
    igual(fuera.motivo?.clase, "angulo"); igual(fuera.motivo?.dato, "90°");
    const s = seccionesGeo(f, coloresDe(f), String), frase = t().geo.motivo.angulo("GHI", "90°", ...fuera.motivo!.otros);
    assert(s.some((x) => x.filas.some((r) => r.rotulo === frase)), frase);
  });
  test("el criterio pedido manda si los datos lo permiten", () => {
    const f = figura("triangle ABC: a = 5, b = 6, C = 60°\ntriangle DEF: d = 5, e = 6, F = 60°\ncongruent ABC, DEF: SSS");
    igual(f.comparaciones[0].criterio, "LLL");
  });
  test("un lado común y los ángulos opuestos por el vértice cuentan como datos iguales", () => {
    const f = figura("A = (0, 0)\nB = (3, 2)\nC = (6, 0)\nD = (3, -2)\ntriangle ABC\ntriangle ADC\ncongruent ABC, ADC"), c = f.comparaciones[0];
    assert(c.comun !== null, "lado común");
    assert(seccionesGeo(f, coloresDe(f), String)[0].filas.some((r) => r.rotulo === t().geo.ladoComun), "se dice en el panel");
    const g = figura("O = (0, 0)\nA = (3, 1)\nB = (1, 3)\nC = (-3, -1)\nD = (-1, -3)\ntriangle AOB\ntriangle COD\ncongruent AOB, COD").comparaciones[0];
    assert(g.opuestos !== null, "opuestos por el vértice");
  });
  test("las letras salen de los elementos homólogos", () => {
    const f = figura("triangle ABC: a = 2x, b = 20, C = 50°\ntriangle DEF: d = 24, e = 20, F = 50°\ncongruent ABC, DEF");
    igual(f.ecuaciones[0].soluciones.map((s) => s.tex).join(), "x=12"); aprox(distancia(f.puntos.get("B")!.en, f.puntos.get("C")!.en).n, 24, 1e-9);
    igual(errorDe("triangle ABC: a = x, b = 6, C = 60°\ntriangle DEF: d = x + 1, e = 6, F = 60°\ncongruent ABC, DEF"), "sinSolucion");
  });
});
