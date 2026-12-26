import { assert, describe, igual, test } from "../runner";
import { separarDirectivas } from "../../src/engine/parsing/directivas";
import { bloquesAlgebra, elegirOpcion, herramientasDe, type IdHerramienta, type Resultado } from "../../src/host/herramientas/catalogo";
import { lineaEspacioALatex } from "../../src/host/analysis/latexEspacio";
import { prepararPresentacionParametros } from "../../src/host/analysis/presentacionParametros";
import { insertarBloqueDebajo } from "../../src/host/reescrituraBloque";
import { directivasEscritas, quitarLinea } from "../../src/host/edicionFuente";
import { separarLimitesVista } from "../../src/engine/parsing/limitesVista";
import { pedidas3D } from "../../src/host/herramientas/catalogo3d";
import { completar } from "../../src/espacio/mallas";
import { componer } from "../../src/espacio/trabajo";
import { leerEscena3D } from "../../src/espacio/lectura";
import { calcularLinea } from "../../src/cuaderno/tarjeta";
import { ajustarTrazo, condicionDe, intervaloDe, type Punto } from "../../src/solver/ajusteTrazo";

const usar = (id: IdHerramienta, source: string, valores: Record<string, string> = {}, modo = "graph"): Resultado | null => {
  const h = herramientasDe({ modo, source }).lista.find((x) => x.id === id);
  if (!h) return null;
  const v = Object.fromEntries(h.campos.map((c) => [c.id, valores[c.id] ?? c.inicial]));
  return h.aplicar(v, { modo, source, dominio: [-10, 10] });
};
const anadido = (id: IdHerramienta, source: string, valores?: Record<string, string>): string => {
  const r = usar(id, source, valores);
  if (!r || !("source" in r)) return String(r);
  assert(r.source.startsWith(source), "lo escrito antes no cambia");
  return r.source.slice(source.length).trim();
};
const bloque = (id: IdHerramienta, source: string, valores?: Record<string, string>, modo?: string): string => {
  const r = usar(id, source, valores, modo);
  return r && "bloque" in r ? `${r.bloque.cabecera}|${r.bloque.source}` : String(r);
};

