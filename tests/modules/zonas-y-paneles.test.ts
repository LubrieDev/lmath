// ─────────────────────────────────────────────
// tests · Ecuaciones que llenan una zona del plano, y paneles ⓘ que decían algo falso
// ─────────────────────────────────────────────

import { compilarFuncion } from "../../src/algebra/evaluador";
import { normalizarEntrada } from "../../src/algebra/parser";
import { extraerIntegral, signoInfinitoTexto } from "../../src/CAS/api";
import { evaluarLimite } from "../../src/CAS/api-legado";
import { analizarDerivada } from "../../src/engine/analysis/analisisDerivada";
import { analizarIntegral } from "../../src/engine/analysis/analisisIntegral";
import { analizarPolar } from "../../src/engine/analysis/analisisPolar";
import { despejeExplicito } from "../../src/solver/despejar";
import { detectarPeriodos } from "../../src/engine/analysis/periodicidadCampo";
import { exponenteDespejado } from "../../src/engine/analysis/exponenteDespejado";
import { crearProveedor } from "../../src/engine/app/composicion";
import { construirObjeto, expresionPolar } from "../../src/engine/parsing/construirObjeto";
import { reescribirImplicita } from "../../src/engine/analysis/reescribirImplicita";
import { ProveedorRecortado } from "../../src/engine/providers/ProveedorRecortado";
import { fueraDeZona } from "../../src/engine/analysis/contraste";
import { singularesDe } from "../../src/math/singulares";
import { alcanceDe } from "../../src/solver/alcanceEcuacion";
import { zonaDeEcuacion } from "../../src/engine/analysis/zonasDeEcuacion";
import { crearFuncionReal } from "../../src/engine/fields/funcionRealMathjs";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { valorConstante } from "../../src/expresiones/ceros";
import { evaluarArea } from "../../src/host/analysis/areaIntegral";
import { clasificarBloque, exprExplicita } from "../../src/host/analysis/clasificacion";
import { lineasDerivada, lineasImplicita, lineasIntegral, lineasPolar, lineasResumen } from "../../src/host/analysis/lineasAnalisis";
import { calcularCASHost } from "../../src/host/cas/calcular";
import { validarResultadoCASHost } from "../../src/host/cas/contrato";
import { solucionALatex } from "../../src/host/info/latexSolucion";
import { fijarIdioma } from "../../src/i18n";
import { analizarFuncion, tieneTrigonometria } from "../../src/solver/analisis";
import { resolverBloque } from "../../src/math/resolverSistema";
import { extremosLejanos } from "../../src/solver/puntosCurva";
import { derivarEcuacion, extraerFuncion } from "../../src/solver/derivar";
import { abscisaExacta } from "../../src/solver/puntoExacto";
import { integrarExpr } from "../../src/solver/integrar";
import { limpiarTex } from "../../src/algebra/latex/nodoATex";
import { describe, test, assert, igual } from "../runner";

const S = String.raw;
const interna = (s: string): string => insertarProductoImplicito(normalizarEntrada(s));
function pide(tipo: string, source: string): any {
  const trabajo: any = { tipo, source }, r: any = calcularCASHost(trabajo);
  if (r.estado === "terminado") assert(validarResultadoCASHost(r, trabajo), "el resultado no cumple el contrato del hilo");
  return r;
}
const enEspanol = (f: () => string[]): string[] => { fijarIdioma("es"); try { return f(); } finally { fijarIdioma("en"); } };
const contiene = (ls: readonly string[], ...trozos: string[]): void => { for (const x of trozos) assert(ls.some((l) => l.includes(x)), `falta «${x}» en ${ls.join(" / ")}`); };
const sin = (ls: readonly string[], trozo: string): void => assert(!ls.some((l) => l.includes(trozo)), `sobra «${trozo}» en ${ls.join(" / ")}`);

