import { describe, test, assert, igual, aprox } from "../runner";
import { bloqueALatex } from "../../src/algebra/latex";
import { desigualdadPlana } from "../../src/engine/analysis/desigualdadPlana";
import { dividirEcuaciones } from "../../src/engine/parsing/dividirEcuaciones";
import { crearMotorRegiones } from "../../src/engine/app/composicion";
import { trocearRegion } from "../../src/engine/scene/region";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import { clasificarBloque } from "../../src/host/analysis/clasificacion";
import {
  dibujoRecta, encuadreRecta, lineasDelPlano, resolverRecta, seccionesRecta, seccionesRegion, solucionLatex, variableDeRecta,
} from "../../src/host/analysis/desigualdadesPlano";
import { herramientasDe } from "../../src/host/herramientas/catalogo";
import { t } from "../../src/i18n";
import { normalizarLado } from "../../src/engine/analysis/desigualdadPlana";
import { resolverInecuacion } from "../../src/solver/inecuacion";
import { verticesDe } from "../../src/solver/verticesRegion";

const VP = crearViewport([-8, 8], [-4, 4], 640, 320, 1);
const area = (cumple: (x: number, y: number) => boolean) => trocearRegion(cumple, VP, 16, 3).reduce((s, p) => {
  let a = 0;
  for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; }
  return s + a / 2;
}, 0);
const sinEspacios = (s: string) => s.replace(/\\left|\\right|\\ |\s/g, "").replace(/\{(-[^{}]*)\}/g, "$1");
const resolver = (lineas: string | string[], v = "x") => {
  const ls = typeof lineas === "string" ? [lineas] : lineas;
  return sinEspacios(solucionLatex(resolverRecta(ls, v)));
};
const velo = (source: string, sistema = false) => {
  const ecs = dividirEcuaciones(source);
  return clasificarBloque(sistema ? ecs : lineasDelPlano(ecs, []).lineas, { sistema, derivada: false, integral: false }, source);
};
const vertices = (a: string, b: string, c: string, d: string) =>
  verticesDe([normalizarLado(a), normalizarLado(b)], [normalizarLado(c), normalizarLado(d)])?.map((v) => `${v.x.tex}|${v.y.tex}`).sort();

describe("Regiones · trozos y zona común", () => {
  test("los trozos cubren el área de la zona", () => {
    aprox(area(desigualdadPlana("x^2 + y^2 \\leq 9")!.cumple), 9 * Math.PI, 0.02);
    aprox(area(desigualdadPlana("y < x/2")!.cumple), 64, 0.02);
    aprox(area(desigualdadPlana("1 < x^2 + y^2 < 9")!.cumple), 8 * Math.PI, 0.02);
    igual(area(desigualdadPlana("x^2 + y^2 < -1")!.cumple), 0);
  });
  test("fuera del dominio de un lado no hay zona", () => {
    const { cumple } = desigualdadPlana("y \\leq \\sqrt{x}")!;
    assert(cumple(1, 0) && !cumple(-1, -3), "la raíz de un negativo no se compara");
    assert(!desigualdadPlana("y < x {0 \\leq x \\leq 2}")!.cumple(3, 0), "el dominio recorta la zona");
  });
  test("cada comparador pone su frontera, abierta o cerrada", () => {
    igual(JSON.stringify(desigualdadPlana("1 < y \\leq x")!.fronteras.map((f) => f.estricta)), "[true,false]");
  });
  test("los vértices salen exactos", () => {
    igual(vertices("y", "x^2", "y", "x + 2")?.join(), "-1|1,2|4");
    igual(vertices("x^2 + y^2", "9", "y", "x")?.length, 2);
    igual(vertices("x", "0", "y", "0")?.join(), "0|0");
    igual(vertices("y", "x", "y", "x + 1")?.length, 0);
  });
  test("la escena marca los cruces de la zona común y calla los de fuera", () => {
    const nulo = null as unknown as CanvasRenderingContext2D;
    const escena = crearMotorRegiones(nulo, ["y \\geq x^2", "y \\leq x + 2", "x \\geq 0"]);
    escena.actualizar(crearViewport([-6, 6], [-2, 6], 600, 400, 1));
    const xs = escena.intersecciones().map((p) => Math.round(p.x * 1e4) / 1e4).sort((a, b) => a - b);
    assert(xs.includes(2) && xs.includes(0) && !xs.includes(-1), xs.join());
  });
});

