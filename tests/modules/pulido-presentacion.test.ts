import { describe, test, assert, igual, aprox } from "../runner";
import { exprALatex } from "../../src/algebra/latex";
import { normalizarEntrada, comandosNoSoportados } from "../../src/algebra/parser";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { compilarExpresion } from "../../src/algebra/evaluador";
import { despejarBloqueLatex } from "../../src/solver/despejar";
import { simplificarEcuaciones } from "../../src/algebra/simplificar";

const compilar = (s: string) => {
  const normal = insertarProductoImplicito(normalizarEntrada(s));
  try { return compilarExpresion(normal); }
  catch (e) { throw new Error(`${s} → ${normal}: ${(e as Error).message}`); }
};
const real = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const suma = "sin(4*x)*(1+2*cos(2*x)*(1+2*cos(x)))";
const puntos = [-2, -0.7, 0, 0.3, 2];

/** Comprueba el significado de la fórmula PUBLICADA, no solo el AST previo. */
function idaYVuelta(s: string): void {
  const tex = exprALatex(s), a = compilar(s), b = compilar(tex);
  for (const x of puntos) for (const y of puntos) {
    const scope = { x, y, z: y, a: x, b: y, c: x, n: y };
    const va = a(scope), vb = b(scope);
    igual(real(va), real(vb), `${s} → ${tex}, dominio en ${x},${y}`);
    if (real(va) && real(vb)) aprox(va, vb, 1e-10 * Math.max(1, Math.abs(va)), `${s} → ${tex}`);
  }
}

describe("presentación · agrupación y significado de la salida", () => {
  test("corchetes visibles en la suma y en la familia despejada", () => {
    const tex = exprALatex(suma);
    assert(tex.includes(String.raw`\left[`) && tex.includes(String.raw`\right]`), tex);
    idaYVuelta(suma);
    idaYVuelta(`atan(-(${suma}))`);
    const siete = Array.from({length: 7}, (_, i) => `sin(${i+1}*x)`).join("+");
    const sol = despejarBloqueLatex(simplificarEcuaciones([`${siete}+tan(y)=0`]));
    assert(sol.includes(String.raw`\left[`) && sol.includes(String.raw`k\in\mathbb{Z}`), sol);
  });

  test("jerarquía de agrupación en productos, restas, signos y potencias", () => {
    for (const s of ["x*(1+y*(2+x))", "x*(1+y*(2+x*(3+y)))", "(1+x*(2+y))^2", "-(1+x*(2+y))", "x-(1+y*(2+x))", `pm(1+${suma})`])
      idaYVuelta(s);
    assert(exprALatex("x*(1+y*(2+x*(3+y)))").includes(String.raw`\left\{`), "tercer nivel con llaves");
    assert(!exprALatex("x*(1+y)").includes(String.raw`\left[`), "grupo simple conserva paréntesis");
  });

  test("el parser admite corchetes LaTeX escalables y bigl sin convertirlos en alternativas", () => {
    for (const s of [String.raw`\sin(4x)\bigl[1+2\cos(2x)(1+2\cos x)\bigr]`, exprALatex(suma), exprALatex("x*(1+y*(2+x*(3+y)))")]) {
      igual(comandosNoSoportados(s).length, 0, s);
      assert(!normalizarEntrada(s).includes("["), "agrupación convertida a paréntesis");
      idaYVuelta(s);
    }
  });

  test("signos de productos de fracciones y sumas enteramente negativas", () => {
    igual(exprALatex("(-x/2)*(-y/3)"), String.raw`\frac{x}{2}\frac{y}{3}`);
    igual(exprALatex("(-x-y)/(-z)").replace(/\s/g, ""), String.raw`\frac{x+y}{z}`);
    for (const s of ["(-x/2)*(-y/3)", "(-x/2)*(y/3)", "(-x/2)*(-y/3)*(-z/4)", "(-x-y)/(-z)", "(-x+y)/(-z)", "(-x*y-x)/(-z)", "((-x)/y)^2", "1-(-x/2)*(-y/3)"])
      idaYVuelta(s);
  });

  test("recíprocos trigonométricos no se convierten en funciones inversas", () => {
    for (const fn of ["sin", "cos", "tan", "sinh", "cosh", "tanh", "asin", "atan", "log"]) {
      for (const exp of ["-1", "(-1)", "-2", "(-2)"]) {
        const s = `${fn}(x)^${exp}`, tex = exprALatex(s);
        assert(tex.startsWith(String.raw`\frac{1}{`), `${s}: ${tex}`);
        idaYVuelta(s);
      }
    }
    igual(exprALatex("asin(x)"), String.raw`\arcsin x`);
  });

  test("potencias positivas, racionales y simbólicas de funciones conservan su base", () => {
    igual(exprALatex("sin(x)^(1/2)"), String.raw`\sqrt{\sin x}`);
    igual(exprALatex("sin(x)^n"), String.raw`\left(\sin x\right)^{n}`);
    assert(exprALatex("sin(x)^(-49/50)").includes(String.raw`\frac{49}{50}`), "fracción explícita exacta en el recíproco");
    for (const s of ["sin(x)^2", "sin(x)^n", "sin(x)^(1/2)", "cos(x)^(-1/2)", "sin(x)^(-49/50)", "sin(x)^0.625", "sin(x)^0.555", "atan(x)^(-1)"])
      idaYVuelta(s);
  });

  test("fusionar raíces pares respeta el cero de la otra base", () => {
    for (const s of ["sqrt(x^2)*sqrt(y)", "sqrt(0)*sqrt(x)", "sqrt(x^2)*sqrt(y)*sqrt(2)", "sqrt(x)*sqrt(y)"])
      idaYVuelta(s);
    igual((exprALatex("sqrt(x^2)*sqrt(y)").match(/\\sqrt/g) ?? []).length, 2);
    igual((exprALatex("sqrt(0)*sqrt(x)").match(/\\sqrt/g) ?? []).length, 2);
  });

  test("se mantienen las fusiones seguras y las raíces impares", () => {
    for (const s of ["sqrt(2)*sqrt(x)", "sqrt(x^2)*sqrt(y^2)", "nthRoot(x,3)*nthRoot(y,3)", "nthRoot(x,5)*nthRoot(y,5)"])
      idaYVuelta(s);
    igual((exprALatex("sqrt(2)*sqrt(x)").match(/\\sqrt/g) ?? []).length, 1);
    igual((exprALatex("sqrt(x^2)*sqrt(y^2)").match(/\\sqrt/g) ?? []).length, 1);
  });

  test("logaritmos con base y argumentos anidados sobreviven al copiado", () => {
    for (const s of ["log(x,2)", "log(x)", "ln(x)^(-2)", "log(x,2)^2", "log(sin(x)+2,3)", "log(log(x,2),3)", "log(x,sqrt(2))", "log(x,y)"])
      idaYVuelta(s);
  });

  test("la notación de inversa no consume prefijos de otros exponentes", () => {
    for (const [s, esperado] of [[String.raw`\sin^{-10}(x)`, "sin(x)^(-10)"], [String.raw`\sin^-1.5(x)`, "sin(x)^(-1.5)"], [String.raw`\arcsin^{-1}(x)`, "asin(x)^(-1)"]]) {
      const a = compilar(s), b = compilar(esperado);
      for (const x of [0.2, 0.7]) aprox(a({x}) as number, b({x}) as number, 1e-6, s);
    }
    igual(normalizarEntrada(String.raw`\sin^{-1}(x)`).trim(), "asin (x)");
    aprox(compilar("2sin^-1(x)")({x: 0.3}) as number, 2*Math.asin(0.3), 1e-12);
  });
});