const panelGraph = (ec: string): string[] => enEspanol(() => {
  const x = exprExplicita([ec], false);
  if (!x) return lineasImplicita(pide("notables-panel", ec).vista, false).filter(Boolean);
  const o = pide("raices-panel", x), f = (z: number): number => { const v = compilarFuncion(x, "x")(z); return typeof v === "number" ? v : NaN; };
  const a = analizarFuncion(f);
  return lineasResumen({ ...a, vertices: [...a.vertices, ...extremosLejanos(x, a.vertices)] }, [f(0)], tieneTrigonometria(x), false, { ...o.vista, exactas: o.exactas, estacionarios: o.estacionarios, enCero: o.enCero }, x).filter(Boolean);
});
const panelDerivada = (ec: string): string[] => enEspanol(() => {
  const f = extraerFuncion(ec)!, d = derivarEcuacion(ec) as string, F = crearFuncionReal(interna(f)), D = crearFuncionReal(d), fija = valorConstante(d);
  const A = analizarDerivada((x) => F.eval(x), (x) => { const v = D.eval(x); return fija !== null && Number.isFinite(v) ? fija : v; });
  return lineasDerivada(A as any, false, { critico: (x) => abscisaExacta(interna(f), x), inflexion: (x) => abscisaExacta(d, x) }).map((l) => l.texto);
});
const panelPolar = (ec: string): string[] => enEspanol(() => lineasPolar(analizarPolar(expresionPolar(ec)!)!));
const panelIntegral = (tex: string): string[] => enEspanol(() => {
  const it = extraerIntegral(tex)!, limite = (s: string): number => { const g = signoInfinitoTexto(s); return g === null ? evaluarLimite(s)! : g * Infinity; };
  return lineasIntegral(analizarIntegral(crearFuncionReal(interna(it.integrando)), limite(it.a), limite(it.b), evaluarArea(tex)!)!, it.variable, tex).filter(Boolean);
});

describe("Una ecuación que se cumple en una zona entera la pinta", () => {
  const CASOS: [string, (x: number, y: number) => boolean][] = [
    ["|x|=x", (x) => x >= 0], ["x|x|=x^2", (x) => x >= 0], ["|x-1|+|x+1|=2", (x) => Math.abs(x) <= 1], ["|y|=y", (_x, y) => y >= 0], ["|x-y|=x-y", (x, y) => x >= y],
    ["|xy|=xy", (x, y) => x * y >= 0], ["|x|+x=|y|+y", (x, y) => (x <= 0 && y <= 0)],
  ];
  for (const [ec, dentro] of CASOS) test(ec, () => {
    const z = zonaDeEcuacion(ec); assert(z !== null, "no se ha visto la zona");
    for (const [x, y] of [[1.37, 0.61], [-1.37, 0.61], [-1.37, -0.61], [1.37, -0.61], [0.31, 2.7], [-0.31, 2.7], [3.3, -4.1]]) igual(!!z!.cumple(x, y), dentro(x, y), `(${x}, ${y})`);
  });
  test("una curva corriente no es una zona", () => { for (const ec of ["|x|=y", "|x|+|y|=1", "x^2+y^2=1", "|x^9|=0"]) igual(zonaDeEcuacion(ec), null); });
  test("ninguna queda en blanco ni con velo", () => { for (const [ec] of CASOS) igual(clasificarBloque([ec], { sistema: false, derivada: false, integral: false } as any, ec), null); });
});

describe("El panel de una gráfica no da por única una raíz de muchas", () => {
  test("|x|=x", () => contiene(panelGraph("|x|=x"), "zona entera", "infinitas", S`$x\in \left[0,\ {+\infty}\right)$`));
  test("y=|x−1|+x−1", () => { const ls = panelGraph("y=|x-1|+x-1"); contiene(ls, S`$x\in \left(-\infty,\ 1\right]$`, "No hay vértices"); });
  test("y=max(0, x)", () => contiene(panelGraph(S`y=\max(0,x)`), S`$x\in \left(-\infty,\ 0\right]$`, "No hay vértices"));
  test("y=0 es cero en todas partes", () => contiene(panelGraph("y=0"), "idénticamente cero"));
  test("∛x corta en el origen exacto", () => { const ls = panelGraph(S`y=\sqrt[3]{x}`); contiene(ls, S`\left(0,\ 0\right)`); sin(ls, "approx"); });
  test("x²−4 sigue igual", () => contiene(panelGraph("y=x^2-4"), S`$-2,\ 2$`, S`\left(0,\ -4\right)`));
});

