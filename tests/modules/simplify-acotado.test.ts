import { assert, describe, igual, test } from "../runner";
import { derivative, parse, simplify } from "mathjs";
import {
  LIMITE_SIMPLIFY, dentroDePresupuesto, derivativeAcotado, medirSimplify, simplifyAcotado,
} from "../../src/algebra/expr/simplifyAcotado";
import { notablesDeImplicita } from "../../src/math/notablesImplicita";
import { derivarEcuacion } from "../../src/CAS/api-legado";
import { simplificarEcuaciones } from "../../src/algebra/simplificar";

const producto = (k: number) => Array.from({ length: k }, (_, i) => `(x-${i + 1})`).join("*");
const paresTrig = (k: number) => Array.from({ length: k }, (_, i) => `sin(${i + 1}*x)^2+cos(${i + 1}*x)^2`).join("+");

describe("mathjs simplify/derivative con presupuesto determinista", () => {
  test("la medida cuenta operandos de sumas y productos aplanados, sin paréntesis", () => {
    igual(medirSimplify(parse(producto(12))).operandos, 12);
    igual(medirSimplify(parse("((a+b)+(c-d))-e")).operandos, 5);
    igual(medirSimplify(parse("a*(b+c)")).operandos, 2);
    igual(medirSimplify(parse("sin(a+b+c)")).operandos, 3);
    igual(medirSimplify(parse("x")).operandos, 0);
  });

  test("dentro del presupuesto da exactamente lo mismo que mathjs", () => {
    for (const s of ["x+x+x", "2*x*3*x", "(x^2-1)/(x-1)", "sqrt(x)^2", producto(6)]) {
      igual(simplifyAcotado(s).toString(), simplify(s).toString(), s);
      igual(derivativeAcotado(s, "x").toString(), derivative(s, "x").toString(), "d/dx " + s);
    }
    igual(derivativeAcotado("x^3", "x", { simplify: false }).toString(), derivative("x^3", "x", { simplify: false }).toString());
  });

  test("fuera del presupuesto devuelve la MISMA expresión sin simplificar, sin lanzar", () => {
    const grande = parse(paresTrig(LIMITE_SIMPLIFY.operandos));
    assert(!dentroDePresupuesto(medirSimplify(grande)), "la entrada patológica excede el presupuesto");
    const r = simplifyAcotado(grande);
    igual(r.toString(), grande.toString());
    assert(r !== grande, "se devuelve una copia, no el mismo árbol");
  });

  // Estas tres entradas congelaban el hilo de Obsidian entre 18 s y varios minutos (medido
  // 2026-11-30). Si la guarda dejara de aplicarse en alguna llamada, la prueba no terminaría.
  test("las entradas que congelaban la interfaz terminan", () => {
    const r = notablesDeImplicita(`y^2=${producto(12)}`);
    assert(r !== null, "la curva tiene resumen (aunque sea parcial)");
    derivarEcuacion(`y=${producto(12)}`);
    simplificarEcuaciones([`y=${paresTrig(16)}`]);
  });
});
