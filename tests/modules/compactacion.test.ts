import { parse } from "mathjs";
import { describe, test, assert, igual, aprox } from "../runner";
import { exprALatex } from "../../src/algebra/latex";
import { simplificarEcuaciones } from "../../src/algebra/simplificar";
import { compactarExpresion } from "../../src/algebra/expr/compactar";
import { compactarSumasTrigonometricas } from "../../src/algebra/expr/sumasTrigonometricas";
import { normalizarSignosFraccion } from "../../src/algebra/latex/signosFraccion";
import { profundidadFraccion } from "../../src/algebra/expr/combinarFracciones";
import { type Nodo } from "../../src/algebra/expr/nodo";
import { despejarBloqueLatex, despejarEcuaciones } from "../../src/solver/despejar";
import { integralOperadorLatex, integralPrimitivaLatex } from "../../src/solver/integral";

const nodo = (s: string) => parse(s) as unknown as Nodo;
const siete = Array.from({ length: 7 }, (_, i) => `sin(${i + 1}*x)`).join("+");

describe("presentación · signos exteriores y fracciones planas", () => {
  test("signos de numerador y denominador, también con factores simbólicos", () => {
    for (const [s, esperado] of [
      [String.raw`\frac{-1}{2}`, String.raw`-\frac{1}{2}`],
      [String.raw`\frac{1}{-2}`, String.raw`-\frac{1}{2}`],
      [String.raw`\frac{-1}{-2}`, String.raw`\frac{1}{2}`],
      ["(-2*x)/(3*y)", String.raw`-\frac{2x}{3y}`],
      ["(-x)/(-y)", String.raw`\frac{x}{y}`],
    ]) igual(exprALatex(s), esperado, s);
    igual(exprALatex("-0.5", true), String.raw`-\frac{1}{2}`);
    igual(exprALatex("-((-x)/2)"), String.raw`\frac{x}{2}`);
  });

  test("mover signos conserva precedencia y ceros del divisor", () => {
    for (const s of ["1+(-x)/2", "1-(-x)/2", "(-x/2)^2", "(1/(-x))/(-y)", "(-x+1)/(-y)", "-(x+1)/(-y)"]) {
      const original = nodo(s), normal = normalizarSignosFraccion(original);
      for (const x of [-2, 0, 3]) for (const y of [-3, 0, 2]) {
        const a = original.evaluate({ x, y }), b = normal.evaluate({ x, y });
        if (Number.isFinite(a)) aprox(a, b, 1e-12, s);
        else igual(Number.isFinite(b), false, s);
      }
      igual(normalizarSignosFraccion(normal).toString(), normal.toString(), "idempotencia");
    }
    assert(!exprALatex("1+(-x)/2").includes("+-"), "sin doble signo aditivo");
    assert(exprALatex("pm((-x)/2)").includes(String.raw`\pm\left(-\frac{x}{2}\right)`), "± agrupa el argumento negativo");
    assert(exprALatex("(1-x)/2").startsWith(String.raw`\frac{`), "no extraer el signo de un sumando aislado");
  });

  test("aplana dentro de funciones y reduce factores numéricos", () => {
    const original = "atan((sin(x)/2+cos(x)/3)/5)";
    const compacto = compactarExpresion(nodo(original));
    igual(profundidadFraccion(compacto), 1);
    for (const x of [-3, 0, 0.7, 4]) aprox(compacto.evaluate({ x }), Math.atan((Math.sin(x)/2+Math.cos(x)/3)/5), 1e-13);
    igual(exprALatex("sin((x/2)/(3/4))"), String.raw`\sin\left(\frac{2x}{3}\right)`);
    igual(exprALatex(original), String.raw`\arctan\left(\frac{3\sin x+2\cos x}{30}\right)`);
    const s = simplificarEcuaciones([original])[0];
    igual(simplificarEcuaciones([s])[0], s, "simplificación idempotente");
  });

  test("no cancela condiciones ocultas de fracciones multivariables", () => {
    for (const s of ["(a/b)/(c/d)", "atan((x/x)/2)", "(1/x)/(1/y)"])
      igual(profundidadFraccion(compactarExpresion(nodo(s))), profundidadFraccion(nodo(s)), s);
    const seguro = compactarExpresion(nodo("(sin(x)/2+cos(x)/3)/y"));
    igual(profundidadFraccion(seguro), 1);
    igual(Number.isFinite(seguro.evaluate({ x: 0, y: 0 })), false);
  });

  test("operador y primitiva de la integral usan la presentación compartida", () => {
    const s = String.raw`\int_{0}^{1} \frac{\sin{x}/2+\cos{x}/3}{5}\,dx`;
    igual(integralOperadorLatex(s), String.raw`\int_{0}^{1} \frac{3\sin x+2\cos x}{30}\,dx`);
    const primitiva = integralPrimitivaLatex(s);
    assert(primitiva !== null && !primitiva.includes(String.raw`\frac{\frac`), "primitiva plana");
    assert(integralOperadorLatex(String.raw`\int_{0}^{1} -\frac{1}{2}\,dx`).includes(String.raw`-\frac{1}{2}`), "signo fuera de la fracción");
  });
});

