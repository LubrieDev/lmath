import { aprox, assert, describe, igual, test } from "../runner";
import { esPlano, longitudDeCurva } from "../../src/espacio/analisis";
import { compilar3D } from "../../src/espacio/compilar";
import { estudiarCriticos } from "../../src/espacio/examen/criticos";
import { estudiarCuadrica } from "../../src/espacio/examen/cuadrica";
import { examinar } from "../../src/espacio/examen/examinar";
import { leerExpresion } from "../../src/espacio/examen/expresion";
import { ternaMedida } from "../../src/espacio/examen/numero";
import { tangencias } from "../../src/espacio/tangencia";
import { aTexto2, compartenComponente, constante2, mcd2, producto2, resta2, suma2, X2, Y2 } from "../../src/math/polinomio2";
import { UNO } from "../../src/math/racional";
import { validarResultadoCASHost } from "../../src/host/cas/contrato";
import { calcularCASHost } from "../../src/host/cas/calcular";
import type { Caja, Malla, Vec3 } from "../../src/espacio/contratos";
import { alternarAspecto, leerEscena3D, leerLimites3D } from "../../src/espacio/lectura";
import { calcularCaja, construirPiezas } from "../../src/espacio/composicion";
import { Camara3D, VISTAS } from "../../src/espacio/camara";
import { cortarRayo, mallaExplicita, mallaImplicita, mallaParametrica } from "../../src/espacio/mallas";
import { luzDe, tintaDeAltura } from "../../src/espacio/tintas";
import { bordeDeMalla, nivelesDeMalla } from "../../src/espacio/trazos";
import { sustituirParametros } from "../../src/engine/parsing/parametros";

const uno = (linea: string) => leerEscena3D(linea).objetos[0];
const XYZ = ["x", "y", "z"];
const f3 = (expr: string) => compilar3D(expr, XYZ)!;
const CAJA: Caja = [[-3, 3], [-3, 3], [-3, 3]];
const vertices = (m: Malla): Vec3[] => Array.from({ length: m.posiciones.length / 3 },
  (_, i) => [m.posiciones[3 * i], m.posiciones[3 * i + 1], m.posiciones[3 * i + 2]]);

describe("3D · lectura", () => {
  test("distingue cada clase de objeto", () => {
    const tipos = [
      ["z = x^2 + y^2", "superficie"], ["f(x,y) = \\sin x \\cos y", "superficie"], ["x y", "superficie"],
      ["x = 2", "superficie"], ["x^2 + y^2 + z^2 = 9", "implicita"], ["x y z - 1", "implicita"],
      ["(\\cos t, \\sin t, t/4)", "curva"], ["r(t) = (t, t^2, t^3) {-1 \\leq t \\leq 1}", "curva"],
      ["((2+\\cos v)\\cos u, (2+\\cos v)\\sin u, \\sin v)", "parametrica"],
      ["A = (1, 2, 3)", "punto"], ["(1, 2, 3)", "punto"], ["v = (1, 2, 3)", "vector"],
      ["\\vec{F} = \\left(1, 0, \\frac{1}{2}\\right)", "vector"], ["(0,0,0) \\to (1,1,1)", "vector"],
    ];
    for (const [linea, tipo] of tipos) igual(uno(linea)?.tipo, tipo, linea);
  });
  test("la superficie explícita sabe sobre qué eje se levanta", () => {
    const eje = (l: string) => { const o = uno(l); return o.tipo === "superficie" ? o.eje : null; };
    igual(eje("z = x"), 2); igual(eje("x = y^2 + z^2"), 0); igual(eje("g(x,z) = x z"), 1); igual(eje("x + y = z"), 2);
  });
  test("los tramos de los parámetros y los recortes", () => {
    const o = uno("(u, v, u v) {0 \\leq u \\leq 1} {-2 \\leq v \\leq 2}");
    if (o.tipo !== "parametrica") throw new Error(o.tipo);
    igual(JSON.stringify(o.rangos), "[[0,1],[-2,2]]");
    igual(JSON.stringify(uno("z = x y {x \\geq 0}").recorte[0]), JSON.stringify([0, Infinity]));
  });
  test("un vector entre puntos puede ir antes que ellos", () => {
    const { objetos, ilegible } = leerEscena3D("w = A \\to B\nA = (1,0,0)\nB = (1,2,0)");
    igual(ilegible, null);
    const [w] = objetos;
    if (w.tipo !== "vector") throw new Error(w.tipo);
    igual(w.hasta.join(), "1,2,0");
  });
  test("estilos, plano tangente y lo que no se entiende", () => {
    const e = leerEscena3D("z = x^2 [green, thin]\ntangent: 1, \\frac{1}{2}\nz = q + 1");
    igual(e.objetos[0].estilo?.color, 2);
    igual(`${e.tangentes[0].en.join()} ${e.tangentes[0].escrito.join()}`, "1,0.5 1,\\frac{1}{2}");
    igual(e.ilegible, "z = q + 1");
    for (const mala of ["(x, y, w)", "(u, v, w)", "A = (1, 2)", "x = y^2 = z", "tangent: 1"])
      assert(leerEscena3D(mala).ilegible !== null, mala);
  });
  test("los parámetros llegan a la fórmula y a los tramos", () => {
    const k = [{ nombre: "k", escrito: "k", valor: 2 }];
    const o = leerEscena3D("(k\\cos t, \\sin t, 0) {0 \\leq t \\leq k}", (s) => sustituirParametros(s, k)).objetos[0];
    if (o.tipo !== "curva") throw new Error(o.tipo);
    igual(o.rango[1], 2);
  });
  test("el encabezado lleva dos o tres tramos", () => {
    igual(JSON.stringify(leerLimites3D("_graph3d(-1,1:3,2)").limites), "[[-1,1],[2,3],null]");
    igual(JSON.stringify(leerLimites3D("_graph3d(-1,1:2,3:0,9)").limites?.[2]), "[0,9]");
    igual(leerLimites3D("_graph3d").error, false);
    for (const malo of ["_graph3d(1,2)", "_graph3d(1,1:2,3)", "_graph3d(a,1:2,3)", "_graph3d(-1,1:2,3"]) igual(leerLimites3D(malo).error, true, malo);
  });
});

