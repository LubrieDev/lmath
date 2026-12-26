import { aprox, assert, describe, igual, test } from "../runner";
import { MODELOS, type Modelo } from "../../src/engine/parsing/datos";
import { separarDirectivas } from "../../src/engine/parsing/directivas";
import { etiquetasEje } from "../../src/engine/rendering/overlay/Overlay";
import { encuadreDatos, fichaAjuste, incorporarDatos, marcasDatos, modelosPosibles, seccionesDatos, tablaDatos, veloDatos } from "../../src/host/analysis/datosPlano";
import { anadirCurvas, anadirTangente, directivasEscritas, ecuacionesDe, fijarAjuste, quitarLinea } from "../../src/host/edicionFuente";
import { herramientasDe } from "../../src/host/herramientas/catalogo";
import { leerFuncion } from "../../src/host/herramientas/funcion";
import { compilarFuncion } from "../../src/algebra/evaluador";
import { normalizarEntrada } from "../../src/algebra/parser";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import type { Punto } from "../../src/solver/ajusteTrazo";
import { pasosRegresion } from "../../src/solver/desarrolloRegresion";
import { ajustarModelo, compararModelos, type Regresion } from "../../src/solver/regresion";
import { t } from "../../src/i18n";

const leer = (s: string) => separarDirectivas(s);
const parejas = (s: string): string => (leer(s).directivas.datos?.parejas ?? []).map((p) => p.join(",")).join(" ");
const tramo = (a: number, b: number, n: number): number[] => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
const puntos = (f: (x: number) => number, xs: readonly number[], ruido = 0): Punto[] => xs.map((x, i) => [x, f(x) + ruido * Math.sin(i * 7.3)]);
const ajuste = (ps: readonly Punto[], m: Modelo): Regresion => {
  const r = ajustarModelo(ps, m);
  if (typeof r === "string") throw new Error(`${m}: ${r}`);
  return r;
};
const plano = (s: string) => incorporarDatos(leer(s), (x) => ecuacionesDe(x).length > 0);

describe("Datos: lectura", () => {
  test("puntos en la misma línea, con fracciones y constantes", () => {
    igual(parejas("data: (0, 1), (1, 1/2); (2, \\pi)"), "0,1 1,1/2 2,\\pi");
    igual(leer("data: (0, 1)\ny = x").source, "y = x");
  });
  test("una tabla debajo: comas, espacios, tabuladores, Markdown y coma decimal", () => {
    igual(parejas("data:\n1, 3.1\n2, 4"), "1,3.1 2,4");
    igual(parejas("data:\n1 3.1\n-2 4"), "1,3.1 -2,4");
    igual(parejas("data:\n1\t3,1\n2\t4,5"), "1,3.1 2,4.5");
    igual(parejas("data:\n| x | y |\n| --- | :-: |\n| 1 | 2 |\n| 3 | 4 |"), "1,2 3,4");
  });
  test("los dos puntos de una regla no dejan pasar una directiva por fila", () => {
    igual(leer("data:\n1 | 2\n3 | 4\ny: -3").directivas.datos!.parejas.length, 2);
  });
  test("una tabla tumbada, con o sin nombres", () => {
    igual(parejas("data:\nx | 0 | 1 | 2\ny | 1 | 3 | 5"), "0,1 1,3 2,5");
    igual(parejas("data:\n0 1 2\n1 3 5"), "0,1 1,3 2,5");
  });
  test("la tabla acaba donde empieza una ecuación u otra directiva", () => {
    const d = leer("data:\n1, 2\n2, 3\n|x| + |y| = 1\nmark: roots");
    igual(d.source, "|x| + |y| = 1");
    igual(d.directivas.datos!.parejas.length, 2);
    assert(d.directivas.marcas.has("roots"), "la directiva de después sigue viva");
  });
  test("lo que no son puntos, o un modelo que no existe, se señala", () => {
    igual(leer("data: hola").directivas.ilegible, "data: hola");
    igual(leer("data:\n1 2 3").directivas.ilegible, "data:");
    igual(leer("data: (1, 2)\nfit: raro").directivas.ilegible, "fit: raro");
    igual(leer("fit: linear").directivas.ilegible, "fit: linear");
  });
  test("fit admite varios modelos, sinónimos y los residuos", () => {
    const d = leer("data: (1, 2)\nfit: line, exp, residuals").directivas.datos!;
    igual(d.modelos.join(), "linear,exponential");
    igual(d.residuos, true);
  });
  test("un bloque sin datos queda como estaba", () => {
    igual(leer("y = x^2").directivas.datos, null);
    igual(leer("y = x^2").source, "y = x^2");
  });
});

