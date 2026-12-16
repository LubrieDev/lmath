import { describe, test, assert, igual } from "../runner";
import { plazoSeguridad } from "../../src/CAS/api";
import { integrarRacionalRaices, verificarPrimitivaRacionalRaices, presentarPrimitivaRacionalRaices,
  leerEntradaSimbolica, racionales, MotorTrabajosSimbolicos, type PrimitivaRacionalRaices } from "../../src/CAS/api";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";
import { PolinomiosExactos } from "../../src/CAS/transformar/exactos/polinomios";
const opt = { reloj: () => 0 };
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
const q = (n: number, d = 1) => racionales.rac(BigInt(n), BigInt(d));
const texto = (p: readonly ReturnType<typeof q>[]) => p.map(racionales.aTexto).join();
function integrar(s: string): PrimitivaRacionalRaices {
  const e = leer(s), r = integrarRacionalRaices(e, "x", opt);
  assert(r.estado === "calculado", `${s}: ${r.estado}`); if (r.estado !== "calculado") throw new Error(r.motivo);
  assert(verificarPrimitivaRacionalRaices(e, "x", r.valor, opt), "prueba independiente de la derivada completa");
  return r.valor;
}
describe("Integración racional general: logaritmos con raíces algebraicas implícitas", () => {
  test("1/(x^5+1) tiene residuos exactos -alfa/5 y cociente -1", () => {
    const v = integrar("1/(x^5+1)");
    igual(texto(v.hermite.resto.denominador), "1,0,0,0,0,1");
    assert(v.logaritmos !== null, "parte logarítmica completa"); if (!v.logaritmos) return;
    igual(texto(v.logaritmos.residuos), "0,-1/5"); igual(texto(v.logaritmos.cociente), "-1");
  });
  test("polos reales y pares complejos de grados altos no requieren radicales explícitos", () => {
    for (const s of ["1/(x^3+x+1)", "(x+2)/(x^4+x+1)", "1/(x^5-x+1)",
      "1/(x^7+x+1)", "1/(x^12+1)", "1/((x^2-2)*(x^3+x+1))"]) {
      assert(integrar(s).logaritmos !== null, s);
    }
  });
  test("Hermite conserva simultáneamente polos repetidos, polinomio y logaritmos", () => {
    for (const s of ["1/(x^3+x+1)^2", "(x^2+1)/(x^3-2)^3", "1/(x^4+x+1)^2",
      "x^3+2*x+7/3+1/(x^2+1)^2", "(x+1)/((x^3+x+1)^2*(x^2+1)^2)"]) {
      const v = integrar(s); assert(v.logaritmos !== null && v.hermite.racional.numerador.length > 0, s);
    }
  });
  test("resto cero omite exactamente la suma y los enteros grandes no pasan por double", () => {
    for (const s of ["0", "7/3", "x^4-2*x", "-(3*x^2+1)/(x^3+x+1)^2", "0/x"])
      igual(integrar(s).logaritmos, null, s);
    const v = integrar("9007199254740993/(x^5+1)");
    assert(v.logaritmos !== null, "suma"); if (!v.logaritmos) return;
    igual(v.logaritmos.residuos[1].n, -9007199254740993n); igual(v.logaritmos.residuos[1].d, 5n);
  });
  test("todos los agujeros del integrando sobreviven antes de cancelar", () => {
    for (const s of ["(x-1)/(x-1)", "0/x", "x^0", "0*(1/(x^3+x+1))", "1/(x^5+1)+0/(x-2)"]) {
      const e = leer(s), v = integrar(s); assert(v.hermite.exclusiones.length > 0, s);
      assert(!verificarPrimitivaRacionalRaices(e, "x", { ...v, hermite: { ...v.hermite, exclusiones: [] } }, opt), "dominio ampliado");
    }
    for (const s of ["1/(x-x)", "0*(1/(x-x))", "(x-x)^0"])
      igual(integrarRacionalRaices(leer(s), "x", opt).estado, "entrada-invalida", s);
  });
  test("no acepta residuos, cocientes, fuentes, variables ni discriminantes falsos", () => {
    const s = "1/(x^5+1)", e = leer(s), v = integrar(s); if (!v.logaritmos) throw new Error("suma");
    for (const alterada of [
      { ...v, logaritmos: null },
      { ...v, logaritmos: { ...v.logaritmos, residuos: [q(1)] } },
      { ...v, logaritmos: { ...v.logaritmos, cociente: [] } },
      { ...v, tipo: "otro" as PrimitivaRacionalRaices["tipo"] },
      { ...v, identidad: "otra" as PrimitivaRacionalRaices["identidad"] },
      { ...v, hermite: { ...v.hermite, polinomio: [q(0), q(1)] } },
      { ...v, hermite: { ...v.hermite, resto: { numerador: [q(1)], denominador: [q(-7), q(1)] } } },
    ]) assert(!verificarPrimitivaRacionalRaices(e, "x", alterada, opt), "falsificación");
    assert(!verificarPrimitivaRacionalRaices(leer("2/(x^5+1)"), "x", v, opt), "fuente distinta");
    assert(!verificarPrimitivaRacionalRaices(e, "y", v, opt), "variable distinta");
    const cero = integrar("0");
    assert(!verificarPrimitivaRacionalRaices(leer("0"), "x", { ...cero, logaritmos: v.logaritmos }, opt), "suma ajena a resto cero");
  });
  test("rechaza la identidad racional correcta si el resto no es libre de cuadrados", () => {
    const e = leer("1/(x^2+1)^2"), v = integrar("1/(x^2+1)^2");
    const falsa = { ...v, hermite: { ...v.hermite, racional: { numerador: [], denominador: [q(1)] },
      resto: { numerador: [q(1)], denominador: [q(1), q(0), q(2), q(0), q(1)] } } };
    assert(!verificarPrimitivaRacionalRaices(e, "x", falsa, opt), "polos múltiples no admiten residuos simples");
  });
  test("acepta otro representante de los mismos residuos sin regenerar la respuesta", () => {
    const e = leer("1/(x^5+1)"), v = integrar("1/(x^5+1)"); if (!v.logaritmos) throw new Error("suma");
    const p = new PolinomiosExactos(new RecursosExactos(opt)), S = v.hermite.resto.denominador;
    const otra = { ...v, logaritmos: { residuos: p.suma(v.logaritmos.residuos, S),
      cociente: p.suma(v.logaritmos.cociente, p.derivada(S)) } };
    assert(verificarPrimitivaRacionalRaices(e, "x", otra, opt), "r+S y q+S' son otro certificado válido");
    const b = PolinomiosExactos.prototype.bezout, f = PolinomiosExactos.prototype.factorizar, a = PolinomiosExactos.prototype.raices;
    try {
      PolinomiosExactos.prototype.bezout = PolinomiosExactos.prototype.factorizar = PolinomiosExactos.prototype.raices = () => { throw new Error("generación prohibida en prueba"); };
      assert(verificarPrimitivaRacionalRaices(e, "x", otra, opt), "verificador sólo usa identidades locales y Euclides");
    } finally { PolinomiosExactos.prototype.bezout = b; PolinomiosExactos.prototype.factorizar = f; PolinomiosExactos.prototype.raices = a; }
  });
  test("estados declarados y todos los presupuestos interrumpen sin respuesta parcial", () => {
    const e = leer("1/(x^5+1)");
    igual(integrarRacionalRaices(leer("sin(x)"), "x", opt).estado, "no-soportado");
    igual(integrarRacionalRaices(leer("1/(x+y)"), "x", opt).estado, "no-soportado");
    igual(integrarRacionalRaices(e, "x", { cancelado: () => true }).estado, "cancelado");
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 1 }, { grado: 1 }, { bits: 1 }, { milisegundos: 0 }]) {
      const r = integrarRacionalRaices(e, "x", { ...opt, presupuesto }); igual(r.estado, "presupuesto"); assert(!("valor" in r), "sin candidato incompleto");
    }
    const v = integrar("1/(x^5+1)");
    assert(!verificarPrimitivaRacionalRaices(e, "x", v, { cancelado: () => true }), "prueba cancelada");
    assert(!verificarPrimitivaRacionalRaices(e, "x", v, { ...opt, presupuesto: { operaciones: 0 } }), "prueba sin fondos");
    igual(presentarPrimitivaRacionalRaices(e, "x", v, { cancelado: () => true }).estado, "cancelado");
    for (const presupuesto of [{ operaciones: 3 }, { celdas: 3 }, { grado: 1 }, { bits: 1 }])
      igual(presentarPrimitivaRacionalRaices(e, "x", v, { ...opt, presupuesto }).estado, "presupuesto", "agotamiento durante la prueba conserva su causa");
    let llamadas = 0, lecturas = 0;
    igual(presentarPrimitivaRacionalRaices(e, "x", v, { ...opt, cancelado: () => ++llamadas === 8 }).estado, "cancelado", "pulso de cancelación dentro de la prueba");
    igual(presentarPrimitivaRacionalRaices(e, "x", v, { reloj: () => ++lecturas < 8 ? 0 : plazoSeguridad(250) + 1 }).estado, "presupuesto", "plazo de seguridad agotado dentro de la prueba");
  });
  test("generación, prueba y presentación comparten una sola sesión", () => {
    const e = leer("1/(x^5+1)"), recursos = new RecursosExactos(opt), r = integrarRacionalRaices(e, "x", { recursos });
    assert(r.estado === "calculado", "generación"); if (r.estado !== "calculado") return;
    const coste = recursos.estadisticas.operaciones;
    assert(verificarPrimitivaRacionalRaices(e, "x", r.valor, { recursos }), "prueba");
    const prueba = recursos.estadisticas.operaciones; assert(prueba > coste, "prueba contabilizada");
    igual(presentarPrimitivaRacionalRaices(e, "x", r.valor, { recursos }).estado, "calculado");
    assert(recursos.estadisticas.operaciones > prueba, "presentación y segunda comprobación contabilizadas");
    const limitados = new RecursosExactos({ ...opt, presupuesto: { operaciones: coste } });
    const candidato = integrarRacionalRaices(e, "x", { recursos: limitados }); igual(candidato.estado, "calculado");
    if (candidato.estado === "calculado") assert(!verificarPrimitivaRacionalRaices(e, "x", candidato.valor, { recursos: limitados }), "generar no implica poder publicar");
    igual(limitados.falloSesion?.estado, "presupuesto");
  });
  test("presentación exacta empareja conjugados y publica las exclusiones originales", () => {
    const s = "9007199254740993/(x^5+1)+0/(x-2)", v = integrar(s), r = presentarPrimitivaRacionalRaices(leer(s), "x", v, opt);
    assert(r.estado === "calculado", "presentación"); if (r.estado !== "calculado") return;
    assert(r.valor.latex.includes("9007199254740993") && r.valor.latex.includes("operatorname{Im}") && r.valor.latex.includes("operatorname{Re}"), "raíces reales y mitad superior compleja");
    assert(r.valor.dominioLatex.includes("x-2\\ne0"), "agujero cancelado explícito");
    assert(!r.valor.latex.includes("+C") && !r.valor.latex.includes("int"), "representa un valor interno");
    const e = leer("1/(t^5+1)"), t = integrarRacionalRaices(e, "t", opt); if (t.estado !== "calculado") throw new Error(t.estado);
    const d = presentarPrimitivaRacionalRaices(e, "t", t.valor, opt); assert(d.estado === "calculado" && !d.valor.latex.includes("x"), "variable declarada");
    igual(presentarPrimitivaRacionalRaices(leer("2/(x^5+1)"), "x", v, opt).estado, "entrada-invalida");
  });
  test("trabajo verificado, caché aislada y presupuesto de prueba obligatorio", () => {
    const e = leer("1/(x^5+1)"), motor = new MotorTrabajosSimbolicos(), trabajo = { tipo: "integral-racional-raices" as const, expresion: e, variable: "x" };
    const r = motor.ejecutar(trabajo); assert(r.estado === "terminado", "resultado verificado"); if (r.estado !== "terminado") return;
    igual(r.diagnostico?.verificador, "verificarPrimitivaRacionalRaices"); igual(r.cache, false);
    const c = motor.ejecutar(trabajo); assert(c.estado === "terminado" && c.cache, "caché comprobada");
    const otro = motor.ejecutar({ ...trabajo, expresion: leer("2/(x^5+1)") }); assert(otro.estado === "terminado" && !otro.cache, "fuente forma parte de la clave");
    const gen = integrarRacionalRaices(e, "x", opt); if (gen.estado !== "calculado") throw new Error(gen.estado);
    const corto = new MotorTrabajosSimbolicos().ejecutar({ ...trabajo, presupuesto: { operaciones: gen.estadisticas.operaciones } });
    assert(corto.estado !== "terminado", "no publica un candidato cuya prueba agotó la sesión");
  });
});