describe("Desigualdades de una variable", () => {
  test("solución en intervalos", () => {
    for (const [escrita, esperada] of [
      ["3x - 5 > 7", "x\\in(4,{+\\infty})"], ["-2x + 1 \\ge 7", "x\\in(-\\infty,-3]"],
      ["x^2 - x - 6 \\leq 0", "x\\in[-2,3]"], ["\\frac{x-1}{x+2} \\ge 0", "x\\in(-\\infty,-2)\\cup[1,{+\\infty})"],
      ["|x-2| < 3", "x\\in(-1,5)"], ["-3 \\le 2x+1 < 7", "x\\in[-2,3)"], ["x^2 < -1", "\\varnothing"], ["x^2 > -1", "x\\in\\mathbb{R}"],
      ["x < 1 \\lor x > 3", "x\\in(-\\infty,1)\\cup(3,{+\\infty})"], ["x < 1 \\text{ o } x > 3", "x\\in(-\\infty,1)\\cup(3,{+\\infty})"],
    ]) igual(resolver(escrita), esperada, escrita);
    igual(resolver(["x > 1", "x \\le 4"]), "x\\in(1,4]");
    igual(resolver("t^2 < 4", "t"), "t\\in(-2,2)");
  });
  test("una trigonométrica se repite cada periodo", () => {
    const r = resolver("\\sin x > \\frac{1}{2}");
    assert(r.includes("\\frac{\\pi}{6}+2k\\pi") && r.includes("\\mathbb{Z}"), r);
  });
  test("los signos de los factores dan el signo del conjunto", () => {
    for (const l of ["x^2 - x - 6 \\leq 0", "\\frac{x-1}{x+2} \\ge 0", "x^3 - 4x > 0", "\\frac{x^2-1}{(x-3)^2} < 0"]) {
      const r = resolverInecuacion([l], "x", "x")!.lineas[0].relaciones[0];
      r.signos.forEach((s, i) => igual(r.factores!.reduce((p, f) => p * (f.signos[i] ?? NaN), 1), s, `${l} · tramo ${i}`));
    }
  });
  test("demasiados tramos se dicen, no se inventan", () => {
    igual(resolverRecta(["\\sin(x^2) > 0"], "x").velo?.etiqueta, t().desigualdad.demasiados.etiqueta);
  });
  test("solo hay recta con una única variable que no sea y", () => {
    igual(variableDeRecta(["x > 2", "x < 5"]), "x");
    igual(variableDeRecta(["y > 2"]), null);
    igual(variableDeRecta(["y > x"]), null);
    igual(variableDeRecta(["y = x", "x > 2"]), null);
  });
  test("el encuadre deja ver los puntos críticos y el dibujo lleva una pista por desigualdad", () => {
    const recta = resolverRecta(["x > 90", "x \\leq 100"], "x"), caja = encuadreRecta(recta, 2)!;
    assert(caja.x - caja.semiY * 2 < 90 && caja.x + caja.semiY * 2 > 100, JSON.stringify(caja));
    igual(dibujoRecta(recta)?.pistas.length, 2);
  });
});

describe("Desigualdades · bloque y panel ⓘ", () => {
  test("se dibujan la primera ecuación y todas las desigualdades", () => {
    igual(lineasDelPlano(["y < 3", "y = x", "y = 2x", "x > 0"], []).lineas.join(" ; "), "y = x ; y < 3 ; x > 0");
    igual(lineasDelPlano(["y = x", "y = 2x"], []).lineas.join(), "y = x");
  });
  test("el velo solo cae sobre lo que no se puede dibujar", () => {
    for (const s of ["y < 2x + 1", "y \\ge x^2\ny \\le x + 2", "x^2 + y^2 \\leqslant 9", "\\begin{cases} x + y &< 4 \\\\ x &\\ge 0 \\end{cases}"]) igual(velo(s), null, s);
    igual(velo("y > x", true), null, "una sola desigualdad ya es un sistema con zona");
    igual(velo("y = x", true)?.etiqueta, t().velo.sistemaIncompleto.etiqueta);
    igual(velo("y < a x")?.etiqueta, t().velo.simboloSinValor("a").etiqueta);
    igual(velo("y < \\sum x")?.etiqueta, t().velo.simboloNoSoportado);
  });
  test("la fórmula conserva los comparadores", () => {
    igual(sinEspacios(bloqueALatex(["1 < x^2 <= 9"])), "1<x^{2}\\le9");
    assert(bloqueALatex(["y > x", "y < 3"]).includes("cases"), "varias van con llave");
  });
  test("el ⓘ de la recta da solución, tabla de signos y pasos", () => {
    const lineas = ["x^2 - x - 6 \\leq 0"], titulos = seccionesRecta(resolverRecta(lineas, "x"), lineas).map((s) => s.prosa);
    const T = t().desigualdad;
    igual(titulos.join("|"), [T.solucion, T.criticos, T.tabla, t().conica.desarrollo].join("|"));
  });
  test("dividir entre un negativo da la vuelta al signo y se avisa", () => {
    const lineas = ["-2x + 1 \\ge 7"], pasos = seccionesRecta(resolverRecta(lineas, "x"), lineas).flatMap((s) => s.filas);
    assert(pasos.some((f) => f.rotulo === t().desigualdad.pasos.girar && f.valor?.includes("\\le -3")), JSON.stringify(pasos));
  });
  test("el ⓘ de la zona común distingue vértices incluidos", () => {
    const s = seccionesRegion(["y > x^2", "y \\leq x + 2"], []);
    igual(s[0].prosa, t().desigualdad.vertices);
    assert(s[0].filas.every((f) => f.rotulo === t().desigualdad.noIncluido), "una frontera estricta excluye el vértice");
    igual(seccionesRegion(["y = x"], []).length, 0);
  });
});

describe("Desigualdades · herramientas", () => {
  const aplicar = (id: string, source: string, v: Record<string, string>) => {
    const h = herramientasDe({ modo: "graph", source }).lista.find((x) => x.id === id)!;
    const base = Object.fromEntries(h.campos.map((c) => [c.id, c.inicial]));
    return h.aplicar({ ...base, ...v }, { modo: "graph", source, dominio: [-8, 8] });
  };
  test("sombrear convierte la curva en frontera y conserva su estilo", () => {
    igual(JSON.stringify(aplicar("sombrear", "f(x) = x^2 [red]", { s: "\\geq" })), JSON.stringify({ source: "y \\geq x^2 [red]" }));
  });
  test("región e inecuación escriben bloques que se dibujan", () => {
    igual(JSON.stringify(aplicar("inecuacion", "", { f: "x > 2" })), JSON.stringify({ bloque: { cabecera: "_graph", source: "x > 2" } }));
    assert(aplicar("region", "", {}) !== null, "el ejemplo sirve tal cual");
    igual(aplicar("inecuacion", "", { f: "y = x" }), null);
    igual(aplicar("region", "", { f: "y < a", g: "" }), null);
  });
});
