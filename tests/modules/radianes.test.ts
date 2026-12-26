import { aprox, assert, describe, igual, test } from "../runner";
import { compilarExpresion, derivadaLatex, derivarEcuacion, exprALatex, normalizarEntrada } from "../../src/CAS/api-legado";
import { leerEntradaSimbolica } from "../../src/CAS/api";
import type { Expresion } from "../../src/CAS/nucleo/expresion";
import { calcularLinea } from "../../src/cuaderno/tarjeta";
import { leer } from "../../src/expresiones/arbol";
import { latex } from "../../src/expresiones/escribir";
import { evaluar } from "../../src/expresiones/evaluar";
import { conCoordenadasExactas } from "../../src/host/cas/formasExactas";
import { calcularCASHost } from "../../src/host/cas/calcular";
import { validarResultadoCASHost } from "../../src/host/cas/contrato";
import { limiteExacto } from "../../src/solver/limiteExacto";

const motor = (tex: string, x = 0): number => Number(compilarExpresion(normalizarEntrada(tex))({ x }));
const algebra = (tex: string, x = 0): number => evaluar(leer(tex).e, { x });
const G = Math.PI / 180;
const FUNCIONES: Readonly<Record<string, (x: number) => number>> = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: (x) => 1 / Math.cos(x), sqrt: Math.sqrt };
function valor(e: Expresion): number {
  switch (e.clase) {
    case "literal": return e.numero.clase === "racional" ? Number(e.numero.valor.n) / Number(e.numero.valor.d) : NaN;
    case "constante": return e.nombre === "pi" ? Math.PI : NaN;
    case "suma": return e.sumandos.reduce((a, x) => a + valor(x), 0);
    case "producto": return e.factores.reduce((a, x) => a * valor(x), 1);
    case "potencia": return valor(e.base) ** valor(e.exponente);
    case "aplicacion": return FUNCIONES[e.funcion]?.(valor(e.args[0])) ?? NaN;
    default: return NaN;
  }
}
const nucleo = (tex: string): number => valor(leerEntradaSimbolica(tex, "lmath")!.expresion);

describe("grados y radianes · los lectores coinciden", () => {
  const CASOS: readonly (readonly [string, number])[] = [
    ["\\sin 30", 0.5], ["\\sin(-30)", -0.5], ["\\sin\\frac{45}{2}", Math.sin(22.5 * G)], ["\\sin \\frac{45}{2}", Math.sin(22.5 * G)], ["\\cos (60)", 0.5], ["\\tan(45/1)", 1],
    ["\\sin(1+1)", Math.sin(2)], ["\\sin(1/2)", Math.sin(0.5 * G)], ["\\sin(1 / 2)", Math.sin(0.5 * G)], ["\\sin(1e2)", Math.sin(100 * G)], ["\\sin(.5)", Math.sin(0.5 * G)], ["\\sin(30.)", 0.5], ["\\sin 3e1", 0.5], ["\\sin(\\sin(30))", Math.sin(0.5)], ["\\sin(\\frac {45} {2})", Math.sin(22.5 * G)], ["\\sqrt {4}", 2], ["\\cos(2\\cdot 1)", Math.cos(2)], ["\\sin(\\sqrt{4})", Math.sin(2)],
    ["\\sin(1\\,\\mathrm{rad})", Math.sin(1)], ["\\sin 1\\,\\mathrm{rad}", Math.sin(1)], ["\\cos(2\\text{ rad})", Math.cos(2)], ["\\tan(-\\frac{1}{2}\\,\\mathrm{rad})", Math.tan(-0.5)],
    ["\\sin^{2}\\left(3\\,\\mathrm{rad}\\right)", Math.sin(3) ** 2], ["2\\sin\\left(1\\,\\mathrm{rad}\\right)+1", 2 * Math.sin(1) + 1],
  ];
  for (const [tex, v] of CASOS) test(tex, () => {
    aprox(motor(tex), v, 1e-12); aprox(algebra(tex), v, 1e-12); aprox(nucleo(tex), v, 1e-12);
  });
  test("300 cuentas al azar dan lo mismo en los tres, y lo escrito vuelve con su valor", () => {
    let s = 20261224;
    const az = (n: number): number => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor(s / 65536) % n; };
    const angulos = ["1", "-2", "30", "\\frac{1}{2}", "-\\frac{7}{3}", "1+1", "3-1", "2\\cdot 3", "\\sqrt{2}", "\\frac{\\pi}{5}", "5\\,\\mathrm{rad}", "-1\\,\\mathrm{rad}", "\\frac{3}{4}\\,\\mathrm{rad}"], fs = ["sin", "cos", "tan", "sec"];
    for (let i = 0; i < 300; i++) {
      const uno = (): string => `\\${fs[az(4)]}\\left(${angulos[az(angulos.length)]}\\right)`, tex = `${uno()}${["+", "-", "\\cdot "][az(3)]}${uno()}`, v = motor(tex);
      aprox(algebra(tex), v, 1e-9 * Math.max(1, Math.abs(v)), tex); aprox(nucleo(tex), v, 1e-9 * Math.max(1, Math.abs(v)), tex);
      aprox(motor(latex(leer(tex).e)), v, 1e-9 * Math.max(1, Math.abs(v)), `escrito de ${tex}`);
      aprox(motor(exprALatex(normalizarEntrada(tex))), v, 1e-9 * Math.max(1, Math.abs(v)), `panel de ${tex}`);
    }
  });
});

