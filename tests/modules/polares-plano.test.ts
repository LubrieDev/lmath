import { aprox, assert, describe, igual, test } from "../runner";
import { t } from "../../src/i18n";
import { desigualdadPlana } from "../../src/engine/analysis/desigualdadPlana";
import { construirObjeto, expresionPolar } from "../../src/engine/parsing/construirObjeto";
import { leerCurvaPlano } from "../../src/host/analysis/curvasPlano";
import { esDesigualdad, resolverRecta, seccionesRecta, seccionesRegion, variableDeRecta, veloDesigualdades } from "../../src/host/analysis/desigualdadesPlano";
import { esDegenerada, leerConica, type Conica } from "../../src/solver/conica";

const conica = (s: string): Conica | null => { const c = leerConica(s); return c && !esDegenerada(c) ? c : null; };
const ANGULOS = [0.13, 0.71, 1.37, 2.03, 2.9, 3.77, 4.41, 5.23, 6.11];

describe("cónicas en polares", () => {
  /** Las cuentas de r, escritas aparte, dan puntos que tienen que cumplir la ecuación leída. */
  const casos: readonly [string, Conica["clase"], number, (a: number) => number][] = [
    ["r = \\frac{2}{1 + 0.5\\cos\\theta}", "elipse", 0.5, (a) => 2 / (1 + 0.5 * Math.cos(a))],
    ["r = \\frac{4}{1 - \\sin\\theta}", "parabola", 1, (a) => 4 / (1 - Math.sin(a))],
    ["r = \\frac{6}{1 + 2\\cos\\theta}", "hiperbola", 2, (a) => 6 / (1 + 2 * Math.cos(a))],
    ["r = \\frac{-10}{4 - 3\\sin\\theta}", "elipse", 0.75, (a) => -10 / (4 - 3 * Math.sin(a))],
    ["r = \\frac{\\sqrt{3}}{2 + \\sin\\theta}", "elipse", 0.5, (a) => Math.sqrt(3) / (2 + Math.sin(a))],
    ["r = \\frac{4}{1 + \\cos(\\theta - \\frac{\\pi}{4})}", "parabola", 1, (a) => 4 / (1 + Math.cos(a - Math.PI / 4))],
    ["r = \\frac{4\\cos\\theta}{\\sin^2 θ}", "parabola", 1, (a) => 4 * Math.cos(a) / Math.sin(a) ** 2],
    ["r = 2\\cos\\theta - 4\\sin\\theta", "circunferencia", 0, (a) => 2 * Math.cos(a) - 4 * Math.sin(a)],
    ["r = \\cos\\theta + \\sqrt{3}\\sin\\theta", "circunferencia", 0, (a) => Math.cos(a) + Math.sqrt(3) * Math.sin(a)],
    ["r = -3", "circunferencia", 0, () => -3],
  ];
  test("clase, excentricidad y puntos", () => {
    for (const [s, clase, e, radio] of casos) {
      const c = conica(s);
      igual(c?.clase, clase, s);
      aprox(c!.e.n, e, 1e-12, s);
      const [A, B, C, D, E, F] = c!.coeficientes.map((v) => v.n);
      for (const a of ANGULOS) {
        const r = radio(a), x = r * Math.cos(a), y = r * Math.sin(a);
        aprox((A * x * x + B * x * y + C * y * y + D * x + E * y + F) / (Math.abs(A) + Math.abs(C)) / Math.max(1, r * r), 0, 1e-10, `${s} en ${a}:`);
      }
    }
  });
  test("un foco de r = ep/(1 ± e·cos θ) es el polo", () => {
    for (const [s] of casos.slice(0, 6)) assert(conica(s)!.focos.some((f) => Math.hypot(f.x.n, f.y.n) < 1e-12), s);
  });
  test("lo que no es una cónica no se hace pasar por una", () => {
    // La última da una ecuación de segundo grado si solo se mira 1/r al cuadrado.
    for (const s of ["r = 1 + \\cos\\theta", "r = \\cos(2\\theta)", "r = \\theta", "r = 2\\sec\\theta", "r = 0", "r = \\frac{1}{1 + \\cos^2\\theta}", "r = \\frac{1}{3 - \\sqrt{1 + \\cos^2\\theta}}"])
      igual(leerConica(s), null, s);
  });
  test("θ escrita como letra es el argumento de un seno al cuadrado", () => {
    igual(expresionPolar("r = \\sin^2 θ"), expresionPolar("r = \\sin^2 \\theta"));
  });
});

