import { aprox, assert, describe, igual, test } from "../runner";
import { calcularCaja, construirPiezas } from "../../src/espacio/composicion";
import type { Caja, Malla, Objeto3D } from "../../src/espacio/contratos";
import { examinar } from "../../src/espacio/examen/examinar";
import { aplicarParametros, leerEscena3D, separarParametros3D } from "../../src/espacio/lectura";
import { condicionesDe, cumple } from "../../src/espacio/recorte";
import { aristasDe, mallarCuerpo, poliedroDe } from "../../src/espacio/solidos";
import { lineaEspacioALatex } from "../../src/host/analysis/latexEspacio";
import { fijarIdioma, idiomaActivo } from "../../src/i18n";

const uno = (linea: string): Objeto3D => leerEscena3D(linea).objetos[0];
const PUNTOS = "O=(0,0,0)\nA=(1,0,0)\nB=(0,1,0)\nC=(0,0,1)\n";
const plano = (tex: string) => tex.replace(/\\left|\\right|\\;/g, "").replace(/ /g, "");
const CUBO: Caja = [[-5, 5], [-5, 5], [-5, 5]];
const dato = (bloque: string, rotulo: string) => examinar(`${JSON.stringify(CUBO)}\n${bloque}`).secciones
  .flatMap((s) => s.datos.filter((d) => d.rotulo === rotulo).map((d) => d.aviso ?? d.figura ?? plano(d.valor ?? ""))).join(" ; ");
