import { describe, test, assert, igual, aprox } from "../runner";
import { integrarRacional, verificarPrimitivaRacional, leerEntradaSimbolica, aMathjs, entero, type Expresion } from "../../src/CAS/api";
import { integrarExpr } from "../../src/solver/integrar";
import { compilarFuncion } from "../../src/algebra/evaluador";
const opciones = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000, nodos: 2048 } };
const leer = (s: string): Expresion => { const e = leerEntradaSimbolica(s, "matematico"); if (!e) throw new Error(s); return e.expresion; };
function comprobar(s: string): void {
  const e = leer(s), r = integrarRacional(e, "x", opciones); assert(r.estado === "calculado", `${s}: ${r.estado}`);
  if (r.estado !== "calculado") return;
  assert(verificarPrimitivaRacional(e, r.valor, opciones), "derivación simbólica y exclusiones");
  const texto = aMathjs(r.valor.primitiva)!.toString(), f = compilarFuncion(s, "x"), F = compilarFuncion(texto, "x");
  for (const x of [-3.7, -2.3, -0.8, 0.21, 0.9, 1.7, 3.1]) {
    const h = 2e-6 * Math.max(1, Math.abs(x)), v = f(x), a = F(x + h), b = F(x - h);
    if (typeof v !== "number" || !Number.isFinite(v) || typeof a !== "number" || typeof b !== "number") continue;
    aprox((a - b) / (2 * h), v, 2e-5 * (1 + Math.abs(v)), s);
  }
}
describe("Integración racional exacta por división y fracciones parciales", () => {
  test("cuadráticas generales con discriminante de ambos signos", () => {
    for (const s of ["1/(x^2+x+1)", "(x+3)/(2*x^2+3*x+7)", "1/(x^2-2)", "(7*x-5)/(3*x^2+2*x-4)", "1/(2*x+3)"]) comprobar(s);
  });
  test("factores repetidos: reducción racional más logaritmos y arctangentes", () => {
    for (const s of ["1/(x^2+1)^2", "1/(x^2+1)^3", "(x+2)/(x^2+x+1)^2", "(x^3+1)/((x-1)^2*(x^2+1))", "1/(x-2)^4"]) comprobar(s);
  });
  test("numerador impropio y dos cuadráticas irreducibles", () => {
    comprobar("(x^6+3*x+2)/(x^4+5*x^2+4)"); comprobar("1/(x^4+5*x^2+4)");
  });
  test("las exclusiones originales sobreviven a la cancelación", () => {
    const e = leer("(x-1)/(x^2-1)"), r = integrarRacional(e, "x", opciones); if (r.estado !== "calculado") throw new Error("integración");
    assert(r.valor.exclusiones.length > 0, "exclusiones"); assert(verificarPrimitivaRacional(e, r.valor, opciones), "válida");
    assert(!verificarPrimitivaRacional(e, { ...r.valor, exclusiones: [] }, opciones), "agujeros eliminados");
    assert(!verificarPrimitivaRacional(e, { ...r.valor, primitiva: entero(1) }, opciones), "primitiva alterada");
  });
  test("estados de límites y fragmentos no admitidos", () => {
    igual(integrarRacional(leer("sin(x)"), "x", opciones).estado, "no-soportado");
    igual(integrarRacional(leer("1/(x^3-2)"), "x", opciones).estado, "no-soportado");
    igual(integrarRacional(leer("0/x"), "x", opciones).estado, "calculado");
    igual(integrarRacional(leer("1/(x^2+1)"), "x", { presupuesto: { operaciones: 5 } }).estado, "presupuesto");
    igual(integrarRacional(leer("1/x"), "x", { cancelado: () => true }).estado, "cancelado");
    igual(integrarRacional(leer("1/0"), "x", opciones).estado, "entrada-invalida");
  });
  test("el integrador productivo utiliza el nuevo proveedor", () => {
    for (const s of ["1/(x^2+x+1)", "1/(x^2+1)^2", "(x^3+1)/((x-1)^2*(x^2+1))"]) assert(integrarExpr(s) !== null, s);
  });
  test("40 familias racionales con coeficientes variables", () => {
    for (let i = 1; i <= 20; i++) { comprobar(`(${i}*x+${i + 2})/(x^2+${i}*x+${i * i + 1})`); comprobar(`1/(x^2+${i + 1})^2`); }
  });
});
describe("Integración estructural productiva: sustitución, partes y trigonometría", () => {
  function verificar(s: string): void {
    const p = integrarExpr(s); assert(p !== null, s); if (!p) return;
    const f = compilarFuncion(s, "x"), F = compilarFuncion(p, "x");
    for (const x of [-1.7, -0.8, 0.3, 1.1, 2.2]) { const h = 2e-6, v = Number(f(x)); if (!Number.isFinite(v)) continue;
      aprox((Number(F(x + h)) - Number(F(x - h))) / (2 * h), v, 2e-5 * (1 + Math.abs(v)), s); }
  }
  test("los cinco huecos del inventario inicial tienen ahora primitiva", () => {
    for (const s of ["1/(x^2+x+1)", "x*exp(x)", "log(x,e)", "x*sqrt(x^2+1)", "sin(x)^2"]) verificar(s);
  });
  test("sustitución no lineal por identidad racional de la derivada", () => {
    for (const s of ["2*x*exp(x^2)", "x*cos(x^2+1)", "3*x^2*sin(x^3)", "x/(x^2+1)", "x*sqrt(x^2+1)", "x*cbrt(x^2+1)"]) verificar(s);
  });
  test("partes para polinomios por exponencial, seno o coseno afín", () => {
    for (let k = 1; k <= 5; k++) for (const f of ["exp", "sin", "cos"]) verificar(`x^${k}*${f}(2*x+1)`);
  });
  test("reducción de potencias trigonométricas pares e impares", () => {
    for (let k = 2; k <= 8; k++) for (const f of ["sin", "cos"]) verificar(`${f}(2*x-1)^${k}`);
  });
  test("primitivas del registro y combinación de familias", () => {
    for (const s of ["atan(x)", "tanh(2*x)", "sech(x)", "asinh(x)", "log(x,10)", "1/(x^2+x+1)+sin(x)", "x*exp(x)+log(x,e)"]) verificar(s);
  });
  test("una sustitución aproximada no autoriza una primitiva", () => {
    igual(integrarExpr("(2*x+1)*exp(x^2)"), null);
    igual(integrarExpr("x*sqrt(x^3+1)"), null);
    igual(integrarExpr("(cos(x)+1e-9)/sin(x)"), null, "una perturbación pequeña no es una razón constante exacta");
  });
});