describe("desigualdades en polares", () => {
  const V = 2 * Math.PI, principal = (a: number) => ((a % V) + V) % V;
  const casos: readonly [string, (r: number, a: number) => boolean][] = [
    ["r \\le 2\\cos\\theta", (r, a) => r <= 2 * Math.cos(a)],
    ["1 < r < 2", (r) => r > 1 && r < 2],
    ["-\\frac{\\pi}{4} < \\theta < \\frac{\\pi}{4}", (_, a) => Math.cos(a) > Math.SQRT1_2],
    ["r^2 \\le 4\\cos(2\\theta)", (r, a) => r * r <= 4 * Math.cos(2 * a)],
    ["r < \\theta", (r, a) => r < principal(a)],
    ["r \\ge 1 + \\cos\\theta", (r, a) => r >= 1 + Math.cos(a)],
    ["r \\le 2 {0 \\le \\theta \\le \\pi}", (r, a) => r <= 2 && Math.sin(a) >= 0],
    ["r\\cos\\theta < 1", (r, a) => r * Math.cos(a) < 1],
    ["r < 1 \\lor r > 2", (r) => r < 1 || r > 2],
  ];
  test("cada punto cae donde dice la cuenta hecha en polares", () => {
    let semilla = 7;
    const azar = () => (semilla = (semilla * 48271) % 2147483647) / 2147483647;
    for (const [s, dentro] of casos) {
      const { cumple } = desigualdadPlana(s)!;
      for (let i = 0; i < 300; i++) {
        const r = 3 * azar(), a = V * (azar() - 0.5);
        igual(cumple(r * Math.cos(a), r * Math.sin(a)), dentro(r, a), `${s} en r=${r}, θ=${a}`);
      }
    }
  });
  test("la frontera se dibuja solo con r ≥ 0", () => {
    const [f] = desigualdadPlana("r \\le \\cos(2\\theta)")!.fronteras, o = construirObjeto(f.trazada!, "f");
    igual(o.tipo, "polar");
    if (o.tipo !== "polar") return;
    assert(Number.isNaN(o.p.eval(1.3).x), "ahí cos 2θ < 0");
    aprox(o.p.eval(0.2).x, Math.cos(0.4) * Math.cos(0.2), 1e-12);
    igual(desigualdadPlana("r > -1")!.fronteras.length, 0);
  });
  test("r < 2 es un disco y θ < 1, sola, sigue en la recta numérica", () => {
    igual(variableDeRecta(["r < 2"]), null);
    igual(variableDeRecta(["\\theta < 1"]), "theta");
    igual(veloDesigualdades(["r < 2", "0 < \\theta < 1"]), null);
    igual(veloDesigualdades(["x + r < 2"])?.etiqueta, t().velo.simboloSinValor("r").etiqueta);
  });
  test("los vértices salen exactos, con el polo, o avisan de que puede faltar alguno", () => {
    const de = (...l: string[]) => seccionesRegion(l, [])[0].filas.map((f) => f.prosa ?? f.valor!.replace(/\\left|\\right|[{}]|\\ /g, "")).join(" ");
    igual(de("r \\le 2", "0 < \\theta < \\frac{\\pi}{3}"), "(0,0) (1,\\sqrt3) (2,0)");
    // 1 + cos θ = 3cos θ en cos θ = ½, donde r = 3/2.
    igual(de("r \\le 1 + \\cos\\theta", "r \\le 3\\cos\\theta"), "(0,0) (\\frac34,-\\frac3\\sqrt34) (\\frac34,\\frac3\\sqrt34)");
    igual(de("r \\le 2", "r \\ge 4\\cos\\theta"), "(0,0) (1,-\\sqrt3) (1,\\sqrt3)".slice(6));
    igual(de("r \\le 2", "y \\ge x"), "(-\\sqrt2,-\\sqrt2) (\\sqrt2,\\sqrt2)");
    assert(de("r \\le \\sin(3\\theta)", "r \\ge \\frac{1}{2}").startsWith("\\approx "), "sin forma con raíces, ≈");
    igual(de("r \\le 1 + \\cos\\theta", "y \\ge x"), t().desigualdad.verticesParcial);
    igual(de("y \\le \\sin x", "x^2 + y^2 \\le 4"), t().desigualdad.verticesParcial);
  });
});

describe("desigualdades en plot: y números aproximados", () => {
  test("una zona en plot: no se lee como función ni como cónica", () => {
    for (const s of ["y < x^2", "r \\le 2", "x^2 + y^2 \\le 4"]) {
      assert(esDesigualdad(s), s);
      const c = leerCurvaPlano(s);
      igual([c.expr, c.curva, c.conica].join(), ",,", s);
    }
  });
  test("un extremo numérico lleva ≈ y uno exacto no", () => {
    const de = (l: string) => seccionesRecta(resolverRecta([l], "x"), [l])[0].filas.map((f) => f.valor).join(" ; ");
    igual(de("x^5 - x - 1 < 0"), "x\\in \\left(-\\infty,\\ {\\approx}1.1673\\right) ; x< {\\approx}1.1673");
    assert(!de("x^2 < 2").includes("approx"), de("x^2 < 2"));
  });
});
