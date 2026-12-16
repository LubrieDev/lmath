import { describe, test, assert, igual } from "../runner";
import {
  ejecutarProveedorExacto as ejecutar, verificarProveedorExacto as verificar,
  type PeticionExacta, type ValorExacto, type OpcionesExactas, type Expresion,
  entero, simbolo, suma, producto, potencia, cociente, resta, literal, numFlotante, aplicacion,
  leerEntradaSimbolica,
} from "../../src/CAS/api";
import * as Q from "../../src/math/racional";
import * as P from "../../src/math/polinomio";

const q = Q.rac, pol = (...ns: number[]): P.Polinomio => ns.map(n => q(BigInt(n)));
const opciones: OpcionesExactas = { reloj: () => 0 };
const x = simbolo("t"), uno = entero(1), cero = entero(0);
function valor(s: PeticionExacta): ValorExacto {
  const r = ejecutar(s, opciones);
  assert(r.estado === "calculado", `${s.operacion}: ${r.estado} ${"motivo" in r ? r.motivo : ""}`);
  if (r.estado !== "calculado") throw new Error("sin resultado");
  igual(verificar(s, r.valor, opciones).estado, "demostrada", `certificado ${s.operacion}`);
  return r.valor;
}
function mismos(a: P.Polinomio, b: P.Polinomio): void {
  assert(P.esNulo(P.restaPol(a, b)), "coeficientes polinómicos diferentes");
}
function lectura(texto: string) {
  const r = leerEntradaSimbolica(texto, "matematico");
  if (!r) throw new Error(`lectura fallida: ${texto}`);
  // El lector devuelve el AST en su resultado de procedencia.
  return r.expresion;
}

describe("E11 · extracción exacta y dominio", () => {
  test("expande un polinomio con una variable explícita y coeficientes grandes", () => {
    const e = potencia(suma([x, entero(9007199254740993n)]), entero(2));
    const v = valor({ operacion: "polinomio", expresion: e, variable: "t" });
    assert(v.operacion === "polinomio", "polinomio");
    if (v.operacion === "polinomio") mismos(v.polinomio, [q(9007199254740993n ** 2n), q(18014398509481986n), q(1n)]);
  });
  test("lectura por dígitos llega al proveedor sin redondeo", () => {
    const v = valor({ operacion: "polinomio", expresion: lectura("0.33333333333333337*t + 2"), variable: "t" });
    if (v.operacion === "polinomio") mismos(v.polinomio, [q(2n), q(33333333333333337n, 100000000000000000n)]);
  });
  test("la cancelación conserva el agujero original y el verificador lo exige", () => {
    const s: PeticionExacta = { operacion: "fraccion", variable: "t", expresion: cociente(resta(potencia(x, entero(2)), uno), resta(x, uno)) };
    const v = valor(s);
    if (v.operacion !== "fraccion") throw new Error("fracción");
    mismos(v.fraccion.numerador, pol(1, 1)); mismos(v.fraccion.denominador, pol(1));
    igual(v.fraccion.exclusiones.length, 1); mismos(v.fraccion.exclusiones[0], pol(-1, 1));
    igual(verificar(s, { ...v, fraccion: { ...v.fraccion, exclusiones: [] } }, opciones).estado, "rechazada");
    igual(ejecutar({ ...s, operacion: "polinomio" }, opciones).estado, "no-soportado");
  });
  test("cero por inverso y resta de inversos conservan exclusiones", () => {
    for (const expresion of [producto([cero, potencia(x, entero(-1))]), resta(potencia(x, entero(-1)), potencia(x, entero(-1)))]) {
      const v = valor({ operacion: "fraccion", expresion, variable: "t" });
      if (v.operacion !== "fraccion") throw new Error("fracción");
      mismos(v.fraccion.numerador, []); assert(v.fraccion.exclusiones.length > 0, "dominio retenido");
      mismos(v.fraccion.exclusiones[0], pol(0, 1));
    }
  });
  test("x^0, 0^0 y 1/0 distinguen exclusión puntual y dominio vacío", () => {
    for (const expresion of [potencia(x, cero), potencia(cero, cero), potencia(cero, entero(-1))]) {
      const s: PeticionExacta = { operacion: "fraccion", expresion, variable: "t" }, v = valor(s);
      if (v.operacion !== "fraccion") throw new Error("fracción");
      igual(v.fraccion.exclusiones.length, 1);
      igual(ejecutar({ ...s, operacion: "polinomio" }, opciones).estado, "no-soportado");
    }
  });
  test("invertir un inverso no borra el dominio de su subárbol", () => {
    const v = valor({ operacion: "fraccion", variable: "t", expresion: potencia(potencia(x, entero(-1)), entero(-1)) });
    if (v.operacion !== "fraccion") throw new Error("fracción");
    mismos(v.fraccion.numerador, pol(0, 1)); mismos(v.fraccion.exclusiones[0], pol(0, 1));
  });
  test("potencia principal entera entra; fraccionaria y procedencia aproximada no", () => {
    valor({ operacion: "polinomio", variable: "t", expresion: aplicacion("potenciaReal", [x, entero(3)]) });
    for (const expresion of [literal(numFlotante(2)), simbolo("a"), aplicacion("sin", [x]), lectura("t^(1/2)"), aplicacion("potenciaReal", [x, lectura("0.5")])])
      igual(ejecutar({ operacion: "polinomio", variable: "t", expresion }, opciones).estado, "no-soportado");
  });
  test("no se acepta coeficiente alterado ni variable ajena", () => {
    const s: PeticionExacta = { operacion: "polinomio", variable: "t", expresion: suma([x, uno]) }, v = valor(s);
    if (v.operacion !== "polinomio") throw new Error("polinomio");
    igual(verificar(s, { ...v, polinomio: pol(2, 1) }, opciones).estado, "rechazada");
    igual(verificar(s, { ...v, variable: "x" }, opciones).estado, "rechazada");
  });
});