const mallasDe = (bloque: string): { mallas: Malla[]; caja: Caja } => {
  const e = leerEscena3D(bloque), caja = calcularCaja(e, null);
  return { caja, mallas: construirPiezas(e, caja, true).flatMap((p) => p.clase === "superficie" ? [p.malla] : []) };
};
const cada = (m: Malla, f: (x: number, y: number, z: number) => void): void => {
  for (let i = 0; i < m.posiciones.length; i += 3) f(m.posiciones[i], m.posiciones[i + 1], m.posiciones[i + 2]);
};
/** Vale para un cuerpo convexo con el origen dentro o en el borde: cada tetraedro cuenta en positivo. */
const volumenDe = (m: Malla): number => {
  let v = 0;
  const p = (i: number) => [0, 1, 2].map((e) => m.posiciones[3 * m.indices[i] + e]);
  for (let i = 0; i < m.indices.length; i += 3) {
    const [a, b, c] = [p(i), p(i + 1), p(i + 2)];
    v += Math.abs(a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return v;
};

describe("3D · otras coordenadas", () => {
  test("cilíndricas y esféricas se reconocen también con letras griegas", () => {
    for (const [linea, sistema] of [["r = 2\\sin\\theta", "cilindricas"], ["r = 2", "cilindricas"], ["ρ = 2", "esfericas"], ["\\phi = \\frac{\\pi}{4}", "esfericas"], ["\\varphi = π/4", "esfericas"], ["θ = \\frac{\\pi}{3}", "cilindricas"]] as const)
      igual(uno(linea)?.coordenadas?.sistema, sistema, linea);
  });
  test("su ecuación en cartesianas", () => {
    igual(dato("r = 2\\sin\\theta", "cartesiana"), "x^{2}+y^{2}-2y=0");
    igual(dato("r = 2\\sin\\theta", "canonica"), "x^{2}+(y-1)^{2}=1");
    igual(dato("r = 2\\sin\\theta", "radio"), "1");
    igual(dato("r = 2\\sin\\theta", "eje"), "x=0,y=1,z=t");
    igual(dato("\\rho = 2\\cos\\phi", "canonica"), "x^{2}+y^{2}+(z-1)^{2}=1");
    igual(dato("\\phi = \\frac{\\pi}{4}", "cartesiana"), "x^{2}+y^{2}-z^{2}=0,\\quadz\\ge0", "solo la hoja de arriba");
    assert(!/previa|frac/.test(dato("r^2 = \\cos 2\\theta", "cartesiana")), "sin denominadores");
  });
  test("lo dibujado cumple la ecuación", () => {
    for (const m of mallasDe("r = 2\\sin\\theta").mallas) cada(m, (x, y) => aprox(x * x + (y - 1) ** 2, 1, 0.02));
    for (const m of mallasDe("\\phi = \\frac{\\pi}{4}").mallas) cada(m, (x, y, z) => aprox(Math.hypot(x, y), z, 0.02));
  });
  test("un punto en cilíndricas y esféricas", () => {
    igual(dato("A = (1, 1, \\sqrt{2})", "cilindricas"), "(\\sqrt{2},\\frac{\\pi}{4},\\sqrt{2})");
    igual(dato("A = (1, 1, \\sqrt{2})", "esfericas"), "(2,\\frac{\\pi}{4},\\frac{\\pi}{4})");
  });
  test("una letra declarada es un deslizador y no una coordenada", () => {
    const leido = (s: string) => { const e = separarParametros3D(s); return e.parametros.map((p) => p.nombre).join(); };
    igual(leido("r = 2\nx^2 + y^2 + z^2 = r^2"), "r");
    igual(leido("r = 2"), "");
    igual(leido("a = 2\nr = a"), "a");
    assert(aplicarParametros("sphere O: r = a", (s) => s.replace(/\ba\b/g, "3")).includes("3"), "llega a la orden");
  });
});

describe("3D · recortes y regiones", () => {
  test("cualquier condición corta la superficie", () => {
    const casos = ["z = x^2 + y^2 {x^2 + y^2 \\leq 4}", "x^2 + y^2 + z^2 = 9 {z \\geq x}", "x + y + z = 1 {x^2 + y^2 \\leq 1}"];
    for (const linea of casos) {
      const gs = condicionesDe(uno(linea)), { mallas } = mallasDe(linea);
      assert(gs.length > 0 && mallas.length > 0, linea);
      for (const m of mallas) cada(m, (...p) => assert(gs.every((g) => g(...p) >= -0.02), `${linea}: ${p}`));
    }
  });
  test("varias desigualdades encierran un solo cuerpo", () => {
    const bloque = "x^2 + y^2 \\leq 4\n0 \\leq z \\leq 3", e = leerEscena3D(bloque);
    igual(e.objetos.map((o) => o.tipo).join(), "region,region");
    aprox(mallasDe(bloque).mallas.reduce((s, m) => s + volumenDe(m), 0), 12 * Math.PI, 0.6);
    assert(cumple(e.objetos.flatMap(condicionesDe), [1, 1, 1]) && !cumple(e.objetos.flatMap(condicionesDe), [2, 1, 1]), "dentro y fuera");
  });
  test("si solo hay planos se mide el poliedro que cierran", () => {
    const cuna = "x + y + z \\leq 1\nx \\geq 0\ny \\geq 0\nz \\geq 0";
    igual(dato(cuna, "volumen"), "\\frac{1}{6}\\approx0.166667");
    igual(dato(cuna, "areaTotal"), "\\frac{3}{2}+\\frac{\\sqrt{3}}{2}\\approx2.36603");
    igual(dato("0 \\leq x \\leq 2\n0 \\leq y \\leq 3\n0 \\leq z \\leq 4", "volumen"), "24");
    igual(dato(`${cuna}\nx + y + z \\leq 5`, "caras"), "4", "una condición que sobra no añade caras");
    igual(dato("x + y \\leq 1\nx \\geq 0", "volumen"), "", "no se cierra");
    igual(dato("x \\geq 0\nx \\leq 1\ny \\geq 0\ny \\leq 1", "volumen"), "", "prisma infinito");
    igual(dato("x \\geq 1\nx \\leq 0\ny \\geq 0\nz \\geq 0\nx+y+z \\leq 9", "volumen"), "vacia", "condiciones que se contradicen");
  });
});

describe("3D · rectas y planos", () => {
  test("cada forma de escribir la misma recta", () => {
    for (const s of ["A=(1,2,3)\nB=(2,2,5)\nline r: AB", "(x,y,z) = (1,2,3) + t(1,0,2)", "A=(1,2,3)\nline r: A, (1,0,2)", "(1+t, 2, 3+2t)"]) {
      igual(leerEscena3D(s).ilegible, null, s);
      igual(dato(s, "vectorDirector"), "(1,0,2)", s);
      igual(dato(s, "simetrica"), "x-1=\\frac{z-3}{2},y=2", s);
    }
    igual(dato("\\frac{x-1}{2} = \\frac{y}{3} = z + 1", "vectorDirector"), "(2,3,1)");
    igual(uno("x = y = z")?.tipo, "recta");
  });
  test("cada forma de escribir el mismo plano", () => {
    const abc = "A=(1,0,0)\nB=(0,2,0)\nC=(0,0,3)\n";
    igual(dato(`${abc}plane ABC`, "ecuacion"), "6x+3y+2z=6");
    igual(dato(`${abc}plane p: A, (6,3,2)`, "ecuacion"), "6x+3y+2z=6");
    igual(dato("(x,y,z) = (1,0,0) + u(-1,2,0) + v(-1,0,3)", "ecuacion"), "6x+3y+2z=6");
  });
  test("una orden que no puede cumplirse dice por qué", () => {
    igual(leerEscena3D("A=(0,0,0)\nline r: AB").motivo, "punto");
    igual(leerEscena3D("A=(0,0,0)\nB=(1,1,1)\nC=(2,2,2)\nplane ABC").motivo, "plano");
    igual(leerEscena3D("O=(0,0,0)\nsphere O: r = -1").motivo, "medida");
  });
});

describe("3D · sólidos", () => {
  const medidas: [string, string, string, number][] = [
    ["sphere O: r = 3", "36\\pi", "36\\pi", 36 * Math.PI],
    ["cylinder O: r = 2, h = 3", "12\\pi", "20\\pi", 12 * Math.PI],
    ["cone O: r = 3, h = 4", "12\\pi", "24\\pi", 12 * Math.PI],
    ["frustum O: R = 2, r = 1, h = 3", "7\\pi", "5\\pi+3\\sqrt{10}\\pi", 7 * Math.PI],
    ["pyramid OAB, C", "\\frac{1}{6}", "\\frac{3}{2}+\\frac{\\sqrt{3}}{2}", 1 / 6],
    ["cube O: a = 2", "8", "24", 8],
    ["octahedron O: a = 3", "9\\sqrt{2}", "18\\sqrt{3}", 9 * Math.SQRT2],
    ["tetrahedron O: a = 2", "\\frac{2\\sqrt{2}}{3}", "4\\sqrt{3}", 2 * Math.SQRT2 / 3],
    ["dodecahedron O: a = 2", "30+14\\sqrt{5}", "12\\sqrt{25+10\\sqrt{5}}", 30 + 14 * Math.sqrt(5)],
    ["icosahedron O: a = 2", "10+\\frac{10\\sqrt{5}}{3}", "20\\sqrt{3}", 10 + 10 * Math.sqrt(5) / 3],
  ];
  for (const [orden, volumen, area, v] of medidas) test(`${orden}: medidas exactas y las mismas que las del dibujo`, () => {
    igual(dato(PUNTOS + orden, "volumen").split("\\approx")[0], volumen);
    igual(dato(PUNTOS + orden, "areaTotal").split("\\approx")[0], area);
    const o = leerEscena3D(PUNTOS + orden).objetos.find((x) => x.tipo === "cuerpo")!;
    if (o.tipo === "cuerpo") aprox(volumenDe(mallarCuerpo(o.cuerpo, 256).malla), v, v * 2e-3);
  });
  test("los poliedros cumplen la fórmula de Euler", () => {
    for (const orden of ["cube O: a = 1", "tetrahedron O: a = 1", "octahedron O: a = 1", "dodecahedron O: a = 1", "icosahedron O: a = 1", "pyramid OAB, C", "prism OAB: h = 2"]) {
      const o = leerEscena3D(PUNTOS + orden).objetos.find((x) => x.tipo === "cuerpo")!, p = o.tipo === "cuerpo" ? poliedroDe(o.cuerpo) : null;
      assert(p !== null && p.caras.length + p.vertices.length - aristasDe(p).length === 2, orden);
    }
  });
  test("cortado por una condición no se dan las medidas del entero", () => {
    igual(dato("sphere O: r = 3 {z \\geq 0}", "volumen"), "");
  });
});

describe("3D · fórmulas del panel", () => {
  test("las órdenes llevan su nombre traducido y el resto se escribe como se lee", () => {
    const antes = idiomaActivo();
    fijarIdioma("es");
    assert(lineaEspacioALatex("cone O: r = 2, h = 3").includes("\\text{Cono}"), "es");
    fijarIdioma("en");
    assert(lineaEspacioALatex("cone O: r = 2, h = 3").includes("\\text{Cone}"), "en");
    assert(/\\overleftrightarrow\{AB\}/.test(lineaEspacioALatex("line r: AB")), "recta");
    assert(lineaEspacioALatex("z = x^2 {x^2 + y^2 \\leq 4}").includes("\\le"), "condición");
    assert(!lineaEspacioALatex("(0,0,0) -> (1,1,1)").includes(">"), "flecha");
    fijarIdioma(antes);
  });
});
