import { calcularEdo } from "../../src/diferenciales/hallar";
import { esVistaEdo, type VistaEdo } from "../../src/diferenciales/contratos";
import { ErrorEdo, leerEdo } from "../../src/diferenciales/lectura";
import { ORDEN_METODO, campoDe, porPasos, trayecto, valorEn } from "../../src/diferenciales/numerico";
import { leer } from "../../src/expresiones/arbol";
import { evaluar } from "../../src/expresiones/evaluar";
import { assert, test } from "../runner";

const vista = (s: string): VistaEdo => { const v = calcularEdo(s); assert(v !== null && esVistaEdo(v), `sin vista: ${s}`); return v!; };
const falla = (s: string): string => { try { leerEdo(s); return ""; } catch (x) { if (x instanceof ErrorEdo) return x.falla.codigo; throw x; } };
/** El valor de `y = …` en un punto. */
const en = (tex: string, x: number, libre = "x"): number => evaluar(leer(tex.slice(tex.indexOf("=") + 1)).e, { [libre]: x });
const cerca = (a: number, b: number, que: string): void => assert(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${que}: ${a} en vez de ${b}`);

// Lo esperado sale del libro de Sage (cap. 10) o de resolverlas a mano, nunca del motor.
const exp = Math.exp, r3 = Math.sqrt(3);
const PARTICULARES: readonly (readonly [string, (x: number) => number, string?])[] = [
  ["y' + 3y = e^x\ny(0)=1", (x) => exp(x) / 4 + 3 / 4 * exp(-3 * x)],
  ["y'+2y=x^2-2x+3\ny(0)=1", (x) => x * x / 2 - 3 * x / 2 + 9 / 4 - 5 / 4 * exp(-2 * x)],
  ["y y' = x\ny(0)=-2", (x) => -Math.sqrt(x * x + 4)],
  ["y'=e^{x+y}\ny(0)=0", (x) => -Math.log(2 - exp(x))],
  ["y'-y=xy^4\ny(0)=1", (x) => Math.cbrt(1 / (1 / 3 - x + 2 / 3 * exp(-3 * x)))],
  ["x^2y'=y^2+xy+x^2\ny(1)=1", (x) => x * Math.tan(Math.log(x) + Math.PI / 4)],
  ["y'=(x+y)^2\ny(0)=0", (x) => Math.tan(x) - x],
  ["y' \\ln y = y \\sin x\ny(0)=e", (x) => exp(Math.sqrt(3 - 2 * Math.cos(x)))],
  ["\\frac{dP}{dt}=0.3P(1-P/100)\nP(0)=10", (t) => 100 / (1 + 9 * exp(-0.3 * t)), "t"],
  ["y'=y^2-4\ny(0)=0", (x) => -2 * Math.tanh(2 * x)],
  ["y''+3y=x^2-7x+31\ny(0)=1, y'(0)=2", (x) => x * x / 3 - 7 * x / 3 + 91 / 9 + 13 * r3 / 9 * Math.sin(r3 * x) - 82 / 9 * Math.cos(r3 * x)],
  ["y''-3y'-4y=\\sin x\ny(0)=1, y'(0)=-1", (x) => exp(4 * x) / 85 + 9 / 10 * exp(-x) + 3 / 34 * Math.cos(x) - 5 / 34 * Math.sin(x)],
  ["y''+2y'+y=xe^{-x}\ny(0)=1, y'(0)=0", (x) => exp(-x) * (1 + x + x ** 3 / 6)],
  ["x^2y''+xy'-y=0\ny(1)=1, y'(1)=0", (x) => (x + 1 / x) / 2],
  ["x^2y''-3xy'+4y=0\ny(1)=0, y'(1)=1", (x) => x * x * Math.log(x)],
  ["y''=6x\ny(0)=0, y(1)=3", (x) => x ** 3 + 2 * x],
];

console.log("\n── Ecuaciones diferenciales ──");
test("las soluciones particulares valen lo que las de los libros", () => {
  for (const [s, f, libre] of PARTICULARES) {
    const v = vista(s), tex = v.particulares[0].tex;
    assert(tex !== null, `${s}: ${v.particulares[0].nota}`);
    for (const x of s.includes("y(1)") || s.includes("(1)=") ? [0.83, 1.27] : [0.13, 0.37]) cerca(en(tex!, x, libre), f(x), s);
  }
});
test("una exacta y una reducida a exacta dan la relación entre las dos letras", () => {
  const F = (tex: string, x: number, y: number): number => evaluar(leer(tex.slice(0, tex.lastIndexOf("="))).e, { x, y });
  const [g] = vista("y'=\\frac{\\cos y-2x}{y+x\\sin y}").general, h = (x: number, y: number): number => x * x - x * Math.cos(y) + y * y / 2;
  cerca(F(g, 0.7, 1.3) - F(g, 0.2, 0.4), h(0.7, 1.3) - h(0.2, 0.4), g);
  const v = vista("(2x+y)dx+(x+2y)dy=0\ny(0)=1");
  assert(v.tipo === "exacta" && v.particulares[0].tex!.endsWith("=1"), JSON.stringify(v.particulares));
});
test("lo que no se sabe se dice, y no se inventa", () => {
  assert(vista("y'=e^{-x^2}").notas.includes("sinPrimitiva"), "e^{-x²} no tiene primitiva elemental");
  const v = vista("y'=x+y^2\ny(0)=0");
  assert(v.general.length === 0 && v.particulares[0].tex === null && v.particulares[0].nota === "soloNumerica", JSON.stringify(v));
});
test("donde pasan varias soluciones no se elige una", () => {
  const v = vista("y'=3y^{2/3}\ny(0)=0\ny(0)=1");
  assert(v.particulares[0].nota === "sinUnicidad", JSON.stringify(v.particulares));
  cerca(en(v.particulares[1].tex!, 0.7), 1.7 ** 3, "(x+1)³");
  assert(vista("y'=\\frac{1}{x}\ny(0)=1").particulares[0].nota === "fueraDominio", "1/x en 0");
});
test("las soluciones constantes no se pierden al separar", () => {
  const v = vista("y'=y^2\ny(0)=0");
  assert(v.singulares.join() === "y=0" && v.particulares[0].tex === "y=0", JSON.stringify(v));
});
test("con valores en dos puntos puede haber una, ninguna o infinitas", () => {
  const v = vista("y''+y=0\ny(0)=0, y(\\pi)=0\ny(0)=0, y(\\pi)=1\ny(0)=0, y(\\pi/2)=3");
  assert(v.particulares.map((p) => p.nota).join() === "infinitas,sinSolucion,", JSON.stringify(v.particulares));
  cerca(en(v.particulares[2].tex!, 0.4), 3 * Math.sin(0.4), "3 sin x");
  cerca(Math.round(v.particulares[2].pendiente! * 1e8) / 1e8, 3, "pendiente");
});
test("los sistemas lineales: solución y clase del origen", () => {
  const CASOS: readonly (readonly [string, string])[] = [["x'=y, y'=-x", "centro"], ["x'=2x+y, y'=x+2y", "nodoInestable"], ["x'=x, y'=-2y", "silla"], ["x'=-x+2y, y'=-2x-y", "focoEstable"], ["x'=x+y, y'=x+y", "degenerado"], ["x'=-x, y'=-3y", "nodoEstable"], ["x'=x-y, y'=x+y", "focoInestable"]];
  for (const [s, clase] of CASOS) assert(vista(s).equilibrios[0].clase === clase, `${s}: ${vista(s).equilibrios[0].clase}`);
  const [x, y] = vista("x'=3x-4y\ny'=x-y\n(1,1)").particulares[0].tex!.split(",\\quad ");
  cerca(en(x, 0.6, "t"), exp(0.6) * (1 - 1.2), "x"); cerca(en(y, 0.6, "t"), exp(0.6) * (1 - 0.6), "y");
});
test("los equilibrios que la linealización no decide quedan sin decidir", () => {
  const v = vista("x'=x-xy\ny'=xy-y");
  assert(v.equilibrios.map((q) => q.clase).join() === "silla,sinDecidir", JSON.stringify(v.equilibrios));
  const c = vista("x'=x(3-x-2y), y'=y(2-x-y)");
  assert(c.equilibrios.map((q) => `${q.en}:${q.clase}`).join(" ") === "0,0:nodoInestable 0,2:nodoEstable 1,1:silla 3,0:nodoEstable" && !c.notas.includes("equilibriosParciales"), JSON.stringify(c.equilibrios));
  assert(vista("x'=y, y'=-\\sin x").notas.includes("equilibriosParciales"), "hay infinitos");
  assert(vista("y'=y^2(1-y)").equilibrios.map((q) => q.clase).join() === "semiestable,estable", "semiestable");
  assert(vista("y'=y^3").equilibrios[0].clase === "inestable", "cúbica");
});
test("cada método baja el error con su orden", () => {
  const F = campoDe(leerEdo("y'=x-y")), exacta = 1 + 2 * exp(-2);
  for (const [m, orden] of Object.entries(ORDEN_METODO) as [keyof typeof ORDEN_METODO, number][]) {
    const e = (h: number): number => Math.abs(porPasos(F, m, { x: 0, u: [1] }, h, Math.round(2 / h)).pop()!.u[0] - exacta), p = Math.log2(e(0.1) / e(0.05));
    assert(Math.abs(p - orden) < 0.15, `${m}: orden ${p}`);
  }
  const [, a, b] = porPasos(F, "euler", { x: 0, u: [1] }, 0.5, 2);
  assert(a.u[0] === 0.5 && b.u[0] === 0.5, "Euler a mano: 1, 0.5, 0.5");
});
test("una solución que se va a infinito se para antes", () => {
  const { puntos, corta } = trayecto(campoDe(leerEdo("y'=y^2")), { x: 0, u: [1] }, 3), fin = puntos[puntos.length - 1].x;
  assert(corta && fin < 1 && fin > 0.999, `llegó a ${fin}`);
  assert(Math.abs(valorEn(campoDe(leerEdo("y''=-y")), { x: 0, u: [0, 1] }, -2)![0] + Math.sin(2)) < 1e-9, "hacia atrás");
});
test("todas las maneras de escribir la derivada se leen igual", () => {
  for (const s of ["y'=2y", "\\frac{dy}{dx}=2y", "\\dfrac{dy}{dx} = 2y", "dy/dx = 2y", "y^{\\prime}=2y", "y'(x)=2y(x)", "2y\\,dx-dy=0", "\\frac{\\mathrm{d}y}{\\mathrm{d}x}=2y", "$y' = 2y$"]) {
    const d = leerEdo(s);
    assert(d.orden === 1 && d.libre === "x" && evaluar(d.f[0], { x: 5, y: 3 }) === 6, s);
  }
  for (const s of ["\\ddot{x}=-x", "x''=-x", "\\frac{d^2x}{dt^2}=-x", "\\frac{d^{2}x}{dt^{2}}=-x"]) { const d = leerEdo(s); assert(d.orden === 2 && d.libre === "t" && d.funciones[0] === "x", s); }
});
test("lo que no se puede leer dice qué falla", () => {
  const CASOS: readonly (readonly [string, string])[] = [["", "vacio"], ["y=x", "sinDerivada"], ["(y')^2=x", "noDespejable"], ["y'''=x", "orden"], ["y'=ay", "simbolo"], ["y''=0\ny(0)=1", "datos"], ["y''=0\ny'(0)=1, y'(1)=2", "datos"], ["y'=y\ny'=x", "sobran"], ["y'=y\neuler: h=0", "metodo"], ["y'=y\nrk4: n=2.5", "metodo"], ["y'=y\nx(0)=1", "datos"]];
  for (const [s, codigo] of CASOS) assert(falla(s) === codigo, `${JSON.stringify(s)}: ${falla(s)} en vez de ${codigo}`);
});
