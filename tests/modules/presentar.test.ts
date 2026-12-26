import { assert, describe, igual, test } from "../runner";
import { compilarFuncion, derivadaLatex, derivarExpr, integralPrimitivaLatex, normalizarEntrada } from "../../src/CAS/api-legado";
import { leer } from "../../src/expresiones/arbol";
import { latex } from "../../src/expresiones/escribir";
import { evaluar } from "../../src/expresiones/evaluar";
import { formaCorta, presentarConCondiciones } from "../../src/expresiones/presentar";
import { describirCalculo } from "../../src/host/analysis/calculo";
import { simplificar } from "../../src/expresiones/simplificar";

const S = String.raw;
const derivada = (f: string): string => derivadaLatex([f]).replace(/^f'\\left\(x\\right\) = /, "");
const primitiva = (f: string): string => integralPrimitivaLatex(S`\int_{2}^{3} ${f} \, dx`)!.replace(/^\\left\[|\\right\]_\{2\}\^\{3\}$/g, "");

describe("derivadas: la forma corta con su dominio", () => {
  for (const [f, esperada] of [
    [S`\frac{x^2-1}{x+1}`, S`1,\quad x\ne -1`],
    [S`\frac{1-x^3}{1-x}`, S`2x+1,\quad x\ne 1`],
    [S`\frac{\sin(x)}{1+\cos(x)}`, S`\frac{1}{\cos x+1},\quad x\ne \pi+2k\pi`],
    [S`\sin(x)\cos(x)`, S`\cos{2x}`],
    [S`\arcsin(\sqrt{x})`, S`\frac{1}{2\sqrt{x-x^{2}}},\quad 0< x< 1`],
    [S`\ln(\ln(x))`, S`\frac{1}{x\ln x},\quad x> 1`],
    [S`(x+1)^5`, S`5\left(x+1\right)^{4}`],
    [S`\frac{\sin(x)}{x}`, S`\frac{x\cos x-\sin x}{x^{2}},\quad x\ne 0`],
    ["floor(x)", S`0,\quad x\ne k`],
    ["xe^x", S`e^{x}\left( x+1\right)`],
  ] as const) test(f, () => igual(derivada(f), esperada));
  test("ninguna condición va en español dentro de la fórmula", () => {
    for (const f of [S`\sqrt{x}`, S`\frac{1}{x}`, S`\tan(x)`, S`\ln(x)`, "|x|", "x^x"]) assert(!derivada(f).includes("\\text"), derivada(f));
  });
});

describe("primitivas: la forma corta", () => {
  for (const [f, esperada] of [
    [S`x^3-3x+1`, S`\frac{x^{4}-6x^{2}+4x}{4}`],
    [S`\frac{x}{x^2+1}`, S`\frac{\ln\left(x^{2}+1\right)}{2}`],
    [S`\frac{x^3}{x-1}`, S`\frac{x^{3}}{3}+\frac{x^{2}}{2}+x+\ln\left|x-1\right|`],
    [S`x\ln(x)`, S`\frac{x^{2}\left(2\ln x-1\right)}{4}`],
    [S`e^{2x}-3e^x`, S`\frac{e^{x}\left(e^{x}-6\right)}{2}`],
  ] as const) test(f, () => igual(primitiva(f), esperada));
});

describe("la forma corta no cambia el valor ni el dominio", () => {
  const FUNCIONES = [S`\frac{x^2-1}{x+1}`, S`x\sqrt{x+1}`, S`\sqrt{x}(x-3)`, S`x^{\frac{2}{3}}(x-5)`, S`\frac{x^3}{x-1}`, S`\sin(2x)\cos(2x)`, S`\frac{x^4-1}{x^2+1}`, S`x^3e^x`, S`\tan(x)^2`, S`\ln(\frac{x+1}{x-1})`, S`\frac{2.3\sin(1.7x+0.4)}{x+1}`, S`\sqrt{\frac{x-1}{x+1}}`];
  for (const f of FUNCIONES) test(f, () => {
    // La derivada que se dibuja no pasa por la forma corta: sirve de referencia, y la diferencia central de `f`, de otra.
    const [cuerpo] = derivada(f).split(",\\quad "), e = leer(cuerpo).e, motor = compilarFuncion(derivarExpr(f)!, "x"), g = compilarFuncion(normalizarEntrada(f), "x");
    let vistos = 0;
    for (let x = -4.37; x < 5; x += 0.413) {
      const a = motor(x) as number;
      if (!Number.isFinite(a) || Math.abs(a) > 1e4) continue;
      vistos++;
      const b = evaluar(e, { x }), h = 1e-5, c = ((g(x + h) as number) - (g(x - h) as number)) / (2 * h);
      assert(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)), `x=${x}: ${a} ≠ ${b}`);
      assert(Math.abs(b - c) <= 1e-4 * Math.max(1, Math.abs(b)), `x=${x}: diferencia central ${c}, no ${b}`);
    }
    assert(vistos > 5, `solo ${vistos} puntos`);
  });
  test("la condición que se cancela se escribe aunque nadie la hubiera escrito", () => {
    igual(presentarConCondiciones(S`\frac{x^2-4}{x-2}`), S`x+2,\quad x\ne 2`);
    igual(presentarConCondiciones(S`\frac{x^2-4}{x-2}\quad\text{si }x > 0`), S`x+2,\quad x> 0`);
  });
  test("una condición que no se entiende se queda como estaba", () => igual(presentarConCondiciones(S`2x\quad\text{si }\operatorname{rara}(x) > 0`), S`2x,\quad \operatorname{rara}(x) > 0`));
  test("lo que ya está bien no se toca", () => { for (const s of ["2x", S`2e^{2x}-3e^{x}`, S`e^{x}\left(x+1\right)`, S`\frac{x-\sin x\cos x}{2}`]) igual(formaCorta(s), null, s); });
});