describe("El panel de una derivada", () => {
  test("una pendiente constante no tiene inflexiones ni críticos", () => { for (const f of [S`\sqrt{x^2}`, S`\frac{x^2-9}{x+3}`, S`\frac{x^2-1}{x-1}`]) { const ls = panelDerivada(f); sin(ls, "inflexión"); if (!f.includes("sqrt")) sin(ls, "crítico"); } });
  test("∛x tiene tangente vertical en 0", () => contiene(panelDerivada(S`\sqrt[3]{x}`), "$x = 0$ (tangente vertical)"));
  test("los puntos van en forma exacta", () => { contiene(panelDerivada("x^3-2x"), S`-\frac{\sqrt{6}}{3}`); contiene(panelDerivada("x^4-2x^2"), S`$x = \frac{\sqrt{3}}{3}$`); });
});

describe("El panel polar escribe cada ángulo una vez", () => {
  test("rosas impares", () => {
    contiene(panelPolar(S`r=2\cos(3\theta)`), S`\frac{\pi}{6},\ \frac{\pi}{2}$ $\left(+\,k\cdot \frac{2\pi}{3}\right)`);
    contiene(panelPolar(S`r=2\sin(3\theta)`), S`0,\ \frac{\pi}{3}$ $\left(+\,k\cdot \frac{2\pi}{3}\right)`);
  });
  test("sin periodo corto no se añaden vueltas", () => { const ls = panelPolar(S`r=1+2\cos(\theta)`); contiene(ls, S`\frac{2\pi}{3},\ \frac{4\pi}{3}$`); sin(ls, "k"); });
});

describe("El panel de un sistema", () => {
  test("dos curvas con un tramo común se solapan", () => igual(pide("sistema-panel", `y=\\arcsin(\\sin x)\ny=x`).vista.tipo, "solape"));
  test("dos soluciones muy juntas no se escriben iguales", () => igual(pide("sistema-panel", "y=(x-1)(x-1.0000001)\ny=0").vista.puntos.map(solucionALatex).join(), S`\left(1,\ 0\right),\left(\frac{10000001}{10000000},\ 0\right)`));
});

describe("El panel de una integral con límites infinitos", () => {
  test("∫e^{−x} de 0 a ∞", () => { const ls = panelIntegral(S`\int_{0}^{\infty} e^{-x}dx`); contiene(ls, S`$x \ge 0$`, "$1$"); sin(ls, "medio"); });
  test("∫(1−x)e^{−x} separa 1/e y −1/e", () => contiene(panelIntegral(S`\int_{0}^{\infty} (1-x)e^{-x}dx`), "$x = 1$", "0.3679", "-0.3679"));
});

describe("Los decimales largos se escriben enteros", () => {
  test("en la primitiva", () => { igual(integrarExpr("1.0000001x"), "10000001 * x ^ 2 / 20000000"); assert(!/e\+/.test(integrarExpr("0.12345678x")!), "queda un exponente"); });
  test("en la fórmula", () => { igual(limpiarTex(S`\frac{2.0000000001\cdot10^{+10}\cdot x}{1\cdot10^{+10}}`), S`\frac{20000000001x}{10000000000}`); igual(limpiarTex(S`1.5\cdot 10^{+20}x`), S`1.5\cdot 10^{20}x`); });
});