describe("Datos: modelos", () => {
  test("la recta de un ejemplo de clase", () => {
    const r = ajuste([[1, 2], [2, 4], [3, 5], [4, 4], [5, 5]], "linear");
    aprox(r.coeficientes[0], 0.6, 1e-12);
    aprox(r.coeficientes[1], 2.2, 1e-12);
    aprox(r.r2!, 0.6, 1e-12);
    aprox(r.recta!.r, Math.sqrt(0.6), 1e-12);
    igual(r.latex, "0.6x + 2.2");
  });
  test("cada modelo recupera la curva de la que salen los puntos", () => {
    const casos: readonly [Modelo, (x: number) => number, readonly number[], readonly number[]][] = [
      ["linear", (x) => 2 * x + 1, tramo(0, 5, 6), [2, 1]],
      ["quadratic", (x) => x * x - 3 * x + 2, tramo(-2, 5, 8), [1, -3, 2]],
      ["cubic", (x) => x ** 3 - x, tramo(-2, 2, 9), [1, 0, -1, 0]],
      ["quartic", (x) => x ** 4 - 2 * x * x + 1, tramo(-2, 2, 9), [1, 0, -2, 0, 1]],
      ["exponential", (x) => 3 * 1.5 ** x, tramo(0, 6, 7), [3, 1.5]],
      ["exponential", (x) => -3 * 1.5 ** x, tramo(0, 6, 7), [-3, 1.5]],
      ["logarithmic", (x) => 2 + 3 * Math.log(x), tramo(1, 9, 9), [2, 3]],
      ["power", (x) => 2 * x ** 1.5, tramo(1, 9, 9), [2, 1.5]],
      ["logistic", (x) => 50 / (1 + 9 * Math.exp(-0.8 * x)), tramo(0, 10, 11), [50, 9, 0.8]],
      ["sine", (x) => 3 * Math.sin(0.5 * x + 1) + 10, tramo(0, 24, 13), [3, 0.5, 1, 10]],
    ];
    for (const [m, f, xs, esperados] of casos) {
      const r = ajuste(puntos(f, xs), m);
      esperados.forEach((e, i) => aprox(r.coeficientes[i], e, 1e-4, `${m} ${i}`));
      aprox(r.r2!, 1, 1e-8, m);
    }
  });
  test("la fórmula escrita la entiende LMath y pasa por donde la calculada", () => {
    const casos: readonly [Modelo, readonly Punto[]][] = [
      ["quadratic", puntos((x) => 0.3 * (x - 2010) ** 2 + 5, tramo(2000, 2020, 11), 0.2)],
      ["exponential", puntos((x) => 4.4 * 1.014 ** (x - 1980), tramo(1980, 2020, 5), 0.05)],
      ["power", puntos((x) => 7 / x ** 2, tramo(1, 9, 9))],
      ["logistic", puntos((x) => 50 / (1 + 9 * Math.exp(-0.8 * x)), tramo(0, 10, 11), 0.2)],
      ["sine", puntos((x) => 9 * Math.sin(0.52 * x - 2) + 15, tramo(1, 12, 12), 0.4)],
      ["logarithmic", puntos((x) => 2 - 3 * Math.log(x), tramo(1, 9, 9), 0.1)],
      ["linear", puntos((x) => 0.000012 * x, tramo(0, 5, 6))],
    ];
    for (const [m, ps] of casos) {
      const r = ajuste(ps, m), f = compilarFuncion(insertarProductoImplicito(normalizarEntrada(r.latex)), "x");
      const ys = ps.map((p) => p[1]), alto = Math.max(...ys) - Math.min(...ys);
      for (const [x] of ps) aprox(Number(f(x)), r.f(x), 1e-3 * alto, `${m} en ${x}: ${r.latex}`);
    }
  });
  test("cuando no se puede, dice por qué", () => {
    igual(ajustarModelo([[1, 2], [1, 3]], "linear"), "vertical");
    igual(ajustarModelo([[0, 2], [1, 3]], "quadratic"), "pocos");
    igual(ajustarModelo([[0, 1], [1, -3]], "exponential"), "positivos");
    igual(ajustarModelo([[0, 1], [1, 3]], "logarithmic"), "positivos");
    igual(ajustarModelo([[-1, 1], [1, 3]], "power"), "positivos");
    igual(ajustarModelo(puntos(() => 4, tramo(0, 5, 6)), "sine"), "sinForma");
  });
  test("una tabla horizontal no tiene R²", () => {
    igual(ajuste(puntos(() => 4, tramo(0, 5, 6)), "linear").r2, null);
  });
  test("el mejor modelo es el de los datos y no el que más parámetros tiene", () => {
    const mejor = (ps: readonly Punto[]) => compararModelos(ps)[0]?.modelo;
    igual(mejor(puntos((x) => 2 * x + 1, tramo(0, 5, 6), 0.05)), "linear");
    igual(mejor(puntos((x) => x * x - 3 * x + 2, tramo(-2, 5, 8), 0.05)), "quadratic");
    igual(mejor(puntos((x) => 3 * 1.5 ** x, tramo(0, 6, 7), 0.05)), "exponential");
    igual(mejor(puntos((x) => 2 + 3 * Math.log(x), tramo(1, 9, 9), 0.03)), "logarithmic");
    igual(mejor(puntos((x) => 2 * x ** 1.5, tramo(1, 9, 9), 0.05)), "power");
    igual(mejor(puntos((x) => 50 / (1 + 9 * Math.exp(-0.8 * x)), tramo(0, 10, 11), 0.1)), "logistic");
    igual(mejor(puntos((x) => 3 * Math.sin(0.5 * x + 1) + 10, tramo(0, 24, 13), 0.1)), "sine");
    igual(mejor([[0, 1], [1, 3]]), "linear");
    igual(mejor([[1, 1], [1, 3]]), undefined);
  });
});