describe("3D · evaluación", () => {
  test("tres variables mezcladas en cualquier operación", () => {
    aprox(f3("(x*y+z)^2")(1, 2, 3), 25, 1e-12);
    aprox(f3("sin(x*y*z)/(x+y+z)")(1, 2, 3), Math.sin(6) / 6, 1e-12);
    aprox(f3("(x*y*z)^(1/3)")(-1, 2, 4), -2, 1e-12);
    aprox(f3("x-z")(5, 100, 2), 3, 0);
    aprox(f3("y*z")(9, 2, 3), 6, 0);
    aprox(f3("max(x+y,z)")(1, 1, 5), 5, 0);
    assert(!Number.isFinite(f3("1/(x+y+z)")(1, 1, -2)), "polo");
    assert(Number.isNaN(f3("sqrt(x+y+z)")(-1, -1, -2)), "fuera del dominio");
    igual(compilar3D("x+w", XYZ), null);
  });
});

describe("3D · mallas", () => {
  test("la esfera implícita cae sobre la esfera, con la normal radial y cerrada", () => {
    const m = mallaImplicita(f3("x^2+y^2+z^2-4"), CAJA, 24);
    assert(m.indices.length > 3000, String(m.indices.length));
    vertices(m).forEach((p, i) => {
      aprox(Math.hypot(...p), 2, 1e-5);
      aprox(Math.abs(p[0] * m.normales[3 * i] + p[1] * m.normales[3 * i + 1] + p[2] * m.normales[3 * i + 2]) / 2, 1, 1e-4);
    });
    const aristas = new Map<string, number>();
    for (let i = 0; i < m.indices.length; i += 3) for (let j = 0; j < 3; j++) {
      const a = m.indices[i + j], b = m.indices[i + (j + 1) % 3], k = `${Math.min(a, b)},${Math.max(a, b)}`;
      aristas.set(k, (aristas.get(k) ?? 0) + 1);
    }
    assert([...aristas.values()].every((n) => n === 2), "hay aristas sueltas");
  });
  test("un polo no es una superficie", () => {
    igual(mallaImplicita(f3("1/(x-0.1)"), CAJA, 20).indices.length, 0);
  });
  test("la semiesfera explícita llega hasta su borde", () => {
    const m = mallaExplicita((x, y) => Math.sqrt(4 - x * x - y * y), 2, [-3, 3], [-3, 3], [0, 2], 40);
    const radios = vertices(m).map((p) => Math.hypot(p[0], p[1]));
    assert(Math.max(...radios) > 1.99 && Math.max(...radios) < 2 + 1e-6, String(Math.max(...radios)));
    assert(vertices(m).every((p) => Number.isFinite(p[2])), "alturas finitas");
  });
  test("un escalón no se une con una pared", () => {
    const m = mallaExplicita((x) => Math.floor(x), 2, [-3, 3], [-3, 3], [-3, 3], 31);
    for (let i = 0; i < m.indices.length; i += 3) {
      const z = [0, 1, 2].map((j) => m.posiciones[3 * m.indices[i + j] + 2]);
      igual(Math.max(...z), Math.min(...z));
    }
    assert(mallaExplicita((x) => 5 * x, 2, [-3, 3], [-3, 3], [-15, 15], 10).indices.length === 6, "una pendiente fuerte sí se une");
  });
  test("la malla adaptativa no deja grietas y sigue a la función", () => {
    const f = (x: number, y: number) => 2 * Math.exp(-3 * ((x - 1) ** 2 + y * y)) + Math.sin(x), rango: [number, number] = [-3, 3];
    const m = mallaExplicita(f, 2, rango, rango, [-1, 3], 128), usos = new Map<string, number>();
    assert(m.indices.length / 3 < 128 * 128, `${m.indices.length / 3} triángulos`);
    for (let i = 0; i < m.indices.length; i += 3) {
      const t = [0, 1, 2].map((k) => m.indices[i + k]), c = [0, 1].map((e) => t.reduce((s, v) => s + m.posiciones[3 * v + e], 0) / 3);
      aprox(t.reduce((s, v) => s + m.posiciones[3 * v + 2], 0) / 3, f(c[0], c[1]), 0.02);
      t.forEach((v, k) => { const a = [v, t[(k + 1) % 3]].sort((p, q) => p - q).join(); usos.set(a, (usos.get(a) ?? 0) + 1); });
    }
    const p = m.posiciones, enBorde = (v: number) => Math.abs(Math.abs(p[3 * v]) - 3) < 1e-6 || Math.abs(Math.abs(p[3 * v + 1]) - 3) < 1e-6;
    for (const [arista, veces] of usos) if (veces === 1) assert(arista.split(",").every((v) => enBorde(Number(v))), arista);
  });
  test("una superficie implícita cerrada no tiene huecos, tampoco con dos hojas", () => {
    for (const s of ["x^2+y^2+z^2-4", "((x-1.5)^2+y^2+z^2-1)*((x+1.5)^2+y^2+z^2-1)", "x^2+y^2+z^2-0.04", "((x-1.5)^2+y^2+z^2-0.02)*((x+1.6)^2+y^2+z^2-0.03)"]) {
      const m = mallaImplicita(f3(s), CAJA, 48);
      assert(m.indices.length > 0, s);
      igual(bordeDeMalla(m, CAJA).length, 0, s);
      for (const v of vertices(m)) aprox(f3(s)(...v), 0, 1e-4);
      if (s.includes("0.02")) assert(vertices(m).some((v) => v[0] > 0) && vertices(m).some((v) => v[0] < 0), "las dos hojas");
    }
  });
  test("el borde del dominio de una implícita es liso", () => {
    const m = mallaImplicita(f3("sqrt(4-x^2-y^2)-z"), CAJA, 48), borde = bordeDeMalla(m, CAJA);
    assert(borde.length > 0, "hay borde");
    for (let i = 0; i < borde.length; i += 7) aprox(Math.hypot(borde[i], borde[i + 1]), 2, 0.02);
  });
  test("con muchas ondas la vista se acerca hasta que se distinguen", () => {
    const lado = (s: string) => calcularCaja(leerEscena3D(s), null)[0][1];
    igual(lado("z = \\sin x \\cos y"), 5);
    assert(lado("z = \\sin(x^2+y^2)") <= 4, String(lado("z = \\sin(x^2+y^2)")));
    assert(lado("z = \\sin(20x)") <= 1, String(lado("z = \\sin(20x)")));
  });
  test("un punto suelto sin valor no agujerea la superficie si hay límite", () => {
    const seno = mallaExplicita((x, y) => Math.sin(Math.hypot(x, y)) / Math.hypot(x, y), 2, [-4, 4], [-4, 4], [-0.3, 1], 64);
    aprox(Math.max(...vertices(seno).map((v) => v[2])), 1, 1e-6);
  });
  test("la esfera paramétrica tiene normal también en los polos", () => {
    const m = mallaParametrica((u, v) => [Math.cos(u) * Math.sin(v), Math.sin(u) * Math.sin(v), Math.cos(v)], [0, 2 * Math.PI], [0, Math.PI], 32);
    vertices(m).forEach((p, i) => aprox(Math.abs(p[0] * m.normales[3 * i] + p[1] * m.normales[3 * i + 1] + p[2] * m.normales[3 * i + 2]), 1, 0.05));
  });
  test("el rayo encuentra el primer corte visible", () => {
    const m = mallaImplicita(f3("x^2+y^2+z^2-4"), CAJA, 30);
    aprox(cortarRayo(m, [0.1, 0.2, 10], [0, 0, -1], () => true)!, 8, 0.03);
    aprox(cortarRayo(m, [0.1, 0.2, 10], [0, 0, -1], (p) => p[2] < 0)!, 12, 0.03);
    igual(cortarRayo(m, [5, 5, 10], [0, 0, -1], () => true), null);
  });
});

