// ─────────────────────────────────────────────
// tests · Lo que una curva tiene en un solo punto
// ─────────────────────────────────────────────
//
// Puntos singulares, huecos y ecuaciones sin curva. Los valores esperados están sacados a mano o con
// fórmulas que no usan el resolvedor: el cambio de coordenadas de un caso conocido, el corte de dos
// rectas y el de una recta con una circunferencia.

import { describe, test, assert, igual, aprox } from "../runner";
import { TOL_FINAL, TOL_INT } from "./comun";
import { singularesDe, type ClaseSingular } from "../../src/math/singulares";
import { huecosDe } from "../../src/solver/huecos";
import { alcanceDe } from "../../src/solver/alcanceEcuacion";
import { clasificarBloque, exprExplicita } from "../../src/host/analysis/clasificacion";
import { lineasHuecos, lineasImplicita, lineasResumen } from "../../src/host/analysis/lineasAnalisis";
import { notablesDeImplicita } from "../../src/math/notablesImplicita";
import { normalizarEntrada } from "../../src/algebra/parser";
import { compilarFuncion } from "../../src/algebra/evaluador";
import { construirObjetosEscena } from "../../src/engine/app/composicion";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import { mismaConstante } from "../../src/expresiones/constantes";
import { analizarFuncion } from "../../src/solver/analisis";
import { fijarIdioma } from "../../src/i18n";

type Esperado = readonly [number, number, ClaseSingular];
const R2 = Math.SQRT2, R3 = Math.sqrt(3), R5 = Math.sqrt(5);

function azar(semilla: number): () => number {
  let s = semilla;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}
const entero = (r: () => number, m: number): number => Math.floor(r() * (2 * m + 1)) - m;

function comprobar(ecuacion: string, esperados: readonly Esperado[]): void {
  const r = singularesDe(ecuacion);
  assert(r !== null, `${ecuacion}: sin respuesta`);
  const hallados = r!.puntos.map((p) => `(${p.solucion.x.toFixed(6)}, ${p.solucion.y.toFixed(6)}) ${p.clase}`).join("  ");
  assert(r!.completo, `${ecuacion}: incompleto`);
  igual(r!.puntos.length, esperados.length, `${ecuacion}: ${hallados}`);
  for (const [x, y, clase] of esperados)
    assert(r!.puntos.some((p) => Math.hypot(p.solucion.x - x, p.solucion.y - y) < 1e-7 && p.clase === clase), `${ecuacion}: falta (${x}, ${y}) ${clase} en ${hallados}`);
}

