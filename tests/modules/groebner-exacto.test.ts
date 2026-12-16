import { describe, test, assert, igual } from "../runner";
import { calcularGroebner, verificarGroebner, extraerPolinomiosMultivariantes, reducirPorGroebner, cambiarOrdenGroebner, leerEntradaSimbolica, racionales, type PolinomioMultivariante, type BaseGroebner, type OrdenMonomial } from "../../src/CAS/api";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";
const opciones = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
function polinomios(ss: string[], variables = ["x", "y"]): readonly PolinomioMultivariante[] {
  const r = extraerPolinomiosMultivariantes(ss.map(leer), variables, opciones); if (r.estado !== "calculado") throw new Error(r.motivo); return r.valor;
}
const texto = (p: PolinomioMultivariante): string => p.map(t => `${t.exponentes.join(",")}:${racionales.aTexto(t.coeficiente)}`).join(";");
function base(ss: string[], variables = ["x", "y"], orden: OrdenMonomial = "lex"): BaseGroebner {
  const F = polinomios(ss, variables), r = calcularGroebner(F, variables, { ...opciones, orden });
  assert(r.estado === "calculado", "base admitida"); if (r.estado !== "calculado") throw new Error(r.motivo);
  assert(verificarGroebner(F, variables, r.valor, { ...opciones, orden }), "igualdad de ideales y criterio independiente"); return r.valor;
}
describe("Álgebra multivariante: Gröbner racional con certificados", () => {
  test("eliminación lexicográfica produce el sistema equivalente esperado", () => {
    const g = base(["x*y-1", "y^2-1"]); igual(g.dimension, "cero-dimensional");
    igual(g.base.map(texto).join("|"), "1,0:1;0,1:-1|0,2:1;0,0:-1");
  });
  test("círculo y recta conservan la ecuación exacta de eliminación", () => {
    const g = base(["x^2+y^2-1", "x-y"]); igual(g.base.map(texto).join("|"), "1,0:1;0,1:-1|0,2:1;0,0:-1/2");
  });
  test("tres incógnitas preparan una eliminación global independiente del visor", () => {
    const g = base(["x^2+y^2+z^2-9", "z-x/2", "y-1"], ["x", "y", "z"]);
    igual(g.dimension, "cero-dimensional");
    igual(g.base.map(texto).join("|"), "1,0,0:1;0,0,1:-2|0,1,0:1;0,0,0:-1|0,0,2:1;0,0,0:-8/5");
  });
  test("ideal unidad prueba incompatibilidad algebraica, no una búsqueda sin candidatos", () => {
    const g = base(["x*y-1", "x"]); igual(g.dimension, "ideal-unidad"); igual(g.base.map(texto).join(), "0,0:1");
  });
  test("componentes de dimensión positiva y el ideal cero quedan explícitos", () => {
    igual(base(["x*y"]).dimension, "positiva");
    const g = base(["0", "0"]); igual(g.base.length, 0); igual(g.dimension, "positiva");
    igual(base(["x*z-1", "x*y-1"], ["x", "y", "z"]).dimension, "positiva");
    // Dimensión algebraica cero no implica puntos reales (x²+1,y).
    igual(base(["x^2+1", "y"]).dimension, "cero-dimensional");
  });
  test("testigos de pertenencia y reducción conservan coeficientes exactos", () => {
    const g = base(["x-y", "y^2-1"]), f = polinomios(["x^3-y"])[0];
    const r = reducirPorGroebner(f, g, opciones); assert(r.estado === "calculado" && !r.valor.resto.length, "pertenencia al ideal");
    const s = reducirPorGroebner(polinomios(["x^2+2"])[0], g, opciones);
    assert(s.estado === "calculado", "resto calculado"); if (s.estado === "calculado") igual(texto(s.valor.resto), "0,0:3");
  });
  test("una lista equivalente que incumple los S-polinomios no se certifica", () => {
    const F = polinomios(["x^2-y", "x*y-1"]), cero: PolinomioMultivariante = [], uno = polinomios(["1"])[0];
    const v: BaseGroebner = { variables: ["x", "y"], orden: "lex", base: F, desdeOriginales: [[uno, cero], [cero, uno]], haciaOriginales: [[uno, cero], [cero, uno]], dimension: "positiva" };
    assert(!verificarGroebner(F, v.variables, v, opciones), "criterio de Buchberger detecta falsa base");
  });
  test("un testigo o dimensión falsificados no pasan la reconstrucción", () => {
    const ss = ["x*y-1", "y^2-1"], F = polinomios(ss), g = base(ss);
    const v = { ...g, dimension: "positiva" as const }; assert(!verificarGroebner(F, g.variables, v, opciones), "dimensión falsificada");
    const w = { ...g, desdeOriginales: g.desdeOriginales.map((fila, i) => fila.map((p, j) => i === 0 && j === 0 ? [] : p)) };
    assert(!verificarGroebner(F, g.variables, w, opciones), "testigo falsificado");
  });
  test("orden y escala de los generadores no cambian la base reducida", () => {
    const esperado = base(["x-y", "y^2-1"]).base.map(texto).join("|");
    for (let k = 1; k <= 12; k++) igual(base([`${k}*(y^2-1)`, `${k + 1}*(x-y)`, "x^2-y^2"]).base.map(texto).join("|"), esperado);
  });
  test("la extracción rechaza cancelaciones, raíces y parámetros ajenos", () => {
    for (const s of ["x/x", "0/x", "x^0", "sqrt(x)", "x^(1/3)", "a*x", "1/y"])
      igual(extraerPolinomiosMultivariantes([leer(s)], ["x", "y"], opciones).estado, "no-soportado");
    const p = polinomios(["(x+y)^4-x^4"])[0]; igual(texto(p), "3,1:4;2,2:6;1,3:4;0,4:1");
  });
  test("agotamiento y cancelación no publican una base parcial", () => {
    const F = polinomios(["x^2-y", "x*y-1"]);
    for (const orden of ["lex", "grlex", "grevlex"] as const) for (const presupuesto of [{ operaciones: 0 }, { celdas: 1 }, { grado: 1 }, { nodos: 1 }]) {
      const r = calcularGroebner(F, ["x", "y"], { ...opciones, presupuesto, orden }); igual(r.estado, "presupuesto"); assert(!("valor" in r), "sin base parcial");
    }
    igual(calcularGroebner(F, ["x", "y"], { cancelado: () => true }).estado, "cancelado");
    igual(calcularGroebner(F, ["x", "x"]).estado, "entrada-invalida");
  });
  test("los órdenes graduados producen una base reducida distinta con el mismo ideal", () => {
    const F = ["x^2-y", "x*y-1"];
    igual(base(F).base.map(texto).join("|"), "1,0:1;0,2:-1|0,3:1;0,0:-1");
    for (const orden of ["grlex", "grevlex"] as const) {
      const g = base(F, ["x", "y"], orden);
      igual(g.orden, orden); igual(g.dimension, "cero-dimensional");
      igual(g.base.map(texto).join("|"), "2,0:1;0,1:-1|1,1:1;0,0:-1|0,2:1;1,0:-1");
      for (const f of polinomios(F)) {
        const r = reducirPorGroebner(f, g, opciones);
        assert(r.estado === "calculado" && !r.valor.resto.length, "original reducido exactamente");
      }
    }
  });
  test("grevlex desempata desde la última variable y grlex desde la primera", () => {
    const es = [leer("x*z+y^2+x^3+1")], variables = ["x", "y", "z"];
    for (const [orden, esperado] of [
      ["lex", "3,0,0:1;1,0,1:1;0,2,0:1;0,0,0:1"],
      ["grlex", "3,0,0:1;1,0,1:1;0,2,0:1;0,0,0:1"],
      ["grevlex", "3,0,0:1;0,2,0:1;1,0,1:1;0,0,0:1"],
    ] as const) {
      const r = extraerPolinomiosMultivariantes(es, variables, { ...opciones, orden });
      assert(r.estado === "calculado", orden);
      if (r.estado === "calculado") igual(texto(r.valor[0]), esperado);
    }
    const lex = extraerPolinomiosMultivariantes([leer("x+y^4")], ["x", "y"], opciones);
    const grlex = extraerPolinomiosMultivariantes([leer("x+y^4")], ["x", "y"], { ...opciones, orden: "grlex" });
    assert(lex.estado === "calculado" && grlex.estado === "calculado" && texto(lex.valor[0]) !== texto(grlex.valor[0]), "el grado precede lex");
  });
  test("cambiar la etiqueta de orden no certifica una base ajena al pedido", () => {
    const ss = ["x^2-y", "x*y-1"], F = polinomios(ss), g = base(ss, ["x", "y"], "grevlex");
    assert(!verificarGroebner(F, g.variables, g, { ...opciones, orden: "lex" }), "pedido distinto");
    assert(!verificarGroebner(F, g.variables, { ...g, orden: "lex" }, opciones), "S-polinomios bajo etiqueta falsa");
    for (const orden of ["local", "weighted", "revlex", undefined, null]) {
      const falsa = { ...g, orden } as unknown as BaseGroebner;
      assert(!verificarGroebner(F, g.variables, falsa, opciones), "orden no declarado o no admitido");
      igual(reducirPorGroebner(F[0], falsa, opciones).estado, "entrada-invalida");
    }
    igual(calcularGroebner(F, g.variables, { ...opciones, orden: "local" as OrdenMonomial }).estado, "entrada-invalida");
  });
  test("ideales unidad, nulos y dimensión positiva funcionan en todos los órdenes", () => {
    for (const orden of ["lex", "grlex", "grevlex"] as const) {
      igual(base(["x*y-1", "x"], ["x", "y"], orden).dimension, "ideal-unidad");
      igual(base(["0", "0"], ["x", "y"], orden).base.length, 0);
      igual(base(["x*z-y^2"], ["x", "y", "z"], orden).dimension, "positiva");
      const g = base(["x*z-y^2", "x^2-z"], ["x", "y", "z"], orden);
      igual(g.dimension, "positiva");
    }
  });
  test("bases graduadas son invariantes ante escala y permutación de generadores", () => {
    for (const orden of ["grlex", "grevlex"] as const) {
      const esperado = base(["x*z-y^2", "x^2-z"], ["x", "y", "z"], orden).base.map(texto).join("|");
      for (let k = 1; k <= 8; k++) {
        const g = base([`${k}*(x^2-z)`, `${k+1}*(x*z-y^2)`, "x^3-x*z"], ["x", "y", "z"], orden);
        igual(g.base.map(texto).join("|"), esperado);
      }
    }
  });
  test("FGLM convierte los seis pares de órdenes y reconstruye el ideal original", () => {
    for (const [ss, variables] of [
      [["x^2-y", "x*y-1"], ["x", "y"]],
      [["x^2+y^2-1", "x-y^2"], ["x", "y"]],
      [["x^2+y^2+z^2-9", "z-x/2", "y-1"], ["x", "y", "z"]],
      [["x^2-1", "y^2-1"], ["x", "y"]],
      [["x^2", "x*y", "y^3"], ["x", "y"]],
      [["x+y+z", "x*y+x*z+y*z", "x*y*z-1"], ["x", "y", "z"]],
    ]) {
      const F = polinomios(ss, variables);
      for (const desde of ["lex", "grlex", "grevlex"] as const) for (const orden of ["lex", "grlex", "grevlex"] as const) {
        const inicial = base(ss, variables, desde);
        const r = cambiarOrdenGroebner(F, variables, inicial, orden, opciones);
        assert(r.estado === "calculado", `${ss}: ${desde} -> ${orden}`); if (r.estado !== "calculado") continue;
        assert(verificarGroebner(F, variables, r.valor, { ...opciones, orden }), "certificado final independiente");
        igual(r.valor.base.map(texto).join("|"), base(ss, variables, orden).base.map(texto).join("|"));
      }
    }
  });
  test("FGLM no confunde dimensión del cociente, multiplicidades y puntos reales", () => {
    for (const ss of [["x-y", "(y-1)^4"], ["x^2+1", "y^2+1"], ["x^2", "y^2", "z^2"]]) {
      const variables = ss.length === 3 ? ["x", "y", "z"] : ["x", "y"];
      const F = polinomios(ss, variables), inicial = base(ss, variables, "grevlex");
      const r = cambiarOrdenGroebner(F, variables, inicial, "lex", opciones);
      assert(r.estado === "calculado" && verificarGroebner(F, variables, r.valor, opciones), "álgebra del cociente sin decidir existencia real");
    }
    const F = polinomios(["x*y-1", "x"]), inicial = base(["x*y-1", "x"], ["x", "y"], "grevlex");
    const r = cambiarOrdenGroebner(F, ["x", "y"], inicial, "lex", opciones);
    assert(r.estado === "calculado" && r.valor.dimension === "ideal-unidad" && verificarGroebner(F, ["x", "y"], r.valor, opciones), "ideal unidad explícito");
  });
  test("FGLM rechaza bases falsas, ideales positivos y cocientes demasiado grandes", () => {
    const ss = ["x^2-y", "x*y-1"], F = polinomios(ss), inicial = base(ss, ["x", "y"], "grevlex");
    const falsa = { ...inicial, dimension: "positiva" as const };
    igual(cambiarOrdenGroebner(F, ["x", "y"], falsa, "lex", opciones).estado, "entrada-invalida");
    igual(cambiarOrdenGroebner(F, ["x", "y"], { ...inicial, desdeOriginales: [] }, "lex", opciones).estado, "entrada-invalida");
    igual(cambiarOrdenGroebner(F, ["y", "x"], inicial, "lex", opciones).estado, "entrada-invalida");
    igual(cambiarOrdenGroebner(F, ["x", "y"], inicial, "local" as OrdenMonomial, opciones).estado, "entrada-invalida");
    const positivo = base(["x*y"], ["x", "y"], "grevlex");
    igual(cambiarOrdenGroebner(polinomios(["x*y"]), ["x", "y"], positivo, "lex", opciones).estado, "no-soportado");
    igual(cambiarOrdenGroebner(polinomios(["x*y"]), ["x", "y"], positivo, "grevlex", opciones).estado, "no-soportado");
    const ssGrande = ["x^6", "y^6"], grande = base(ssGrande, ["x", "y"], "grevlex");
    const r = cambiarOrdenGroebner(polinomios(ssGrande), ["x", "y"], grande, "lex", opciones);
    igual(r.estado, "no-soportado"); assert(!("valor" in r), "no publica conversión parcial de dimensión 36");
    const ssLimite = ["x^4", "y^4", "z^2"], variables = ["x", "y", "z"], F32 = polinomios(ssLimite, variables);
    const inicial32 = base(ssLimite, variables, "grevlex");
    const r32 = cambiarOrdenGroebner(F32, variables, inicial32, "lex", opciones);
    assert(r32.estado === "calculado" && verificarGroebner(F32, variables, r32.valor, opciones), "dimensión 32 sí admitida");
  });
  test("FGLM respeta la misma sesión a través de admisión, cociente y testigos", () => {
    const ss = ["x^2-y", "x*y-1"], F = polinomios(ss), inicial = base(ss, ["x", "y"], "grevlex");
    const prueba = new RecursosExactos(opciones);
    assert(verificarGroebner(F, ["x", "y"], inicial, { recursos: prueba }), "coste de admisión independiente");
    const limite = new RecursosExactos({ ...opciones, presupuesto: { operaciones: prueba.estadisticas.operaciones } });
    igual(cambiarOrdenGroebner(F, ["x", "y"], inicial, "lex", { recursos: limite }).estado, "presupuesto");
    assert(limite.falloSesion?.estado === "presupuesto", "no reinicia al convertir");
    const generacion = new RecursosExactos(opciones);
    igual(calcularGroebner(F, ["x", "y"], { recursos: generacion, orden: "grevlex" }).estado, "calculado");
    const pipeline = new RecursosExactos({ ...opciones, presupuesto: { operaciones: generacion.estadisticas.operaciones } });
    igual(calcularGroebner(F, ["x", "y"], { recursos: pipeline, ordenInicial: "grevlex", orden: "lex" }).estado, "presupuesto");
    assert(pipeline.falloSesion?.estado === "presupuesto", "generación no financia una sesión nueva para FGLM");
    igual(cambiarOrdenGroebner(F, ["x", "y"], inicial, "lex", { cancelado: () => true }).estado, "cancelado");
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 1 }, { milisegundos: 0 }]) {
      const r = cambiarOrdenGroebner(F, ["x", "y"], inicial, "lex", { ...opciones, presupuesto });
      igual(r.estado, "presupuesto"); assert(!("valor" in r), "sin base parcial");
    }
  });
});