const plano = (tex: string) => tex.replace(/\\left|\\right|\\;/g, "").replace(/ /g, "");
const criticos = (expr: string) => estudiarCriticos(leerExpresion(expr)!, 2, [[-5, 5], [-5, 5], [-50, 50]]);
const examen = (bloque: string, caja: Caja = [[-5, 5], [-5, 5], [-20, 20]]) => examinar(`${JSON.stringify(caja)}\n${bloque}`);
const dato = (bloque: string, clase: string, rotulo: string) => examen(bloque).secciones.filter((s) => s.clase === clase)
  .flatMap((s) => s.datos.filter((d) => d.rotulo === rotulo).map((d) => d.aviso ?? d.figura ?? plano(d.valor ?? ""))).join(" ; ");

describe("3D · examen exacto", () => {
  test("puntos críticos con su clase", () => {
    const clases = (expr: string) => criticos(expr)!.puntos.map((p) => `${plano(ternaMedida(p.en))} ${p.clase}`).sort().join(" ; ");
    igual(clases("x^3-3*x+y^2"), "(-1,0,2) silla ; (1,0,-2) minimo");
    igual(clases("x^4+y^4"), "(0,0,0) noDecide");
    igual(clases("x*y*(1-x-y)"), "(0,0,0) silla ; (0,1,0) silla ; (1,0,0) silla ; (\\frac{1}{3},\\frac{1}{3},\\frac{1}{27}) maximo");
    igual(clases("sqrt(x^2+y^2)"), "(0,0,0) sinDerivada");
    igual(clases("abs(x)+y^2"), "(0,0,0) sinDerivada");
    igual(clases("x+y"), "");
    igual(criticos("3"), null);
    assert(criticos("(x^2+y^2-1)^2")!.lugares.length === 1, "una circunferencia entera de mínimos");
  });
  test("el factor común de dos polinomios, aunque sea de una sola letra", () => {
    const circulo = resta2(suma2(producto2(X2, X2), producto2(Y2, Y2)), constante2(UNO)), otra = resta2(Y2, constante2(UNO));
    igual(aTexto2(mcd2(producto2(X2, circulo), producto2(Y2, circulo))), aTexto2(circulo));
    assert(compartenComponente(producto2(X2, Y2), producto2(X2, otra)), "x");
    assert(!compartenComponente(producto2(X2, Y2), circulo), "nada en común");
  });
  test("reconoce las cuádricas, también giradas y desplazadas", () => {
    const casos: [string, string | undefined][] = [
      ["(x-1)^2+y^2+(z+2)^2-9", "esfera"], ["x^2+2*y^2+3*z^2-4", "elipsoide"], ["x^2+y^2-z^2-1", "hiperboloide1"],
      ["x^2-y^2-z^2-1", "hiperboloide2"], ["x^2+y^2-z^2", "cono"], ["z-x^2-y^2", "paraboloide"],
      ["z-x*y", "paraboloideHiperbolico"], ["x^2+y^2-4", "cilindro"], ["x^2+4*y^2-4", "cilindroEliptico"], ["z-x^2", "cilindroParabolico"],
      ["x^2-y^2-1", "cilindroHiperbolico"], ["x+2*y-z+1", "plano"], ["x^2-y^2", "planosSecantes"], ["x^2-4", "planosParalelos"],
      ["x^2+y^2", "recta"], ["x^2+y^2+z^2", "unPunto"], ["x^2+y^2+z^2+1", "vacia"], ["z-x^3", undefined], ["x*y+y*z+x*z-1", "hiperboloide2"],
    ];
    for (const [expr, nombre] of casos) igual(estudiarCuadrica(leerExpresion(expr)!.poli!)?.nombre, nombre, expr);
    igual(leerExpresion("z-sin(x)")!.poli === null || estudiarCuadrica(leerExpresion("z-sin(x)")!.poli!) === null, true);
    igual(dato("(x-1)^2 + y^2 + (z+2)^2 = 8", "objeto", "radio"), "2\\sqrt{2}\\approx2.82843");
    igual(dato("x^2 + y^2 + z^2 - 2x + 4z = 4", "objeto", "centro"), "(1,0,-2)");
    assert(esPlano(f3("2*x-y+3")) && !esPlano(f3("x*y")) && !esPlano(f3("4")), "plano");
  });
  test("plano tangente y recta normal exactos", () => {
    const tangente = (b: string) => dato(b, "tangente", "planoTangente");
    igual(tangente("z = x^2 + y^2\ntangent: 1, 2"), "z=2x+4y-5");
    igual(dato("z = x^2 + y^2\ntangent: 1, 2", "tangente", "rectaNormal"), "x=1+2t,y=2+4t,z=5-t");
    igual(tangente("x^2 + y^2 + z^2 = 9\ntangent: 1, 2, 2"), "x+2y+2z=9");
    igual(tangente("x^2 + y^2 + z^2 = 9\ntangent: 1, 2"), "x+2y-2z=9 ; x+2y+2z=9");
    igual(tangente("z = e^{x y}\ntangent: 1, 2"), "z=2e^{2}x+e^{2}y-3e^{2}");
    igual(tangente("x^2 + y^2 + z^2 = 9\ntangent: 1, 1, 1"), "fueraDeSuperficie");
    igual(tangente("x^2 + y^2 = z^2\ntangent: 0, 0, 0"), "sinTangente");
    igual(tangente("x^2 + y^2 = 4\ntangent: \\sqrt{2}, \\sqrt{2}"), "x+y=2\\sqrt{2}", "un cilindro vertical da un solo plano");
    const e = leerEscena3D("x^2 + y^2 + z^2 = 9\ntangent: 1, 2");
    igual(tangencias(e.objetos, e.tangentes[0], CAJA).map((t) => Math.round(t.en[2])).join(), "-2,2");
  });
  test("puntos, vectores y planos sin decimales", () => {
    igual(dato("A = (1,2,3)\n2x - y + 2z = 1", "pareja", "distancia"), "\\frac{5}{3}\\approx1.66667");
    igual(dato("A = (1,2,3)\nB = (4,6,3)", "pareja", "distancia"), "5");
    igual(dato("v = (1,0,0)\nw = (1,1,0)", "pareja", "angulo"), "45^{\\circ}");
    igual(dato("v = (1,2,2)\nw = (2,-1,2)", "pareja", "vectorial"), "(6,2,-5)");
    igual(dato("v = (1,2,2)\nw = (2,-1,2)", "pareja", "area"), "\\sqrt{65}\\approx8.06226");
    igual(dato("v = (0,0,0)", "objeto", "unitario"), "");
    igual(examen("A=(0,0,0)\nB=(1,0,0)\nC=(0,1,0)\nD=(0,0,1)\nE=(1,1,1)").secciones.filter((s) => s.clase === "pareja").length, 6);
  });
  test("solo se señalan los críticos que caben en la caja y en el recorte", () => {
    igual(JSON.stringify(examen("z = x^3 - 3x + y^2").marcas), "[[-1,0,2],[1,0,-2]]");
    igual(JSON.stringify(examen("z = x^3 - 3x + y^2 {x \\geq 0}").marcas), "[[1,0,-2]]");
    igual(examen("z = x^3 - 3x + y^2", [[2, 5], [-1, 1], [-5, 5]]).marcas.length, 0);
  });
  test("el trabajo del worker valida lo que devuelve", () => {
    const trabajo = { tipo: "espacio-panel", source: "[[-3,3],[-3,3],[0,9]]\nz = x^2 + y^2\ntangent: 1, 1" } as const, r = calcularCASHost(trabajo);
    assert(validarResultadoCASHost(r, trabajo), "propio");
    const vista = (r as { vista: ReturnType<typeof examinar> }).vista, con = (v: object) => ({ ...r, vista: { ...vista, ...v } });
    for (const malo of [{ marcas: [[0, 0]] }, { marcas: [[0, 0, NaN]] }, { pasos: [{ tex: "x", apartado: "otro" }] }, { secciones: [{ clase: "objeto", indice: 0, datos: [{ rotulo: "otro" }] }] }])
      assert(!validarResultadoCASHost(con(malo), trabajo), JSON.stringify(malo));
  });
  test("longitud de una hélice", () => {
    aprox(longitudDeCurva((t) => [Math.cos(t), Math.sin(t), t], [0, 2 * Math.PI])!, 2 * Math.PI * Math.SQRT2, 1e-5);
  });
});

