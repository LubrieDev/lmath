import { describe, test, assert, igual } from "../runner";
import { integrarRacional, verificarPrimitivaRacional, leerEntradaSimbolica, suma, entero, integrarHermiteTexto,
  type PrimitivaRacional, type Expresion, racionales } from "../../src/CAS/api";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";
import { integrarExpr } from "../../src/solver/integrar";
import { integralPrimitivaLatex } from "../../src/solver/integral";
const opciones = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000, nodos: 2048 } };
const leer = (s: string): Expresion => leerEntradaSimbolica(s, "matematico")!.expresion;
const candidato = (s: string, primitiva: string): PrimitivaRacional => {
  // The generator supplies source metadata only; the proposed formula is
  // written separately and may differ from every generated template.
  const original = leer(s), base = integrarRacional(original, "x", opciones);
  if (base.estado !== "calculado") throw new Error(s + ": " + base.estado);
  return { ...base.valor, primitiva: leer(primitiva) };
};
describe("Primitivas racionales: comprobación independiente y residuos logarítmicos", () => {
  test("acepta constantes distintas y logaritmos equivalentes sin regenerar la plantilla", () => {
    for (const [s, F] of [["1/x", "ln(abs(3*x))+7"], ["2*x/(x^2+1)", "ln(x^2+1)-11"],
      ["(2*x+1)/(x^2+x+1)", "ln(x^2+x+1)"], ["1/(x^2+1)", "atan(x)+9"], ["1/(x^2-2)", "ln(abs((x-sqrt(2))/(x+sqrt(2))))/(2*sqrt(2))+3"]]) {
      assert(verificarPrimitivaRacional(leer(s), candidato(s, F), opciones), s + " => " + F);
    }
  });
  test("una candidata escrita a mano no necesita una factorización admisible del integrando", () => {
    const s = "(3*x^2+1)/(x^3+x+1)", e = leer(s);
    const v: PrimitivaRacional = { variable: "x", primitiva: leer("ln(abs(x^3+x+1))+5"), exclusiones: [[racionales.rac(1n), racionales.rac(1n), racionales.rac(0n), racionales.rac(1n)]],
      metodo: "division-parciales-lineales-cuadraticas", identidad: "derivada-verificada-exactamente" };
    assert(verificarPrimitivaRacional(e, v, opciones), "método declarado no se usa como receta de generación");
  });
  test("rechaza nuevos agujeros aunque su derivada o el valor se cancelen", () => {
    for (const [s, F] of [["1/x", "ln(abs(x))+0/(x-7)"], ["1/(x^2+1)", "atan(x)+(x-7)/(x-7)"],
      ["1/(x^2+1)", "-atan(1/x)"], ["1/x", "ln(x)"], ["1/x", "ln(abs(x))+0*sqrt(-1)"],
      ["1/x", "ln(abs(x))+0*ln(0)"], ["1/x", "ln(abs(x))+y"], ["1/x", "log(abs(x),2)"], ["1/x", "2*ln(abs(x))"]]) {
      assert(!verificarPrimitivaRacional(leer(s), candidato(s, F), opciones), s + " => " + F);
    }
  });
  test("la norma del numerador no pierde un cero contra un polo conjugado", () => {
    const s = "1/(x^2+1)", v = candidato(s, "atan(x)");
    for (const F of ["atan(x)+0*ln(abs((x-sqrt(2))/(x+sqrt(2))))", "atan(x)+0/((x-sqrt(2))/(x+sqrt(2)))"])
      assert(!verificarPrimitivaRacional(leer(s), { ...v, primitiva: leer(F) }, opciones), "agujeros en ambas raíces aunque la norma del cociente se reduzca a uno");
    assert(verificarPrimitivaRacional(leer(s), candidato(s, "atan(x)+(x^2+1)/(x^2+1)"), opciones), "denominador sin raíces reales no añade agujeros");
  });
  test("residuos racionales de factores cúbicos y cuárticos dan logaritmos exactos", () => {
    for (let k = 1; k <= 12; k++) for (const s of [`${k}*(3*x^2+1)/(x^3+x+${k})`, `(4*x^3+1)/(x^4+x+${k})`,
      `(3*x^2+1)/(x^3+x+${k})-(3*x^2+1)/(x^3+x+${k})^2`]) {
      const r = integrarRacional(leer(s), "x", opciones); assert(r.estado === "calculado", s); if (r.estado !== "calculado") continue;
      assert(["hermite-logaritmica-racional", "division-parciales-lineales-cuadraticas"].includes(r.valor.metodo), "logaritmos generales o factores reducibles de grado bajo"); assert(verificarPrimitivaRacional(leer(s), r.valor, opciones), "valor y dominio");
      assert(verificarPrimitivaRacional(leer(s), { ...r.valor, primitiva: suma([r.valor.primitiva, entero(13)]) }, opciones), "constante libre");
    }
  });
  test("combina restos de grado alto con logaritmos y arctangentes cuadráticos", () => {
    for (const s of ["(3*x^2+1)/(x^3+x+1)+1/(x^2+1)", "(4*x^3+1)/(x^4+x+1)+1/(x^2-2)",
      "x^3+2/3+(3*x^2+1)/(x^3+x+1)-2/(x-2)^3"]) {
      const r = integrarRacional(leer(s), "x", opciones); assert(r.estado === "calculado", s);
      if (r.estado === "calculado") assert(verificarPrimitivaRacional(leer(s), r.valor, opciones), s);
    }
    igual(integrarRacional(leer("1/(x^3+x+1)"), "x", opciones).estado, "no-soportado", "residuo algebraico pendiente no se convierte en aproximación");
  });
  test("texto y Barrow publican logaritmos exactos, conservando cifras y polos", () => {
    const s = "9007199254740993*(3*x^2+1)/(x^3+x+1)", r = integrarHermiteTexto(s, { reloj: () => 0 });
    assert(r.estado === "verificada" && r.texto.includes("9007199254740993") && r.latex.includes("9007199254740993"), "escrituras comprobadas");
    assert(integrarExpr(s)?.includes("9007199254740993") ?? false, "consumidor exacto antes de mathjs");
    assert(integralPrimitivaLatex(`\\int_{0}^{1} ${s} \\,dx`)?.includes("9007199254740993") ?? false, "Barrow con intervalo seguro");
    igual(integralPrimitivaLatex(`\\int_{-1}^{0} ${s} \\,dx`), null, "cruza una raíz cúbica real");
    igual(integralPrimitivaLatex(`\\int ${s} \\,dx`), null, "la UI sigue exigiendo ambos límites");
  });
  test("la prueba consume la misma sesión y respeta cancelación y agotamiento", () => {
    const s = "(3*x^2+1)/(x^3+x+1)", e = leer(s), v = candidato(s, "ln(abs(x^3+x+1))");
    const recursos = new RecursosExactos({ reloj: () => 0 }); assert(verificarPrimitivaRacional(e, v, { recursos }), "prueba");
    assert(recursos.estadisticas.operaciones > 0 && recursos.estadisticas.celdas > 0, "contadores compartidos");
    assert(!verificarPrimitivaRacional(e, v, { presupuesto: { operaciones: 0 }, reloj: () => 0 }), "sin presupuesto");
    assert(!verificarPrimitivaRacional(e, v, { cancelado: () => true }), "cancelación");
    igual(integrarHermiteTexto(s, { presupuesto: { operaciones: 0 } }).estado, "conservada", "sin downgrade");
  });
  test("una fracción anidada compacta no genera árboles intermedios sin límite", () => {
    let g = "x"; for (let i = 0; i < 5; i++) g = `((${g})+1)/((${g})+2)`;
    const original = leer(`0/(${g})`), p: PrimitivaRacional = { variable: "x", primitiva: leer(`0*ln(abs(${g}))`), exclusiones: [],
      metodo: "division-parciales-lineales-cuadraticas", identidad: "derivada-verificada-exactamente" };
    // Source extraction is independent of integration and retains the written
    // denominator restrictions even though the reduced value is zero.
    const base = integrarRacional(original, "x", opciones); assert(base.estado === "calculado", "fuente compacta admitida"); if (base.estado !== "calculado") return;
    const recursos = new RecursosExactos({ reloj: () => 0, presupuesto: { nodos: 512 } });
    assert(!verificarPrimitivaRacional(original, { ...p, exclusiones: base.valor.exclusiones }, { recursos }), "conserva cuando crece la fracción sin reducir");
    igual(recursos.falloSesion?.estado, "presupuesto"); igual(recursos.falloSesion?.motivo, "fracción de prueba de primitiva", "se acota el intermedio, no solo la entrada");
  });
});