describe("puntos singulares de una curva polinómica", () => {
  const casos: readonly (readonly [string, readonly Esperado[]])[] = [
    ["x^2-y^2=0", [[0, 0, "cruce"]]],
    ["x^2+y^2=0", [[0, 0, "aislado"]]],
    ["y^2=x^2(x+1)", [[0, 0, "cruce"]]],
    ["y^2=x^2(x-1)", [[0, 0, "aislado"]]],
    ["y^2=x^3", [[0, 0, "pico"]]],
    ["y^2=x^5", [[0, 0, "pico"]]],
    ["y^2=x^4", [[0, 0, "multiple"]]],
    ["x^3+y^3=3xy", [[0, 0, "cruce"]]],
    ["(x^2+y^2)^2=8(x^2-y^2)", [[0, 0, "cruce"]]],
    ["(x^2+y^2+2x)^2=4(x^2+y^2)", [[0, 0, "pico"]]],
    ["(x^2+y^2-1)(x-1)=0", [[1, 0, "multiple"]]],
    ["(x^2+y^2-1)(x^2+y^2-1.1)=0", []],
    ["x^2+y^2=25", []],
    ["(x^2+y^2-4)^2=0", []],
    ["y^2=(x^2-2)^2", [[R2, 0, "cruce"], [-R2, 0, "cruce"]]],
    ["(x^2-3)^2+(y^2-5)^2=0", [[R3, R5, "aislado"], [R3, -R5, "aislado"], [-R3, R5, "aislado"], [-R3, -R5, "aislado"]]],
    ["(y-x^2)(x-y^2)=0", [[0, 0, "cruce"], [1, 1, "cruce"]]],
    ["xy(x-y)=0", [[0, 0, "cruce"]]],
    ["\\frac{y^2-x^2}{x}=0", []],
    ["x^2(x-1)=y^2 {x \\geq 0.5}", []],
  ];
  for (const [ecuacion, esperados] of casos) test(ecuacion, () => comprobar(ecuacion, esperados));

  test("cambiar de coordenadas mueve el punto y no su clase", () => {
    const r = azar(20261224);
    const germenes: readonly (readonly [(u: string, v: string) => string, ClaseSingular])[] = [
      [(u, v) => `${v}^2=${u}^2(${u}+1)`, "cruce"], [(u, v) => `${v}^2=${u}^3`, "pico"],
      [(u, v) => `${v}^2=${u}^2(${u}-1)`, "aislado"], [(u, v) => `${v}^2=${u}^4`, "multiple"],
    ];
    for (let i = 0; i < 32; i++) {
      const [a, b, c, d, e, f] = [entero(r, 3), entero(r, 3), entero(r, 3), entero(r, 3), entero(r, 5), entero(r, 5)], det = a * d - b * c;
      if (det === 0) continue;
      const lineal = (p: number, q: number, k: number): string => `((${p})x+(${q})y+(${k}))`;
      const [germen, clase] = germenes[i % germenes.length];
      comprobar(germen(lineal(a, b, e), lineal(c, d, f)), [[(b * f - d * e) / det, (c * e - a * f) / det, clase]]);
    }
  });

  test("dos rectas y una circunferencia se cruzan donde dice la geometría", () => {
    const r = azar(77);
    let probados = 0;
    for (let i = 0; i < 40; i++) {
      const [a, b, c, d, e, f, h, k, q] = [3, 3, 4, 3, 3, 4, 2, 2, 3].map((m) => entero(r, m)), radio2 = Math.abs(q) + 1, det = a * e - b * d;
      if (det === 0) continue;
      const puntos: [number, number][] = [[(b * f - c * e) / det, (c * d - a * f) / det]];
      let limpio = Math.abs((puntos[0][0] - h) ** 2 + (puntos[0][1] - k) ** 2 - radio2) > 1e-9;
      for (const [A, B, C] of [[a, b, c], [d, e, f]]) {
        const n = A * A + B * B, s = (A * h + B * k + C) / n, resto = radio2 / n - s * s;
        if (Math.abs(resto) < 1e-9) limpio = false;
        if (resto > 0) for (const t of [Math.sqrt(resto), -Math.sqrt(resto)]) puntos.push([h - A * s - B * t, k - B * s + A * t]);
      }
      if (!limpio) continue;
      probados++;
      comprobar(`((${a})x+(${b})y+(${c}))((${d})x+(${e})y+(${f}))((x-(${h}))^2+(y-(${k}))^2-${radio2})=0`, puntos.map(([x, y]) => [x, y, "cruce"] as const));
    }
    assert(probados > 20, `solo ${probados} casos`);
  });
});

const huecos = (y: string) => huecosDe(exprExplicita([`y=${y}`], false)!, [-10.3, 10.7])!;

