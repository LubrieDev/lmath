import { describe, test, assert, igual, aprox } from "../runner";
import { integralDefinidaRaices, verificarIntegralDefinidaRaices, presentarIntegralDefinidaRaices,
  integralDefinidaRaicesTexto, integralDefinidaExactaTexto, primitivaIntegralDefinidaExactaTexto, presentarPrimitivaRacionalRaices, leerEntradaSimbolica, racionales,
  MotorTrabajosSimbolicos, type IntegralDefinidaRaices, type PeticionConvergenciaRacional, type PuntoLimiteRacional } from "../../src/CAS/api";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";
import { PolinomiosExactos } from "../../src/CAS/transformar/exactos/polinomios";
import { evaluarArea, cuerpoAreaLatex, cuerpoAreaLatexExacto, etiquetaIntegral } from "../../src/host/analysis/areaIntegral";
import { integralPrimitivaLatex } from "../../src/solver/integral";
type Valor = Extract<IntegralDefinidaRaices, { tipo: "valor" }>;
const opt = { reloj: () => 0 }, q = (n: number, d = 1) => racionales.rac(BigInt(n), BigInt(d));
const fin = (n: number, d = 1): PuntoLimiteRacional => ({ tipo: "finito", valor: q(n, d) });
const inf = (signo: -1 | 1): PuntoLimiteRacional => ({ tipo: "infinito", signo });
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
const peticion = (s: string, inferior = fin(0), superior = fin(1)): PeticionConvergenciaRacional => ({ expresion: leer(s), variable: "x", inferior, superior });
function calcular(s: PeticionConvergenciaRacional): Valor {
  const r = integralDefinidaRaices(s, opt); assert(r.estado === "calculado", r.estado); if (r.estado !== "calculado" || r.valor.tipo !== "valor") throw new Error("sin valor");
  assert(verificarIntegralDefinidaRaices(s, r.valor, opt), "prueba completa independiente"); return r.valor;
}
describe("Integrales definidas generales con raíces implícitas y fases en infinito", () => {
  test("Barrow general presenta la primitiva tras comprobar fuente, dominio y extremos", () => {
    for (const [texto, a, b] of [["1/(x^5-x+1)", "0", "1"], ["1/(x^4+1)", "-Infinity", "Infinity"],
      ["1/(x^3+x+1)^2", "0", "Infinity"], ["1/(x^4+x+1)+0/(x-1/2)", "1", "0"]]) {
      const r = primitivaIntegralDefinidaExactaTexto(texto, a, b, opt);
      assert(r.estado === "calculado" && r.valor.tipo === "primitiva" && r.valor.representacion === "raices", texto);
      if (r.estado !== "calculado" || r.valor.tipo !== "primitiva" || r.valor.representacion !== "raices") continue;
      igual(r.valor.texto, null, "la primitiva estructurada no entra al evaluador escalar");
      const s = peticion(texto, r.valor.integral.convergencia.inferior, r.valor.integral.convergencia.superior);
      assert(verificarIntegralDefinidaRaices(s, r.valor.integral, opt), "prueba completa de Barrow");
      const p = presentarPrimitivaRacionalRaices(s.expresion, "x", r.valor.integral.primitiva, opt);
      assert(p.estado === "calculado" && p.valor.latex === r.valor.latex, "presentación comprobada de la misma primitiva");
      assert(r.valor.dominioLatex.includes("\\ne0"), "el dominio original permanece disponible");
    }
    const compacto = primitivaIntegralDefinidaExactaTexto("1/(1+x^2)", "0", "Infinity", opt);
    assert(compacto.estado === "calculado" && compacto.valor.tipo === "primitiva" && compacto.valor.representacion === "escalar", "arctan compacto");
  });
  test("Barrow general mantiene límites exactos, orientación y variables ligadas distintas", () => {
    const propia = integralPrimitivaLatex("\\int_{0}^{1} 1/(t^5-t+1) \\,dt");
    assert(propia !== null && propia.includes("\\sum_") && propia.endsWith("\\right]_{0}^{1}") && propia.includes("t-\\alpha"), `${propia}`);
    assert(!/\bx\b/.test(propia!), "la variable escrita sigue siendo t");
    const impropia = integralPrimitivaLatex("\\int_{-\\infty}^{\\infty} 1/(t^4+1) \\,dt");
    assert(impropia !== null && impropia.startsWith("\\lim_{\\substack{\\delta\\to \\infty\\\\\\gamma\\to -\\infty}}\\left[") && impropia.endsWith("\\right]_{\\gamma}^{\\delta}"), `${impropia}`);
    assert(impropia?.includes("\\alpha\\in\\mathbb{R}") === true, "alpha sigue ligada solo a las raíces");
    const invertida = integralPrimitivaLatex("\\int_{1}^{0} 1/(x^4+x+1)+0/(x-1/2) \\,dx");
    assert(invertida?.includes("\\delta\\to 0^{+}\\\\\\gamma\\to 1^{-}") === true, `${invertida}`);
    igual(integralPrimitivaLatex("\\int 1/(x^4+x+1) \\,dx"), null, "no cambia la interfaz aplazada");
  });
  test("Barrow no admite polos, valor principal ni una sesión de recursos fallida", () => {
    for (const [a, b] of [["-2", "0"], ["-1", "0"]]) {
      const r = primitivaIntegralDefinidaExactaTexto("1/(x^5+1)", a, b, opt);
      assert(r.estado === "calculado" && r.valor.tipo === "divergente", "sin primitiva para evaluar una integral divergente");
    }
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 1 }, { bits: 1 }, { milisegundos: 0 }])
      igual(primitivaIntegralDefinidaExactaTexto("1/(x^5-x+1)", "0", "1", { ...opt, presupuesto }).estado, "presupuesto");
    igual(primitivaIntegralDefinidaExactaTexto("1/(x^5-x+1)", "0", "1", { cancelado: () => true }).estado, "cancelado");
    igual(primitivaIntegralDefinidaExactaTexto("sin(x)", "0", "1", opt).estado, "no-soportado");
    const recursos = new RecursosExactos(opt);
    const r = primitivaIntegralDefinidaExactaTexto("1/(x^5-x+1)", "0", "1", { recursos });
    igual(r.estado, "calculado"); assert(recursos.estadisticas.operaciones > 10000, "el intento compacto, los extremos y la prueba comparten contadores");
  });
  test("extremos finitos evalúan la parte racional y las constantes logarítmicas completas", () => {
    for (const s of ["1/(x^5+1)", "1/(x^5-x+1)", "1/(x^3+x+1)^2", "x^2+7/3+1/(x^4+1)^2"]) {
      const v = calcular(peticion(s)); assert(v.valor.logaritmos?.terminos.length === 2, s);
      igual(v.valor.logaritmos?.fase.n, 0n);
    }
    const p = calcular(peticion("x^3+2*x+1", fin(-1), fin(2))); igual(racionales.aTexto(p.valor.racional), "39/4"); igual(p.valor.logaritmos, null);
  });
  test("los dos infinitos tienen fases diferentes y nunca se resta crecimiento divergente", () => {
    for (const s of ["1/(x^2+1)", "1/(x^4+1)", "1/(x^6+1)^2"]) {
      const v = calcular(peticion(s, inf(-1), inf(1))); assert(v.inferior.tipo === "infinito" && v.superior.tipo === "infinito", "extremos");
      if (v.inferior.tipo !== "infinito" || v.superior.tipo !== "infinito") continue;
      igual(v.inferior.fase, 1); igual(v.superior.fase, 0); igual(v.inferior.coeficienteLogaritmico.n, 0n);
      igual(v.valor.logaritmos?.fase.n, -1n); igual(v.valor.logaritmos?.terminos.length, 0);
      igual(calcular(peticion(s, inf(1), inf(-1))).valor.logaritmos?.fase.n, 1n);
    }
    calcular(peticion("1/(x^5+1)", fin(0), inf(1)));
    calcular(peticion("1/(x^3+x+1)^2", fin(0), inf(1)));
    calcular(peticion("1/(x^2-2)", inf(-1), fin(-2)));
  });
  test("polos interiores, extremos y colas insuficientes son divergentes sin valor principal", () => {
    for (const s of [peticion("1/(x^5+1)", fin(-2), fin(0)), peticion("1/(x^5+1)", fin(-1), fin(0)),
      peticion("1/x", fin(-1), fin(1)), peticion("x/(x^2+1)", inf(-1), inf(1)), peticion("1/(x+1)", fin(0), inf(1))]) {
      const r = integralDefinidaRaices(s, opt); assert(r.estado === "calculado" && r.valor.tipo === "divergente", "divergencia ordinaria");
      if (r.estado === "calculado") assert(verificarIntegralDefinidaRaices(s, r.valor, opt), "prueba de divergencia");
    }
  });
  test("la extensión continua conserva agujeros originales y el intervalo degenerado exige dominio", () => {
    for (const s of ["(x^2-2)/((x^2-2)*(x^4+1))", "1/(x^5+1)+0/(x-1/2)", "0/x"]) {
      const v = calcular(peticion(s, fin(0), fin(2))); igual(v.convergencia.tipo, "impropia-convergente");
      assert(!verificarIntegralDefinidaRaices(peticion(s, fin(0), fin(2)), { ...v, primitiva: { ...v.primitiva,
        hermite: { ...v.primitiva.hermite, exclusiones: [] } } }, opt), "dominio original obligatorio");
    }
    igual(calcular(peticion("1/(x^5+1)", fin(2), fin(2))).valor.logaritmos, null);
    igual(integralDefinidaRaices(peticion("0/x", fin(0), fin(0)), opt).estado, "entrada-invalida");
    igual(integralDefinidaRaices(peticion("0", inf(1), inf(1)), opt).estado, "entrada-invalida");
  });
  test("no acepta extremos, coeficientes de crecimiento ni fases falsos", () => {
    const s = peticion("1/(x^4+1)", inf(-1), inf(1)), v = calcular(s); if (v.inferior.tipo !== "infinito") throw new Error("extremo");
    for (const inferior of [{ ...v.inferior, signo: 1 as const }, { ...v.inferior, fase: 0 as const },
      { ...v.inferior, racional: q(1) }, { ...v.inferior, coeficienteLogaritmico: q(1) }])
      assert(!verificarIntegralDefinidaRaices(s, { ...v, inferior }, opt), "falso límite infinito");
    const t = peticion("1/(x^3+x+1)^2"), w = calcular(t); if (w.superior.tipo !== "finito") throw new Error("finito");
    assert(!verificarIntegralDefinidaRaices(t, { ...w, superior: { ...w.superior, punto: q(2) } }, opt), "otro extremo");
    assert(!verificarIntegralDefinidaRaices(t, { ...w, superior: { ...w.superior, racional: q(999) } }, opt), "cociente falso");
    assert(!verificarIntegralDefinidaRaices(peticion("2/(x^3+x+1)^2"), w, opt), "otra fuente");
  });
  test("el valor ofrecido debe conservar pesos, residuos, fase y parte racional", () => {
    const s = peticion("1/(x^5+1)"), v = calcular(s), L = v.valor.logaritmos; if (!L) throw new Error("suma");
    for (const valor of [{ ...v.valor, racional: q(999) }, { ...v.valor, logaritmos: null },
      { ...v.valor, logaritmos: { ...L, residuos: [q(999)] } }, { ...v.valor, logaritmos: { ...L, fase: q(1) } },
      { ...v.valor, logaritmos: { ...L, terminos: L.terminos.slice(1) } },
      { ...v.valor, logaritmos: { ...L, terminos: [{ punto: q(2), coeficiente: q(1) }] } }])
      assert(!verificarIntegralDefinidaRaices(s, { ...v, valor }, opt), "valor falso");
  });
  test("acepta pesos partidos y representantes de residuos distintos módulo S", () => {
    const s = peticion("1/(x^5+1)"), v = calcular(s), L = v.valor.logaritmos; if (!L) throw new Error("suma");
    const p = new PolinomiosExactos(new RecursosExactos(opt)), otra = { ...v, valor: { ...v.valor, logaritmos: { ...L,
      residuos: p.suma(L.residuos, L.polinomio), terminos: L.terminos.flatMap(t => [
        { punto: t.punto, coeficiente: p.r.producto(t.coeficiente, q(1, 2)) },
        { punto: t.punto, coeficiente: p.r.producto(t.coeficiente, q(1, 2)) }]).reverse() } } };
    assert(verificarIntegralDefinidaRaices(s, otra, opt), "no exige regenerar una forma canónica");
    igual(presentarIntegralDefinidaRaices(s, otra, opt).estado, "calculado");
  });
  test("la comprobación no integra, invierte Bezout, factoriza ni aísla raíces", () => {
    const s = peticion("1/(x^4+1)", inf(-1), inf(1)), v = calcular(s), b = PolinomiosExactos.prototype.bezout,
      f = PolinomiosExactos.prototype.factorizar, r = PolinomiosExactos.prototype.raices;
    try {
      PolinomiosExactos.prototype.bezout = PolinomiosExactos.prototype.factorizar = PolinomiosExactos.prototype.raices = () => { throw new Error("generador prohibido"); };
      assert(verificarIntegralDefinidaRaices(s, v, opt), "prueba sólo local y Sturm");
    } finally { PolinomiosExactos.prototype.bezout = b; PolinomiosExactos.prototype.factorizar = f; PolinomiosExactos.prototype.raices = r; }
  });
  test("presentación emparejada conserva signos, constantes grandes y Logs separados", () => {
    const s = peticion("9007199254740993/(x^5+1)"), v = calcular(s), r = presentarIntegralDefinidaRaices(s, v, opt);
    assert(r.estado === "calculado" && r.valor.latex.includes("9007199254740993") && r.valor.latex.includes("operatorname{Log}"), "constantes exactas");
    if (r.estado === "calculado") assert(!r.valor.latex.includes("int") && !r.valor.latex.includes("x"), "valor constante, sin variable libre");
    const t = peticion("1/(x^4+1)", inf(-1), inf(1)), w = presentarIntegralDefinidaRaices(t, calcular(t), opt);
    assert(w.estado === "calculado" && w.valor.latex.startsWith("-2\\pi\\operatorname{Im}"), "fase negativa del extremo inferior");
  });
  test("todos los límites de recursos conservan la causa y no publican valores parciales", () => {
    const s = peticion("1/(x^5+1)"), v = calcular(s);
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 1 }, { grado: 1 }, { bits: 1 }, { milisegundos: 0 }]) {
      const r = integralDefinidaRaices(s, { ...opt, presupuesto }); igual(r.estado, "presupuesto"); assert(!("valor" in r), "sin resultado parcial");
    }
    igual(integralDefinidaRaices(s, { cancelado: () => true }).estado, "cancelado");
    igual(presentarIntegralDefinidaRaices(s, v, { ...opt, presupuesto: { operaciones: 3 } }).estado, "presupuesto");
    let llamadas = 0;
    igual(presentarIntegralDefinidaRaices(s, v, { ...opt, cancelado: () => ++llamadas === 8 }).estado, "cancelado");
    const recursos = new RecursosExactos(opt), r = integralDefinidaRaices(s, { recursos }); if (r.estado !== "calculado") throw new Error(r.estado);
    const coste = recursos.estadisticas.operaciones; assert(verificarIntegralDefinidaRaices(s, r.valor, { recursos }), "sesión compartida");
    assert(recursos.estadisticas.operaciones > coste, "prueba contabilizada");
    const motor = new MotorTrabajosSimbolicos(), trabajo = { tipo: "integral-definida-raices" as const, peticion: s };
    const hecho = motor.ejecutar(trabajo); assert(hecho.estado === "terminado", "trabajo probado");
    const cache = motor.ejecutar(trabajo); assert(cache.estado === "terminado" && cache.cache, "caché verificada");
    assert(new MotorTrabajosSimbolicos().ejecutar({ ...trabajo, presupuesto: { operaciones: coste } }).estado !== "terminado", "generar no financia automáticamente su prueba");
  });
  test("el texto conserva resultados escalares y añade raíces bajo una sola sesión", () => {
    const a = integralDefinidaExactaTexto("1/(x^2+1)", "0", "Infinity", opt);
    assert(a.estado === "calculado" && a.valor.tipo === "valor" && a.valor.representacion === "escalar", "pi/2 compacto");
    for (const f of [integralDefinidaRaicesTexto, integralDefinidaExactaTexto]) {
      const r = f("1/(x^5+1)", "0", "Infinity", opt);
      assert(r.estado === "calculado" && r.valor.tipo === "valor" && r.valor.texto === null, "raíz implícita fuera del oráculo real");
      igual(f("1/(x^5+1)", "0", "1", { ...opt, presupuesto: { operaciones: 0 } }).estado, "presupuesto");
      igual(f("sin(x)", "0", "1", opt).estado, "no-soportado");
    }
    const recursos = new RecursosExactos(opt), r = integralDefinidaExactaTexto("1/(x^5+1)", "0", "1", { recursos });
    igual(r.estado, "calculado"); assert(recursos.estadisticas.operaciones > 10000, "admisión y ambos proveedores comparten contadores");
  });
  test("el panel muestra el valor probado aunque su proyección numérica sea separada o falte", () => {
    const finita = "\\int_{0}^{1} 1/(x^5+1) \\,dx", area = evaluarArea(finita);
    assert(area?.tipo === "valor", "proyección finita"); if (area?.tipo === "valor") {
      aprox(area.valor, .8883135726517907, 1e-9); igual(area.aproximada, true, "la cuadratura conserva su procedencia");
      assert(cuerpoAreaLatex(area).cuerpo.includes("\\sum_"), "la igualdad muestra el valor certificado, no reconoce un decimal");
    }
    for (const s of [finita, "\\int_{0}^{\\infty} 1/(x^5+1) \\,dx", "\\int_{-\\infty}^{\\infty} 1/(t^4+1) \\,dt"]) {
      const r = cuerpoAreaLatexExacto(s); igual(r.conector, "="); assert(r.cuerpo?.includes("\\sum_") ?? false, "constante algebraica exacta"); igual(etiquetaIntegral(s), null);
    }
    igual(cuerpoAreaLatexExacto("\\int_{-2}^{0} 1/(x^5+1) \\,dx").cuerpo, null, "polo real no publica valor");
    igual(integralPrimitivaLatex("\\int 1/(x^5+1) \\,dx"), null, "interfaz indefinida sigue aplazada");
  });
});
