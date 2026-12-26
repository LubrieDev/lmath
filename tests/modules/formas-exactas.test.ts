import { describe, test, assert, igual, aprox } from "../runner";
import { azar } from "../referencia/generador-simbolico";
import { normalizarEntrada } from "../../src/algebra/parser";
import { compilarFuncion } from "../../src/algebra/evaluador";
import { evaluar } from "../../src/expresiones/evaluar";
import { leer } from "../../src/expresiones/arbol";
import { calcularCASHost } from "../../src/host/cas/calcular";
import { validarResultadoCASHost } from "../../src/host/cas/contrato";
import { exprExplicita } from "../../src/host/analysis/clasificacion";
import { lineasResumen } from "../../src/host/analysis/lineasAnalisis";
import { solucionALatex } from "../../src/host/info/latexSolucion";
import { analizarFuncion } from "../../src/solver/analisis";
import { fijarIdioma } from "../../src/i18n";
import { t } from "../../src/i18n";

const S = String.raw;
const sistema = (...ecuaciones: string[]) => {
  const trabajo = { tipo: "sistema-panel" as const, source: ecuaciones.map(normalizarEntrada).join("\n") }, r = calcularCASHost(trabajo);
  if (r.estado !== "terminado" || r.tipo !== "sistema-panel") throw Error(`sin sistema: ${JSON.stringify(r)}`);
  assert(validarResultadoCASHost(structuredClone(r), trabajo), "el resultado cruza entre hilos");
  return r.vista;
};
const puntos = (...ecuaciones: string[]): string => {
  const r = sistema(...ecuaciones);
  return `${r.tipo}${r.aproximado ? " ≈" : ""}${r.parcial ? " parcial" : ""} ${r.puntos.map(solucionALatex).join(" ")}`.trim();
};
const par = (x: string, y: string): string => `\\left(${x},\\ ${y}\\right)`;
function resumen(f: string): string[] {
  fijarIdioma("es");
  const expr = exprExplicita([`y = ${f}`], false)!, trabajo = { tipo: "raices-panel" as const, source: expr }, r = calcularCASHost(trabajo);
  assert(validarResultadoCASHost(structuredClone(r), trabajo), "el resultado cruza entre hilos");
  const valor = compilarFuncion(expr, "x"), a = analizarFuncion((x) => { const v: unknown = valor(x); return typeof v === "number" ? v : NaN; });
  const v = r.estado === "terminado" && r.tipo === "raices-panel" ? { ...r.vista, exactas: r.exactas, estacionarios: r.estacionarios } : { estado: "no-disponible" as const };
  return lineasResumen(a, NaN, false, false, v, expr).slice(1);
}

