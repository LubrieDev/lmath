import { parse } from "mathjs";
import { describe, test, assert, igual, aprox } from "../runner";
import { compactarSumasTrigonometricas } from "../../src/algebra/expr/sumasTrigonometricas";
import { compactarExpresion } from "../../src/algebra/expr/compactar";
import { simplificarEcuaciones } from "../../src/algebra/simplificar";
import { exprALatex } from "../../src/algebra/latex";
import { normalizarEntrada } from "../../src/algebra/parser";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { compilarExpresion } from "../../src/algebra/evaluador";
import { type Nodo } from "../../src/algebra/expr/nodo";
import { normalizarConstantesExactas } from "../../src/algebra/expr/constantesExactas";

const nodo = (s: string) => parse(s) as unknown as Nodo;
const compile = (s: string) => compilarExpresion(insertarProductoImplicito(normalizarEntrada(s)));
const real = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

describe("release · extended compaction and independent domains", () => {
  test("root extraction reduces exact integer coefficients before they are protected inside powers", () => {
    for (const [source, expected] of [
      ['sqrt(3/4)', String.raw`\frac{\sqrt{3}}{2}`],
      ['(3/4)^(1/2)', String.raw`\frac{\sqrt{3}}{2}`],
      ['sqrt(27/16)', String.raw`\frac{3\sqrt{3}}{4}`],
      ['(27/16)^(1/2)', String.raw`\frac{3\sqrt{3}}{4}`],
    ]) {
      const compact = normalizarConstantesExactas(nodo(source));
      const tex = exprALatex(compact.toString());
      igual(tex, expected, source);
      aprox(compact.evaluate(), nodo(source).evaluate(), 1e-14, source);
      igual(exprALatex(normalizarConstantesExactas(compact).toString()), tex, 'display idempotence');
    }
    const tex = exprALatex(normalizarConstantesExactas(nodo('(sqrt(3/4))^(-1)')).toString());
    assert(tex.includes(String.raw`\frac{\sqrt{3}}{2}`), tex);
  });
  test("common amplitudes and exact common phases compact without holes", () => {
    for (const fn of ["sin", "cos"]) for (const amplitude of ["2", "-3", "(2/3)", "sqrt(2)"]) {
      const source = Array.from({length: 7}, (_, i) => `${amplitude}*${fn}(${i+1}*x+pi/6)`).join("+");
      const a = nodo(source), b = compactarSumasTrigonometricas(a);
      if (amplitude !== "sqrt(2)") assert(b.filter(n=>n.type === "FunctionNode").length < 7, source);
      for (const x of [-4*Math.PI, -2, -Math.PI/6, 0, 0.13, 2*Math.PI])
        aprox(b.evaluate({x}), a.evaluate({x}), 1e-11, source);
      igual(compactarSumasTrigonometricas(b).toString(), b.toString(), "idempotence");
    }
  });

  test("symmetric unequal coefficients factor while asymmetric sums remain", () => {
    for (const fn of ["sin", "cos"]) {
      const source = `2*${fn}(x+pi/4)+3*${fn}(2*x+pi/4)+2*${fn}(3*x+pi/4)`;
      const b = compactarSumasTrigonometricas(nodo(source));
      igual(b.filter(n=>n.type === "FunctionNode").length, 2);
      const tex = compile(exprALatex(source)), a = compile(source);
      for (const x of [-Math.PI, -0.5, 0, 1, Math.PI]) aprox(tex({x}) as number, a({x}) as number, 1e-11);
      const simplified = simplificarEcuaciones([source])[0];
      igual(simplificarEcuaciones([simplified])[0], simplified);
    }
    for (const s of ["2*sin(x)+3*sin(2*x)+4*sin(3*x)", "sin(x)+sin(2*x+1)+sin(3*x)", "sin(x)+sin(2*y)+sin(3*x)"])
      igual(compactarSumasTrigonometricas(nodo(s)).toString(), nodo(s).toString());
  });

  test("mixed sine/cosine groups compact independently and preserve other terms", () => {
    const s = Array.from({length: 7}, (_, i) => `2*sin(${i+1}*x+pi/6)+3*cos(${i+1}*y+pi/4)`).join("+")+"+tan(z)";
    const compact = compactarSumasTrigonometricas(nodo(s));
    assert(compact.filter(n=>n.type === "FunctionNode").length <= 7, compact.toString());
    for (const x of [-1, 0, 1]) for (const y of [-2, 0, 0.7]) for (const z of [-0.3, 0, 0.2])
      aprox(compact.evaluate({x,y,z}), nodo(s).evaluate({x,y,z}), 1e-11);
  });

  test("four independent variables preserve denominator exclusions after compaction and LaTeX", () => {
    const sources = ["(a/b)/(c/d)", "(a/2+b/3)/(c/5+d/7)", "sqrt(a^2)*sqrt(b)", "(a/b)/(1/c)", "(a-a)/b", "atan((a/b)/(c/d))"];
    for (const s of sources) {
      const original = compile(s);
      const versions = [compile(compactarExpresion(nodo(s)).toString()), compile(exprALatex(s))];
      for (const a of [-2, 0, 1]) for (const b of [-3, 0, 2])
        for (const c of [-1, 0, 3]) for (const d of [-4, 0, 2]) {
          const scope = {a,b,c,d}, expected = original(scope);
          for (const version of versions) {
            const actual = version(scope);
            igual(real(actual), real(expected), `${s}, ${JSON.stringify(scope)} domain`);
            if (real(actual) && real(expected)) aprox(actual, expected, 1e-11, s);
          }
        }
    }
  });
});