describe("grados y radianes · lo que se calcula", () => {
  test("la derivada con un ángulo ya calculado es la de la curva", () => {
    for (const [f, v] of [["x\\sin(1+1)", Math.sin(2)], ["x^2\\cos(3\\,\\mathrm{rad})+x", 2.6 * Math.cos(3) + 1], ["\\sin(x)\\cos(1+1)", Math.cos(1.3) * Math.cos(2)], ["x\\sin 30", 0.5]] as const) {
      aprox(motor(derivarEcuacion(f)!, 1.3), v, 1e-10, f);
      aprox(motor(derivadaLatex([f]).split("=")[1], 1.3), v, 1e-10, `panel de ${f}`);
    }
  });
  test("el trabajo `derivada-panel` escribe lo mismo que en el sitio y cruza el hilo", () => {
    for (const source of ["x\\sin(1+1)", "\\frac{x^2+1}{x-1}", "\\sin(x)\\cos(x)"]) {
      const trabajo = { tipo: "derivada-panel", source } as const, r = structuredClone(calcularCASHost(trabajo));
      igual(r.estado === "terminado" && r.vista === derivadaLatex([source]) && validarResultadoCASHost(r, trabajo), true, source);
      igual(validarResultadoCASHost({ ...r, vista: 3 }, trabajo), false, source);
    }
  });
  test("un sistema con y=1 y x=cos y corta en cos 1, no en el coseno de un grado", () => {
    const r = conCoordenadasExactas(["y=1", "x=\\cos(y)"], { tipo: "puntos", puntos: [], aproximado: true, parcial: true, exploradas: [] });
    assert(r.tipo === "puntos" && r.puntos.length === 1, "un punto");
    if (r.tipo === "puntos") aprox(r.puntos[0].x, Math.cos(1), 1e-12);
  });
  test("la integral de 0 a 30 y el límite escriben la unidad", () => {
    const r = calcularCASHost({ tipo: "integral-panel", source: "\\int_0^{30} \\cos(x) dx" } as never);
    const tex = r.estado === "terminado" && r.tipo === "integral-panel" ? r.vista.cuerpo : "";
    igual(tex ?? "", "\\sin\\left(30\\,\\mathrm{rad}\\right)"); aprox(motor(tex ?? ""), Math.sin(30), 1e-12);
    const n = 20000;
    let area = 0;
    for (let i = 0; i < n; i++) { const x = (i + 0.5) / n; area += (x * Math.sin(x)) / n; }
    aprox(motor("\\sin\\left(1\\,\\mathrm{rad}\\right)-\\cos\\left(1\\,\\mathrm{rad}\\right)"), area, 1e-8);
    igual(limiteExacto(normalizarEntrada("\\cos(2x)"), "x", "3", Math.cos(6))?.tex, "\\cos\\left(6\\,\\mathrm{rad}\\right)");
  });
  test("la solución y el dibujo de `_algebra` también", () => {
    const c = calcularLinea("\\arcsin x=1");
    igual("tarjeta" in c ? c.tarjeta.soluciones[0].tex : "", "x=\\sin\\left(1\\,\\mathrm{rad}\\right)");
  });
});