describe("E11 · división, Bézout, factorización y fracciones parciales", () => {
  test("división con resto exacta, incluido dividendo cero", () => {
    for (const a of [pol(1, 2, 3, 4), []]) valor({ operacion: "dividir", a, b: pol(1, 2) });
    igual(ejecutar({ operacion: "dividir", a: pol(1), b: [] }, opciones).estado, "entrada-invalida");
  });
  test("rechaza cociente falso y un resto demasiado grande aunque reconstruya", () => {
    const s: PeticionExacta = { operacion: "dividir", a: pol(1, 2, 1), b: pol(1, 1) }, v = valor(s);
    if (v.operacion !== "dividir") throw new Error("dividir");
    igual(verificar(s, { ...v, cociente: pol(9) }, opciones).estado, "rechazada");
    igual(verificar(s, { ...v, cociente: [], resto: s.a }, opciones).estado, "rechazada");
  });
  test("MCD mónico con identidad de Bézout y casos cero", () => {
    for (const [a, b] of [[pol(-1, 0, 1), pol(-1, 1)], [[], pol(-2, 2)], [pol(-2, 2), []], [[], []]]) {
      const v = valor({ operacion: "mcd", a, b });
      if (v.operacion !== "mcd") throw new Error("mcd");
      mismos(v.mcd, P.mcdPol(a, b));
    }
  });
  test("divisor común no máximo no pasa sin Bézout", () => {
    const s: PeticionExacta = { operacion: "mcd", a: pol(-1, 0, 1), b: pol(-1, 1) };
    igual(verificar(s, { operacion: "mcd", mcd: pol(1), s: [], t: [] }, opciones).estado, "rechazada");
    const v = valor(s);
    if (v.operacion === "mcd") igual(verificar(s, { ...v, s: pol(99) }, opciones).estado, "rechazada");
  });
  test("factorización separa multiplicidades y conserva contenido racional", () => {
    const a = pol(-1, 1), b = pol(1, 0, 1), f = P.escalarPol(P.productoPol(P.productoPol(a, a), P.productoPol(P.productoPol(b, b), b)), q(-2n, 3n));
    const v = valor({ operacion: "factorizar", polinomio: f });
    if (v.operacion !== "factorizar") throw new Error("factores");
    igual(v.factores.length, 2); igual(v.factores[0].multiplicidad, 2); igual(v.factores[1].multiplicidad, 3);
    mismos(v.factores[0].factor, a); mismos(v.factores[1].factor, b);
    igual(v.alcance, "libre-de-cuadrados");
  });
  test("constantes se factorizan; cero no tiene factorización finita única", () => {
    const v = valor({ operacion: "factorizar", polinomio: pol(7) });
    if (v.operacion === "factorizar") igual(v.factores.length, 0);
    igual(ejecutar({ operacion: "factorizar", polinomio: [] }, opciones).estado, "entrada-invalida");
  });
  test("el verificador no confunde reconstrucción con factores libres de cuadrados", () => {
    const f = pol(1, -2, 1), s: PeticionExacta = { operacion: "factorizar", polinomio: f };
    igual(verificar(s, { operacion: "factorizar", contenido: q(1n), factores: [{ factor: f, multiplicidad: 1 }], alcance: "libre-de-cuadrados" }, opciones).estado, "rechazada");
  });
  test("parciales respecto de factores lineales dados", () => {
    const s: PeticionExacta = { operacion: "parciales", numerador: pol(1), denominador: pol(-1, 0, 1), factores: [
      { factor: pol(-1, 1), multiplicidad: 1 }, { factor: pol(1, 1), multiplicidad: 1 },
    ] };
    const v = valor(s);
    if (v.operacion !== "parciales") throw new Error("parciales");
    igual(v.terminos.length, 2); mismos(v.terminos[0].numerador, [q(1n, 2n)]); mismos(v.terminos[1].numerador, [q(-1n, 2n)]);
  });
  test("parciales automáticas admiten potencias repetidas y parte impropia", () => {
    const d = P.productoPol(P.productoPol(pol(-1, 1), pol(-1, 1)), pol(1, 0, 1));
    const v = valor({ operacion: "parciales", numerador: pol(1, 2, 3, 4, 5, 6), denominador: P.escalarPol(d, q(-3n, 2n)) });
    if (v.operacion !== "parciales") throw new Error("parciales");
    assert(v.polinomio.length === 2 && v.terminos.some(t => t.potencia === 2), "impropia y polo doble");
  });
  test("cero sobre denominador conserva sus polos", () => {
    const s: PeticionExacta = { operacion: "parciales", numerador: [], denominador: pol(-1, 1) }, v = valor(s);
    if (v.operacion !== "parciales") throw new Error("parciales");
    igual(v.terminos.length, 0); igual(v.exclusiones.length, 1);
    igual(verificar(s, { ...v, exclusiones: [] }, opciones).estado, "rechazada");
  });
  test("rechaza factores ajenos, repetidos entre sí o constantes", () => {
    for (const factores of [[{ factor: pol(1, 1), multiplicidad: 1 }], [{ factor: pol(-1, 1), multiplicidad: 1 }, { factor: pol(-1, 1), multiplicidad: 1 }], [{ factor: pol(1), multiplicidad: 1 }]])
      igual(ejecutar({ operacion: "parciales", numerador: pol(1), denominador: pol(1, -2, 1), factores }, opciones).estado, "entrada-invalida");
  });
  test("una fracción parcial alterada no pasa por aproximación", () => {
    const s: PeticionExacta = { operacion: "parciales", numerador: pol(1), denominador: pol(-1, 1) }, v = valor(s);
    if (v.operacion !== "parciales") throw new Error("parciales");
    igual(verificar(s, { ...v, terminos: [{ ...v.terminos[0], numerador: pol(2) }] }, opciones).estado, "rechazada");
    igual(verificar(s, { ...v, terminos: [{ ...v.terminos[0], factor: pol(1, 1) }] }, opciones).estado, "rechazada");
  });
});