describe("herramientas · curvas añadidas", () => {
  test("plot: se aparta con su estilo y su dominio", () => {
    const { source, directivas } = separarDirectivas("y = x\nplot: y = x^2 {0 \\leq x \\leq 2} [dashed, red]\nplot: (\\cos t, \\sin t)");
    igual(source, "y = x");
    igual(directivas.trazos.map((t) => t.ecuacion).join("|"), "y = x^2 {0 \\leq x \\leq 2}|(\\cos t, \\sin t)");
    igual(directivas.trazos[0].estilo?.trazo, "dashed");
    igual(separarDirectivas("y = x\nplot:").directivas.ilegible, "plot:");
  });
  test("el panel no pone la llave de un sistema a curvas independientes", () => {
    const { latex } = prepararPresentacionParametros([], []);
    const suelto = latex(["y = x", "y = 2x"]);
    assert(!suelto.includes("cases") && suelto.includes("y=2x"), suelto);
    assert(latex(["y = x", "y = 2x"], true).includes("cases"), "un sistema sí la lleva");
  });
  test("integral y tangente escriben lo que se pidió", () => {
    igual(anadido("area", "y = x^2", { a: "2", b: "3" }), "area: 2, 3");
    igual(anadido("tangente", "y = k x^2\nk = 2", { a: "k" }), "tangent: k");
    igual(usar("tangente", "y = |x|", { a: "0" }), null);
    igual(usar("area", "y = x^2", { a: "2", b: "zz" }), null);
  });
  test("rectas notables", () => {
    igual(anadido("normal", "y = x^2", { a: "0,5" }), "plot: y = -x+\\frac{3}{4}");
    igual(anadido("normal", "y = x^2", { a: "0" }), "plot: x = 0");
    igual(anadido("secante", "y = x^2", { a: "0", b: "2" }).replace(/\\,/g, ""), "plot: y = 2x");
  });
  test("derivadas, primitivas y polinomios de Taylor", () => {
    igual(anadido("derivada", "y = \\sin x"), "plot: y = \\cos x");
    igual(anadido("derivada", "y = x^3", { n: "2" }), "plot: y = 6x");
    igual(anadido("primitiva", "y = 2x", { c: "-1" }), "plot: y = x^{2} -1");
    igual(anadido("taylor", "y = \\cos x", { n: "4" }), "plot: y = 1 - \\frac{1}{2}x^{2} + \\frac{1}{24}x^{4}");
    assert(anadido("derivada", "y = \\ln x").includes("{x \\geq 0}"), "la derivada no sale de donde existe la función");
  });
  test("con parámetros la fórmula conserva su nombre cuando puede", () => {
    igual(anadido("reflejar", "y = k x^2\nk = 2"), "plot: y = -k{x}^{2}");
    assert(anadido("derivada", "y = k x^2\nk = 2").startsWith("plot: y ="), "y si no puede, usa su valor");
  });
  test("los números complejos se insertan como bloque propio", () => {
    igual(bloque("complejo", "y = x", { z: "3 + 2i", w: "1 - i", op: "*" }), "_complex|z = 3 + 2i\nw = 1 - i\nz \\cdot w");
    igual(bloque("complejo", "y = x", { z: "2∠30°", w: "" }), "_complex|z = 2∠30°");
    igual(bloque("complejo", "y = x", { z: "3", w: "0", op: "/" }), "null", "dividir entre cero no se inserta");
    igual(bloque("raicesComplejas", "y = x", { n: "3", z: "1 + i" }), "_complex|roots 3: 1 + i");
    igual(bloque("raicesComplejas", "y = x", { n: "1", z: "8" }), "null");
  });
  test("las matrices y los sistemas se insertan como bloque propio", () => {
    igual(bloque("matriz", "y = x", { a: "[1 2; 3 4]", b: "[0 1; 1 0]", op: "*" }), "_matrix|A = [1 2; 3 4]\nB = [0 1; 1 0]\nA B");
    igual(bloque("matriz", "y = x", { a: "[1 2; 3 4]", b: "", op: "propios" }), "_matrix|A = [1 2; 3 4]\neigen A");
    igual(bloque("matriz", "y = x", { a: "[1 2; 2 4]", b: "", op: "inversa" }), "null", "una singular no se invierte");
    igual(bloque("matriz", "y = x", { a: "[1 2; 3 4]", b: "[1 2 3]", op: "+" }), "null", "los tamaños no encajan");
    igual(bloque("sistemaLineal", "y = x", { a: "x + y = 3", b: "x - y = 1", c: "" }), "_matrix|x + y = 3\nx - y = 1");
    igual(bloque("sistemaLineal", "y = x", { a: "x^2 + y = 3", b: "x - y = 1", c: "" }), "null");
  });
  test("el álgebra se inserta como bloque propio", () => {
    igual(bloque("algebra", "y = x", { que: "factor", f: "x^2-1" }), "_algebra|factor: x^2-1");
    igual(bloque("algebra", "y = x", { que: "", f: "x^2=4" }), "_algebra|x^2=4");
  });
  test("las sucesiones se insertan como bloque propio", () => {
    igual(bloque("sucesion", "y = x", { forma: "explicita", datos: "a_n = 2n", ver: "S_{10}" }), "_sequence|a_n = 2n\nS_{10}");
    igual(bloque("sucesion", "y = x", { forma: "recurrente", datos: "a_1 = 1, a_{n+1} = 2a_n", ver: "" }), "_sequence|a_1 = 1\na_{n+1} = 2a_n", "la regla baja a su renglón");
    igual(bloque("sucesion", "y = x", { forma: "arithmetic", datos: "a_1 = 3, d = 4", ver: "" }), "_sequence|arithmetic: a_1 = 3, d = 4");
    igual(bloque("sucesion", "y = x", { forma: "recurrente", datos: "a_{n+1} = 2a_n", ver: "" }), "null", "sin primer término no se inserta");
  });
  test("las ecuaciones diferenciales se insertan como bloque propio", () => {
    igual(bloque("edo", "y = x", { f: "y' = x - y", g: "", d: "y(0) = 1" }), "_ode|y' = x - y\ny(0) = 1");
    igual(bloque("edo", "y = x", { f: "x' = y", g: "y' = -x", d: "" }), "_ode|x' = y\ny' = -x");
    igual(bloque("campo", "y = x", { f: "(-y, x)", g: "(1, 0)" }), "_vector|F(x, y) = (-y, x)\nP = (1, 0)");
    igual(bloque("campo", "y = x", { f: "(a y, x)", g: "" }), "null", "una letra sin valor");
    igual(bloque("contorno", "y = x", { f: "z = x y", n: "10" }), "_contour|z = x y", "el número de siempre no se escribe");
    igual(bloque("contorno", "y = x", { f: "x^2 + y^2", n: "15" }), "_contour|x^2 + y^2\nlevels: n = 15");
    igual(bloque("contorno", "y = x", { f: "x^2 + y^2 = 4", n: "10" }), "null", "una curva no es una función");
    igual(bloque("edo", "y = x", { f: "y = x", g: "", d: "" }), "null", "sin derivada no se inserta");
  });
  test("transformaciones, inversa y valor medio", () => {
    igual(anadido("transformar", "y = |x|", { a: "2", h: "1", k: "3" }).startsWith("plot: y = "), true);
    igual(anadido("inversa", "y = x^2"), "plot: x = y^{2}");
    igual(anadido("media", "y = x^2", { a: "0", b: "3" }), "area: 0, 3\nplot: y = 3 {0 \\leq x \\leq 3} [dashed]");
  });
  test("las marcas se encienden y se apagan, y todo se puede quitar", () => {
    igual(anadido("raices", "y = x^2"), "mark: roots");
    const s = "y = x^2\nmark: roots\nplot: y = x";
    igual(herramientasDe({ modo: "graph", source: s }).lista.find((h) => h.id === "raices")?.puesta, true);
    igual(directivasEscritas(s).map((d) => d.linea).join(), "1,2");
    igual(quitarLinea(s, 1), "y = x^2\nplot: y = x");
  });
  test("sin función explícita solo quedan los bloques nuevos, las curvas y las cónicas", () => {
    igual(herramientasDe({ modo: "graph", source: "x^3 + y^3 = 4" }).lista[0].id, "otra");
    igual(herramientasDe({ modo: "graph", source: "x^2 + y^2 = 4" }).lista[0].id, "marcarConica");
    igual(anadido("otra", "x^2 + y^2 = 4", { f: "y = x" }), "plot: y = x");
    igual(herramientasDe({ modo: "system", source: "y = x\ny = 2" }).lista.every((h) => h.grupo === "bloque"), true);
  });
});

