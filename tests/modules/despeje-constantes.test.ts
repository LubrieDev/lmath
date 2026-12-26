import { aprox, assert, describe, igual, test } from "../runner";
import { bloqueALatex, compilarExpresion, despejarEcuaciones, normalizarEntrada, simplificarEcuaciones } from "../../src/CAS/api-legado";
import { parse } from "mathjs";
import { resimbolizarConstantes } from "../../src/algebra/expr/radicales";
import type { Nodo } from "../../src/algebra/expr/nodo";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";

const motor = (tex: string, v: Record<string, number>): number =>
  Number(compilarExpresion(insertarProductoImplicito(normalizarEntrada(tex)))(v));
const CONSTANTES = ["\\sinh(1)", "\\arctan(2)", "\\cos(1\\,\\mathrm{rad})", "\\arcsin(\\frac{1}{3})", "\\arccos(\\frac{2}{5})",
  "\\cosh(2)", "\\ln(\\frac{2}{3})", "\\sin 20", "\\sqrt{3}", "e^{2}", "\\pi"];
const LADOS = ["x", "x^2", "\\sin(x)", "3x-1", "\\frac{x}{2}"];

describe("Despejar y con constantes irracionales", () => {
  test("no las convierte en una fracción larga ni en un decimal", () => {
    igual(bloqueALatex(despejarEcuaciones(["y\\sinh(1)=x"])), "y=x\\mathrm{csch}\\left(1\\right)");
    igual(bloqueALatex(despejarEcuaciones(["y\\arctan(2)=x"])), "y=\\frac{x}{\\arctan 2}");
    igual(bloqueALatex(despejarEcuaciones(["y\\arcsin(\\frac{1}{3})=3x-1"])), "y=\\frac{3x-1}{\\arcsin\\left(\\frac{1}{3}\\right)}");
  });
  test("cada resultado es exacto y cumple la ecuación escrita", () => {
    for (const a of CONSTANTES) for (const b of CONSTANTES.slice(0, 5)) for (const x of LADOS) {
      const ec = `y ${a}+${b}=${x}`, tex = bloqueALatex(despejarEcuaciones([ec]));
      assert(tex.startsWith("y=") && !/\d{9,}/.test(tex), `${ec} → ${tex}`);
      for (const v of [0.7, 1.9]) {
        const y = motor(tex.slice(2), { x: v }), derecha = motor(x, { x: v });
        aprox(motor(`y ${a}+${b}`, { x: v, y }), derecha, 1e-8 * Math.max(1, Math.abs(derecha)), ec);
      }
    }
  });
  test("el panel no evalúa las constantes al aplanar una fracción", () => {
    igual(bloqueALatex(["y=\\frac{x}{\\arcsin(\\frac{1}{3})}"]), "y=\\frac{x}{\\arcsin\\left(\\frac{1}{3}\\right)}");
    for (const c of CONSTANTES) for (const e of [`y=\\frac{x}{${c}}`, `y=\\frac{\\frac{x}{2}}{${c}}`])
      for (const tex of [bloqueALatex([e]), bloqueALatex(simplificarEcuaciones([e]))]) {
        assert(!/\d{9,}/.test(tex), `${e} → ${tex}`);
        const izquierda = motor(tex.slice(tex.indexOf("=") + 1), { x: 1.3 });
        aprox(izquierda, motor(e.slice(2), { x: 1.3 }), 1e-10, e);
      }
  });
  test("un decimal escrito por el usuario se queda como estaba", () => {
    igual(bloqueALatex(despejarEcuaciones(["0.5y=x"])), "y=2x");
  });
  test("un decimal cualquiera no se hace pasar por un logaritmo o una raíz exactos", () => {
    const forma = (v: number): string => resimbolizarConstantes(parse(String(v)) as unknown as Nodo).toString();
    let semilla = 7, falsos = 0;
    const azar = (): number => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
    for (let i = 0; i < 20000; i++) {
      const v = Math.atan(azar() * 9) * Math.sinh(azar() * 4) + azar();
      if (forma(v) !== String(v)) falsos++;
    }
    assert(falsos <= 1, `${falsos} reconocidos por azar`);
    for (const [v, t] of [[Math.SQRT2, "sqrt(2)"], [Math.sqrt(45), "3 * sqrt(5)"], [Math.cbrt(54), "3 * nthRoot(2, 3)"],
      [Math.log10(2), "log(2, 10)"], [Math.log10(500), "log(500, 10)"], [Math.log2(3), "log(3, 2)"], [1 / Math.SQRT2, "sqrt(2) / 2"]] as const)
      igual(forma(v), t);
  });
});