describe("Sistemas: coordenadas exactas fuera de los polinomios", () => {
  const casos: [string[], string][] = [
    [["y=e^x", "y=2"], `puntos ${par(S`\ln 2`, "2")}`],
    [[S`y=\ln x`, "y=1"], `puntos ${par("e", "1")}`],
    [["y=2^x", "y=5"], `puntos ${par(S`\log_{2} 5`, "5")}`],
    [["x=e^y", "x=3"], `puntos ${par("3", S`\ln 3`)}`],
    [[S`y=\ln x`, S`y=\ln(4)-\ln(x-3)`], `puntos ${par("4", S`\ln 4`)}`],
    [["y=x^4", "y=10x^2-1"], `puntos ${[
      par(S`-\sqrt{2}-\sqrt{3}`, S`20\sqrt{6}+49`), par(S`\sqrt{2}-\sqrt{3}`, S`49-20\sqrt{6}`),
      par(S`\sqrt{3}-\sqrt{2}`, S`49-20\sqrt{6}`), par(S`\sqrt{2}+\sqrt{3}`, S`20\sqrt{6}+49`)].join(" ")}`],
    [["y=x^2", "y=x+2"], `puntos ${par("-1", "1")} ${par("2", "4")}`],
    [["y=e^x", "y=-1"], "puntos"],
    [["y=e^x", "y=e^x+1"], "puntos"],
    [[S`y=\ln x`, S`y=\ln(-x)`], "puntos"],
    [["y=e^{-x^2}", "y=0"], "puntos"],
    [[S`y=\sqrt{x}`, S`y=\sqrt[3]{x}`], `puntos ${par("0", "0")} ${par("1", "1")}`],
  ];
  for (const [ecuaciones, espera] of casos) test(ecuaciones.join(" , "), () => igual(puntos(...ecuaciones), espera));
  test("lo que no tiene forma cerrada sigue llevando ≈", () => {
    for (const s of [["y=e^x", "y=x+2"], [S`y=\cos x`, "y=x"]]) assert(sistema(...s).aproximado, s.join(" , "));
  });
  test("una raíz pegada al borde del dominio no se pierde", () => {
    const xs = sistema("y=2-e^{-x}", S`y=\ln(x+2)`).puntos.map((p) => p.x);
    igual(xs.length, 3);
    for (const x of xs) aprox(2 - Math.exp(-x), Math.log(x + 2), 1e-6, `x=${x}`);
  });
  test("un punto donde una de las dos no existe no es solución", () => {
    igual(sistema(S`y=\frac{x^2-1}{x-1}`, "y=2").puntos.length, 0);
    igual(sistema(S`y=\frac{\ln x}{x-1}`, "y=0").puntos.length, 0);
  });
  test("al azar: exponenciales y logaritmos contra Math", () => {
    const n = azar(20261224), entre = (a: number, b: number): number => a + n() % (b - a + 1);
    for (let i = 0; i < 40; i++) {
      const a = entre(1, 4), b = entre(-5, 5), c = entre(-6, 9), k = entre(1, 3), exp = i % 2 === 0;
      const r = exp ? sistema(`y=${a}e^{${k}x}+(${b})`, `y=${c}`) : sistema(S`y=${a}\ln(${k}x)+(${b})`, `y=${c}`);
      const x = exp ? Math.log((c - b) / a) / k : Math.exp((c - b) / a) / k, caso = `${exp} a=${a} b=${b} c=${c} k=${k}`;
      igual(r.puntos.length, Number.isFinite(x) ? 1 : 0, caso);
      for (const p of r.puntos) {
        assert(!r.aproximado && !r.parcial, `${caso}: exacto`);
        const tex = solucionALatex(p).replace(/^\\left\(|\\right\)$/g, "").split(",\\ ");
        aprox(evaluar(leer(tex[0]).e), x, 1e-9 * Math.max(1, Math.abs(x)), `${caso}: ${tex[0]}`);
        aprox(evaluar(leer(tex[1]).e), c, 1e-9, caso);
      }
    }
  });
});

describe("Panel de una función: raíces y extremos exactos", () => {
  const R = (s: string): string => `Raíces: $${s}$`, casos: [string, string][] = [
    [S`e^{2x}-3e^x+2`, R(S`0,\ \ln 2`)],
    ["2^x-5", R(S`\log_{2} 5`)],
    ["x^3-2", R(S`\sqrt[3]{2}`)],
    [S`\arcsin(x)-\frac{\pi}{6}`, R(S`\frac{1}{2}`)],
    ["|x^2-4|-1", R(S`-\sqrt{5},\ -\sqrt{3},\ \sqrt{3},\ \sqrt{5}`)],
    [S`\sin x-\frac12`, R(S`\frac{\pi}{6}+2k\pi,\ \frac{5\pi}{6}+2k\pi,\ k\in\mathbb{Z}`)],
    [S`\sin(x)/x`, R(S`k\pi\ \left(k\ne 0\right),\ k\in\mathbb{Z}`)],
    ["x^5-x-1", R(S`{\approx}1.1673`)],
    ["x^2+1", "No hay raíces reales"],
  ];
  for (const [f, espera] of casos) test(`raíces de ${f}`, () => igual(resumen(f)[0], espera));
  test("extremos con abscisa y altura exactas", () => {
    const T = (f: () => string): string => { fijarIdioma("es"); return f(); };
    igual(resumen(S`e^{2x}-3e^x+2`)[1], T(() => t().resumen.verticeMin(par(S`\ln \frac{3}{2}`, S`-\frac{1}{4}`))));
    igual(resumen(S`\cosh x-2`)[1], T(() => t().resumen.verticeMin(par("0", "-1"))));
  });
  test("las alturas de 2sen²x−sen x−1 se repiten: −9/8 en todos los mínimos", () => {
    const minimos = resumen(S`2\sin^2(x)-\sin(x)-1`).slice(1).filter((l) => l.includes("arcsin"));
    igual(minimos.length, 7);
    for (const l of minimos) assert(l.includes(S`\ -\frac{9}{8}\right)`), l);
  });
  test("un extremo sin forma cerrada lleva ≈", () => assert(resumen(S`\sin(x)/x`).slice(1).every((l) => l.includes(S`\approx`)), "sin(x)/x"));
});