describe("Datos: en el bloque", () => {
  test("el primer ajuste es la ecuación del bloque y los demás se añaden", () => {
    const p = plano("data: (0, 1), (1, 3), (2, 8), (3, 20)\nfit: linear, exponential\nplot: x^2");
    igual(ecuacionesDe(p.source).length, 1);
    igual(p.directivas.trazos.length, 2);
    igual(p.promovida?.ecuacion, `y = ${p.datos!.ajustes[0].latex}`);
  });
  test("con una ecuación escrita, manda ella", () => {
    const p = plano("y = x^2\ndata: (0, 1), (1, 3)\nfit: linear");
    igual(p.promovida, null);
    igual(p.source.trim(), "y = x^2");
    igual(p.directivas.trazos.length, 1);
  });
  test("sin fit quedan los puntos y su tabla", () => {
    const p = plano("data: (1, 2), (2, 3)");
    igual(p.promovida, null);
    igual(fichaAjuste(p.datos!), null);
    assert(tablaDatos(p.datos!).includes("1 & 2"), "la tabla lleva los puntos");
    igual(marcasDatos(p.datos).filter((m) => m.tipo === "dato").length, 2);
  });
  test("los residuos unen cada punto con la curva", () => {
    const { datos } = plano("data: (0, 1), (1, 3.1), (2, 4.9)\nfit: linear, residuals");
    const trazos = marcasDatos(datos).filter((m) => m.tipo === "trazo");
    igual(trazos.length, 3);
    aprox(trazos[1].tipo === "trazo" ? trazos[1].puntos[3] : NaN, datos!.ajustes[0].f(1), 1e-12);
  });
  test("la vista abarca los datos y llega al cero solo si está cerca", () => {
    const cerca = encuadreDatos(plano("data: (1, 2), (5, 9)").datos)!, lejos = encuadreDatos(plano("data: (1980, 4), (2020, 8)").datos)!;
    assert(cerca.domX[0] < 0 && cerca.domX[1] > 5, `${cerca.domX}`);
    assert(lejos.domX[0] > 1900 && lejos.domX[1] > 2020, `${lejos.domX}`);
    const uno = encuadreDatos(plano("data: (3, 3)").datos)!;
    assert(uno.domX[1] > uno.domX[0] && uno.domY[1] > uno.domY[0], "un punto solo también tiene vista");
  });
  test("un modelo imposible y una casilla sin valor explican el motivo", () => {
    const T = t().datos;
    igual(veloDatos(plano("data: (0, 1), (1, -3)\nfit: exponential").datos)?.detalle, T.fallos.mismoSigno);
    igual(veloDatos(plano("data: (0, 1), (1, 3)\nfit: cubic").datos)?.detalle, T.fallos.pocos(T.modelos.cubic, 4));
    igual(veloDatos(plano("data: (0, k)").datos)?.detalle, T.sinPuntos("(0, k)"));
    igual(veloDatos(plano("data: (0, 1), (1, 3)\nfit: linear").datos), null);
  });
  test("el cuadro cuenta la ecuación, los residuos y los pasos", () => {
    const s = seccionesDatos(plano("data: (0, 1), (1, 3.1), (2, 4.9), (3, 7.2), (4, 8.8)\nfit: auto").datos), T = t().datos;
    igual(s[0].prosa, T.modelos.linear);
    for (const titulo of [T.comparacion, T.residuos, t().conica.desarrollo]) assert(s.some((x) => x.prosa === titulo && x.plegable), titulo);
  });
  test("los pasos de la recta y los del logaritmo llevan sus sumas", () => {
    const ps: Punto[] = [[1, 2], [2, 4], [3, 5], [4, 4], [5, 5]];
    const recta = pasosRegresion(ajuste(ps, "linear"), ps), expo = pasosRegresion(ajuste(ps, "exponential"), ps);
    igual(recta.map((p) => p.regla).join(), "sumas,coeficientes,bondad");
    assert(/\\sum xy = 66(?!\d)/.test(recta[0].tex) && /\\sum x\^2 = 55(?!\d)/.test(recta[0].tex), recta[0].tex);
    igual(expo.map((p) => p.regla).join(), "logaritmos,sumas,coeficientes,deshacer,bondad");
  });
  test("solo se ofrecen los modelos que admiten los puntos", () => {
    const posibles = modelosPosibles(plano("data: (0, 1), (1, -3), (2, 8)").datos!).map((m) => m.modelo);
    assert(!posibles.includes("exponential") && !posibles.includes("power") && !posibles.includes("cubic"), posibles.join());
    assert(posibles.includes("linear") && posibles.includes("quadratic"), posibles.join());
    assert(posibles.every((m) => MODELOS.includes(m)), "son modelos de verdad");
  });
});

