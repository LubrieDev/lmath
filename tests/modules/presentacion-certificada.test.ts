import { describe, test, assert, igual } from "../runner";
import {
  type ContextoSimbolico, type Expresion, type PeticionCalculo, type ResultadoCalculo, type PresentacionCalculo,
  type FormasCalculo, type FormulaSupuestos, calcularIntegral, presentarCalculo, expresionExactaLatex,
  ErrorPresentacion, transformarReal, entero, racional, racionales, simbolo, constante,
  suma, producto, potencia, aplicacion, resta, cociente, literal, numFlotante, leerEntradaSimbolica,
} from "../../src/CAS/api";

const opciones = { reloj: () => 0 };
const x = simbolo("x"), a = simbolo("a"), b = simbolo("b"), c = simbolo("c"), d = simbolo("d");
const cmp = (izquierda: Expresion, derecha: Expresion): FormulaSupuestos => ({ tipo: "comparacion", izquierda, operador: "!=", derecha });
const ctx: ContextoSimbolico = { uso: "integrar", variable: "x", supuestos: [
  { simbolo: "a", propiedad: "positivo" }, { simbolo: "b", propiedad: "positivo" },
], condiciones: { tipo: "y", condiciones: [cmp(a, b), cmp(d, entero(1))] } };
const vacio: ContextoSimbolico = { uso: "integrar", variable: "x", supuestos: [] };
function familia(A: Expresion = a, B: Expresion = b, C: Expresion = c, D: Expresion = d): PeticionCalculo {
  const q = resta(entero(1), D);
  return { tipo: "integral-propia", variable: "x", inferior: A, superior: B,
    integrando: cociente(producto([C, q]), producto([resta(potencia(B, q), potencia(A, q)), potencia(x, D)])) };
}
function resultado(s: PeticionCalculo, contexto = ctx): Extract<ResultadoCalculo, { estado: "demostrada" }> {
  const r = calcularIntegral(s, contexto, opciones);
  if (r.estado !== "demostrada") throw new Error(`${r.estado}: ${r.motivo}`);
  return r;
}
function presentar(s: PeticionCalculo, contexto = ctx, formas?: FormasCalculo): Extract<PresentacionCalculo, { estado: "presentada" }> {
  const p = presentarCalculo(s, resultado(s, contexto), contexto, { verificacion: opciones, formas });
  if (p.estado !== "presentada") throw new Error(p.motivo);
  return p;
}
function rechazo(fn: () => string, motivo: ErrorPresentacion["motivo"]): void {
  try { fn(); } catch (e) { assert(e instanceof ErrorPresentacion && e.motivo === motivo, "rechazo esperado"); return; }
  throw new Error("faltó rechazo");
}

