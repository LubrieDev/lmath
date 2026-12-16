import { describe, test, assert, igual, aprox } from "../runner";
import { simplificarEcuaciones } from "../../src/algebra/simplificar";
import { crearFuncionReal } from "../../src/engine/fields/funcionRealMathjs";
import { normalizarEntrada } from "../../src/algebra/parser";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { exprALatex } from "../../src/algebra/latex";
import { leerEntradaSimbolica, verificarEquivalenciaReal, compilarRealRapido } from "../../src/CAS/api";
import { evaluarArea } from "../../src/host/analysis/areaIntegral";

const norm = (s: string) => insertarProductoImplicito(normalizarEntrada(s));

describe("Regresiones de la campaña de dominios y LaTeX", () => {
  for (const f of ["tan", "sec", "cot", "csc"]) {
    const t = `${f}(${f === "tan" || f === "sec" ? "pi*x/2" : "pi*x"})`;
    for (const source of [`0*${t}`, `${t}-${t}`, `(x-x)*${t}`]) test("no rellena el polo: " + source, () => {
      const original = crearFuncionReal(norm(source));
      const output = simplificarEcuaciones([source])[0];
      assert(!Number.isFinite(original.eval(1)), "el original excluye x=1");
      assert(!Number.isFinite(crearFuncionReal(norm(output)).eval(1)), "la salida conserva la exclusión: " + output);
      igual(crearFuncionReal(norm(output)).eval(0.125), 0, "sí se simplifica/evalúa en el dominio");
    });
  }
  for (const [source, x] of [["1/(1/x)", 0], ["1/(1/(x-2))", 2], ["erf(x)+(1/x)^0", 0],
    ["gamma(x+1)+(1/x)^0", 0], ["erf(x)+1/(1/x)", 0], ["1/sec(pi*x/2)", 1]] as const) {
    test("el consumidor conserva la exclusión: " + source, () => {
      assert(Number.isNaN(crearFuncionReal(norm(source)).eval(x)), "valor indefinido en " + x);
      assert(Number.isFinite(crearFuncionReal(norm(source)).eval(x + 0.125)), "punto válido cercano");
    });
  }
  test("los polos de logaritmos, atanh y raíces inversas no desaparecen en un recíproco", () => {
    for (const [source, x, valid] of [["1/atanh(x)", 1, 0.5], ["1/atanh(x)", -1, -0.5],
      ["1/log10(x)", 0, 10], ["1/log2(x)", 0, 2], ["1/nthRoot(x,-3)", 0, -8]] as const) {
      assert(Number.isNaN(crearFuncionReal(source).eval(x)), source);
      assert(Number.isFinite(crearFuncionReal(source).eval(valid)), source + " punto válido");
    }
  });
  test("las guardas no crean bandas ni confunden compensación IEEE con polos", () => {
    igual(compilarRealRapido("1/(1/x)", ["x"])!(0), 0, "el perfil de trazado sigue teniendo su contrato IEEE");
    aprox(crearFuncionReal("1/(1/x)").eval(1e-14), 1e-14, 1e-28);
    aprox(crearFuncionReal("erf(x)+1/(1/x)").eval(1e-14), 2.1283791670955126e-14, 1e-27);
    igual(crearFuncionReal("1/exp(1000)").eval(0), 0, "compensación de desbordamiento permitida");
  });
  for (const source of [String.raw`\left\{x+1\right\}`, String.raw`\bigl\{x+1\bigr\}`,
    String.raw`2\{x+1\}`, exprALatex("x*(1+y*(2+x*(3+y)))")]) {
    test("las llaves LaTeX son agrupación: " + source, () => {
      const a = leerEntradaSimbolica(source, "matematico");
      const expected = source.startsWith("2") ? "2*(x+1)" : source.includes("y") ? "x*(1+y*(2+x*(3+y)))" : "x+1";
      const b = leerEntradaSimbolica(expected, "matematico");
      assert(!!a && !!b && verificarEquivalenciaReal(a.expresion, b.expresion, { reloj: () => 0 }), "ida y vuelta matemática");
    });
  }
  for (const source of [String.raw`\int_0^1 1/abs(x)dx`, String.raw`\int_0^1 1/sqrt(x^2)dx`,
    String.raw`\int_{-1}^0 1/abs(x)dx`, String.raw`\int_0^{\pi} sin(x)*tan(x)dx`]) {
    test("polo no integrable demostrado: " + source, () => {
      const r = evaluarArea(source, false, { reloj: () => 0, presupuesto: { evaluaciones: 0 } });
      assert(r?.tipo === "etiqueta" && r.etiqueta === "Integral divergente", "diagnóstico analítico sin cuadratura");
    });
  }
});
