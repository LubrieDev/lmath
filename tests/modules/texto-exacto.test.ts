import { describe, test, assert, igual } from "../runner";
import { expresionExactaTexto, leerEntradaSimbolica, normalizar, iguales, entero, simbolo, potencia, aplicacion, suma, ErrorPresentacion, LIMITES_PRESENTACION, type Expresion } from "../../src/CAS/api";
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
function rechazo(e: Expresion, motivo: ErrorPresentacion["motivo"]): void {
  let fallo: unknown; try { expresionExactaTexto(e); } catch (x) { fallo = x; }
  assert(fallo instanceof ErrorPresentacion && fallo.motivo === motivo, "rechazo tipado");
}
describe("Texto exacto: transporte escalar sin aproximación", () => {
  test("ida y vuelta conserva números grandes, ramas reales y funciones multiparamétricas", () => {
    for (const s of ["9007199254740993*x-7/13", "0/x", "x/x", "(-8)^(1/3)", "sqrt(x^2)", "atan2(y,x)", "expm1(x)", "hypot(x,y,z)", "log(x,e)", "nthRoot(x,3)", "pi*x+tau+phi", "potenciaReal(x,1/5)"]) {
      const e = leer(s), vuelta = leer(expresionExactaTexto(e));
      assert(iguales(normalizar(e), normalizar(vuelta)), s);
    }
    igual(expresionExactaTexto(entero(9007199254740993n)), "9007199254740993");
  });
  test("no escribe nombres o aridades que el lector reinterpretaría", () => {
    for (const e of [simbolo("e"), simbolo("alpha"), aplicacion("desconocida", [simbolo("x")]), aplicacion("sin", [entero(1), entero(2)]), aplicacion("hypot", [])]) rechazo(e, "no-soportado");
  });
  test("la profundidad, el tamaño y los ciclos se acotan antes de escribir", () => {
    rechazo(entero(1n << BigInt(LIMITES_PRESENTACION.bits)), "presupuesto");
    let e: Expresion = simbolo("x"); for (let i = 0; i < LIMITES_PRESENTACION.profundidad + 1; i++) e = potencia(e, entero(2)); rechazo(e, "presupuesto");
    const ciclo = { clase: "suma" as const, hash: 0, sumandos: [] as Expresion[] }; ciclo.sumandos.push(ciclo); rechazo(ciclo, "entrada-invalida");
    rechazo(suma(Array.from({ length: LIMITES_PRESENTACION.nodos + 1 }, () => simbolo("x"))), "presupuesto");
  });
});
