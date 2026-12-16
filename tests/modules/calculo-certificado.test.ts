import { describe, test, assert, igual } from "../runner";
import {
  type ContextoSimbolico, type Expresion, type FormulaSupuestos, type PeticionCalculo, type ResultadoCalculo,
  calcularIntegral, verificarCalculo, transformarReal, verificarIgualdadReal, leerEntradaSimbolica,
  entero, racional, racionales, simbolo, constante, suma, producto, potencia, aplicacion, resta, cociente, iguales, numFlotante, literal,
} from "../../src/CAS/api";

const x = simbolo("x"), a = simbolo("a"), b = simbolo("b"), c = simbolo("c"), d = simbolo("d");
const opciones = { reloj: () => 0 };
const cmp = (izquierda: Expresion, derecha: Expresion): FormulaSupuestos => ({ tipo: "comparacion", izquierda, operador: "!=", derecha });
const ctx: ContextoSimbolico = { uso: "integrar", variable: "x", supuestos: [
  { simbolo: "a", propiedad: "positivo" }, { simbolo: "b", propiedad: "positivo" },
], condiciones: { tipo: "y", condiciones: [cmp(a, b), cmp(d, entero(1))] } };
const vacio: ContextoSimbolico = { uso: "integrar", variable: "x", supuestos: [] };
const ln = (e: Expresion): Expresion => aplicacion("log", [e, constante("e")]);
const raiz = (n: number): Expresion => aplicacion("sqrt", [entero(n)]);
function familia(A: Expresion = a, B: Expresion = b, C: Expresion = c, D: Expresion = d): PeticionCalculo {
  const q = resta(entero(1), D);
  return { tipo: "integral-propia", variable: "x", inferior: A, superior: B,
    integrando: cociente(producto([C, q]), producto([resta(potencia(B, q), potencia(A, q)), potencia(x, D)])) };
}
function logaritmica(A: Expresion = a, B: Expresion = b, C: Expresion = c): PeticionCalculo {
  return { tipo: "integral-propia", variable: "x", inferior: A, superior: B, integrando: cociente(C, producto([x, ln(cociente(B, A))])) };
}
type Demostrada = Extract<ResultadoCalculo, { estado: "demostrada" }>;
function calcular(s: PeticionCalculo, contexto = ctx): Demostrada {
  const r = calcularIntegral(s, contexto, opciones);
  if (r.estado !== "demostrada") throw new Error(`${r.estado}: ${r.motivo}`);
  assert(verificarCalculo(s, r, contexto, opciones), "verificación independiente");
  return r;
}
function valor(s: PeticionCalculo, esperado: Expresion, contexto = ctx): Demostrada {
  const r = calcular(s, contexto);
  assert(!!r.valor && verificarIgualdadReal(r.valor!, esperado, contexto, opciones), "valor simbólico esperado");
  return r;
}