describe("herramientas · bloques nuevos", () => {
  test("geometría: un triángulo y un círculo listos, y un dato imposible no se inserta", () => {
    igual(bloque("geoTriangulo", "y = x", { c: "(1, \\sqrt{3})" }), "_geo|A = (0, 0)\nB = (6, 0)\nC = (1, \\sqrt{3})\ntriangle ABC");
    igual(bloque("geoCirculo", "y = x", {}), "_geo|O = (0, 0)\ncircle O: r = 3");
    igual(bloque("geoCirculo", "y = x", { r: "-1" }), "null");
    igual(bloque("geoDatos", "y = x", {}), "_geo|triangle ABC: a = 5, b = 6, C = 60°");
    igual(bloque("geoAngulo", "y = x", {}), "_geo|angle AOB: 60°");
    igual(bloque("geoAngulos", "y = x", {}), "_geo|angles AOB, BOC, COD: 2x, 3x, 4x = 90°");
    igual(bloque("geoAngulos", "y = x", { d: "30°, 45°", s: "" }), "_geo|angles AOB, BOC: 30°, 45°");
    igual(bloque("geoAngulos", "y = x", { d: "2x" }), "null");
  });
  test("cada bloque sale con la función y los parámetros que usa", () => {
    igual(bloque("nuevaIntegral", "y = k x^2\nk = 2\nm = 3", { a: "2", b: "3" }), "_integral|\\int_{2}^{3} k x^2 \\, dx\nk = 2");
    igual(bloque("nuevaIntegral", "y = x", { metodo: "left", n: "4" }), "_integral|\\int_{0}^{1} x \\, dx\nriemann: 4, left");
    igual(bloque("nuevoLimite", "f(x) = \\frac{1}{x}", { lado: "+" }), "_limit|\\lim_{x \\to 0^{+}} \\frac{1}{x}");
    igual(bloque("nuevoTaylor", "\\sin x", {}, "derivate"), "_taylor|\\sin x\na = 0\nn = 5");
    igual(bloque("nuevaDerivada", "\\int_{0}^{1} x^2 \\, dx", {}, "integral"), "_derivate|x^2");
    igual(bloque("sum", "y = x"), "_sum|\\sum_{n=1}^{\\infty} \\frac{1}{n^2}");
  });
  test("el sólido de revolución es una superficie que _graph3d entiende", () => {
    const s = bloque("revolucion", "y = \\sqrt{x}", { a: "0", b: "4" });
    igual(s, "_graph3d|(u, \\left(\\sqrt{u}\\right)\\cos v, \\left(\\sqrt{u}\\right)\\sin v) {0 \\leq u \\leq 4}");
    assert(lineaEspacioALatex(s.split("|")[1]).length > 0, s);
  });
  test("se insertan debajo, con las marcas de la cita", () => {
    const nuevo = { cabecera: "_graph", source: "y = 1" };
    igual(insertarBloqueDebajo("```_graph\ny = x\n```\ntexto", 0, "graph", nuevo), "```_graph\ny = x\n```\n\n```_graph\ny = 1\n```\n\ntexto");
    igual(insertarBloqueDebajo("> ```_graph\n> y = x\n> ```", 0, "graph", nuevo), "> ```_graph\n> y = x\n> ```\n>\n> ```_graph\n> y = 1\n> ```");
    igual(insertarBloqueDebajo("otra cosa", 0, "graph", nuevo), null);
  });
  test("las líneas del bloque siguen leyéndose tras la vista", () => {
    igual(separarLimitesVista("y = x\nplot: y = 2", null).source, "y = x\nplot: y = 2");
  });
});

