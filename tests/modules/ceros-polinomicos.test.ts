import { describe, test, assert, igual } from "../runner";
import { reducirCerosPolinomicos, verificarReduccionCerosPolinomicos, leerEntradaSimbolica,
  entero, producto, potencia, racionales, type ReduccionCerosPolinomicos } from "../../src/CAS/api";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";
const opt = { reloj: () => 0 };
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
function reduccion(s: string, vs = ["x", "y", "z"]): ReduccionCerosPolinomicos {
  const e = leer(s), r = reducirCerosPolinomicos(e, vs, opt); assert(r.estado === "calculado", s);
  if (r.estado !== "calculado") throw new Error(r.motivo);
  assert(verificarReduccionCerosPolinomicos(e, vs, r.valor, opt), "identidades independientes"); return r.valor;
}
describe("Conjunto de ceros de productos polinómicos totales", () => {
  test("extrae potencias expuestas, unidades y ceros exactos sin cambiar sumas internas", () => {
    const v = reduccion("-3*(x^2-1)^2*(y+2)^4+0*(z-z)");
    igual(v.tipo, "producto"); igual(racionales.aTexto(v.unidad), "-3");
    igual(v.factores.map(f => f.multiplicidad).join(), "2,4");
    const suma = reduccion("x^2+y^2"); igual(suma.factores.length, 1); igual(suma.factores[0].multiplicidad, 1);
    const oculta = reduccion("x^2-2*x+1"); igual(oculta.factores.length, 1); igual(oculta.factores[0].multiplicidad, 1);
  });
  test("deduplica factores proporcionales mediante coeficientes racionales exactos", () => {
    const v = reduccion("(2*x-2)^2*(1-x)^3"); igual(v.factores.length, 1);
    igual(v.factores[0].multiplicidad, 5); igual(racionales.aTexto(v.unidad), "-4");
    const w = reduccion("((x+y)^2)^3*(y+x)^2"); igual(w.factores.length, 1); igual(w.factores[0].multiplicidad, 8);
  });
  test("distingue todo el espacio y una constante sin ceros", () => {
    igual(reduccion("x-x").tipo, "todo"); igual(reduccion("0*(x^2+y^2)").tipo, "todo");
    const v = reduccion("-5/7"); igual(v.tipo, "producto"); igual(v.factores.length, 0); igual(racionales.aTexto(v.unidad), "-5/7");
  });
  test("rechaza todos los hijos indefinidos antes de cualquier cancelación", () => {
    for (const s of ["0*(1/x)", "x/x", "0*sqrt(-1)", "x^0", "(x-x)^0", "0*(y/y)", "1/(x^0)", "sin(x)^2"]) {
      const e = leer(s); igual(reducirCerosPolinomicos(e, ["x", "y"], opt).estado, "no-soportado", s);
      assert(!verificarReduccionCerosPolinomicos(e, ["x", "y"], reduccion("0"), opt), "no admite todo por cancelación: " + s);
    }
  });
  test("un testigo de ceros no se acepta como igualdad de valores", () => {
    const e = leer("x^2*y^4"), v = reduccion("x^2*y^4");
    const alternativo: ReduccionCerosPolinomicos = { tipo: "producto", unidad: racionales.UNO,
      factores: [{ expresion: leer("x*y^2"), multiplicidad: 2 }], reducida: leer("x*y^2") };
    assert(verificarReduccionCerosPolinomicos(e, ["x", "y", "z"], alternativo, opt), "factor alternativo válido");
    assert(!verificarReduccionCerosPolinomicos(e, ["x", "y", "z"], { ...v, reducida: leer("x") }, opt), "omitir una componente");
  });
  test("rechaza unidades, multiplicidades, factores y conjuntos totales falsos", () => {
    const e = leer("-3*(x-1)^2*(y+2)^4"), v = reduccion("-3*(x-1)^2*(y+2)^4");
    const falsos: ReduccionCerosPolinomicos[] = [{ ...v, unidad: racionales.rac(3n) }, { ...v, tipo: "todo" },
      { ...v, factores: v.factores.slice(1) }, { ...v, reducida: entero(0) },
      ...[0, -1, 0.5, NaN, Infinity, 33].map(multiplicidad => ({ ...v, factores: [{ ...v.factores[0], multiplicidad }, v.factores[1]] })),
      { ...v, factores: [{ expresion: leer("1/x"), multiplicidad: 2 }, v.factores[1]] }];
    for (const falso of falsos) assert(!verificarReduccionCerosPolinomicos(e, ["x", "y", "z"], falso, opt), "testigo inválido");
    assert(!verificarReduccionCerosPolinomicos(e, ["y", "z"], v, opt), "variables originales obligatorias");
  });
  test("comprueba una factorización alternativa expandida sin buscar factores", () => {
    const e = leer("x^4-2*x^2+1"), f = leer("x^2-1"), v: ReduccionCerosPolinomicos = {
      tipo: "producto", unidad: racionales.UNO, factores: [{ expresion: f, multiplicidad: 2 }], reducida: f };
    assert(verificarReduccionCerosPolinomicos(e, ["x"], v, opt), "identidad global, sin muestreo");
    assert(!verificarReduccionCerosPolinomicos(e, ["x"], { ...v, reducida: leer("x-1") }, opt), "no pierde raíz negativa");
    const reordenado = { ...v, reducida: producto([entero(1), f]), factores: [{ expresion: producto([entero(1), f]), multiplicidad: 2 }] };
    assert(verificarReduccionCerosPolinomicos(e, ["x"], reordenado, opt), "representación alternativa");
  });
  test("conserva cancelación, límites de factores y presupuesto compartido con la prueba", () => {
    const e = leer("(x-1)^2*(y+2)^4"); igual(reducirCerosPolinomicos(e, ["x", "y"], { cancelado: () => true }).estado, "cancelado");
    igual(reducirCerosPolinomicos(e, ["x", "y"], { ...opt, presupuesto: { operaciones: 0 } }).estado, "presupuesto");
    const muchos = producto(Array.from({ length: 13 }, (_, i) => leer(`x-${i}`)));
    igual(reducirCerosPolinomicos(muchos, ["x"], opt).estado, "no-soportado");
    const r = reducirCerosPolinomicos(e, ["x", "y"], opt); if (r.estado !== "calculado") throw new Error(r.motivo);
    const recursos = new RecursosExactos({ ...opt, presupuesto: { operaciones: r.estadisticas.operaciones, celdas: r.estadisticas.celdas } });
    const generado = reducirCerosPolinomicos(e, ["x", "y"], { recursos }); if (generado.estado !== "calculado") throw new Error(generado.motivo);
    assert(!verificarReduccionCerosPolinomicos(e, ["x", "y"], generado.valor, { recursos }), "generación sola no financia prueba");
    igual(recursos.falloSesion?.estado, "presupuesto");
  });
  test("no confunde una potencia positiva de un polinomio nulo con un inverso", () => {
    igual(reduccion("(x-x)^3").tipo, "todo");
    const v = reduccion("x^2"); assert(!verificarReduccionCerosPolinomicos(potencia(leer("x-x"), entero(-1)), ["x"], v, opt), "inverso indefinido");
  });
});
