import { describe, test, assert, igual } from "../runner";
import { reducirHermiteRacional, verificarReduccionHermiteRacional, integrarRacional, verificarPrimitivaRacional,
  integrarHermiteTexto, intervaloHermiteTextoValido, leerEntradaSimbolica, racionales, suma, entero, producto, cociente,
  type ReduccionHermiteRacional, type FraccionHermite } from "../../src/CAS/api";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";
import { integrarExpr } from "../../src/solver/integrar";
import { integralPrimitivaLatex } from "../../src/solver/integral";
const opciones = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
const leer = (s: string) => { const e = leerEntradaSimbolica(s, "matematico"); if (!e) throw new Error(s); return e.expresion; };
const q = (n: number, d = 1) => racionales.rac(BigInt(n), BigInt(d));
const texto = (a: FraccionHermite) => `${a.numerador.map(racionales.aTexto).join()}/${a.denominador.map(racionales.aTexto).join()}`;
function reducir(s: string): ReduccionHermiteRacional {
  const e = leer(s), r = reducirHermiteRacional(e, "x", opciones);
  assert(r.estado === "calculado", `${s}: ${r.estado}`); if (r.estado !== "calculado") throw new Error(r.motivo);
  assert(verificarReduccionHermiteRacional(e, "x", r.valor, opciones), "identidad y estructura independientes");
  return r.valor;
}
describe("Hermite racional: reducción exacta independiente de raíces irreducibles", () => {
  test("polo lineal de orden tres tiene resto cero", () => {
    const r = reducir("1/(x-1)^3"); igual(r.polinomio.length, 0);
    igual(texto(r.racional), "-1/2/1,-2,1"); igual(texto(r.resto), "/1");
  });
  test("polo cuadrático separa parte racional y resto libre de cuadrados", () => {
    const r = reducir("1/(x^2+1)^2");
    igual(texto(r.racional), "0,1/2/1,0,1"); igual(texto(r.resto), "1/2/1,0,1");
  });
  test("factores cúbicos y cuárticos repetidos no necesitan raíces", () => {
    for (const s of ["1/(x^3+x+1)^2", "(x^2+1)/(x^3-2)^3", "1/(x^4+x+1)^2",
      "(x^3+2)/(x^4+x+1)^3", "(x+1)/((x^3+x+1)^2*(x^2+1)^2)"]) {
      const r = reducir(s); assert(r.resto.numerador.length > 0, "no confunde reducción con primitiva racional completa");
    }
  });
  test("derivadas racionales de factores de grado alto dejan resto exactamente cero", () => {
    for (const [s, esperado] of [
      ["-(3*x^2+1)/(x^3+x+1)^2", "1/1,1,0,1"],
      ["(2*(x^3+x+1)-(2*x+1)*(3*x^2+1))/(x^3+x+1)^2", "1,2/1,1,0,1"],
      ["-(4*x^3+1)/(x^4+x+1)^2", "1/1,1,0,0,1"],
    ]) {
      const r = reducir(s); igual(texto(r.racional), esperado); igual(r.resto.numerador.length, 0);
    }
    const r = reducir("-3*(3*x^2+1)/(x^3+x+1)^4"); igual(r.resto.numerador.length, 0);
  });
  test("división impropia conserva la primitiva polinómica con constante cero", () => {
    const r = reducir("x^3+2*x+1+1/(x^2+1)^2");
    igual(r.polinomio.map(racionales.aTexto).join(), "0,1,1,0,1/4");
    igual(texto(r.racional), "0,1/2/1,0,1");
    igual(reducir("7/3").polinomio.map(racionales.aTexto).join(), "0,7/3");
    igual(reducir("0").polinomio.length, 0);
  });
  test("agujeros cancelados y ceros multiplicados sobreviven", () => {
    for (const s of ["0/x", "(x-1)/(x-1)", "x^0", "0*(1/(x^3+x+1))"]) {
      const e = leer(s), r = reducir(s); assert(r.exclusiones.length > 0, s);
      assert(!verificarReduccionHermiteRacional(e, "x", { ...r, exclusiones: [] }, opciones), "no publica un dominio ampliado");
    }
  });
  test("una identidad falsa, un denominador nuevo o una variable distinta se rechazan", () => {
    const e = leer("1/(x^2+1)^2"), r = reducir("1/(x^2+1)^2");
    assert(!verificarReduccionHermiteRacional(e, "x", { ...r, racional: { ...r.racional, numerador: [q(1)] } }, opciones), "coeficiente falso");
    assert(!verificarReduccionHermiteRacional(e, "x", { ...r, racional: { numerador: [q(1)], denominador: [q(-7), q(1)] } }, opciones), "nuevo polo");
    assert(!verificarReduccionHermiteRacional(e, "y", r, opciones), "variable ajena");
    assert(!verificarReduccionHermiteRacional(e, "x", { ...r, polinomio: [q(3)] }, opciones), "normalización fija constante cero");
  });
  test("identidad correcta con resto no libre de cuadrados no pasa el contrato", () => {
    const e = leer("1/(x^2+1)^2"), r = reducir("1/(x^2+1)^2");
    const sinReducir = { ...r, racional: { numerador: [], denominador: [q(1)] },
      resto: { numerador: [q(1)], denominador: [q(1), q(0), q(2), q(0), q(1)] } };
    assert(!verificarReduccionHermiteRacional(e, "x", sinReducir, opciones), "estructura comprobada además de la igualdad");
  });
  test("coeficientes escritos mayores que double permanecen exactos", () => {
    const r = reducir("-9007199254740993*(3*x^2+1)/(x^3+x+1)^2");
    igual(r.racional.numerador[0].n, 9007199254740993n); igual(r.resto.numerador.length, 0);
  });
  test("estados no admitidos, vacío, cancelación y presupuesto se conservan", () => {
    igual(reducirHermiteRacional(leer("sin(x)"), "x", opciones).estado, "no-soportado");
    igual(reducirHermiteRacional(leer("1/(x-x)"), "x", opciones).estado, "entrada-invalida");
    igual(reducirHermiteRacional(leer("1/x"), "x", { cancelado: () => true }).estado, "cancelado");
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 1 }, { grado: 1 }, { bits: 1 }, { milisegundos: 0 }]) {
      const r = reducirHermiteRacional(leer("1/(x^3+x+1)^2"), "x", { ...opciones, presupuesto });
      igual(r.estado, "presupuesto"); assert(!("valor" in r), "sin reducción parcial");
    }
  });
  test("generación y prueba pueden compartir todos los contadores", () => {
    const e = leer("1/(x^3+x+1)^2"), recursos = new RecursosExactos(opciones);
    const r = reducirHermiteRacional(e, "x", { recursos }); assert(r.estado === "calculado", "generación"); if (r.estado !== "calculado") return;
    const coste = recursos.estadisticas.operaciones;
    assert(verificarReduccionHermiteRacional(e, "x", r.valor, { recursos }), "prueba independiente");
    assert(recursos.estadisticas.operaciones > coste, "la comprobación no reinicia presupuesto");
    const limitados = new RecursosExactos({ ...opciones, presupuesto: { operaciones: coste } });
    const candidato = reducirHermiteRacional(e, "x", { recursos: limitados }); assert(candidato.estado === "calculado", "solo generación financiada");
    if (candidato.estado === "calculado") assert(!verificarReduccionHermiteRacional(e, "x", candidato.valor, { recursos: limitados }), "no alcanza para publicar");
    assert(limitados.falloSesion?.estado === "presupuesto", "sesión agotada");
  });
  test("primitivas Hermite racionales llegan al integrador y se verifican sin regenerarlas", () => {
    for (const s of ["-(3*x^2+1)/(x^3+x+1)^2", "-(4*x^3+1)/(x^4+x+1)^2", "-3*(3*x^2+1)/(x^3+x+1)^4"]) {
      const e = leer(s), r = integrarRacional(e, "x", opciones);
      assert(r.estado === "calculado" && r.valor.metodo === "hermite-racional", "nuevo proveedor"); if (r.estado !== "calculado") continue;
      assert(verificarPrimitivaRacional(e, r.valor, opciones), "prueba de coeficientes independiente");
      assert(verificarPrimitivaRacional(e, { ...r.valor, primitiva: suma([r.valor.primitiva, entero(7)]) }, opciones), "acepta otra constante sin regenerar una forma canónica");
      const nueva = producto([r.valor.primitiva, cociente(leer("x-7"), leer("x-7"))]);
      assert(!verificarPrimitivaRacional(e, { ...r.valor, primitiva: nueva }, opciones), "misma derivada racional pero nuevo agujero");
      assert(integrarExpr(s) !== null, "consumidor productivo");
    }
  });
  test("el texto y el Barrow productivos retienen cifras exactas y variable original", () => {
    const s = "-9007199254740993*(3*x^2+1)/(x^3+x+1)^2", r = integrarHermiteTexto(s, { reloj: () => 0 });
    assert(r.estado === "verificada" && r.texto.includes("9007199254740993") && r.latex.includes("9007199254740993"), "dos escrituras comprobadas");
    assert(integrarExpr(s)?.includes("9007199254740993") ?? false, "antes de mathjs/double");
    const tex = integralPrimitivaLatex(`\\int_{0}^{1} ${s.replace(/x/g, "t")} \\,dt`);
    assert(tex !== null && tex.includes("9007199254740993") && tex.includes("t") && !tex.includes("x") && tex.endsWith("\\right]_{0}^{1}"), "Barrow exacto con límites");
    igual(integralPrimitivaLatex(`\\int ${s} \\,dx`), null, "sin soporte visual de primitivas sin límites");
  });
  test("Sturm rechaza polos y exige otra prueba para Barrow con agujeros originales", () => {
    const s = "-(3*x^2+1)/(x^3+x+1)^2";
    for (const [a, b, valido] of [["0", "1", true], ["1", "0", true], ["-1", "0", false], ["-2", "-1", true]] as const) {
      const r = intervaloHermiteTextoValido(s, a, b, { reloj: () => 0 });
      assert(r.estado === "calculado" && r.valor === valido, `${a}..${b}`);
    }
    const conAgujero = `${s}*(x-1/2)/(x-1/2)`;
    assert(integrarExpr(conAgujero) !== null, "primitiva conserva exclusión en su certificado");
    const r = intervaloHermiteTextoValido(conAgujero, "0", "1", { reloj: () => 0 });
    assert(r.estado === "calculado" && !r.valor, "el agujero cancelado no desaparece");
    igual(integralPrimitivaLatex(`\\int_{-1}^{0} ${s} \\,dx`), null, "sin Barrow a través del polo");
    const tex = integralPrimitivaLatex(`\\int_{0}^{1} ${conAgujero} \\,dx`);
    assert(tex !== null && tex.startsWith("\\lim_{\\substack{"), "la nueva prueba de extensión permite límites de Barrow; la guarda propia sigue rechazando el agujero");
    igual(intervaloHermiteTextoValido(s, "pi", "2*pi", opciones).estado, "no-soportado", "sin comparar extremos por double");
  });
  test("el adaptador conserva agotamientos y deja fuera las plantillas anteriores", () => {
    const s = "-(3*x^2+1)/(x^3+x+1)^2";
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 1 }, { milisegundos: 0 }])
      igual(integrarHermiteTexto(s, { reloj: () => 0, presupuesto }).estado, "conservada");
    igual(integrarHermiteTexto(s, { cancelado: () => true }).estado, "conservada");
    for (const s of ["x^100", "1/x^25", "1/(x^5+1)", "1/(x^2+1)^2", "sin(x)"])
      igual(integrarHermiteTexto(s).estado, "no-soportado", s);
    igual(integrarHermiteTexto("1/(x^3+x+1)^2", { reloj: () => 0 }).estado, "no-soportado", "resto no nulo conserva la ruta anterior");
  });
});