describe("la medida de una expresión sencilla", () => {
  for (const [de, a] of [[S`\frac{x^2-6x}{2}`, S`\frac{x\left(x-6\right)}{2}`], [S`2x\ln x+x`, S`2x\ln x+x`], [S`4\ln x-2`, S`4\ln x-2`], [S`\frac{-x-1}{x^2}`, S`-\frac{x+1}{x^{2}}`],
    [S`-x^2e^{-x}-2xe^{-x}-2e^{-x}`, S`-\frac{x^{2}+2x+2}{e^{x}}`], [S`\frac{16-6x}{50x^2}`, S`\frac{8-3x}{25x^{2}}`]] as const) test(de, () => igual(simplificar(de).tex, a));
});

describe("los números largos conservan todas sus cifras", () => {
  for (const [s, esperado] of [["9007199254740993+x", "9007199254740993+x"], [S`\frac{10000000000000001}{50000000000000000}x`, S`\frac{10000000000000001x}{50000000000000000}`], ["123456789012345678901234567890x", "123456789012345678901234567890x"], ["10000000000000001(x+1)", S`10000000000000001\left(x+1\right)`], ["x^{10000000000000001}", "x^{10000000000000001}"]] as const) test(s, () => igual(latex(leer(s).e), esperado));
  test("un exponente decimal largo sigue pidiendo base no negativa", () => igual(leer("x^{2.00000000000000001}").noNegativos.length, 1));
  test("una función con nombre desconocido no se lee como letras sueltas", () => { let fallo = false; try { leer(S`\operatorname{rara}(x)`); } catch { fallo = true; } assert(fallo, "rara"); igual(latex(leer(S`\operatorname{arccot}(x)`).e), latex(leer(S`\operatorname{arccot} x`).e)); });
  test("nadie puede escribir el nombre interno", () => { let fallo = false; try { leer("largo_0"); } catch { fallo = true; } assert(fallo, "largo_0"); });
});