describe("3D · encuadre", () => {
  const caja = (s: string, cabecera: string | null = null) => calcularCaja(leerEscena3D(s), leerLimites3D(cabecera).limites);
  const texto = (c: Caja) => c.map((r) => r.join("..")).join(" ");
  test("la caja se ajusta a lo que se dibuja", () => {
    igual(texto(caja("z = x^2 + y^2")), "-3..3 -3..3 0..9");
    igual(texto(caja("z = 4 - x^2 - y^2")), "-3..3 -3..3 -5..4");
    igual(texto(caja("z = \\sin x \\cos y")), "-5..5 -5..5 -1..1");
    igual(texto(caja("x^2 + y^2 + z^2 = 9")), "-3..3 -3..3 -3..3");
    igual(texto(caja("z = x y", "_graph3d(-1,1:-2,2)")), "-1..1 -2..2 -2..2");
    igual(texto(caja("z = x y", "_graph3d(-1,1:-2,2:-9,9)")), "-1..1 -2..2 -9..9");
    igual(texto(caja("x^2 + y^2 = 4 {0 \\leq z \\leq 3}")), "-2..2 -2..2 0..3");
  });
  test("un polo no aplasta el resto de la superficie", () => {
    const [, , z] = caja("z = \\frac{1}{x^2+y^2}");
    assert(z[1] < 60, String(z[1]));
  });
  test("siempre hay volumen, aunque se dibuje un solo punto o un plano", () => {
    for (const s of ["(1,2,3)", "x = 2", "z = 0", "v = (0,0,1)", "(t, 0, 0) {0 \\leq t \\leq 1}"])
      for (const [a, b] of caja(s)) assert(b - a > 0.3 && Number.isFinite(b - a), s);
  });
  test("cada objeto da sus piezas", () => {
    const e = leerEscena3D("z = x y\ntangent: 1, 1\n(t, t, t) {0 \\leq t \\leq 1}\nA = (1,1,1)\nv = (1,0,0)");
    const p = construirPiezas(e, calcularCaja(e, null), false);
    igual(p.filter((q) => !q.tinta).map((q) => q.clase).join(), "superficie,curva,punto,vector,superficie,vector,punto");
  });
});