describe("huecos de una función", () => {
  const casos: readonly (readonly [string, readonly (readonly [number, number])[], (string | null)?])[] = [
    ["\\frac{x^2-1}{x-1}", [[1, 2]], "1,2"], ["\\frac{\\sin x}{x}", [[0, 1]], "0,1"], ["\\frac{x^3-8}{x-2}", [[2, 12]], "2,12"],
    ["\\frac{x-1}{x^2-1}", [[1, 0.5]], "1,\\frac{1}{2}"], ["\\frac{x^2-2}{x-\\sqrt{2}}", [[R2, 2 * R2]], "\\sqrt{2},2\\sqrt{2}"],
    ["\\frac{x^4-5x^2+6}{x^2-2}", [[-R2, -1], [R2, -1]], "-\\sqrt{2},-1"], ["\\frac{1-\\cos x}{x^2}", [[0, 0.5]]], ["\\frac{x-1}{\\ln x}", [[1, 1]]],
    ["\\frac{x}{\\sqrt{x}}", [[0, 0]]], ["\\frac{1}{\\frac{1}{x}}", [[0, 0]]], ["e^{-1/x^2}", [[0, 0]]], ["x\\sin(1/x)", [[0, 0]]],
    ["\\frac{x^3-3x+1}{x^3-3x+1}", [[2 * Math.cos(2 * Math.PI / 9), 1], [2 * Math.cos(4 * Math.PI / 9), 1], [2 * Math.cos(8 * Math.PI / 9), 1]], null],
    ["\\frac{1}{x}", []], ["\\frac{|x|}{x}", []], ["\\sin(1/x)", []], ["e^{1/x}", []], ["\\tan x", []], ["\\sec x", []], ["\\frac{x^2-1}{(x-1)^2}", []], ["x^2", []],
  ];
  for (const [y, esperados, primero] of casos) test(`y=${y}`, () => {
    const { puntos } = huecos(y);
    igual(puntos.length, esperados.length, puntos.map((p) => `(${p.x}, ${p.y})`).join(" "));
    for (const [x, v] of esperados) assert(puntos.some((p) => Math.abs(p.x - x) < 1e-7 && Math.abs(p.y - v) < 1e-5), `falta (${x}, ${v})`);
    if (primero !== undefined) igual(puntos[0].tex?.join() ?? null, primero);
  });

  test("tan x · cot x tiene uno en cada múltiplo de π/2", () => {
    const { puntos, completo } = huecos("\\tan x\\cot x");
    igual(puntos.length, 13);
    igual(completo, false);
    for (const { x, y } of puntos) { aprox(x / (Math.PI / 2), Math.round(x / (Math.PI / 2)), 1e-9); aprox(y, 1, 1e-5); }
  });

  test("al cancelar un factor el hueco queda en la recta que se ve", () => {
    const r = azar(5);
    for (let i = 0; i < 30; i++) {
      const [a, m, b, d] = [entero(r, 6), entero(r, 4), entero(r, 5), 1 + Math.floor(r() * 4)], cero = a / d;
      const { puntos } = huecos(`\\frac{(${d}x-(${a}))((${m})x+(${b}))}{${d}x-(${a})}`);
      igual(puntos.length, 1);
      aprox(puntos[0].x, cero, 1e-12);
      aprox(puntos[0].y, m * cero + b, 1e-12);
    }
  });

  test("el panel dice el punto y si la búsqueda es parcial", () => {
    fijarIdioma("es");
    const lineas = (y: string): string[] => lineasHuecos(exprExplicita([`y=${y}`], false)!);
    igual(lineas("\\frac{x^2-1}{x-1}").join("|"), "Hueco: $\\left(1,\\ 2\\right)$, ahí la función no está definida");
    igual(lineas("x^2").length, 0);
    igual(lineas("\\tan(40x)").join(), "Hay puntos notables que el motor no ha podido determinar.");
  });
});

