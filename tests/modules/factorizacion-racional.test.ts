import { describe, test, assert, igual } from "../runner";
import { factorizarRacional, verificarFactorizacionRacional, ejecutarProveedorExacto, leerEntradaSimbolica, racionales } from "../../src/CAS/api";
const opciones = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
function leer(s: string) {
  const e = leerEntradaSimbolica(s, "matematico"); assert(!!e, s);
  const r = ejecutarProveedorExacto({ operacion: "polinomio", expresion: e!.expresion, variable: "x" }, opciones);
  if (r.estado !== "calculado" || r.valor.operacion !== "polinomio") throw new Error(s); return r.valor.polinomio;
}
describe("Factorización irreducible racional acotada", () => {
  test("x^4-1 se descompone completamente", () => {
    const a = leer("x^4-1"), r = factorizarRacional(a, opciones); assert(r.estado === "calculado", "calculado");
    if (r.estado !== "calculado") return; igual(r.valor.factores.length, 3); assert(verificarFactorizacionRacional(a, r.valor, opciones), "verificación");
  });
  test("factores cuadráticos sin raíces racionales", () => {
    const a = leer("x^4+5*x^2+4"), r = factorizarRacional(a, opciones); assert(r.estado === "calculado", "Kronecker");
    if (r.estado !== "calculado") return; igual(r.valor.factores.length, 2); assert(verificarFactorizacionRacional(a, r.valor, opciones), "dos irreducibles");
  });
  test("irreducibilidad en grados 2, 3, 4 y 5", () => {
    for (const s of ["x^2+1", "x^3-2", "x^4+x+1", "x^5-x-1"]) {
      const a = leer(s), r = factorizarRacional(a, opciones); assert(r.estado === "calculado", s);
      if (r.estado !== "calculado") continue; igual(r.valor.factores.length, 1); assert(verificarFactorizacionRacional(a, r.valor, opciones), s);
    }
  });
  test("coeficientes racionales, contenido y multiplicidades", () => {
    const a = leer("(3/7)*(2*x-1)^3*(x^2+1)^2"), r = factorizarRacional(a, opciones); assert(r.estado === "calculado", "calculado");
    if (r.estado !== "calculado") return; igual(racionales.aTexto(r.valor.contenido), "24/7");
    igual(r.valor.factores.map(f => f.multiplicidad).sort().join(), "2,3"); assert(verificarFactorizacionRacional(a, r.valor, opciones), "identidad exacta");
  });
  test("reconstruir no basta: se rechazan factores reducibles y multiplicidades falsas", () => {
    const a = leer("x^4+5*x^2+4"), r = factorizarRacional(a, opciones); if (r.estado !== "calculado") throw new Error("factorización");
    assert(!verificarFactorizacionRacional(a, { ...r.valor, factores: [{ factor: a, multiplicidad: 1 }] }, opciones), "factor reducible");
    assert(!verificarFactorizacionRacional(a, { ...r.valor, factores: r.valor.factores.map(f => ({ ...f, multiplicidad: 2 })) }, opciones), "multiplicidad falsa");
  });
  test("presupuesto y cancelación no certifican un resto sin analizar", () => {
    igual(factorizarRacional(leer("x^4+5*x^2+4"), { presupuesto: { operaciones: 10 } }).estado, "presupuesto");
    igual(factorizarRacional(leer("x^4+1"), { cancelado: () => true }).estado, "cancelado");
    igual(factorizarRacional([], opciones).estado, "entrada-invalida");
  });
});