describe("E11 · aislamiento real y radicales", () => {
  test("Sturm enumera raíces distintas de polinomios con multiplicidades", () => {
    const f = P.productoPol(pol(0, -2, 0, 1), pol(0, -2, 0, 1));
    const v = valor({ operacion: "raices", polinomio: f });
    if (v.operacion !== "raices") throw new Error("raíces");
    igual(v.raices.length, 3);
    for (const a of v.raices) igual(P.raicesEnIntervalo(a.polinomio, a.a, a.b), 1);
  });
  test("sin raíces, constante y polinomio nulo tienen contratos diferentes", () => {
    for (const f of [pol(1, 0, 1), pol(2)]) {
      const v = valor({ operacion: "raices", polinomio: f });
      if (v.operacion === "raices") igual(v.raices.length, 0);
    }
    igual(ejecutar({ operacion: "raices", polinomio: [] }, opciones).estado, "entrada-invalida");
  });
  test("raíz en extremo derecho se incluye una vez; izquierdo se excluye", () => {
    const s: PeticionExacta = { operacion: "raices", polinomio: pol(0, 1) };
    igual(verificar(s, { operacion: "raices", raices: [{ polinomio: pol(0, 1), a: q(-1n), b: q(0n) }] }, opciones).estado, "demostrada");
    igual(verificar(s, { operacion: "raices", raices: [{ polinomio: pol(0, 1), a: q(0n), b: q(1n) }] }, opciones).estado, "rechazada");
  });
  test("rechaza lista incompleta, duplicada o con polinomio ajeno", () => {
    const s: PeticionExacta = { operacion: "raices", polinomio: pol(-2, 0, 1) }, v = valor(s);
    if (v.operacion !== "raices") throw new Error("raíces");
    igual(verificar(s, { ...v, raices: v.raices.slice(1) }, opciones).estado, "rechazada");
    igual(verificar(s, { ...v, raices: [v.raices[0], v.raices[0]] }, opciones).estado, "rechazada");
    igual(verificar(s, { ...v, raices: v.raices.map(a => ({ ...a, polinomio: pol(-3, 0, 1) })) }, opciones).estado, "rechazada");
  });
  test("radicales racionales con índice impar negativo, par positivo y cero", () => {
    for (const [radicando, indice] of [[q(-8n), 3], [q(2n), 2], [q(7n, 3n), 5], [q(0n), 4], [q(-3n), 1]] as const)
      valor({ operacion: "radical", radicando, indice });
    igual(ejecutar({ operacion: "radical", radicando: q(-2n), indice: 2 }, opciones).estado, "entrada-invalida");
  });
  test("raíz negativa no certifica radical par, aunque el intervalo cruce cero", () => {
    const s: PeticionExacta = { operacion: "radical", radicando: q(4n), indice: 2 };
    igual(verificar(s, { operacion: "radical", raiz: { polinomio: pol(2, 1), a: q(-3n), b: q(3n) } }, opciones).estado, "rechazada");
    igual(verificar(s, { operacion: "radical", raiz: { polinomio: pol(-2, 1), a: q(-3n), b: q(3n) } }, opciones).estado, "demostrada");
  });
});

