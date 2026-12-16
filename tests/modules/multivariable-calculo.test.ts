import { describe, test, assert, igual, aprox } from "../runner";
import { analizarCuadraticaExacta, verificarCuadraticaExacta, derivarImplicitaGeneral, leerEntradaSimbolica, expresionExactaTexto, racionales, type AnalisisCuadraticaExacta } from "../../src/CAS/api";
import { compilarCampo as compilarFuncion2 } from "../../src/algebra/evaluador";
const opciones = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
function cuadratica(texto: string, variables: string[]): AnalisisCuadraticaExacta {
  const e = leer(texto), r = analizarCuadraticaExacta(e, variables, opciones); if (r.estado !== "calculado") throw new Error(r.motivo);
  assert(verificarCuadraticaExacta(e, variables, r.valor, opciones), "Hessiano, inercia y puntos comprobados"); return r.valor;
}
describe("Cálculo multivariable: implícitas y cuadráticas exactas", () => {
  test("círculo: primera y segunda derivadas de la rama regular", () => {
    const r = derivarImplicitaGeneral(leer("x^2+y^2-1"), "x", "y", 2, opciones); assert(r.estado === "calculado", "diferencial implícito"); if (r.estado !== "calculado") return;
    const d = compilarFuncion2(expresionExactaTexto(r.valor.primera)), d2 = compilarFuncion2(expresionExactaTexto(r.valor.segunda!));
    aprox(Number(d(0.6, 0.8)), -0.75, 1e-12); aprox(Number(d2(0.6, 0.8)), -1 / 0.8 ** 3, 1e-12);
    assert(r.valor.condiciones.some(c => c.tipo === "noCero"), "restricción de la parcial dependiente");
  });
  test("cúbica implícita y composición exponencial conservan la regla de cadena", () => {
    for (const [s, x, y, d, d2] of [["y^3+x-2", 1, 1, -1/3, -2/9], ["exp(y)+x^2-1", 0.5, Math.log(0.75), -4/3, -40/9]] as const) {
      const r = derivarImplicitaGeneral(leer(s), "x", "y", 2, opciones); if (r.estado !== "calculado") throw new Error(r.motivo);
      aprox(Number(compilarFuncion2(expresionExactaTexto(r.valor.primera))(x, y)), d, 1e-12);
      aprox(Number(compilarFuncion2(expresionExactaTexto(r.valor.segunda!))(x, y)), d2, 1e-12);
    }
  });
  test("parcial dependiente nula y órdenes incorrectos no inventan ramas", () => {
    igual(derivarImplicitaGeneral(leer("x"), "x", "y", 1, opciones).estado, "no-soportado");
    igual(derivarImplicitaGeneral(leer("x+y"), "x", "x", 1, opciones).estado, "entrada-invalida");
    igual(derivarImplicitaGeneral(leer("x+y"), "x", "y", 1, { presupuesto: { operaciones: 0 } }).estado, "presupuesto");
  });
  test("mínimo y máximo globales tienen punto y valor racional exactos", () => {
    for (const [s, clase, valor] of [["(x-1)^2+2*(y+2)^2+3", "minimo-global", "3"], ["-(x-1)^2-2*(y+2)^2+3", "maximo-global", "3"]] as const) {
      const v = cuadratica(s, ["x", "y"]); igual(v.clase, clase); igual(racionales.aTexto(v.valorEstacionario!), valor);
      assert(v.estacionarios.tipo === "unica", "punto único"); if (v.estacionarios.tipo === "unica") igual(v.estacionarios.particular.map(racionales.aTexto).join(), "1,-2");
    }
  });
  test("sillas con Hessiano de diagonal nula se clasifican por congruencia", () => {
    igual(cuadratica("x*y", ["x", "y"]).clase, "silla"); igual(cuadratica("x^2-y^2+z^2", ["x", "y", "z"]).clase, "silla");
  });
  test("familias de mínimos y constantes conservan sus direcciones libres", () => {
    const v = cuadratica("(x-y)^2", ["x", "y"]); igual(v.clase, "minimo-global"); assert(v.estacionarios.tipo === "familia", "familia");
    if (v.estacionarios.tipo === "familia") igual(v.estacionarios.baseNucleo.length, 1);
    const c = cuadratica("7", ["x", "y", "z"]); igual(c.clase, "constante"); igual(racionales.aTexto(c.valorEstacionario!), "7");
  });
  test("un término lineal en una dirección plana impide estacionarios", () => {
    const v = cuadratica("x^2+y", ["x", "y"]); igual(v.clase, "sin-estacionarios"); igual(v.estacionarios.tipo, "incompatible"); igual(v.valorEstacionario, undefined);
  });
  test("la verificación rechaza clasificaciones y valores falsificados", () => {
    const s = "x^2+y^2", e = leer(s), v = cuadratica(s, ["x", "y"]);
    assert(!verificarCuadraticaExacta(e, ["x", "y"], { ...v, clase: "maximo-global" }, opciones), "clase inventada");
    assert(!verificarCuadraticaExacta(e, ["x", "y"], { ...v, valorEstacionario: racionales.rac(1n) }, opciones), "valor inventado");
  });
  test("grados mayores y funciones no cuadráticas no reciben una clasificación global", () => {
    for (const s of ["x^3+y", "exp(x)+y^2", "x^2+y^2+a"])
      igual(analizarCuadraticaExacta(leer(s), ["x", "y"], opciones).estado, "no-soportado");
    igual(analizarCuadraticaExacta(leer("x^2"), ["x"], { cancelado: () => true }).estado, "cancelado");
  });
});