describe("ecuaciones que no dibujan una curva", () => {
  const casos: readonly (readonly [string, string])[] = [
    ["x=x", "todo sí"], ["(x-x)y=0", "todo sí"], ["(x+y)^2=x^2+2xy+y^2", "todo sí"], ["0=0", "todo sí"],
    ["\\sin^2x+\\cos^2x=1", "todo no"], ["\\frac{x}{x}=1", "todo no"], ["\\sqrt{x^2}=|x|", "todo no"],
    ["x=x+1", "ninguno sí"], ["1=2", "ninguno sí"], ["x^2+y^2=-1", "ninguno sí"], ["(xy-1)^2+x^2=0", "ninguno sí"], ["x^4+y^4+1=0", "ninguno sí"],
    ["\\sin(x)^2+\\cos(x)^2=2", "ninguno no"],
    ["x=y", "curva"], ["x^2+y^2=0", "curva"], ["(x-y)^2=0", "curva"], ["x^2+y^2=10^{-6}", "curva"], ["10^{-14}xy=0", "curva"], ["x+10^{-13}y=x", "curva"],
    ["x^2+y^2+2x+2y+2=0", "curva"], ["x^2+y^2+2x+2y+2.0001=0", "ninguno sí"],
  ];
  for (const [ecuacion, esperado] of casos) test(ecuacion, () => {
    const a = alcanceDe(ecuacion);
    igual(a ? `${a.clase} ${a.demostrado ? "sí" : "no"}` : "curva", esperado);
  });

  test("el bloque lo explica con un velo, y no toca las curvas", () => {
    fijarIdioma("es");
    const velo = (ec: string) => clasificarBloque([ec], { sistema: false, derivada: false, integral: false }, ec)?.etiqueta ?? null;
    igual(velo("x=x"), "Todo el plano");
    igual(velo("x^2+y^2=-1"), "Ningún punto");
    igual(velo("x^2+y^2=1"), null);
  });
});

describe("puntos sueltos en el plano", () => {
  const vp = crearViewport([-5, 5], [-4, 4], 500, 400, 1);
  const pintar = (fuente: string, tolerancia = TOL_FINAL) => construirObjetosEscena(fuente)[0].proveedor.geometria(vp, tolerancia);

  test("el punto aislado y el hueco se dibujan; el cruce es un punto notable", () => {
    igual(JSON.stringify(pintar("x^2+y^2=0").puntosSueltos), JSON.stringify([{ punto: { x: 0, y: 0 }, hueco: false }]));
    igual(JSON.stringify(pintar("y=\\frac{x^2-1}{x-1}").puntosSueltos), JSON.stringify([{ punto: { x: 1, y: 2 }, hueco: true }]));
    assert(pintar("x^2-y^2=0").puntosNotables.some((p) => p.tipo === "otro" && p.punto.x === 0 && p.punto.y === 0), "falta el cruce");
  });
  test("durante un gesto se conservan los de la última pasada final", () => {
    const { proveedor } = construirObjetosEscena("x^2+y^2=0")[0];
    igual(proveedor.geometria(vp, TOL_INT).puntosSueltos?.length ?? 0, 0);
    proveedor.geometria(vp, TOL_FINAL);
    igual(proveedor.geometria(vp, TOL_INT).puntosSueltos?.length, 1);
  });
  test("una raíz que cae en un hueco no se marca", () => {
    const g = pintar("y=\\frac{x^2}{x}");
    igual(g.puntosSueltos?.length, 1);
    assert(!g.puntosNotables.some((p) => Math.hypot(p.punto.x, p.punto.y) < 1e-3), "marcada en (0, 0)");
  });
  test("con la función acotada, el hueco de fuera no aparece", () => {
    igual(pintar("y=\\frac{x^2-1}{x-1} {x \\geq 3}").puntosSueltos?.length ?? 0, 0);
  });
});

describe("resumen de una curva con puntos singulares", () => {
  test("nombra el punto con su forma exacta", () => {
    fijarIdioma("es");
    const lineas = (ec: string): string => lineasImplicita(notablesDeImplicita(ec)!, false).join("|");
    assert(lineas("y^2=x^3").includes("Pico: $\\left(0,\\ 0\\right)$"), lineas("y^2=x^3"));
    assert(lineas("y^2=(x^2-2)^2").includes("Cruce de la curva consigo misma: $\\left(\\sqrt{2},\\ 0\\right)$"), lineas("y^2=(x^2-2)^2"));
    assert(!/Cruce|Pico|aislado|singular/.test(lineas("x^2+y^2=25")), lineas("x^2+y^2=25"));
  });
});