describe("simplificación · sumas trigonométricas sin singularidades artificiales", () => {
  test("los siete senos se reducen a tres llamadas sin divisor", () => {
    const s = simplificarEcuaciones([`${siete}+tan(y)=0`])[0];
    const compacto = nodo(s.split("=")[0]);
    igual(compacto.filter(n => n.type === "FunctionNode" && n.fn.name === "sin").length, 1);
    igual(compacto.filter(n => n.type === "FunctionNode" && n.fn.name === "cos").length, 2);
    igual(compacto.filter(n => n.op === "/").length, 0);
    assert(s.includes("tan(y)"), "conserva el otro sumando");
    igual(simplificarEcuaciones([s])[0], s, "idempotencia de la ecuación");
    for (const x of [-4*Math.PI, -2*Math.PI, 0, 2*Math.PI, 4*Math.PI, 1e-10, 0.73, -1.4])
      aprox(compacto.evaluate({ x, y: 0 }), Array.from({ length: 7 }, (_, i) => Math.sin((i+1)*x)).reduce((a,b)=>a+b), 1e-12);
  });

  test("progresiones pares e impares de senos y cosenos conservan valores", () => {
    for (const fn of ["sin", "cos"]) for (const n of [3, 4, 5, 7, 8, 10, 15, 31]) {
      const s = Array.from({ length: n }, (_, i) => `${fn}(${2+3*i}*t)`).reverse().join("+");
      const a = nodo(s), b = compactarSumasTrigonometricas(a);
      assert(b.toString().replace(/\s/g, "").length <= a.toString().replace(/\s/g, "").length, `${fn}/${n}: nunca más largo`);
      for (const t of [-2*Math.PI, -1.731, -0.21, 0, 0.00001, 0.37, 2*Math.PI])
        aprox(b.evaluate({t}), a.evaluate({t}), 1e-10, `${fn}/${n}/${t}`);
      igual(compactarSumasTrigonometricas(b).toString(), b.toString(), "idempotencia");
    }
  });

  test("no inventa progresiones ni mezcla signos, variables o coeficientes", () => {
    for (const s of ["sin(x)+sin(2*x)+sin(4*x)", "sin(x)+sin(2*x)+sin(3*y)", "sin(x)-sin(2*x)+sin(3*x)", "2*sin(x)+sin(2*x)+sin(3*x)", "sin(x)+sin(x)+sin(2*x)"]) {
      const a = nodo(s), b = compactarSumasTrigonometricas(a);
      igual(b.filter(n => n.type === "FunctionNode").length, a.filter(n => n.type === "FunctionNode").length, s);
    }
  });

  test("despejar conserva toda la familia de tangente con la suma compacta", () => {
    const entrada = `${siete}+tan(y)=0`;
    const s = despejarEcuaciones([entrada])[0];
    assert(s.includes("fam(k, pi)"), "familia periódica intacta");
    const rhs = nodo(s.split("=")[1].replace("fam(k, pi)", "k*pi"));
    for (const x of [-2*Math.PI, 0, 2*Math.PI, 0.2, -1.1]) for (const k of [-2, 0, 3]) {
      const y = rhs.evaluate({x,k});
      aprox(nodo(siete).evaluate({x}) + Math.tan(y), 0, 1e-11, s);
    }
    const tex = despejarBloqueLatex([entrada]);
    assert(tex.includes(String.raw`\arctan`) && tex.includes(String.raw`k\in\mathbb{Z}`), "LaTeX de la familia");
    igual((tex.match(/\\sin/g) ?? []).length, 1);
    igual((tex.match(/\\cos/g) ?? []).length, 2);
  });

  test("aplanar una fracción con ± conserva ambas ramas y el período", () => {
    const s = despejarEcuaciones(["sin(2*y)=x"])[0].split("=")[1];
    igual(profundidadFraccion(nodo(s)), 1);
    for (const signo of [-1, 1]) for (const x of [-1, -0.3, 0, 0.7, 1]) for (const k of [-2, 0, 3]) {
      const y = nodo(s.replace(/pm\(acos\(x\)\)/g, `(${signo}*acos(x))`).replace("fam(k, 2 * pi)", "2*k*pi")).evaluate({x,k});
      aprox(Math.sin(2*y), x, 1e-12);
      aprox(y, (Math.PI/2 + signo*Math.acos(x) + 2*k*Math.PI)/2, 1e-12);
    }
  });
});

describe("simplificar · `1^e` con exponente exacto vale 1", () => {
  // El simplificador no demuestra `1^0.7 = 1` y, al no poder verificar el resultado, devolvía la
  // expresión entera sin reducir. Se pliega antes de simplificar.
  test("la potencia de uno no impide reducir el resto", () => {
    igual(simplificarEcuaciones(["1^0.7"])[0], "1");
    igual(simplificarEcuaciones(["2*1^0.7+x"])[0], "x + 2");
    igual(simplificarEcuaciones(["3*(1-0.3)/((3^0.7-1^0.7)*x^0.3)"])[0], "21 / (10 * x ^ 0.3 * (3 ^ 0.7 - 1))");
    igual(simplificarEcuaciones(["3*0.7/((3^0.7-1^0.7)*x^0.3)"])[0], "21 / (10 * x ^ 0.3 * (3 ^ 0.7 - 1))");
  });
  test("un exponente decimal bajo un exponente negativo no bloquea la reducción", () => {
    igual(simplificarEcuaciones(["3*(1-0.3)/((3^0.7-1)*x^0.5)"])[0], "21 / (10 * x ^ (1 / 2) * (3 ^ 0.7 - 1))");
    assert(simplificarEcuaciones(["1/x^0.4"])[0] !== "x ^ (-2 / 5)", "x^(-2/5) admite x<0 y 1/x^0.4 no");
  });
  test("solo se pliega con exponente exacto: 1^(1/0) no es 1", () => {
    assert(simplificarEcuaciones(["1^(1/0)"])[0] !== "1", "1^(1/0) no se pliega a 1");
  });
});