describe("herramientas · escena 3D", () => {
  const BASE = "z = x^2 + y^2\n(\\cos t, \\sin t, t)";
  const lista = (source: string) => herramientasDe({ modo: "graph3d", source }).lista;
  const pedir = (id: string, source: string, v: Record<string, string> = {}): string => {
    const h = lista(source).find((x) => x.id === id)!, valores = Object.fromEntries(h.campos.map((c) => [c.id, c.inicial]));
    for (const [k, x] of Object.entries(v)) elegirOpcion(h.campos, valores, k, x);
    const r = h.aplicar(valores, { modo: "graph3d", source, dominio: [-3, 3] });
    return r && "source" in r ? r.source.slice(source.length).trim() : "null";
  };
  test("cada herramienta, con cada una de sus opciones, escribe algo que se entiende y se dibuja", () => {
    for (const h of lista(BASE).filter((x) => x.grupo !== "bloque")) for (const o of h.campos[0]?.opciones ?? [null]) {
      const nuevo = pedir(h.id, BASE, o ? { [h.campos[0].id]: o.valor } : {});
      const escena = leerEscena3D(`${BASE}\n${nuevo}`);
      assert(nuevo !== "null" && escena.ilegible === null, `${h.id} ${o?.valor ?? ""}: ${nuevo}`);
      const c = completar(componer({ escena, limites: null, caja: null, rapido: true }));
      if (h.grupo !== "calculo") assert(escena.objetos.slice(2).every((x) => c.piezas.some((p) => p.objeto === x)), nuevo);
    }
  });
  test("los nombres nuevos no pisan los del bloque", () => {
    igual(pedir("punto3d", "A = (1, 2, 3)\nline l: AC"), "B = (1, 2, 3)");
    igual(pedir("recta3d", "A = (1, 2, 3)\nline l: A, (1, 0, 0)"), "B = (0, 0, 1)\nC = (2, 2, 2)\nline m: BC");
    igual(pedir("caras", "z = x", { tipo: "prisma" }), "A = (0, 0, 0)\nB = (3, 0, 0)\nC = (0, 3, 0)\nprism ABC: h = 3");
  });
  test("solo se ofrece lo que la escena permite", () => {
    const ids = (s: string) => lista(s).map((h) => h.id);
    igual(ids("A = (1, 2, 3)").some((i) => ["tangente3d", "gradiente3d", "triedro3d", "distancia3d"].includes(i)), false);
    igual(ids("x^2 + y^2 + z^2 = 9").filter((i) => i === "tangente3d" || i === "gradiente3d").join(), "tangente3d");
    igual(pedir("distancia3d", "A = (1, 2, 3)\nplane p: x + y + z = 2"), "distance A, p");
    igual(ids("z = x").includes("revolucion"), false);
  });
  test("un dato que no vale no toca la nota, y los deslizadores siguen valiendo", () => {
    igual(pedir("redondo", "z = x", { d: "r = -1" }), "null");
    igual(pedir("superficie", "z = x", { f: "z = = 2" }), "null");
    igual(pedir("tangente3d", "z = k x^2\nk = 2", { p: "1,0" }), "tangent: 1,0");
    igual(pedir("redondo", "z = k x^2\nk = 2", { d: "r = k" }), "sphere (0, 0, 0): r = k");
    igual(pedir("regular", "z = x", { d: "2,5" }), "tetrahedron (0, 0, 0): a = 2.5");
  });
  test("un icono que depende del tipo es de un tipo que existe", () => {
    for (const h of lista(BASE)) for (const tipo of Object.keys(h.iconoPorTipo ?? {}))
      assert(h.campos.some((c) => c.id === "tipo" && c.opciones?.some((o) => o.valor === tipo)), `${h.id}: ${tipo}`);
    igual(lista(BASE).find((h) => h.id === "integral3d")?.iconoPorTipo?.triple, "triple_integral");
  });
  test("lo que se ha pedido se puede quitar", () => {
    igual(pedidas3D("z = x^2\ntangent: 1, 0\nA = (1, 2, 3)\nshow: height").map((p) => p.linea).join(), "1,3");
  });
});

