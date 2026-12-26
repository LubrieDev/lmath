import { describe, test, igual, assert as afirmar } from "../runner";
import { dividirEcuaciones } from "../../src/engine/parsing/dividirEcuaciones";
import { esPorTrozos, leerTrozos, trozoEn, type FuncionATrozos } from "../../src/engine/parsing/trozos";
import { corteEn, esContinua, funcionDeTrozos, puntosDeCorte } from "../../src/engine/analysis/trozosCurva";
import { curvaDeTrozos, exprDerivableEn } from "../../src/solver/curvaTrozos";
import { puntosDeCurva } from "../../src/solver/puntosCurva";
import { separarEstilosLinea } from "../../src/engine/parsing/estiloLinea";
import { separarParametros, sustituirParametros } from "../../src/engine/parsing/parametros";
import { separarDirectivas } from "../../src/engine/parsing/directivas";
import { construirObjetosEscena } from "../../src/engine/app/composicion";
import { bloqueALatex } from "../../src/algebra/latex";
import { clasificarBloque } from "../../src/host/analysis/clasificacion";
import { marcasDePuntos, medirArea } from "../../src/host/analysis/preguntasCurva";
import { seccionesTrozos } from "../../src/host/analysis/trozosPlano";
import { leerCurvaPlano } from "../../src/host/analysis/curvasPlano";

const assert = (condicion: boolean, detalle = "no se cumple"): void => afirmar(condicion, detalle);
const cases = (...filas: string[]) => `f(x) = \\begin{cases} ${filas.join(" \\\\ ")} \\end{cases}`;
const leer = (source: string): FuncionATrozos => {
  const [ec] = dividirEcuaciones(source), F = leerTrozos(ec);
  if ("ilegible" in F) throw new Error(`ilegible: ${F.ilegible}`);
  return F;
};
const tramos = (condicion: string): string => leer(cases(`1 & ${condicion}`)).trozos[0].tramos
  .map((t) => `${t.cierraMin ? "[" : "("}${t.min},${t.max}${t.cierraMax ? "]" : ")"}`).join("U");
const rasgos = { sistema: false, derivada: false, integral: false };
const velo = (source: string) => clasificarBloque(dividirEcuaciones(source), rasgos, source)?.detalle ?? null;

describe("trozos · qué es una función a trozos y qué un sistema", () => {
  test("detrás de un igual es una sola ecuación, en una línea o en varias", () => {
    for (const s of [cases("x^2 & x < 0", "x & x \\ge 0"), "f(x) = \\begin{cases}\n  x^2 & x < 0 \\\\[1ex]\n  x & x \\ge 0\n\\end{cases}",
      "f(x) = \\left\\{\\begin{array}{ll} x^2 & x < 0 \\\\ x & x \\ge 0 \\end{array}\\right.", "\\begin{cases} x^2 & x < 0 \\\\ x & x \\ge 0 \\end{cases}",
      "f(x) = \\begin{dcases} x^2, & x < 0 \\\\ x, & x \\ge 0 \\end{dcases}", "f(x) = \\begin{cases}\nx^2 & x < 0\nx & x \\ge 0\n\\end{cases}"]) {
      const ecs = dividirEcuaciones(s);
      igual(ecs.length, 1, s); assert(esPorTrozos(ecs[0]), s); igual(leer(s).cortes.join(), "0", s);
    }
  });
  test("los sistemas siguen siendo sistemas", () => {
    igual(dividirEcuaciones("\\begin{cases} x+y=2 \\\\ x-y=0 \\end{cases}").join("|"), "x+y=2|x-y=0");
    igual(dividirEcuaciones("\\begin{cases}\\begin{aligned}x+y&=2\\\\[1.5ex]x-y&=0\\end{aligned}\\end{cases}").join("|"), "x+y=2|x-y=0");
    igual(dividirEcuaciones("\\begin{cases} x + y &= 2 \\\\ x - y &= 0 \\end{cases}").length, 2);
    igual(dividirEcuaciones("\\begin{cases} y & > x \\\\ y & < 2 \\end{cases}").length, 2);
  });
  test("convive con parámetros, estilos y otras curvas", () => {
    const { parametros, source } = separarParametros(`a = 2\n${cases("a x & \\text{if } x < a", "a^2 & \\text{otherwise}")}`);
    const F = leer(sustituirParametros(source, parametros));
    igual(F.cortes.join(), "2"); igual(funcionDeTrozos(F).eval(1), 2); igual(funcionDeTrozos(F).eval(7), 4);
    const e = separarEstilosLinea("f(x) = \\begin{cases}\n x & x<0 \\\\\n 1 & x \\ge 0\n\\end{cases} [red, thick]");
    igual(e.estilos.length, 1); igual(e.estilos[0]?.color, 4);
    igual(separarDirectivas(`x\nplot: ${cases("x & x<0", "1 & x>0")}`).directivas.trazos.length, 1);
  });
});