describe("E14 · reglas generales y familia integral completa", () => {
  test("familia con a,b,c,d reales simbólicos, sin ordenar los extremos", () => {
    const s = familia(), r = valor(s, c);
    assert(verificarIgualdadReal(r.primitiva, cociente(producto([c, potencia(x, resta(entero(1), d))]), resta(potencia(b, resta(entero(1), d)), potencia(a, resta(entero(1), d)))),
      { ...ctx, supuestos: [...ctx.supuestos, { simbolo: "x", propiedad: "positivo" }] }, opciones), "primitiva de toda la familia");
  });
  test("d=1 tiene una expresión logarítmica separada", () => {
    valor(logaritmica(), c, { ...ctx, condiciones: cmp(a, b) });
  });
  test("el caso radical concreto da 64 con certificado de cálculo", () => {
    valor(familia(cociente(raiz(3), entero(2)), raiz(5), entero(64), entero(2)), entero(64), vacio);
  });
  test("racionalización por conjugados obtiene el coeficiente exacto del ejemplo", () => {
    const A = cociente(raiz(3), entero(2)), B = raiz(5);
    const K = cociente(entero(-64), resta(potencia(B, entero(-1)), potencia(A, entero(-1))));
    const esperado = cociente(suma([producto([entero(192), raiz(5)]), producto([entero(640), raiz(3)])]), entero(17));
    const r = transformarReal(K, vacio, opciones);
    if (r.estado !== "demostrada") throw new Error(r.motivo);
    assert(verificarIgualdadReal(r.expresion, esperado, vacio, opciones), "coeficiente racionalizado");
    const canon = transformarReal(esperado, vacio, opciones);
    assert(canon.estado === "demostrada" && iguales(r.expresion, canon.expresion), "forma exacta con denominador racional 17");
    assert(verificarIgualdadReal(producto([esperado, resta(producto([entero(2), raiz(5)]), raiz(3))]), producto([entero(64), raiz(3), raiz(5)]), vacio, opciones), "identidad del conjugado");
  });
  test("los dígitos de límites decimales llegan exactos hasta el valor", () => {
    const A = leerEntradaSimbolica("0.125", "matematico")!, B = leerEntradaSimbolica("2.5637", "matematico")!;
    valor(familia(A.expresion, B.expresion, entero(-7), racional(racionales.rac(2n, 3n))), entero(-7), vacio);
  });
  test("entrada LaTeX con parámetros recorre lector, reglas y verificador", () => {
    for (const perfil of ["matematico", "lmath"] as const) {
      const e = leerEntradaSimbolica("\\frac{c(1-d)}{(b^{1-d}-a^{1-d})x^d}", perfil)!;
      assert(!!e, "lector");
      valor({ ...familia(), integrando: e.expresion }, c);
      const log = leerEntradaSimbolica("\\frac{c}{x\\ln(b/a)}", perfil)!;
      valor({ ...logaritmica(), integrando: log.expresion }, c, { ...ctx, condiciones: cmp(a, b) });
    }
  });
  test("reglas de sumas, constantes y factores independientes para otra variable", () => {
    const t = simbolo("t"), k = simbolo("k");
    const s: PeticionCalculo = { tipo: "integral-propia", variable: "t", inferior: entero(1), superior: entero(3),
      integrando: suma([producto([k, potencia(t, entero(2))]), entero(4)]) };
    valor(s, suma([producto([racional(racionales.rac(26n, 3n)), k]), entero(8)]), { ...vacio, variable: "t" });
  });
  test("constante aditiva independiente válida en una primitiva externa", () => {
    const s: PeticionCalculo = { tipo: "primitiva", variable: "x", integrando: potencia(x, entero(2)) };
    const r = calcular(s, vacio);
    assert(verificarCalculo(s, { ...r, primitiva: suma([r.primitiva, c]) }, vacio, opciones), "constante de integración");
    assert(!verificarCalculo(s, { ...r, primitiva: suma([r.primitiva, x]) }, vacio, opciones), "término dependiente inválido");
  });
  test("integral invertida conserva orientación", () => {
    const s: PeticionCalculo = { tipo: "integral-propia", variable: "x", inferior: entero(3), superior: entero(1), integrando: x };
    valor(s, entero(-4), vacio);
  });
  test("integral propia de extremos iguales es cero si el integrando está definido", () => {
    valor({ tipo: "integral-propia", variable: "x", inferior: entero(2), superior: entero(2), integrando: potencia(x, entero(-1)) }, entero(0), vacio);
  });
  test("familias exactas generadas: exponentes enteros/racionales y c de ambos signos", () => {
    for (let i = 0; i < 40; i++) {
      const A = racional(racionales.rac(BigInt(i + 1), 7n)), B = racional(racionales.rac(BigInt(i + 9), 3n));
      const C = entero(i % 3 === 0 ? 0 : i - 20), D = racional(racionales.rac(BigInt((i % 9) - 4), BigInt(i % 2 + 1)));
      const A1 = i % 2 ? B : A, B1 = i % 2 ? A : B;
      const esUno = D.clase === "literal" && D.numero.clase === "racional" && D.numero.valor.n === D.numero.valor.d;
      valor(esUno ? logaritmica(A1, B1, C) : familia(A1, B1, C, D), C, vacio);
    }
  });
});