describe("estimar un trazo", () => {
  const vista = { domX: [-8, 8], domY: [-5, 5] } as const;
  const curva = (f: (t: number) => Punto, a: number, b: number): Punto[] => Array.from({ length: 90 }, (_, i) => f(a + (b - a) * i / 89));
  const familia = (p: Punto[]): string => ajustarTrazo(p, vista)[0]?.familia ?? "";
  test("reconoce las familias", () => {
    igual(familia(curva((x) => [x, 0.5 * x + 1], -4, 5)), "recta");
    igual(familia(curva((x) => [x, x * x - 2], -2.3, 2.4)), "parabola");
    igual(familia(curva((x) => [x, 2 * Math.sin(x) + 1], -6, 6)), "seno");
    igual(familia(curva((t) => [1 + 3 * Math.cos(t), 3 * Math.sin(t) - 1], 0, 2 * Math.PI)), "circunferencia");
  });
  test("lo escrito es legible", () => {
    const [c] = ajustarTrazo(curva((x) => [x, x * x - 2], -2, 2), vista);
    igual(c.lineas.join(), "y = x^{2} - 2");
    assert(c.ajuste > 0.98, String(c.ajuste));
  });
  const cortes = (p: Punto[]): string => { const c = ajustarTrazo(p, vista)[0]?.cortes; return c ? condicionDe(c) : "finita"; };
  test("un lado que sale de la vista no lleva condición y uno que se detiene dentro sí", () => {
    igual(cortes(curva((x) => [x, x * x], -2.22, 1.98)), "x \\leq 2");
    igual(cortes(curva((x) => [x, x * x], -2.22, 2.22)), "");
    igual(cortes(curva((x) => [x, x * x], -1.02, 2.2)), "x \\geq -1");
    igual(cortes(curva((x) => [x, 0.5 * x], -3.03, 4.02)), "-3 \\leq x \\leq 4");
    igual(cortes(curva((x) => [x, 1], -7.9, 2.52)), "x \\leq 2.5");
  });
  test("da igual en qué sentido se dibuje, y de lado la condición es sobre y", () => {
    igual(cortes(curva((x) => [x, x * x], 1.98, -2.22)), "x \\leq 2");
    igual(cortes(curva((y) => [y * y, y], -2.8, 1.02)), "y \\leq 1");
  });
  test("una raíz no repite como condición el final de su dominio", () => {
    igual(cortes(curva((u) => [u * u - 1, u], 0, 1.73)), "x \\leq 2");
  });
  test("la condición también se da como intervalo", () => {
    igual(intervaloDe({ variable: "x", min: null, max: 2 }), "\\left(-\\infty,\\ 2\\right]");
    igual(intervaloDe({ variable: "x", min: -1, max: null }), "\\left[-1,\\ {+\\infty}\\right)");
  });
  test("un toque suelto no es un trazo", () => igual(ajustarTrazo([[0, 0], [0, 0.01]], vista).length, 0));
});