describe("Datos: menú y herramientas", () => {
  const TABLA = "data:\n1, 2\n2, 3\n3, 5\nfit: linear";
  test("cambiar de modelo reescribe la línea fit y respeta la tabla", () => {
    igual(fijarAjuste(TABLA, ["quadratic"], true), "data:\n1, 2\n2, 3\n3, 5\nfit: quadratic, residuals");
    igual(fijarAjuste(TABLA, [], false), "data:\n1, 2\n2, 3\n3, 5");
  });
  test("quitar los datos se lleva las filas de la tabla", () => {
    igual(directivasEscritas(TABLA).map((d) => d.texto).join("|"), "data:|fit: linear");
    igual(quitarLinea(`${TABLA}\ny = x`, 0), "fit: linear\ny = x");
    igual(quitarLinea(TABLA, 4), "data:\n1, 2\n2, 3\n3, 5");
  });
  test("a la curva ajustada se le puede preguntar como a cualquiera", () => {
    const f = leerFuncion("graph", "data: (0, 1), (1, 3), (2, 5)\nfit: linear");
    aprox(f!.curva.f(4), 9, 1e-9);
    igual(anadirCurvas(TABLA, ["y = x"]), `${TABLA}\nplot: y = x`);
    igual(leer(anadirTangente(TABLA, "2")).directivas.datos!.parejas.length, 3);
  });
  test("la herramienta escribe un bloque que se ajusta solo", () => {
    const h = herramientasDe({ modo: "graph", source: "" }).lista.find((x) => x.id === "ajustarDatos")!;
    const escrito = JSON.stringify(h.aplicar({ d: "(0, 1), (1, 3)" }, { modo: "graph", source: "" } as Parameters<typeof h.aplicar>[1]));
    assert(escrito.includes("data: (0, 1), (1, 3)") && escrito.includes("fit: auto"), escrito);
    igual(h.aplicar({ d: "hola" }, { modo: "graph", source: "" } as Parameters<typeof h.aplicar>[1]), null);
  });
  test("los ejes escriben los años enteros y no repiten etiquetas", () => {
    igual(etiquetasEje([1980, 1990, 2000]).join(), "1980,1990,2000");
    igual(etiquetasEje([500.01, 500.02]).join(), "500.01,500.02");
    igual(etiquetasEje([0, 0.001, 0.002]).join(), "0,1.0e-3,2.0e-3");
    igual(etiquetasEje([0, 200000, 400000]).join(), "0,2.0e+5,4.0e+5");
  });
  test("mil puntos se comparan sin pensarlo", () => {
    const ps = puntos((x) => 3 * Math.sin(0.05 * x) + 10, tramo(0, 500, 1000), 0.3), antes = process.cpuUsage();
    igual(compararModelos(ps)[0].modelo, "sine");
    // CPU y no reloj: la prueba de reproducibilidad escala `performance.now`.
    assert(process.cpuUsage(antes).user / 1000 < 8000, "tarda demasiado");
  });
});