describe("Curvas periódicas y con la y en el exponente, de lejos", () => {
  const ramas = (ec: string, r: number): number[][] => crearProveedor(construirObjeto(ec, "a")).geometria({ domX: [-r, r], domY: [-r, r], anchoPx: 600, altoPx: 600, dpr: 1 } as any, { px: 0.5 } as any).ramas.map((q) => Array.from(q.puntos));
  // Los puntos de prueba caían todos en x+y=0, y ahí sin(x+y) parece repetirse cada π.
  test("un campo en x+y no se repite cada π", () => {
    const de = (ec: string) => detectarPeriodos((construirObjeto(ec, "a") as any).F);
    for (const [ec, px, py] of [[S`\sin(x+y)=\cos x`, 2, 2], [S`\sin(x+y)=\frac12`, 2, 2], [S`\tan(x+y)=2`, 1, 1], [S`\cos(x-y)=\frac13`, 2, 2]] as const) { const p = de(ec); igual(p.px! / Math.PI, px, ec); igual(p.py! / Math.PI, py, ec); }
  });
  const CASOS: [string, (x: number, y: number) => number][] = [[S`\sin(x+y)=\cos x`, (x, y) => Math.sin(x + y) - Math.cos(x)], [S`\sin(x+y)=\frac12`, (x, y) => Math.sin(x + y) - 0.5]];
  for (const [ec, f] of CASOS) test(`${ec}: todo lo dibujado cumple la ecuación`, () => {
    const ps = ramas(ec, 20).flatMap((r) => Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i], r[2 * i + 1]])).filter(([x, y]) => Math.abs(x) < 20 && Math.abs(y) < 20);
    assert(ps.length > 500, "apenas hay curva"); assert(ps.every(([x, y]) => Math.abs(f(x, y)) < 0.05), "hay puntos falsos");
  });
  test("x^y=2 conserva la rama de abajo a ±60", () => {
    for (const y of [-40, -10, -3]) assert(ramas("x^y=2", 60).some((r) => { for (let i = 0; i + 3 < r.length; i += 2) if (r[i] > 0 && r[i] < 1 && (r[i + 1] - y) * (r[i + 3] - y) <= 0) return true; return false; }), `falta y=${y}`);
  });
  test("x^y=1 no es una función: también está la recta x=1", () => { igual(exponenteDespejado("x^y=1"), null); igual(exponenteDespejado("x^y=x"), null); });
});

describe("Fracciones que al cancelar dejan una recta en y", () => {
  const CASOS: [string, (x: number) => number, number][] = [[S`\frac{x^2-4y^2}{x-2y}=3x+1`, (x) => x + 0.5, -1], [S`\frac{x^2-y^2}{x+y}=2`, (x) => x - 2, 1], [S`\frac{x^2-9y^2}{x+3y}=x^3`, (x) => (x - x ** 3) / 3, Math.SQRT2]];
  for (const [ec, f, hueco] of CASOS) test(`${ec} se despeja enseguida y guarda el hueco`, () => {
    const t0 = performance.now(), rhs = despejeExplicito(ec); assert(performance.now() - t0 < 8000, "tarda demasiado"); assert(rhs !== null, "sin despejar");
    const g = crearFuncionReal(rhs!); for (const x of [-2.3, 0.7, 3.1]) assert(Math.abs(g.eval(x) - f(x)) < 1e-9, `${rhs} en ${x}`);
    if (Number.isInteger(hueco)) assert(!Number.isFinite(g.eval(hueco)), "falta el hueco");
  });
  test("con x multiplicando no se pierde la recta x=0", () => igual(despejeExplicito(S`\frac{x(x^2-y^2)}{x-y}=x`), null));
});

describe("Vértices lejos del origen", () => {
  const CASOS: [string, string][] = [["y=(x-10)^2-1", S`\left(10,\ -1\right)`], ["y=(x+10)^2", S`\left(-10,\ 0\right)`], ["y=(x-100)(x+250)", S`\left(-75,\ -30625\right)`], ["y=|x-100|", S`\left(100,\ 0\right)`], ["y=x^3-300x^2", S`\left(200,\ -4000000\right)`], ["y=(x-3000000)^2", S`\left(3000000,\ 0\right)`]];
  for (const [ec, vertice] of CASOS) test(ec, () => contiene(panelGraph(ec), vertice));
  for (const ec of ["y=\\sqrt{x^2+1}-x", "y=e^{-x}", "y=\\frac{1}{(x-0.305)^2}", "y=\\ln x"]) test(`${ec} no tiene`, () => contiene(panelGraph(ec), "No hay vértices"));
});