describe("3D · cámara", () => {
  test("girar no cambia el tamaño y la caja nunca se sale de sus márgenes", () => {
    const g = { izquierda: 40, derecha: 46, arriba: 16, abajo: 34 };
    for (const [w, h] of [[364, 283], [300, 220], [900, 300]]) {
      const c = new Camara3D();
      c.medidas(w, h, g); c.encajar([1, 1, 0.72]);
      const dentro = (cual: string) => {
        for (let i = 0; i < 8; i++) {
          const [x, y] = c.proyectar([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 0.72 : -0.72])!;
          assert(x >= g.izquierda - 1 && x <= w - g.derecha + 1 && y >= g.arriba - 1 && y <= h - g.abajo + 1, `${cual} ${w}x${h}: ${x},${y}`);
        }
      };
      for (const v of VISTAS) { c.acimut = v.acimut; c.elevacion = v.elevacion; dentro("vista"); }
      const lejos: number[] = [];
      for (const a of [1.7, 2.1, 3.9, 4.0]) { c.acimut = a; c.elevacion = 0.8; dentro("giro"); lejos.push(c.distancia); }
      for (const d of lejos) aprox(d, lejos[0], 1e-6);
    }
  });
  test("proyectar y lanzar el rayo son inversos", () => {
    const c = new Camara3D();
    c.medidas(400, 280);
    c.encajar([1, 1, 0.8]);
    c.girar(40, -25);
    const p: Vec3 = [0.3, -0.4, 0.2], s = c.proyectar(p)!;
    const { origen, dir } = c.rayo(s[0], s[1]);
    const k = p.map((v, i) => (v - origen[i]) / dir[i]);
    aprox(k[0], k[1], 1e-9); aprox(k[1], k[2], 1e-9);
  });
  test("la caja entera cabe al empezar", () => {
    for (const [w, h] of [[444, 281], [300, 500], [900, 300]]) {
      const c = new Camara3D();
      c.medidas(w, h); c.encajar([1, 1, 0.8]);
      for (let i = 0; i < 8; i++) {
        const s = c.proyectar([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 0.8 : -0.8])!;
        assert(s[0] > 0 && s[0] < w && s[1] > 0 && s[1] < h, `${w}x${h}: ${s.join()}`);
      }
    }
  });
});