describe("E11 · presupuestos compartidos y propiedades", () => {
  test("grado, bits, celdas, operaciones y tiempo tienen salida explícita", () => {
    const s: PeticionExacta = { operacion: "mcd", a: pol(-1, 0, 1), b: pol(-1, 1) };
    for (const presupuesto of [{ grado: 1 }, { bits: 0 }, { celdas: 1 }, { operaciones: 0 }, { milisegundos: 0 }]) {
      const r = ejecutar(s, { ...opciones, presupuesto });
      igual(r.estado, "presupuesto"); assert(!("valor" in r), "sin resultado parcial certificado");
    }
  });
  test("agotamiento dentro de Euclides y cancelación dentro de Sturm", () => {
    const s: PeticionExacta = { operacion: "mcd", a: pol(1, 2, 3, 4), b: pol(1, 2, 3) };
    const completo = ejecutar(s, opciones);
    if (completo.estado !== "calculado") throw new Error("completo");
    const r = ejecutar(s, { ...opciones, presupuesto: { operaciones: Math.floor(completo.estadisticas.operaciones / 2) } });
    igual(r.estado, "presupuesto"); assert(r.estadisticas.operaciones > 10, "se agotó dentro del algoritmo");
    let llamadas = 0;
    igual(ejecutar({ operacion: "raices", polinomio: pol(0, -2, 0, 1) }, { ...opciones, cancelado: () => ++llamadas > 100 }).estado, "cancelado");
    assert(llamadas > 100, "cancelación interna");
  });
  test("presupuesto del verificador agotado es inconcluso, no desigualdad", () => {
    const s: PeticionExacta = { operacion: "factorizar", polinomio: pol(1, -2, 1) }, v = valor(s);
    igual(verificar(s, v, { ...opciones, presupuesto: { operaciones: 1 } }).estado, "inconclusa");
  });
  test("rechaza opciones inválidas, racionales no canónicos y denominadores cero", () => {
    const s: PeticionExacta = { operacion: "factorizar", polinomio: pol(1, 1) };
    for (const operaciones of [-1, NaN, Infinity, 2.5, 2000001]) igual(ejecutar(s, { presupuesto: { operaciones } }).estado, "entrada-invalida");
    for (const c of [{ n: 2n, d: 2n }, { n: 1n, d: 0n }, { n: 1n, d: -2n }])
      igual(ejecutar({ ...s, polinomio: [c] }, opciones).estado, "entrada-invalida");
  });
  test("AST cíclico, demasiado profundo y potencia enorme se acotan antes del álgebra", () => {
    const ciclo: { clase: "potencia"; hash: number; base: Expresion; exponente: Expresion } = { clase: "potencia", hash: 0, base: x, exponente: entero(2) };
    ciclo.base = ciclo;
    for (const expresion of [ciclo, potencia(x, entero(100000000000000000000n))])
      igual(ejecutar({ operacion: "fraccion", expresion, variable: "t" }, opciones).estado, "presupuesto");
  });
  test("no se ocultan excepciones inesperadas de callbacks", () => {
    const fallo = new Error("callback roto"); let visto: unknown;
    try { ejecutar({ operacion: "raices", polinomio: pol(-2, 0, 1) }, { cancelado: () => { throw fallo; } }); } catch (e) { visto = e; }
    igual(visto, fallo);
  });
  test("180 familias generadas reconstruyen división, MCD, factores y parciales", () => {
    for (let i = 0; i < 180; i++) {
      const a = pol(-(i % 9) - 1, 1), b = pol((i % 7) + 1, 1), f = P.productoPol(P.productoPol(a, a), b);
      const n = pol(i - 30, 2, i % 5, 1);
      const m = valor({ operacion: "mcd", a: f, b: P.productoPol(a, b) });
      if (m.operacion === "mcd") mismos(m.mcd, P.mcdPol(f, P.productoPol(a, b)));
      valor({ operacion: "dividir", a: n, b: f });
      valor({ operacion: "factorizar", polinomio: f });
      valor({ operacion: "parciales", numerador: n, denominador: f });
    }
  });
  test("80 familias de raíces con multiplicidad y coeficientes racionales", () => {
    for (let i = 1; i <= 80; i++) {
      const a = [q(-BigInt(i), 17n), q(1n)], b = [q(BigInt(i), 19n), q(1n)];
      const f = P.productoPol(P.productoPol(a, a), b), v = valor({ operacion: "raices", polinomio: f });
      if (v.operacion === "raices") igual(v.raices.length, 2);
    }
  });
});