describe("trozos · condiciones", () => {
  const casos: [string, string][] = [
    ["x < 0", "(-Infinity,0)"], ["0 \\le x < 2", "[0,2)"], ["x = 2", "[2,2]"], ["x \\ne 1", "(-Infinity,1)U(1,Infinity)"], ["\\text{if } x \\geq \\pi", `[${Math.PI},Infinity)`],
    ["\\text{si $x<3$}", "(-Infinity,3)"], ["|x| \\le 1", "[-1,1]"], ["\\left|x-2\\right| > 1", "(-Infinity,1)U(3,Infinity)"], ["2x + 1 < 5", "(-Infinity,2)"], ["-x < 1", "(-1,Infinity)"],
    ["x < -1 \\text{ or } x > 1", "(-Infinity,-1)U(1,Infinity)"], ["x > 0 \\text{ y } x \\le 4", "(0,4]"], ["x > 0, x < 1", "(0,1)"], ["x \\in [0, 1)", "[0,1)"], ["x \\in (-\\infty, 0] \\cup (2, 3)", "(-Infinity,0]U(2,3)"],
    ["x \\in \\mathbb{R} \\setminus \\{0\\}", "(-Infinity,0)U(0,Infinity)"], ["3 > x \\ge 1", "[1,3)"], ["\\text{en otro caso}", "(-Infinity,Infinity)"], ["\\frac{1}{2} \\leq x", "[0.5,Infinity)"], ["x\\in\\left]0,1\\right[", "(0,1)"],
  ];
  for (const [c, esperado] of casos) test(c, () => igual(tramos(c), esperado));
  test("sin «&», la condición se reconoce igual", () => {
    igual(leer(cases("x^2, x < 0", "x \\text{ if } x \\ge 0")).cortes.join(), "0");
    igual(leer(cases("x^2 \\quad x < 0", "3 {x \\ge 0}")).cortes.join(), "0");
  });
  test("lo que no se entiende se dice y no se dibuja", () => {
    for (const c of ["\\text{if x is rational}", "x \\in \\mathbb{Q}", "x < a", "x^2 < 4", "y < 0"]) assert("ilegible" in leerTrozos(dividirEcuaciones(cases(`1 & ${c}`))[0]), c);
    assert(velo(cases("1 & x < a", "2 & x > 1"))?.includes("x < a") === true);
    assert(velo("r = \\begin{cases} 1 & x < 0 \\end{cases}") !== null);
    assert(velo(cases("1 & x < 0 \\text{ and } x > 1")) !== null);
    assert(velo(cases("\\alpha x & x < 0", "2 & x \\ge 0"))?.includes("\\alpha") === true);
    igual(velo(cases("x^2 & x < 0", "\\sqrt{x} & x \\geq 0")), null);
  });
  test("fuera de _graph se avisa", () => {
    for (const r of [{ ...rasgos, sistema: true }, { ...rasgos, derivada: true }]) assert(clasificarBloque(dividirEcuaciones(cases("1 & x<0")), r, "") !== null);
  });
});