describe("3D · aspecto", () => {
  const pedidos = (s: string) => [...leerEscena3D(s).aspecto].join();
  test("show: se lee en cualquier orden y no cuenta como objeto", () => {
    igual(pedidos("z = x\nshow: floor, HEIGHT"), "intersections,floor,height");
    igual(pedidos("z = x\nhide: intersections"), "");
    igual(leerEscena3D("z = x\nshow: height").objetos.length, 1);
    igual(leerEscena3D("z = x\nshow: height").ilegible, null);
    igual(leerEscena3D("z = x\nshow: brillo").ilegible, "show: brillo");
  });
  test("cada aspecto se pone y se quita en una sola línea", () => {
    const uno = alternarAspecto("z = x\n", "floor"), dos = alternarAspecto(uno, "height");
    igual(uno, "z = x\nshow: floor");
    igual(dos, "z = x\nshow: height, floor");
    igual(alternarAspecto(alternarAspecto(dos, "floor"), "height"), "z = x");
    igual(alternarAspecto("show: height\nz = x\nshow: floor", "contours"), "z = x\nshow: height, contours, floor");
  });
  test("cada curva de nivel está a su altura y sobre la superficie", () => {
    const malla = mallaExplicita((x, y) => x * x + y * y, 2, [-3, 3], [-3, 3], [0, 9], 48), [z1, z4] = nivelesDeMalla(malla, 2, [1, 4]);
    for (const [datos, z] of [[z1, 1], [z4, 4]] as const) {
      assert(datos.length > 0, `nivel ${z}`);
      for (let i = 0; i < datos.length; i += 7) {
        aprox(datos[i + 2], z, 1e-5);
        aprox(datos[i] ** 2 + datos[i + 1] ** 2, z, 0.02);
      }
    }
  });
  test("una esfera entera no tiene borde y una cresta que roza la caja no cuenta como corte", () => {
    const esfera = mallaParametrica((u, v) => [Math.cos(u) * Math.sin(v), Math.sin(u) * Math.sin(v), Math.cos(v)], [0, 2 * Math.PI], [0, Math.PI], 48);
    igual(bordeDeMalla(esfera, [[-2, 2], [-2, 2], [-2, 2]]).length, 0);
    const teja = mallaExplicita((x) => 1 - x * x, 2, [-1, 1], [-1, 1], [0, 1], 24), borde = bordeDeMalla(teja, [[-1, 1], [-1, 1], [0, 1]]);
    for (let i = 0; i < borde.length; i += 7) assert(Math.abs(borde[i + 2] - 1) > 1e-9 || Math.abs(borde[i + 1]) > 0.99, "cresta");
  });
  test("la rampa de altura se ordena también por su luz", () => {
    const luces = Array.from({ length: 21 }, (_, i) => luzDe(tintaDeAltura(i / 20)));
    for (let i = 1; i < luces.length; i++) assert(luces[i] > luces[i - 1], String(i));
  });
});