describe("Derivadas con asíntotas y con puntos donde f′ existe aunque su fórmula no", () => {
  for (const ec of ["x^4-4x^3+6x^2-4x+1", "x^4-2x^3+3x^2-5x+7", "x^5-5x^4+10x^3-10x^2+5x-1"]) test(`${ec} tiene derivada`, () => assert(derivarEcuacion(ec) !== null, "sin derivada"));
  test("tan x no crece en todo ℝ", () => sin(panelDerivada("\\tan(x)"), "Creciente en $\\left(-\\infty,\\ {+\\infty}\\right)$"));
  test("1/(x-0.305) decrece a cada lado", () => contiene(panelDerivada("\\frac{1}{x-0.305}"), S`\left(-\infty,\ 0.305\right)`, S`\left(0.305,\ {+\infty}\right)`));
  test("e^{1/x} llega hasta el 0 y no tiene críticos", () => { const ls = panelDerivada("e^{1/x}"); contiene(ls, S`\left(-\infty,\ 0\right)`, S`\left(0,\ {+\infty}\right)`); sin(ls, "crítico"); sin(ls, "No derivable"); });
  for (const ec of ["\\cot(x)", "\\frac{1}{\\sin(x)}"]) test(`${ec} es derivable donde existe`, () => sin(panelDerivada(ec), "No derivable"));
  test("|x|/x es plana a trozos", () => sin(panelDerivada("\\frac{|x|}{x}"), "inflexión"));
  for (const ec of ["|x|^3", "x^{4/3}"]) test(`${ec} tiene el mínimo en 0`, () => contiene(panelDerivada(ec), "$x = 0$ (mínimo local)"));
  for (const ec of ["x|x|", "x^{5/3}"]) test(`${ec}: punto estacionario e inflexión en 0`, () => contiene(panelDerivada(ec), "$x = 0$ (punto estacionario)", "Punto de inflexión: $x = 0$", S`Creciente en $\left(-\infty,\ {+\infty}\right)$`));
  test("x-sin x: los críticos en los que f′ solo toca el eje", () => igual(analizarDerivada((x) => x - Math.sin(x), (x) => 1 - Math.cos(x)).criticos.length, 3));
  test("∛x tiene la inflexión en la tangente vertical", () => contiene(panelDerivada("\\sqrt[3]{x}"), "Punto de inflexión: $x = 0$"));
});

describe("Polares que se van al infinito, giros y pasos por el polo", () => {
  test("parábola 1/(1+cos θ)", () => { const ls = panelPolar("r=\\frac{1}{1+\\cos(\\theta)}"); contiene(ls, "Simetría: respecto al eje polar", S`$r \ge 0.5$`, S`$r \to \infty$`, "No pasa por el polo"); sin(ls, "Área"); sin(ls, S`\frac{\pi}{2}`); });
  for (const r of ["\\frac{1}{1-2\\cos(\\theta)}", "\\frac{1}{\\cos(\\theta)}", "\\tan(\\theta)"]) test(`r=${r} no está acotada por ningún lado`, () => contiene(panelPolar(`r=${r}`), S`$r \to \pm\infty$`));
  test("2+cos θ es convexo", () => igual(analizarPolar("2+cos(theta)")!.patron?.tipo, "limaconConvexo"));
  test("la lemniscata pasa por el polo en π/4 y en 3π/4", () => contiene(panelPolar("r=\\sqrt{4\\cos(2\\theta)}"), S`\frac{\pi}{4},\ \frac{3\pi}{4}`));
  test("1+cos(θ−1) toca el polo", () => igual(analizarPolar("1+cos(theta-1)")!.angulosPolo?.length, 1));
  for (const [r, n] of [["sin(2*theta)", 4], ["cos(4*theta)", 8], ["cos(3*theta)", 3], ["abs(cos(2*theta))", 4], ["cos(theta/2)", 2]] as const) test(`orden de giro de ${r}`, () => igual(analizarPolar(r)!.ordenRotacional, n));
  test("cos(θ/2) tiene las tres simetrías y la espiral ninguna", () => { igual(analizarPolar("cos(theta/2)")!.simetrias.length, 3); igual(analizarPolar("theta")!.simetrias.length, 0); });
  test("un área redondeada lleva ≈", () => contiene(panelPolar("r=\\theta"), S`{\approx}41.3417`));
});

test("(3+√5)/2 no se escribe como 5π/6", () => sin(panelIntegral("\\int_{0}^{4} x^2-3x+1 dx"), "\\pi"));

describe("La recta donde se anula el denominador no es parte de la curva", () => {
  const A = "\\frac{x^2-4y^2}{x-2y}=3x+1";
  test("dos ecuaciones que solo la comparten a ella no tienen infinitas soluciones", () => { const r = resolverBloque([A, "2x-(x+2y)=3(x-2y)"]); igual(r.tipo, "puntos"); igual(r.puntos.length, 0); });
  test("el panel no inventa vértices en una recta inclinada", () => contiene(panelGraph(A), "No hay vértices"));
  test("si comparten una curva de verdad siguen siendo infinitas", () => igual(resolverBloque([A, "2y=2x+1"]).tipo, "solape"));
});