describe("E14 · dominio, falsos certificados y recursos", () => {
  test("la fórmula original d=1 permanece indefinida incluso con c=0", () => {
    for (const C of [entero(0), entero(7)]) assert(calcularIntegral(familia(entero(1), entero(2), C, entero(1)), vacio, opciones).estado !== "demostrada", "no cancelar 0/0");
  });
  test("a=b conserva el denominador nulo en ambas fórmulas", () => {
    for (const s of [familia(entero(2), entero(2), entero(0), entero(2)), logaritmica(entero(2), entero(2), entero(5))])
      assert(calcularIntegral(s, vacio, opciones).estado !== "demostrada", "a=b");
  });
  test("sin d!=1 o a!=b, el motor exige condiciones", () => {
    for (const condiciones of [undefined, cmp(a, b), cmp(d, entero(1))])
      assert(calcularIntegral(familia(), { ...ctx, condiciones }, opciones).estado !== "demostrada", "guarda ausente");
  });
  test("extremos cero/negativos no pasan la puerta de intervalo positivo", () => {
    for (const A of [entero(0), entero(-1)])
      igual(calcularIntegral(familia(A, entero(2), entero(5), entero(2)), vacio, opciones).estado, "requiere-condiciones");
  });
  test("un polo interior impide aplicar el teorema fundamental", () => {
    const s: PeticionCalculo = { tipo: "integral-propia", variable: "x", inferior: entero(1), superior: entero(3), integrando: potencia(resta(x, entero(2)), entero(-1)) };
    assert(calcularIntegral(s, vacio, opciones).estado !== "demostrada", "polo en 2");
  });
  test("el verificador rechaza primitiva, valor, certificado y contexto alterados", () => {
    const s = familia(), r = calcular(s);
    assert(!verificarCalculo(s, { ...r, valor: entero(99) }, ctx, opciones), "valor falso");
    assert(!verificarCalculo(s, { ...r, primitiva: entero(0) }, ctx, opciones), "primitiva falsa");
    assert(!verificarCalculo(s, { ...r, certificado: "derivacion-simbolica" }, ctx, opciones), "relación falsa");
    assert(!verificarCalculo(s, { ...r, dominioPrimitiva: "contexto-del-consumidor" }, ctx, opciones), "dominio de primitiva alterado");
    assert(!verificarCalculo(s, r, vacio, opciones), "hipótesis ajenas no se importan");
    assert(!verificarCalculo(s, r, { ...ctx, condiciones: cmp(a, b) }, opciones), "d=1 pendiente");
  });
  test("el verificador compara el valor contra los extremos de la petición", () => {
    const s: PeticionCalculo = { tipo: "integral-propia", variable: "x", inferior: entero(1), superior: entero(3), integrando: x }, r = calcular(s, vacio);
    assert(!verificarCalculo({ ...s, inferior: s.superior, superior: s.inferior }, r, vacio, opciones), "orientación alterada");
  });
  test("límites dependientes de la variable ligada se rechazan", () => {
    const s: PeticionCalculo = { tipo: "integral-propia", variable: "x", inferior: x, superior: entero(2), integrando: x };
    igual(calcularIntegral(s, vacio, opciones).estado, "entrada-invalida");
  });
  test("hechos del símbolo libre x no justifican un intervalo ligado", () => {
    igual(calcularIntegral(familia(), { ...ctx, supuestos: [...ctx.supuestos, { simbolo: "x", propiedad: "positivo" }] }, opciones).estado, "requiere-condiciones");
  });
  test("igualdad puntual o integridad de x no autoriza una primitiva", () => {
    const s: PeticionCalculo = { tipo: "primitiva", variable: "x", integrando: x };
    for (const contexto of [{ ...vacio, condiciones: { tipo: "comparacion" as const, izquierda: x, operador: "=" as const, derecha: entero(0) } },
      { ...vacio, supuestos: [{ simbolo: "x", propiedad: "entero" as const }] }])
      igual(calcularIntegral(s, contexto, opciones).estado, "requiere-condiciones");
  });
  test("dominios parciales no se borran por normalización racional", () => {
    const agujero = cociente(resta(potencia(x, entero(2)), entero(1)), resta(x, entero(1)));
    assert(!verificarIgualdadReal(agujero, suma([x, entero(1)]), vacio, opciones), "agujero en x=1");
    const local = { ...vacio, condiciones: cmp(x, entero(1)) };
    assert(verificarIgualdadReal(agujero, suma([x, entero(1)]), local, opciones), "igualdad con exclusión");
    assert(transformarReal(producto([entero(0), potencia(x, entero(-1))]), vacio, opciones).estado !== "demostrada", "0 no borra agujero");
  });
  test("el conjugado paramétrico degenerado conserva su agujero", () => {
    const z = simbolo("z"), r = raiz(2), original = cociente(entero(1), suma([z, r]));
    const conjugado = cociente(resta(z, r), resta(potencia(z, entero(2)), entero(2)));
    const local = { ...vacio, supuestos: [{ simbolo: "z", propiedad: "positivo" as const }] };
    assert(!verificarIgualdadReal(original, conjugado, local, opciones), "z=sqrt2 hace cero el nuevo denominador");
  });
  test("ramas negativas y aproximaciones quedan fuera del cálculo exacto", () => {
    assert(transformarReal(potencia(entero(-2), racional(racionales.rac(1n, 2n))), vacio, opciones).estado !== "demostrada", "raíz no real");
    igual(transformarReal(literal(numFlotante(0.1)), vacio, opciones).estado, "no-soportado");
    assert(!verificarIgualdadReal(ln(entero(-1)), entero(0), vacio, opciones), "log no real");
  });
  test("contradicciones y variable incompatible se diagnostican", () => {
    igual(calcularIntegral(familia(), { ...ctx, variable: "t" }, opciones).estado, "entrada-invalida");
    igual(calcularIntegral(familia(), { ...ctx, condiciones: { tipo: "comparacion", izquierda: a, operador: "=", derecha: b } }, opciones).estado, "requiere-condiciones");
    igual(calcularIntegral(familia(), { ...ctx, supuestos: [...ctx.supuestos, { simbolo: "a", propiedad: "negativo" }] }, opciones).estado, "entrada-invalida");
  });
  test("agotamiento y cancelación no producen una prueba completa", () => {
    igual(calcularIntegral(familia(), ctx, { ...opciones, presupuesto: { operaciones: 1 } }).estado, "presupuesto");
    igual(calcularIntegral(familia(), ctx, { ...opciones, cancelado: () => true }).estado, "cancelado");
    igual(calcularIntegral(familia(), ctx, { ...opciones, presupuesto: { bits: -1 } }).estado, "entrada-invalida");
    igual(calcularIntegral(familia(), ctx, { ...opciones, presupuesto: { celdas: 0 } }).estado, "presupuesto");
  });
  test("presupuestos de reloj, AST y bits detienen el cálculo antes de certificar", () => {
    let llamadas = 0;
    igual(calcularIntegral(familia(), ctx, { reloj: () => llamadas++ * 100 }).estado, "presupuesto");
    igual(calcularIntegral(familia(), ctx, { ...opciones, presupuesto: { nodos: 4 } }).estado, "presupuesto");
    igual(calcularIntegral(familia(entero(1), entero(2), entero(1n << 200n), entero(2)), vacio,
      { ...opciones, presupuesto: { bits: 32 } }).estado, "presupuesto");
  });
  test("el verificador también respeta cancelación y no certifica datos aproximados", () => {
    const s = familia(), r = calcular(s);
    assert(!verificarCalculo(s, r, ctx, { ...opciones, cancelado: () => true }), "verificador cancelado");
    assert(!verificarCalculo(s, { ...r, valor: literal(numFlotante(64)) }, ctx, opciones), "valor aproximado");
    let pasos = 0;
    igual(calcularIntegral(familia(), ctx, { ...opciones, cancelado: () => ++pasos > 100 }).estado, "cancelado", "cancelación dentro del algoritmo");
  });
  test("dominios de potencias y logaritmos no se amplían por sus identidades", () => {
    assert(!verificarIgualdadReal(potencia(x, entero(0)), entero(1), vacio, opciones), "0^0 excluido");
    assert(!verificarIgualdadReal(cociente(x, x), entero(1), vacio, opciones), "x/x conserva cero excluido");
    assert(!verificarIgualdadReal(resta(ln(x), ln(x)), entero(0), vacio, opciones), "log resta no borra dominio");
    const positivo = { ...vacio, supuestos: [{ simbolo: "x", propiedad: "positivo" as const }] };
    assert(verificarIgualdadReal(producto([potencia(x, d), potencia(x, resta(entero(1), d))]), x, positivo, opciones), "potencia en positivo");
    assert(!verificarIgualdadReal(producto([potencia(x, d), potencia(x, resta(entero(1), d))]), x, vacio, opciones), "base desconocida");
  });
});