describe("E15 · escritura exacta sin álgebra", () => {
  test("dígitos decimales y enteros grandes nunca pasan por Number", () => {
    igual(expresionExactaLatex(leerEntradaSimbolica("0.125", "matematico")!.expresion), "\\frac{1}{8}");
    igual(expresionExactaLatex(leerEntradaSimbolica("9007199254740993", "matematico")!.expresion), "9007199254740993");
    igual(expresionExactaLatex(racional(racionales.rac(-7n, 13n))), "-\\frac{7}{13}");
  });
  test("cero multiplicado por inverso conserva el denominador", () => {
    igual(expresionExactaLatex(cociente(entero(0), x)), "\\frac{0}{x}");
    igual(expresionExactaLatex(cociente(x, x)), "\\frac{x}{x}");
  });
  test("no elimina módulos, raíces ni potencias anidadas", () => {
    igual(expresionExactaLatex(aplicacion("sqrt", [potencia(x, entero(2))])), "\\sqrt{x^{2}}");
    igual(expresionExactaLatex(aplicacion("abs", [x])), "\\left|x\\right|");
    igual(expresionExactaLatex(potencia(potencia(x, entero(2)), racional(racionales.rac(1n, 2n)))), "\\left(x^{2}\\right)^{\\frac{1}{2}}");
  });
  test("potencia racional y potencia principal permanecen distintas", () => {
    const q = racional(racionales.rac(1n, 5n));
    igual(expresionExactaLatex(potencia(x, q)), "x^{\\frac{1}{5}}");
    igual(expresionExactaLatex(aplicacion("potenciaReal", [x, q])), "\\operatorname{pot}_{\\mathrm{pr}}\\left(x,\\frac{1}{5}\\right)");
  });
  test("agrupa bases negativas, sumas y denominadores compuestos", () => {
    igual(expresionExactaLatex(potencia(entero(-2), entero(2))), "\\left(-2\\right)^{2}");
    igual(expresionExactaLatex(producto([resta(x, entero(1)), suma([x, entero(1)])])), "\\left(x-1\\right)\\cdot \\left(x+1\\right)");
    igual(expresionExactaLatex(cociente(entero(2), resta(x, entero(1)))), "\\frac{2}{\\left(x-1\\right)}");
  });
  test("signos de productos y restas son notación, no simplificación", () => {
    igual(expresionExactaLatex(resta(x, producto([entero(2), a]))), "x-2\\cdot a");
    igual(expresionExactaLatex(producto([entero(-2), entero(-3), x])), "2\\cdot 3\\cdot x");
  });
  test("base logarítmica y argumentos trigonométricos son explícitos", () => {
    igual(expresionExactaLatex(aplicacion("log", [x, entero(10)])), "\\log_{10}\\left(x\\right)");
    igual(expresionExactaLatex(aplicacion("log", [x, constante("e")])), "\\ln\\left(x\\right)");
    igual(expresionExactaLatex(aplicacion("sin", [entero(30)])), "\\sin\\left(30\\,\\mathrm{rad}\\right)");
  });
  test("nombres compuestos se escriben como un único identificador", () => {
    igual(expresionExactaLatex(simbolo("theta_2")), "\\mathrm{theta\\_2}");
    for (const n of ["x}\\htmlId{bad}{1}", "x$", "α", "a".repeat(65)]) rechazo(() => expresionExactaLatex(simbolo(n)), "no-soportado");
  });
  test("flotantes y funciones desconocidas no reciben una apariencia exacta", () => {
    rechazo(() => expresionExactaLatex(literal(numFlotante(0.1))), "no-soportado");
    rechazo(() => expresionExactaLatex(aplicacion("foo", [x])), "no-soportado");
    rechazo(() => expresionExactaLatex({ clase: "constante", nombre: "constructor", hash: 0 } as unknown as Expresion), "no-soportado");
  });
  test("ciclos, profundidad, ancho y bigint externos quedan acotados", () => {
    const ciclo = { clase: "suma", sumandos: [] as Expresion[], hash: 0 };
    ciclo.sumandos.push(ciclo as Expresion);
    rechazo(() => expresionExactaLatex(ciclo as Expresion), "entrada-invalida");
    let profundo: Expresion = x; for (let i = 0; i < 70; i++) profundo = aplicacion("abs", [profundo]);
    rechazo(() => expresionExactaLatex(profundo), "presupuesto");
    rechazo(() => expresionExactaLatex({ clase: "suma", sumandos: Array(5000).fill(x), hash: 0 }), "presupuesto");
    rechazo(() => expresionExactaLatex(entero(1n << 9000n)), "presupuesto");
    rechazo(() => expresionExactaLatex(suma(Array(1500).fill(simbolo("a".repeat(64))))), "presupuesto");
  });
});