describe("Curvas que el trazado perdía o inventaba", () => {
  const geo = (ec: string, r: number) => crearProveedor(construirObjeto(ec, "a")).geometria({ domX: [-r, r], domY: [-r, r], anchoPx: 600, altoPx: 600, dpr: 1 } as any, { px: 0.5 } as any);
  const puntos = (ec: string, r: number): [number, number][] => geo(ec, r).ramas.flatMap((q) => Array.from({ length: q.puntos.length / 2 }, (_, i): [number, number] => [q.puntos[2 * i], q.puntos[2 * i + 1]])).filter(([x, y]) => Math.abs(x) <= r && Math.abs(y) <= r);
  const pasaPor = (ec: string, r: number, x: number, y: number): void => {
    const tol = r / 100, cerca = geo(ec, r).ramas.some(({ puntos: p }) => {
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - p[i]) * dx + (y - p[i + 1]) * dy) / L)) : 0;
        if (Math.hypot(p[i] + t * dx - x, p[i + 1] + t * dy - y) < tol) return true;
      }
      return false;
    });
    assert(cerca, `${ec} no pasa por (${x}, ${y}) a ±${r}`);
  };
  const FALTABAN: [string, number, [number, number][]][] = [
    [S`\frac{(x^2-1)(y+x)}{x-1}=0`, 5, [[-1, 3], [2, -2]]],
    [S`\frac{x(x^2-y^2)}{x-y}=0`, 5, [[0, 3], [2, -2]]],
    [S`\sin(xy)=1`, 4, [[1, Math.PI / 2], [-1, -Math.PI / 2]]],
    [S`\cos(xy)=-1`, 4, [[1, Math.PI], [2, -Math.PI / 2]]],
    [S`|\sin(xy)|=1`, 4, [[1, Math.PI / 2], [1, -Math.PI / 2]]],
    [S`\sin(x+y)=\sin(x-y)`, 5, [[2.3, 0], [Math.PI / 2, 3]]],
    [S`\tan(x+y)=x`, 40, [[1, Math.PI / 4 - 1], [1, Math.PI / 4 - 1 + 10 * Math.PI]]],
    [S`\sin(x+2y)=\frac{x}{5}`, 10, [[0, 0], [0, Math.PI / 2]]],
    [S`|xy|=x`, 5, [[0, 3], [2, 1], [2, -1]]],
    [S`|x-y|=(x-y)^2`, 5, [[2, 2], [2, 1], [1, 2]]],
    ["x^{y+1}=2", 60, [[2, 0], [0.5, -2]]],
    ["y^x=1", 5, [[-3, 1], [0, 3]]],
    [S`\frac{x^2+y^2}{x}=4`, 5, [[2, 2], [4, 0]]],
    [S`\sin^2(xy)=0`, 4, [[1, Math.PI], [0, 3], [3, 0]]], ["|y-x^2|=0", 5, [[1, 1], [-2, 4]]], ["|x^2+y^2-4|=0", 5, [[2, 0], [0, -2]]], [S`\cos(\sqrt{x+y})=1`, 5, [[1, -1], [-3, 3]]],
    [S`x\sin(x+y)=x`, 5, [[0, 3], [1, Math.PI / 2 - 1]]], [S`|x|\sin(x+y)=x`, 5, [[0, 3], [1, Math.PI / 2 - 1]]], [S`|x|\cos y=x`, 5, [[0, 3], [2, 0]]], [S`y\sin(xy)=y`, 5, [[3, 0], [1, Math.PI / 2]]], [S`x\sin x=x\sin y`, 5, [[0, 2], [1, 1], [1, Math.PI - 1]]],
    ["|x-2y|=x-2y+x^2", 5, [[0, -3]]], ["|x+y|=x+y+(x-1)^2", 5, [[1, 3]]], ["|x|+x=y^2", 5, [[-3, 0], [2, 2]]],
    [S`\sin(xy)=1 \{x>0\}`, 4, [[1, Math.PI / 2]]], [S`x^2+y^2=4 \{x>0\}`, 5, [[2, 0]]],
    ["2^{xy}=1", 5, [[0, 3], [3, 0]]], ["e^{xy}=e^x", 5, [[0, 3], [3, 1]]], ["(x-1)^y=1", 5, [[-3, 0], [2, -4]]], ["x^{y+1}=1", 5, [[-3, -1], [1, 3]]], ["x^{2y+1}=x", 5, [[-3, 0], [1, 3], [0, 2]]], ["x^y=x", 5, [[0, 2]]],
    [S`\tan(xy)=\tan x`, 5, [[0, 3], [2, 1], [1, 1 + Math.PI]]], [S`\sin^2 xy=1`, 4, [[1, Math.PI / 2]]],
    [S`\tan(xy)\cos(xy)=0`, 4, [[1, Math.PI], [0, 3]]], [S`\tan(xy)=\tan(y)+1`, 5, [[Math.atan(Math.tan(1) + 1), 1]]], [S`\frac{x}{\tan(xy)}=1`, 5, [[1, Math.PI / 4]]],
    [S`\sin(xy)\cos(xy)=\frac{1}{2}`, 4, [[1, Math.PI / 4]]], [S`\sin(xy)+\cos(xy)=\sqrt{2}`, 4, [[1, Math.PI / 4]]], ["2^{xy}=4^x", 5, [[0, 3], [3, 2]]], ["x2^y=x", 5, [[0, 3], [3, 0]]], [S`x\ln y=x`, 5, [[0, 3], [2, Math.E]]],
  ];
  for (const [ec, r, ps] of FALTABAN) test(`${ec} está entera a ±${r}`, () => { for (const [x, y] of ps) pasaPor(ec, r, x, y); });

  const SOBRABAN: [string, number, (x: number, y: number) => number][] = [
    [S`\tan(xy)=\frac{1}{2}`, 4, (x, y) => Math.sin(x * y) - 0.5 * Math.cos(x * y)],
    [S`\tan(x+y)=x`, 40, (x, y) => Math.sin(x + y) / Math.hypot(1, x) - x * Math.cos(x + y) / Math.hypot(1, x)],
    [S`\tan(xy)=\tan x`, 5, (x, y) => Math.sin(x * y - x)], [S`\tan(xy)=\tan(x+y)`, 5, (x, y) => Math.sin(x * y - x - y)], [S`\tan(xy)+\tan x=1`, 4, (x, y) => Math.sin(x * y + x) - Math.cos(x * y) * Math.cos(x)],
    [S`\tan(xy)=\tan(y)+1`, 5, (x, y) => Math.sin(x * y) * Math.cos(y) - Math.cos(x * y) * (Math.sin(y) + Math.cos(y))], [S`\sin 2xy=\frac{1}{2}`, 4, (x, y) => Math.sin(2 * x * y) - 0.5],
    [S`\sec(xy)=2`, 5, (x, y) => 1 - 2 * Math.cos(x * y)],
    [S`x^2+y^2=4 \{x>0\}`, 5, (x) => Math.min(0, x + 0.03)],
    ["x^y=x", 5, (x, y) => (x > 0 ? (x - 1) * (y - 1) : x < 0 ? y - 1 : y > -0.02 ? 0 : 1)],
  ];
  for (const [ec, r, f] of SOBRABAN) test(`${ec} no tiene curvas falsas`, () => {
    const ps = puntos(ec, r); assert(ps.length >= 4, "apenas hay curva");
    const mal = ps.filter(([x, y]) => Math.abs(f(x, y)) > 0.05); assert(mal.length === 0, `sobran ${mal.length}: ${mal[0]}`);
  });

  test("1/tan(x+y)=0 no tiene ninguna curva", () => igual(puntos(S`\frac{1}{\tan(x+y)}=0`, 5).length, 0));
  test("la función escrita con llaves y con paréntesis es la misma", () => {
    for (const f of ["sin", "cos", "tan", "ln"]) for (const u of ["2x", S`\pi x`, "2xy", S`\frac{x}{2}`, "x+1", "x^2"]) igual(normalizarEntrada(`\\${f}{${u}}`), normalizarEntrada(`${f}(${u})`), `${f} ${u}`);
  });
  test("lo que va suelto detrás de la función entra entero", () => {
    for (const [suelta, con] of [[S`\sin 2xy`, "sin(2xy)"], [S`\sin \pi x`, S`sin(\pi x)`], [S`\ln 2xy`, "ln(2xy)"], [S`\sin -x`, "sin(-x)"]]) igual(normalizarEntrada(suelta), normalizarEntrada(con), suelta);
    igual(normalizarEntrada("x1+x2").replace(/\s/g, ""), "x1+x2");
  });
  test("la potencia de una función toma entero el producto pegado", () => { igual(normalizarEntrada(S`\sin^2 xy`), "(sin(xy))^2"); igual(normalizarEntrada(S`\cos^{3} 2xy`), "(cos(2xy))^(3)"); });

  test("dentro de una zona llena no quedan trazos", () => {
    const ec = "|x-1|+|x-3|=2", g = new ProveedorRecortado(crearProveedor(construirObjeto(ec, "a")), fueraDeZona(zonaDeEcuacion(ec)!.cumple)).geometria({ domX: [-5, 5], domY: [-5, 5], anchoPx: 600, altoPx: 600, dpr: 1 } as any, { px: 0.5 } as any);
    for (const r of g.ramas) for (let i = 0; i < r.puntos.length; i += 2) assert(r.puntos[i] < 1.05 || r.puntos[i] > 2.95, `trazo en x=${r.puntos[i]}`);
  });
  test("tan(y)=x y tan(y)+x=5 siguen por su propio trazado", () => { for (const ec of [S`\tan(y)=x`, S`\tan(y)+x=5`, S`\tan(x)+y^2=2`]) igual(reescribirImplicita(ec), null, ec); });
  test("el hueco de una fracción se conoce aunque la curva siga", () => {
    const h = singularesDe(S`\frac{(x^2-1)(y+x)}{x-1}=0`)!.huecos; igual(h.length, 1); igual(h[0].x, 1); igual(h[0].y, -1);
  });
  test("todo el plano y ningún punto son avisos distintos", () => {
    igual(alcanceDe("(x+y)^2=x^2+2xy+y^2")?.clase, "todo"); igual(alcanceDe(S`\frac{x^2-4y^2}{x-2y}=x+2y`)?.clase, "todo"); igual(alcanceDe(S`\frac{x^2-y^2}{x-y}=2x`)?.clase, "ninguno"); igual(alcanceDe("x^2+y^2=1"), null);
  });
});