describe("coordenadas de los extremos y del corte con el eje y", () => {
  const casos: readonly (readonly [string, string, readonly string[]])[] = [
    ["3x^2-x", "0", ["\\frac{1}{6},-\\frac{1}{12}"]],
    ["x^3-4x", "0", ["-\\frac{2\\sqrt{3}}{3},\\frac{16\\sqrt{3}}{9}", "\\frac{2\\sqrt{3}}{3},-\\frac{16\\sqrt{3}}{9}"]],
    ["|x-\\frac{1}{3}|", "\\frac{1}{3}", ["\\frac{1}{3},0"]], ["|x^2-2|", "2", ["-\\sqrt{2},0", "0,2", "\\sqrt{2},0"]],
    ["xe^{-x}", "0", ["1,\\frac{1}{e}"]], ["x\\ln x", "", ["\\frac{1}{e},-\\frac{1}{e}"]], ["\\sqrt{x^2+2}", "\\sqrt{2}", ["0,\\sqrt{2}"]],
    ["\\frac{x^2+1}{x-1}", "-1", ["1 - \\sqrt{2},2 - 2\\sqrt{2}", "1 + \\sqrt{2},2 + 2\\sqrt{2}"]],
    ["2^x-x", "1", ["≈0.5288,0.9139"]], ["x^4-3x^3+x", "0", ["≈-0.3124,-0.2114", "≈0.3641,0.2369", "≈2.1983,-6.3184"]],
    ["\\cos x+\\frac{x}{2} {-1 \\leq x}", "", []],
  ];
  for (const [y, corte, extremos] of casos) test(`y=${y}`, () => {
    fijarIdioma("es");
    const expr = exprExplicita([`y=${y}`], false);
    if (expr === null) return igual(extremos.length, 0);
    const g = compilarFuncion(expr, "x"), f = (x: number): number => { const v: unknown = g(x); return typeof v === "number" ? v : NaN; };
    const lineas = lineasResumen(analizarFuncion(f), f(0), false, false, undefined, expr);
    const pares = (inicio: string): string[] => lineas.filter((l) => l.startsWith(inicio)).map((l) => (l.includes("\\approx") ? "≈" : "") + (/\\left\((.*)\\right\)/.exec(l)?.[1] ?? "").replace(",\\ ", ","));
    igual(pares("Vértice").join(" "), extremos.join(" "));
    igual(pares("Intersección").join(), corte === "" ? "" : `0,${corte}`);
  });

  test("una constante solo se sustituye por otra si se demuestra", () => {
    for (const [a, b] of [["abs(-1/3)", "1/3"], ["cos(pi/6)", "sqrt(3)/2"], ["exp(-1)", "1/e"], ["log(8,2)", "3"], ["atan(1)", "pi/4"], ["sin(-7*pi/6)", "1/2"], ["asin(-1/2)", "-pi/6"]] as const)
      assert(mismaConstante(a, b), `${a} = ${b}`);
    for (const [a, b] of [["cos(0.5235987755982)", "sqrt(3)/2"], ["abs(-0.3333333333333)", "1/3"], ["sin(3.1415926535897)", "0"], ["sqrt(2)", "1.4142135623731"]] as const)
      assert(!mismaConstante(a, b), `${a} no es ${b}`);
  });
});

describe("potencia de una función con el argumento pegado", () => {
  const casos: readonly (readonly [string, (x: number) => number])[] = [
    ["\\sin^2x", (x) => Math.sin(x) ** 2], ["\\sin^2 2x", (x) => Math.sin(2 * x) ** 2], ["\\cos^{2}2x", (x) => Math.cos(2 * x) ** 2],
    ["\\sin^10x", (x) => Math.sin(x) ** 10], ["\\sin^2x\\cos x", (x) => Math.sin(x) ** 2 * Math.cos(x)], ["x\\tan^3x", (x) => x * Math.tan(x) ** 3],
    ["\\sin^{-1}x", (x) => Math.asin(x)], ["\\sin^2(x)+1", (x) => Math.sin(x) ** 2 + 1],
  ];
  for (const [fuente, valor] of casos) test(fuente, () => {
    const f = compilarFuncion(exprExplicita([`y=${fuente}`], false) ?? normalizarEntrada(fuente), "x");
    for (const x of [-0.83, -0.317, 0.219, 0.71]) aprox(f(x) as number, valor(x), 1e-12);
  });
});