describe("E15 · presentación de cálculo con alcance visible", () => {
  test("familia simbólica muestra operador, Barrow, valor y todas las condiciones", () => {
    const p = presentar(familia());
    igual(p.inferior, "a"); igual(p.superior, "b"); igual(p.valor, "c");
    assert(p.operador.startsWith("\\int_{a}^{b}") && p.operador.endsWith("\\mathrm{d}x"), "límites y diferencial");
    assert(p.condiciones.includes("a>0") && p.condiciones.includes("b>0") && p.condiciones.includes("\\left(a\\right)\\ne\\left(b\\right)") && p.condiciones.includes("\\left(d\\right)\\ne\\left(1\\right)"), "cuatro hipótesis");
    assert(p.dominio.startsWith("x>0") && p.dominio.includes(p.condiciones), "alcance de la primitiva");
    igual(p.filas.length, 4); assert(p.filas[0].latex.endsWith("=c") && p.filas[1].latex.endsWith("_{a}^{b}=c"), "dos identidades con el mismo valor");
    assert(p.filas[2].latex.includes("\\mathbb{R}^{5}"), "contrato real visible");
  });
  test("forma logarítmica separada no introduce la condición d!=1", () => {
    const s: PeticionCalculo = { tipo: "integral-propia", variable: "x", inferior: a, superior: b,
      integrando: cociente(c, producto([x, aplicacion("log", [cociente(b, a), constante("e")])])) };
    const p = presentar(s, { ...ctx, condiciones: cmp(a, b) });
    assert(p.integrando.includes("\\ln") && !p.condiciones.includes("\\left(d\\right)"), "logaritmo y condiciones propias"); igual(p.valor, "c");
  });
  test("el ejemplo radical admite formas racionalizadas comprobadas externamente", () => {
    const A = aplicacion("sqrt", [racional(racionales.rac(3n, 4n))]), B = aplicacion("sqrt", [entero(5)]);
    const s = familia(A, B, entero(64), entero(2)), r = resultado(s, vacio);
    const k = transformarReal(cociente(entero(-64), resta(potencia(B, entero(-1)), potencia(A, entero(-1)))), vacio, opciones);
    assert(k.estado === "demostrada", "álgebra del coeficiente antes de presentar");
    if (k.estado !== "demostrada") return;
    const p = presentar(s, vacio, { integrando: producto([k.expresion, potencia(x, entero(-2))]),
      primitiva: producto([entero(-1), k.expresion, potencia(x, entero(-1))]),
      inferior: cociente(aplicacion("sqrt", [entero(3)]), entero(2)) });
    igual(p.inferior, "\\frac{\\sqrt{3}}{2}"); igual(p.superior, "\\sqrt{5}"); igual(p.valor, "64");
    assert(p.integrando.includes("17") && p.integrando.includes("192") && p.integrando.includes("640"), "coeficiente general racionalizado");
  });
  test("límites decimales exactos se repiten sin cambio en operador y Barrow", () => {
    const A = leerEntradaSimbolica("0.125", "matematico")!.expresion, B = leerEntradaSimbolica("2.5637", "matematico")!.expresion;
    const p = presentar(familia(A, B, entero(-7), entero(2)), vacio);
    igual(p.inferior, "\\frac{1}{8}"); igual(p.superior, "\\frac{25637}{10000}"); igual(p.valor, "-7");
    assert(p.filas.slice(0, 2).every(h => h.latex.includes(`_{${p.inferior}}^{${p.superior}}`)), "mismos extremos exactos");
  });
  test("orientación invertida y extremos iguales conservan el valor correspondiente", () => {
    const s: PeticionCalculo = { tipo: "integral-propia", variable: "x", inferior: entero(3), superior: entero(1), integrando: x };
    const p = presentar(s, vacio); igual(p.valor, "-4"); assert(p.operador.startsWith("\\int_{3}^{1}"), "orientación");
    igual(presentar({ ...s, inferior: entero(1) }, vacio).valor, "0");
  });
  test("otra variable y parámetro C no chocan con la constante de integración", () => {
    const s: PeticionCalculo = { tipo: "primitiva", variable: "t", integrando: producto([simbolo("C"), simbolo("t")]) };
    const p = presentar(s, { ...vacio, variable: "t" });
    assert(p.operador.endsWith("\\mathrm{d}t") && p.primitiva.includes("t^{2}") && p.primitiva.includes("C"), "variable y parámetro");
    assert(p.filas[1].latex.endsWith("+\\text{const.}") && p.valor === undefined, "constante independiente");
  });
  test("intervalos exactos, disyunciones y conjunciones conservan agrupación", () => {
    const s: PeticionCalculo = { tipo: "integral-propia", variable: "x", inferior: entero(1), superior: entero(2), integrando: x };
    const condiciones: FormulaSupuestos = { tipo: "y", condiciones: [
      { tipo: "intervalo", simbolo: "a", inferior: { valor: racionales.rac(1n, 3n), cerrado: true }, superior: { valor: racionales.rac(2n), cerrado: false } },
      { tipo: "o", condiciones: [cmp(b, entero(0)), cmp(c, entero(0))] },
    ] };
    const p = presentar(s, { ...vacio, condiciones });
    assert(p.condiciones.includes("a\\in [\\frac{1}{3},2)") && p.condiciones.includes("\\lor ") && p.condiciones.includes("\\land "), "operadores y extremos exactos");
  });
  test("rechaza cálculo alterado y condiciones ajenas al consumidor", () => {
    const s = familia(), r = resultado(s);
    for (const malo of [{ ...r, valor: entero(99) }, { ...r, primitiva: entero(0) }])
      igual(presentarCalculo(s, malo, ctx, { verificacion: opciones }).estado, "rechazada");
    igual(presentarCalculo(s, r, vacio, { verificacion: opciones }).estado, "rechazada");
    const p = presentarCalculo(s, { ...r, contexto: vacio }, ctx, { verificacion: opciones });
    assert(p.estado === "presentada" && p.condiciones.includes("a>0"), "hipótesis provienen del consumidor");
  });
  test("formas falsas de cada campo no pasan a la igualdad visible", () => {
    const s = familia(), r = resultado(s);
    for (const formas of [{ integrando: entero(0) }, { primitiva: entero(0) }, { inferior: b }, { superior: a }, { valor: entero(99) }]) {
      const p = presentarCalculo(s, r, ctx, { formas, verificacion: opciones });
      assert(p.estado === "rechazada" && p.motivo === "forma-no-verificada", "identidad de cada campo");
    }
  });
  test("estados pendientes y fórmula degenerada nunca se muestran como demostrados", () => {
    const s = familia(entero(1), entero(2), entero(0), entero(1));
    igual(presentarCalculo(s, calcularIntegral(s, vacio, opciones), vacio, { verificacion: opciones }).estado, "rechazada");
    for (const estado of ["cancelado", "presupuesto", "requiere-condiciones"] as const)
      igual(presentarCalculo(familia(), { estado, motivo: "pendiente" }, ctx).estado, "rechazada");
  });
  test("cancelación o presupuesto de verificación no publica una identidad", () => {
    const s = familia(), r = resultado(s);
    igual(presentarCalculo(s, r, ctx, { verificacion: { cancelado: () => true } }).estado, "rechazada");
    igual(presentarCalculo(s, r, ctx, { verificacion: { ...opciones, presupuesto: { operaciones: 0 } } }).estado, "rechazada");
  });
  test("la presentación no modifica árboles ni cambia el resultado al repetirse", () => {
    const s = familia(), r = resultado(s), primitiva = r.primitiva, integrando = s.integrando;
    const p = presentarCalculo(s, r, ctx, { verificacion: opciones }), q = presentarCalculo(s, r, ctx, { verificacion: opciones });
    igual(JSON.stringify(p), JSON.stringify(q)); assert(primitiva === r.primitiva && integrando === s.integrando, "identidades de AST intactas");
  });
  test("familias exactas generadas repiten límites y valor en ambas filas", () => {
    for (let i = 0; i < 12; i++) {
      const p = presentar(familia(entero(1), entero(3), entero(i - 6), racional(racionales.rac(BigInt(i + 3), 17n))), vacio);
      igual(p.valor, String(i - 6)); assert(p.filas.slice(0, 2).every(h => h.latex.endsWith(`=${p.valor}`)), "valor de ambas identidades");
    }
  });
});