describe("trozos · la función", () => {
  test("el signo decide en qué trozo cae el corte, y gana la primera fila", () => {
    igual(funcionDeTrozos(leer(cases("1 & x < 0", "2 & x \\ge 0"))).eval(0), 2);
    igual(funcionDeTrozos(leer(cases("1 & x \\le 0", "2 & x \\ge 0"))).eval(0), 1);
    igual(leer(cases("1 & x \\le 0", "2 & x \\ge 0")).repetidos.length, 1);
    assert(Number.isNaN(funcionDeTrozos(leer(cases("1 & x < 0", "2 & x > 0"))).eval(0)));
    igual(trozoEn(leer(cases("1 & x<0", "2 & 0<x<1", "3 & \\text{otherwise}")), 0)?.expr, "3");
  });
  test("puntos llenos y huecos", () => {
    const p = (s: string) => puntosDeCorte(leer(s)).map(({ punto, hueco }) => `${hueco ? "o" : "*"}${punto.x},${punto.y}`).join(" ");
    igual(p(cases("x^2 & x < 1", "3 & x \\ge 1")), "o1,1 *1,3");
    igual(p(cases("x^2 & x < 1", "x & x \\ge 1")), "");
    igual(p(cases("x & x \\ne 2", "5 & x = 2")), "o2,2 *2,5");
    igual(p(cases("\\frac{1}{x} & x < 0", "x+1 & x \\ge 0")), "*0,1");
    igual(p(cases("\\frac{\\sin x}{x} & x \\ne 0", "1 & x = 0")), "");
    igual(p(cases("\\lfloor x \\rfloor & x < 1", "0 & x \\ge 1")), "");
  });
  test("continuidad", () => {
    const en = (s: string, x: number) => corteEn(leer(s), x);
    assert(esContinua(en(cases("\\sqrt{-x} & x<0", "\\sqrt{x} & x \\ge 0"), 0)));
    igual(en(cases("\\frac{1}{x} & x<0", "\\ln x & x > 0"), 0).izquierda?.limite, -Infinity);
    igual(en(cases("\\frac{1}{x} & x<0", "\\ln x & x > 0"), 0).derecha?.limite, -Infinity);
    assert(Number.isNaN(en(cases("\\sin(1/x) & x<0", "x & x \\ge 0"), 0).izquierda!.limite));
  });
  test("raíces y extremos, también en los cortes, sin inventar los del salto", () => {
    const { raices, extremos } = puntosDeCurva(curvaDeTrozos(leer(cases("-x & x<0", "x & x \\ge 0"))), [-5, 5]);
    igual(raices.join(), "0"); igual(extremos.map((v) => `${v.tipo}${v.x}`).join(), "min0");
    const salto = puntosDeCurva(curvaDeTrozos(leer(cases("-1 & x<0", "1 & x \\ge 0"))), [-5, 5]);
    igual(salto.raices.length + salto.extremos.length, 0);
    igual(puntosDeCurva(curvaDeTrozos(leer(cases("x-1 & x<1", "2 & x \\ge 1"))), [-5, 5]).raices.length, 0);
  });
  test("una raíz que también es extremo se rotula una vez", () => {
    const curva = leerCurvaPlano("y=x^2-0").curva!;
    igual(marcasDePuntos(curva, new Set(["roots", "extrema"]), [-5, 5]).length, 1);
    igual(marcasDePuntos(curva, new Set(["roots"]), [-5, 5]).length, 1);
  });
  test("tangente solo donde es derivable", () => {
    const F = leer(cases("x^2 & x \\le 1", "2x-1 & 1 < x < 3", "0 & x \\ge 3"));
    assert(exprDerivableEn(F, 1) !== ""); igual(exprDerivableEn(F, 3), ""); igual(exprDerivableEn(F, 0), "x^2");
    igual(exprDerivableEn(leer(cases("-x & x<0", "x & x \\ge 0")), 0), "");
  });
  test("el área suma los trozos", () => {
    const { area } = medirArea(leerCurvaPlano(dividirEcuaciones(cases("x^2 & x < 1", "3 & x \\ge 1"))[0]).curva!, 0, 2);
    assert(area !== null && Math.abs(area - 10 / 3) < 1e-9, String(area));
  });
  test("se traza sin raya en el salto", () => {
    const [ec] = dividirEcuaciones(cases("x^2 & x < 1", "3 & x \\ge 1")), [o] = construirObjetosEscena(ec);
    const vp = { domX: [-4, 4], domY: [-4, 4], anchoPx: 800, altoPx: 800 } as unknown as Parameters<typeof o.proveedor.geometria>[0];
    const g = o.proveedor.geometria(vp, { errorPx: 0.5, pasada: "final" } as unknown as Parameters<typeof o.proveedor.geometria>[1]);
    let max = 0, xMax = -9;
    for (const { puntos } of g.ramas) for (let i = 2; i < puntos.length; i += 2) { max = Math.max(max, Math.abs(puntos[i + 1] - puntos[i - 1]) - 20 * Math.abs(puntos[i] - puntos[i - 2])); xMax = Math.max(xMax, puntos[i]); }
    assert(max < 0.5, String(max)); assert(xMax > 3.9); igual(g.puntosSueltos?.length, 2);
    igual(o.lectorY?.(1), 3);
  });
});

describe("trozos · fórmula y panel", () => {
  test("la fórmula conserva < y ≤", () => {
    const tex = bloqueALatex(dividirEcuaciones(cases("x^2 & \\text{if } x < 0", "x/2 & 0 <= x")));
    assert(tex.includes("\\begin{cases}") && tex.includes("\\text{if } x < 0") && tex.includes("0 \\le") && tex.startsWith("f"), tex);
  });
  test("el panel cuenta el dominio, el salto y el choque", () => {
    const texto = JSON.stringify(seccionesTrozos(leer(cases("x^2 & x \\le 1", "3 & 1 \\le x < 4"))));
    assert(texto.includes("(-\\\\infty") && texto.includes("lim") && texto.includes("filas 1 y 2") || texto.includes("rows 1 and 2"), texto);
  });
});
