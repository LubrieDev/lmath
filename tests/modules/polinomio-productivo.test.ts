import { describe, test, assert, igual } from "../runner";
import { plazoSeguridad } from "../../src/CAS/api";
import { expandirPolinomioTexto, operarExpresionExacta, presentarOperacionExpresion, leerEntradaSimbolica, entero } from "../../src/CAS/api";
import { simplificarEcuaciones, simplificarBloqueLatex } from "../../src/algebra/simplificar";
const fijo = { reloj: () => 0 };
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
describe("Polinomios exactos en el panel de simplificación", () => {
  test("la ruta productiva conserva cifras grandes antes de cualquier parseo double", () => {
    for (const [s, esperado] of [["9007199254740993*x - 9007199254740992*x", "x"],
      ["123456789012345678901234567890*y-y", "123456789012345678901234567889 * y"],
      ["0.000000000000000000000000000001*x+0.000000000000000000000000000002*x", "3 * x / 1000000000000000000000000000000"]]) {
      const r = expandirPolinomioTexto(s, fijo); if (r.estado !== "verificada") throw new Error(r.motivo);
      igual(r.texto, esperado); igual(r.proveedor, "operarExpresionExacta");
      const panel = simplificarEcuaciones([s])[0];
      // El formateador puede elegir otra fracción equivalente; la prueba exacta
      // garantiza el valor publicado, también tras una segunda simplificación.
      const v = expandirPolinomioTexto(panel, fijo); if (v.estado !== "verificada") throw new Error(v.motivo);
      igual(v.texto, esperado); igual(simplificarEcuaciones([panel])[0], panel);
    }
  });
  test("un formateador que redondea o cambia el dominio no obtiene autoridad", () => {
    for (const candidato of ["9007199254740992*x", "9007199254740993*x+0/x", "sin(x)", "x^"] ) {
      const r = expandirPolinomioTexto("9007199254740993*x", fijo, () => candidato);
      assert(r.estado === "verificada" && r.texto === "9007199254740993 * x", candidato);
    }
  });
  test("los dígitos llegan intactos hasta el LaTeX del panel", () => {
    const tex = simplificarBloqueLatex(["123456789012345678901234567890*y-y"]);
    assert(tex.includes("123456789012345678901234567889"), tex);
    assert(!tex.includes("123456789012345680000000000000"), "sin redondear al imprimir");
    const r = expandirPolinomioTexto("0.1234567890123456789*x", fijo);
    if (r.estado !== "verificada") throw new Error(r.motivo);
    assert(r.latex.includes("1234567890123456789") && r.latex.includes("10000000000000000000"), "decimal exacto");
  });
  test("expande polinomios multivariantes con notación implícita y fracciones escritas", () => {
    for (const s of ["(x+y)^3", "\\frac{x+y}{7}+\\frac{6x+6y}{7}", "2x+3y+4t-2x", "(x+z)*(x-z)"]) {
      const r = expandirPolinomioTexto(s, fijo); assert(r.estado === "verificada", s);
      const p = simplificarEcuaciones([s])[0]; igual(simplificarEcuaciones([p])[0], p);
    }
  });
  test("deja los agujeros en la ruta que conserva su dominio", () => {
    for (const s of ["x/x", "0/x", "x^0", "(x^2-1)/(x-1)", "sin(x)", "sqrt(x)", "a*x"]) igual(expandirPolinomioTexto(s, fijo).estado, "no-soportado", s);
    assert(simplificarEcuaciones(["x/x"])[0] !== "1", "no borrar x=0");
  });
  test("agotamiento no devuelve coeficientes parciales ni deriva al álgebra double", () => {
    igual(expandirPolinomioTexto("(x+y)^4", { presupuesto: { operaciones: 0 } }).estado, "conservada");
    igual(expandirPolinomioTexto("x+x", { cancelado: () => true }).estado, "conservada");
    igual(expandirPolinomioTexto("1"+"0".repeat(520)+"*x", fijo).estado, "conservada");
    let t = 0;
    igual(expandirPolinomioTexto("x+x", { reloj: () => t++ }, texto => { t += plazoSeguridad(16); return texto; }).estado, "conservada");
  });
  test("la presentación verificada imprime también las exclusiones", () => {
    const s = { operacion: "cancelar" as const, expresion: leer("(x^2-1)/(x-1)"), variable: "x" }, v = operarExpresionExacta(s, fijo);
    if (v.estado !== "calculado") throw new Error(v.motivo);
    const p = presentarOperacionExpresion(s, v.valor, fijo); if (p.estado !== "calculado") throw new Error(p.motivo);
    assert(p.valor.texto.includes("!= 0") && p.valor.latex.includes("\\ne0"), "texto y LaTeX mantienen x != 1");
    assert(!p.valor.reutilizableComoEscalar, "solo mostrar con dominio");
    igual(presentarOperacionExpresion(s, { ...v.valor, expresion: entero(1) }, fijo).estado, "entrada-invalida");
    igual(presentarOperacionExpresion(s, v.valor, { presupuesto: { operaciones: 0 } }).estado, "presupuesto");
    igual(presentarOperacionExpresion(s, v.valor, { cancelado: () => true }).estado, "cancelado");
    const a = { operacion: "expandir" as const, expresion: leer("(x+1)^2"), variables: ["x"] }, b = operarExpresionExacta(a, fijo);
    if (b.estado !== "calculado") throw new Error(b.motivo);
    const c = presentarOperacionExpresion(a, b.valor, fijo); assert(c.estado === "calculado" && c.valor.reutilizableComoEscalar, "polinomio total reutilizable");
  });
});