describe("herramientas · polígonos", () => {
  const lista = herramientasDe({ modo: "graph", source: "y = x" }).lista;
  const usar = (id: string, v: Record<string, string>) => {
    const h = lista.find((x) => x.id === id)!, base = Object.fromEntries(h.campos.map((c) => [c.id, c.inicial]));
    const r = h.aplicar({ ...base, ...v }, { modo: "graph", source: "y = x", dominio: [-8, 8] });
    return r && "bloque" in r ? r.bloque.source : null;
  };
  test("escriben la figura y rechazan la imposible", () => {
    igual(usar("geoPoligono", { n: "5", medida: "radius", d: "3" }), "polygon 5: radius = 3");
    igual(usar("geoPoligono", { n: "2" }), null);
    igual(usar("geoCuadrilatero", {}), "square ABCD: AB = 4");
    igual(usar("geoCuadrilatero", { tipo: "kite" }), null);
    igual(usar("geoSector", {}), "circle O: r = 3\nsector O: 0°, 60°");
    igual(usar("geoSector", { tipo: "circular segment", b: "0°" }), null);
    igual(usar("geoTangentes", {}), "circle O: r = 3\nP = (6, 2)\ntangents PST");
    igual(usar("geoTangentes", { p: "(1, 1)" }), null);
  });
  test("cada tipo trae datos que bastan, sin pisar los escritos", () => {
    const h = lista.find((x) => x.id === "geoCuadrilatero")!, v: Record<string, string> = Object.fromEntries(h.campos.map((c) => [c.id, c.inicial]));
    for (const o of h.campos[0].opciones!) {
      elegirOpcion(h.campos, v, "tipo", o.valor);
      assert(usar("geoCuadrilatero", v) !== null, o.valor);
    }
    v.d = "AB = 9";
    elegirOpcion(h.campos, v, "tipo", "square");
    igual(v.d, "AB = 9");
  });
});

describe("herramientas · bloques de álgebra desde una curva", () => {
  const algebra = (source: string, modo = "graph"): string => herramientasDe({ modo, source }).lista.filter((h) => ["simplificar", "factorizar", "despejar"].includes(h.id)).map((h) => h.id).join(" ");
  test("simplificar y factorizar llevan la función; el dominio y el estilo se quedan en la gráfica", () => {
    const f = "y = \\frac{x^2-9}{x+3} {0 \\leq x \\leq 2} [dashed]";
    igual(bloque("simplificar", f), "_algebra|simplify: \\frac{x^2-9}{x+3}");
    igual(bloque("factorizar", "f(x) = x^3 - x"), "_algebra|factor: x^3 - x");
    igual(bloque("despejar", f), "_algebra|solve x: y = \\frac{x^2-9}{x+3}");
  });
  test("se despeja la letra elegida, también en una curva implícita o polar", () => {
    igual(bloque("despejar", "x^2+y^2=4"), "_algebra|solve y: x^2+y^2=4");
    igual(bloque("despejar", "x^2+y^2=4", { l: "x" }), "_algebra|solve x: x^2+y^2=4");
    igual(bloque("despejar", "r = 2\\sin\\theta"), "_algebra|solve \\theta: r = 2\\sin\\theta");
    igual(bloque("despejar", "y = k x^2\nk = 2", { l: "k" }), "_algebra|solve k: y = k x^2");
    igual(usar("despejar", "x^2+y^2=4", { l: "q" }), null);
  });
  test("solo se ofrecen donde el álgebra sabe leer la curva", () => {
    igual(algebra("y = x^2"), "simplificar factorizar despejar");
    igual(algebra("\\int_0^1 x^2 \\, dx", "integral"), "simplificar factorizar despejar");
    for (const s of ["x = 3", "y > x", "(\\cos t, \\sin t)", "y = \\lfloor x \\rfloor", ""]) igual(algebra(s), "", s);
  });
  test("al pulsar la curva salen las mismas, con la curva pulsada", () => {
    const pulsada = (source: string, n: number): string => bloquesAlgebra("graph", source, n).map((h) => `${h.bloque.cabecera}|${h.bloque.source}`).join(" · ");
    igual(pulsada("y = x^2 - 4\nplot: y = x^3 - x", 1), "_algebra|simplify: x^2 - 4 · _algebra|factor: x^2 - 4 · _algebra|solve x: y = x^2 - 4");
    igual(pulsada("y = x^2 - 4\nplot: y = x^3 - x", 2), "_algebra|simplify: x^3 - x · _algebra|factor: x^3 - x · _algebra|solve x: y = x^3 - x");
    igual(pulsada("x^2+y^2=4", 1), "_algebra|solve y: x^2+y^2=4");
    igual(pulsada("x = 3", 1), "");
  });
  test("lo que escriben se calcula sin fallos y conserva lo que se excluye", () => {
    const c = calcularLinea("solve x: y = \\frac{x^2-9}{x+3}");
    assert("tarjeta" in c, "se resuelve");
    if (!("tarjeta" in c)) return;
    const todo = [...c.tarjeta.condiciones, ...(c.tarjeta.soluciones ?? []).flatMap((s) => s.condiciones)].join(" ");
    assert(/y\\ne\s*-6/.test(todo), `condiciones: ${todo}`);
  });
});