describe("hiperbólicas inversas con sus dos nombres", () => {
  for (const s of [S`\operatorname{arsinh}(x)`, S`\operatorname{arcsinh}\left(x\right)`, S`\operatorname{arsinh} x`, "arcsinh(x)", S`\arcsinh(x)`, "asinh(x)"]) test(s, () => {
    igual(latex(leer(s).e), S`\operatorname{arsinh} x`);
    const v = compilarFuncion(normalizarEntrada(s), "x")(0.5) as number;
    assert(Math.abs(Math.sinh(v) - 0.5) < 1e-12, `vale ${v}`);
  });
  test("lo que escribe el álgebra se vuelve a leer", () => { for (const f of ["asinh", "acosh", "atanh"]) { const e = leer(`${f}(2x+1)`).e; igual(latex(leer(latex(e)).e), latex(e)); } });
  test("a·r·sinh x sigue siendo un producto", () => igual(normalizarEntrada(S`ar\sinh(x)`).includes("asinh"), false));
});

describe("límites con su forma exacta demostrada", () => {
  const limite = (f: string, a: string): string => describirCalculo("limit", S`\lim_{x \to ${a}} ${f}`, [null], new Map()).resultado.replace(/^.*?(?==|\\approx)/, "");
  for (const [f, a, tex, valor] of [
    [S`\frac{\sqrt[3]{x}-\sqrt[3]{2}}{x-2}`, "2", S`\frac{\sqrt[3]{2}}{6}`, 1 / (3 * Math.cbrt(4))],
    [S`\tan(x)+\sin(x)`, S`\frac{\pi}{4}`, S`1+\frac{\sqrt{2}}{2}`, 1 + Math.SQRT1_2],
    [S`\arctan(x)`, "3", S`\arctan 3`, Math.atan(3)],
    [S`\cos(x)`, S`\frac{\pi}{12}`, S`\frac{\sqrt{6}+\sqrt{2}}{4}`, Math.cos(Math.PI / 12)],
    [S`\frac{\sqrt{x}-\sqrt{7}}{x-7}`, "7", S`\frac{\sqrt{7}}{14}`, 1 / (2 * Math.sqrt(7))],
    [S`\sqrt{x}+\sqrt{5}`, "0", S`\sqrt{5}`, Math.sqrt(5)],
  ] as const) test(`${f} en ${a}`, () => igual(limite(f, a), `= ${tex} \\approx ${Number(valor.toPrecision(6))}`));
  test("donde no hay límite no se inventa uno", () => { for (const [f, a] of [[S`\frac{|x|}{x}`, "0"], [S`\tan(x)`, S`\frac{\pi}{2}`], [S`\sqrt{x}+\sqrt{-x}+1`, "0"]] as const) assert(!/= [-\d\\f]/.test(limite(f, a)), `${f}: ${limite(f, a)}`); });
});

describe("ángulos con valor conocido", () => {
  for (const [de, a, v] of [[S`\sin\frac{\pi}{4}`, S`\frac{\sqrt{2}}{2}`, Math.sin(Math.PI / 4)], [S`\cos\frac{\pi}{12}`, S`\frac{\sqrt{6}+\sqrt{2}}{4}`, Math.cos(Math.PI / 12)], [S`\sin 45`, S`\frac{\sqrt{2}}{2}`, Math.SQRT1_2], [S`\sin\frac{\pi}{7}`, S`\sin{\frac{\pi}{7}}`, Math.sin(Math.PI / 7)], [S`\sqrt{\frac{1}{2}}`, S`\frac{\sqrt{2}}{2}`, Math.SQRT1_2]] as const)
    test(de, () => { const r = simplificar(de); igual(r.tex, a); assert(Math.abs(evaluar(r.e) - v) < 1e-12, `${evaluar(r.e)}`); });
});
