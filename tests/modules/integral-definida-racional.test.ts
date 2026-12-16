import { describe, test, assert, igual, aprox } from "../runner";
import { integralDefinidaRacional, verificarIntegralDefinidaRacional, integralDefinidaRacionalTexto, primitivaIntegralDefinidaRacionalTexto, leerEntradaSimbolica,
  racionales, entero, suma, producto, constante, simbolo, cociente, potencia, type IntegralDefinidaRacional, type PeticionConvergenciaRacional, type PuntoLimiteRacional,
  verificarPrimitivaRacional } from "../../src/CAS/api";
import { AritmeticaExtremosRacionales } from "../../src/CAS/consumidores/extremosPrimitivaRacional";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";
import { PolinomiosExactos } from "../../src/CAS/transformar/exactos/polinomios";
import { evaluarArea, cuerpoAreaLatexExacto, cuerpoAreaLatex } from "../../src/host/analysis/areaIntegral";
import { integralPrimitivaLatex } from "../../src/solver/integral";
type Valor = Extract<IntegralDefinidaRacional, { tipo: "valor" }>;
const opt = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
const q = (n: number) => racionales.rac(BigInt(n));
const finito = (n: number): PuntoLimiteRacional => ({ tipo: "finito", valor: q(n) });
const infinito = (signo: -1 | 1): PuntoLimiteRacional => ({ tipo: "infinito", signo });
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
const peticion = (s: string, inferior = finito(0), superior = finito(1)): PeticionConvergenciaRacional => ({ expresion: leer(s), variable: "x", inferior, superior });
function calcular(s: PeticionConvergenciaRacional, esperado?: string): Valor {
  const r = integralDefinidaRacional(s, opt); assert(r.estado === "calculado", `${r.estado}: ${"motivo" in r ? r.motivo : ""}`);
  if (r.estado !== "calculado" || r.valor.tipo !== "valor") throw new Error("sin valor exacto");
  assert(verificarIntegralDefinidaRacional(s, r.valor, opt), "certificado independiente");
  if (esperado) assert(new AritmeticaExtremosRacionales("x", new PolinomiosExactos(new RecursosExactos(opt))).equivalentesValores(r.valor.valor, leer(esperado)), esperado);
  return r.valor;
}
describe("Integrales definidas racionales con extremos exactos", () => {
  test("polinomios, constantes y coeficientes mayores que double se evalúan sobre Q", () => {
    calcular(peticion("x^3+2*x+1", finito(-1), finito(2)), "39/4");
    calcular(peticion("9007199254740993*x"), "9007199254740993/2");
    calcular(peticion("7/3", finito(2), finito(2)), "0");
    calcular(peticion("0/x", infinito(-1), infinito(1)), "0");
  });
  test("arcotangentes principales dan valores exactos en ambos infinitos", () => {
    calcular(peticion("1/(1+x^2)", finito(0), infinito(1)), "pi/2");
    calcular(peticion("1/(1+x^2)", infinito(-1), infinito(1)), "pi");
    calcular(peticion("1/(1+x^2)", infinito(1), infinito(-1)), "-pi");
    calcular(peticion("1/(x^2+3)", infinito(-1), infinito(1)), "pi/sqrt(3)");
    calcular(peticion("1/(1+x^2)", finito(0), finito(1)), "pi/4");
  });
  test("polos cuadráticos repetidos combinan parte racional y arco exacto", () => {
    calcular(peticion("1/(x^2+1)^2", infinito(-1), infinito(1)), "pi/2");
    calcular(peticion("1/(x^2+1)^3", infinito(-1), infinito(1)), "3*pi/8");
    calcular(peticion("1/(x^2+1)^2", finito(0), finito(1)), "1/4+pi/8");
  });
  test("colas logarítmicas se cancelan dentro de cada extremo", () => {
    const r = calcular(peticion("1/(x^2-2)", finito(2), infinito(1)));
    igual(r.superior.argumentos.length, 2);
    assert(r.superior.argumentos.every(a => a.potencia === 1), "cada logaritmo crece, la suma no");
    calcular(peticion("2*x^3/(x^4+1)-2*x/(x^2+1)", finito(0), infinito(1)), "0");
    calcular(peticion("(3*x^2+1)/(x^3+x+1)", finito(0), finito(1)), "ln(3)");
  });
  test("Hermite de grado alto evalúa límites racionales sin raíces explícitas", () => {
    calcular(peticion("-(3*x^2+1)/(x^3+x+1)^2", finito(0), infinito(1)), "-1");
    calcular(peticion("-(4*x^3+1)/(x^4+x+1)^2", finito(0), infinito(1)), "-1");
    calcular(peticion("-3*(3*x^2+1)/(x^3+x+1)^4", finito(0), infinito(1)), "-1");
  });
  test("agujeros removibles usan extensión probada y conservan su procedencia", () => {
    const r = calcular(peticion("(x-1)/(x-1)", finito(0), finito(2)), "2");
    igual(r.convergencia.tipo, "impropia-convergente"); igual(r.convergencia.removiblesEnIntervalo.length, 1);
    calcular(peticion("x/x/(1+x^2)", finito(-1), finito(1)), "pi/2");
    calcular(peticion("(x-1)/(x-1)/(x^2+1)", finito(0), infinito(1)), "pi/2");
  });
  test("no confunde valor principal, polos interiores y convergencia ordinaria", () => {
    for (const s of [peticion("1/x", finito(-1), finito(1)), peticion("1/(x^2-2)", infinito(-1), infinito(1)),
      peticion("x/(x^2+1)", infinito(-1), infinito(1))]) {
      const r = integralDefinidaRacional(s, opt);
      assert(r.estado === "calculado" && r.valor.tipo === "divergente", "no resta infinitos ni toma valor principal");
      if (r.estado === "calculado") assert(verificarIntegralDefinidaRacional(s, r.valor, opt), "divergencia comprobada");
    }
  });
  test("la prueba rechaza valores, ramas, gérmenes, extremos y exclusiones falsos", () => {
    const s = peticion("1/(x^2+1)", finito(0), infinito(1)), r = calcular(s);
    for (const v of [
      { ...r, valor: suma([r.valor, entero(1)]) },
      { ...r, superior: { ...r.superior, valor: suma([r.superior.valor, constante("pi")]) }, valor: suma([r.valor, constante("pi")]) },
      { ...r, superior: { ...r.superior, racional: q(1) } },
      { ...r, superior: { ...r.superior, argumentos: [{ ...r.superior.argumentos[0], potencia: 2 }] } },
      { ...r, inferior: { ...r.inferior, argumentos: [{ potencia: 0, lider: entero(1) }] } },
      { ...r, forma: { ...r.forma, terminos: r.forma.terminos.map(t => ({ ...t, coeficiente: entero(2) })) } },
      { ...r, forma: { ...r.forma, terminos: r.forma.terminos.map(t => ({ ...t, coeficiente: potencia(entero(0), entero(0)) })) } },
      { ...r, primitiva: { ...r.primitiva, exclusiones: [] } },
      { ...r, valor: producto([entero(0), leer("ln(0)")]) },
    ]) assert(!verificarIntegralDefinidaRacional(s, v, opt), "alteración rechazada");
    assert(!verificarIntegralDefinidaRacional({ ...s, superior: finito(1) }, r, opt), "otro problema");
  });
  test("una primitiva correcta fuera del hueco puede tener salto y no sirve para Barrow", () => {
    const s = peticion("x/x/(1+x^2)", finito(-1), finito(1)), r = calcular(s);
    const falsa = { ...r.primitiva, primitiva: leer("-atan(1/x)") };
    assert(verificarPrimitivaRacional(s.expresion, falsa, opt), "derivada correcta solo en el dominio perforado");
    assert(!verificarIntegralDefinidaRacional(s, { ...r, primitiva: falsa }, opt), "la extensión independiente rechaza el salto");
  });
  test("un cambio de constante se acepta sin regenerar primitiva, forma ni extremos", () => {
    const s = peticion("1/(x^2+1)", finito(0), infinito(1)), r = calcular(s);
    const v = { ...r, primitiva: { ...r.primitiva, primitiva: suma([r.primitiva.primitiva, entero(7)]) },
      forma: { ...r.forma, racional: suma([r.forma.racional, entero(7)]) },
      inferior: { ...r.inferior, racional: q(7), valor: suma([r.inferior.valor, entero(7)]) },
      superior: { ...r.superior, racional: q(7), valor: suma([r.superior.valor, entero(7)]) } };
    const forma = AritmeticaExtremosRacionales.prototype.generarForma, germen = AritmeticaExtremosRacionales.prototype.generarGermen;
    const raices = PolinomiosExactos.prototype.raices;
    try {
      AritmeticaExtremosRacionales.prototype.generarForma = () => { throw new Error("generador prohibido"); };
      AritmeticaExtremosRacionales.prototype.generarGermen = () => { throw new Error("germen generado en prueba"); };
      PolinomiosExactos.prototype.raices = () => { throw new Error("aislamiento en prueba"); };
      assert(verificarIntegralDefinidaRacional(s, v, opt), "constante libre, identidades independientes");
    } finally {
      AritmeticaExtremosRacionales.prototype.generarForma = forma;
      AritmeticaExtremosRacionales.prototype.generarGermen = germen; PolinomiosExactos.prototype.raices = raices;
    }
  });
  test("los átomos de prueba no colisionan con el nombre de la variable", () => {
    const variable = "funcion0", s = { expresion: cociente(entero(1), simbolo(variable)), variable, inferior: finito(1), superior: finito(2) };
    const r = calcular(s, "ln(2)");
    const falso: Valor = { ...r, forma: { racional: simbolo(variable), terminos: [] },
      inferior: { racional: q(1), argumentos: [], valor: entero(1) },
      superior: { racional: q(2), argumentos: [], valor: entero(2) }, valor: entero(1) };
    assert(!verificarIntegralDefinidaRacional(s, falso, opt), "log(variable) no se confunde con variable");
  });
  test("estados de capacidad y sesión compartida no publican un valor parcial", () => {
    igual(integralDefinidaRacional(peticion("sin(x)"), opt).estado, "no-soportado");
    igual(integralDefinidaRacional(peticion("1/(x^5+x+1)"), opt).estado, "no-soportado");
    igual(integralDefinidaRacional(peticion("0/0"), opt).estado, "entrada-invalida");
    const s = peticion("1/(x^2+1)", finito(0), infinito(1)), recursos = new RecursosExactos(opt);
    const r = integralDefinidaRacional(s, { recursos }); assert(r.estado === "calculado", "generador"); if (r.estado !== "calculado") return;
    const coste = recursos.estadisticas.operaciones;
    assert(verificarIntegralDefinidaRacional(s, r.valor, { recursos }), "prueba en sesión"); assert(recursos.estadisticas.operaciones > coste, "contador compartido");
    const limitado = new RecursosExactos({ ...opt, presupuesto: { operaciones: coste } });
    assert(integralDefinidaRacional(s, { recursos: limitado }).estado === "calculado", "solo generación financiada");
    assert(!verificarIntegralDefinidaRacional(s, r.valor, { recursos: limitado }), "no publica prueba incompleta");
    igual(limitado.falloSesion?.estado, "presupuesto");
    igual(integralDefinidaRacional(s, { cancelado: () => true }).estado, "cancelado");
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 0 }, { bits: 1 }, { grado: 1 }, { milisegundos: 0 }])
      igual(integralDefinidaRacional(s, { ...opt, presupuesto }).estado, "presupuesto");
  });
  test("texto exacto conserva racionales, radicales, logaritmos, pi y presupuesto", () => {
    for (const [s, a, b] of [["1/(1+x^2)", "0", "\\infty"], ["1/(x^2-2)", "2", "\\infty"],
      ["9007199254740993*x", "0", "1"], ["(3*x^2+1)/(x^3+x+1)", "0", "1"]]) {
      const r = integralDefinidaRacionalTexto(s, a, b, opt);
      assert(r.estado === "calculado" && r.valor.tipo === "valor", `${s}: ${r.estado}`);
    }
    igual(integralDefinidaRacionalTexto("1/(x^2+1)", "0", "1", { ...opt, presupuesto: { operaciones: 0 } }).estado, "presupuesto");
  });
  test("panel publica valores certificados para infinitos y huecos sin cuadratura", () => {
    for (const [s, valor] of [["\\int_{0}^{\\infty} 1/(1+x^2) \\,dx", Math.PI / 2],
      ["\\int_{0}^{1} x/x \\,dx", 1], ["\\int_{-1}^{1} x/x/(1+x^2) \\,dx", Math.PI / 2]] as const) {
      const r = evaluarArea(s, true); assert(r?.tipo === "valor", s); if (r?.tipo !== "valor") continue;
      aprox(r.valor, valor, 1e-12); igual(r.aproximada, undefined);
      igual(cuerpoAreaLatexExacto(s).conector, "="); igual(cuerpoAreaLatex(r).conector, "=");
    }
    const grande = "\\int_{0}^{1} 9007199254740993*x \\,dx";
    assert(cuerpoAreaLatexExacto(grande).cuerpo?.includes("9007199254740993") === true, "el valor escrito no se recupera desde un double");
    const general = cuerpoAreaLatexExacto("\\int_{-1}^{1} x/(x^4+1) \\,dx");
    igual(general.conector, "=", "la nueva suma de raíces prueba el valor");
    assert(general.cuerpo?.includes("\\sum_") ?? false, "no reconoce el cero de cuadratura como constante exacta");
  });
  test("primitiva definida: las dos presentaciones vuelven a pasar el certificado completo", () => {
    for (const [s, a, b] of [["1/(1+x^2)", "0", "\\infty"], ["1/(x^2-2)", "2", "\\infty"],
      ["x/x/(1+x^2)", "-1", "1"], ["-(3*x^2+1)/(x^3+x+1)^2", "0", "\\infty"]]) {
      const r = primitivaIntegralDefinidaRacionalTexto(s, a, b, opt);
      assert(r.estado === "calculado" && r.valor.tipo === "primitiva", `${s}: ${r.estado}`);
      if (r.estado !== "calculado" || r.valor.tipo !== "primitiva") continue;
      const solicitud = { ...peticion(s), inferior: r.valor.integral.convergencia.inferior, superior: r.valor.integral.convergencia.superior };
      for (const salida of [r.valor.texto, r.valor.latex])
        assert(verificarIntegralDefinidaRacional(solicitud, { ...r.valor.integral, primitiva: { ...r.valor.integral.primitiva, primitiva: leer(salida) } }, opt), salida);
    }
  });
  test("Barrow impropio usa límites independientes y la variable escrita", () => {
    const s = "\\int_{-\\infty}^{\\infty} 1/(1+t^2) \\,dt", tex = integralPrimitivaLatex(s);
    assert(tex !== null && tex.includes("\\lim_{\\substack{\\beta\\to \\infty\\\\\\alpha\\to -\\infty}"), `${tex}`);
    assert(tex!.includes("\\arctan") && !/\bx\b/.test(tex!), "variable t, no x");
    igual(integralPrimitivaLatex(s), tex, "reutiliza solo la presentación comprobada");
    igual(integralPrimitivaLatex("\\int 1/(1+x^2) \\,dx"), null, "ambos límites siguen siendo obligatorios");
  });
  test("límites laterales respetan el intervalo invertido y sus huecos", () => {
    const normal = integralPrimitivaLatex("\\int_{0}^{1} x/x \\,dx");
    assert(normal?.includes("\\beta\\to 1^{-}\\\\\\alpha\\to 0^{+}") === true, `${normal}`);
    const inverso = integralPrimitivaLatex("\\int_{1}^{0} x/x \\,dx");
    assert(inverso?.includes("\\beta\\to 0^{+}\\\\\\alpha\\to 1^{-}") === true, `${inverso}`);
    const interior = integralPrimitivaLatex("\\int_{-1}^{1} x/x/(1+x^2) \\,dx");
    assert(interior?.includes("\\arctan") === true && interior.includes("\\lim_"), `${interior}`);
  });
  test("Barrow conserva divergencia, falta de cobertura y presupuestos", () => {
    for (const s of ["\\int_{-1}^{1} 1/x \\,dx", "\\int_{-\\infty}^{\\infty} x/(1+x^2) \\,dx",
      "\\int_{0}^{1} 0/0 \\,dx"])
      igual(integralPrimitivaLatex(s), null, s);
    const general = integralPrimitivaLatex("\\int_{0}^{\\infty} 1/(x^4+x+1) \\,dx");
    assert(general !== null && general.includes("\\sum_") && general.includes("\\lim_"), "el fragmento de raíces ahora prueba Barrow para la cuártica general");
    const r = primitivaIntegralDefinidaRacionalTexto("1/x", "-1", "1", opt);
    assert(r.estado === "calculado" && r.valor.tipo === "divergente", "no genera primitiva para el valor principal");
    igual(primitivaIntegralDefinidaRacionalTexto("1/(1+x^2)", "0", "\\infty", { ...opt, presupuesto: { operaciones: 0 } }).estado, "presupuesto");
    igual(primitivaIntegralDefinidaRacionalTexto("1/(1+x^2)", "0", "\\infty", { cancelado: () => true }).estado, "cancelado");
  });
  test("los límites de Barrow conservan enteros mayores que double y fracciones exactas", () => {
    const grande = integralPrimitivaLatex("\\int_{9007199254740993}^{\\infty} 0/x \\,dx");
    assert(grande !== null && grande.includes("\\alpha\\to 9007199254740993^{+}"), `${grande}`);
    const fraccion = integralPrimitivaLatex("\\int_{-1/2}^{1/2} x/x \\,dx");
    assert(fraccion !== null && fraccion.includes("\\beta\\to \\frac{1}{2}^{-}\\\\\\alpha\\to -\\frac{1}{2}^{+}"), `${fraccion}`);
  });
});