describe("Soluciones donde al despejar la y se divide entre cero", () => {
  const CASOS: [string[], string][] = [[["|xy|=x", "y=x"], "0,0 1,1"], [["|xy|=x", "y=0"], "0,0"], [["|x|=xy", "y=x"], "-1,-1 0,0 1,1"], [["|xy|=x^2", "y=x+1"], "-0.5,0.5 0,1"], [[S`x\sqrt{y}=x`, "y=x+2"], "-1,1 0,2"], [["|xy|=2x", "y=2x"], "0,0 1,2"]];
  for (const [ec, puntos] of CASOS) test(ec.join(" ; "), () => { const r = resolverBloque(ec); igual(r.tipo, "puntos"); igual(r.puntos.map((p) => `${p.x},${p.y}`).join(" "), puntos); assert(!r.parcial, "dice que puede faltar alguna"); });
  test("la recta común es un número infinito de soluciones", () => igual(resolverBloque(["|xy|=x", "x=0"]).tipo, "solape"));
  test("el panel no niega los cortes que se repiten", () => {
    contiene(panelGraph(S`\tan(x+y)=x`), S`k\pi`); sin(panelGraph(S`\tan(x+y)=x`), "No corta el eje y");
    contiene(panelGraph(S`\sin(x+y)=\frac12`), S`\frac{\pi}{6}+2k\pi`); sin(panelGraph("|xy|=x"), "No hay raíces");
  });
  test("el panel de (x-1)^y=1 no niega el corte en el origen", () => sin(panelGraph("(x-1)^y=1"), "No corta el eje y"));
  test("un sistema con infinitas soluciones periódicas las busca en su ventana", () => {
    const r = pide("sistema-panel", `${S`\sin(xy)=1`}\nx=1`).vista; igual(r.tipo, "puntos"); igual(r.puntos.length, 32); assert(r.aproximado, "falta decir hasta dónde se ha mirado");
  });
});
