import { describe, test, assert, igual } from "../runner";
import * as Q from "../../src/math/racional";
import * as P from "../../src/math/polinomio";
import {
  type Algebraico, bienFormado, compararA, desdeRacional, igualesA, negadoA,
  comoRadical, racionalDe, refinar, signoA, sumaA,
} from "../../src/CAS/numeros/algebraico";
import {
  type Numero, compararN, desdeTexto, esExacto, igualesN, numAlgebraico,
  numEntero, numFlotante, numRacional, potenciaN, productoN, signoN, sumaN,
} from "../../src/CAS/nucleo/numero";
import {
  type Expresion, aplicacion, entero, esExacta, literal, potencia, producto,
  racional, resta, simbolo, suma,
} from "../../src/CAS/nucleo/expresion";
import { iguales } from "../../src/CAS/nucleo/igualdad";
import { normalizar } from "../../src/CAS/normal/canonica";
import { siempreDefinida } from "../../src/CAS/dominio/definicion";
import { LimiteExacto } from "../../src/CAS/numeros/error";
import { normalizarEstructural, type ResultadoNormalizacion } from "../../src/CAS/transformar/normalizar";
import { verificarCandidato, verificarTrayectoria } from "../../src/CAS/transformar/verificar";
import { type ContextoSimbolico } from "../../src/CAS/transformar/contrato";

const q = Q.rac;
const pol = (...n: number[]): P.Polinomio => n.map(x => q(BigInt(x)));
const sqrt2: Algebraico = { polinomio: pol(-2, 0, 1), a: q(1n), b: q(2n) };
function lanza(fn: () => unknown, tipo: new (...args: never[]) => Error): void {
  let error: unknown;
  try { fn(); } catch (e) { error = e; }
  assert(error instanceof tipo, `se esperaba ${tipo.name}, llegó ${String(error)}`);
}
function mismoQ(a: Q.Racional, b: Q.Racional): void {
  assert(Q.iguales(a, b), `${Q.aTexto(a)} != ${Q.aTexto(b)}`);
}

/** Semilla fija y mensajes con índice: repetible sin depender de paquetes ni reloj. */
function generador(semilla: number): () => number {
  let s = semilla >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s; };
}

describe("E08 · contratos racionales y aproximación explícita", () => {
  test("construcción canónica y rechazo de enteros truncados o inseguros", () => {
    const n = numRacional({ n: 4n, d: -6n });
    assert(n.clase === "racional", "racional");
    if (n.clase === "racional") mismoQ(n.valor, q(-2n, 3n));
    for (const x of [0.2, NaN, Infinity, -Infinity, 2 ** 53]) lanza(() => numEntero(x), RangeError);
    igual(numEntero(2n ** 100n).clase, "racional");
    lanza(() => numRacional({ n: 1n, d: 0n }), Error);
  });
  test("potencias inválidas no devuelven uno silenciosamente", () => {
    for (const k of [-1, 0.5, NaN, Infinity, 2 ** 53]) lanza(() => Q.potencia(q(2n), k), RangeError);
    igual(potenciaN(numEntero(0), 0n), null);
    igual(potenciaN(numEntero(0), -1n), null);
    igual(potenciaN(numEntero(2), 5000n), null);
    igual(potenciaN(numFlotante(-1), (1n << 53n) + 1n), null, "no redondear un exponente impar");
  });
  test("decimales escritos son exactos y el exceso se rechaza antes de reservar", () => {
    const n = desdeTexto("0.33333333333333337");
    assert(n.clase === "racional", "texto exacto");
    if (n.clase === "racional") mismoQ(n.valor, q(33333333333333337n, 100000000000000000n));
    for (const s of ["1e9007199254740993", "1e100001", "1e-100001", "1e999999999999999999999"])
      lanza(() => desdeTexto(s), RangeError);
  });
  test("racionales enormes no producen Infinity/Infinity ni pierden el resto", () => {
    const b = 1n << 2000n;
    igual(Q.aNumero(q(b + 1n, 2n * b + 1n)), 0.5);
    igual(Q.aNumero(q(3n * b + 1n, 2n * b + 1n)), 1.5);
    igual(Q.aNumero(q(-b - 1n, 2n * b + 1n)), -0.5);
    igual(Q.aNumero(q(b)), Infinity);
    assert(Object.is(Q.aNumero(q(-1n, b)), -0), "subdesbordamiento con signo");
    igual(Q.aNumero(q(1n, 1n << 1075n)), 0);
    igual(Q.aNumero(q(3n, 1n << 1075n)), 2 * Number.MIN_VALUE);
  });
  test("800 patrones IEEE finitos vuelven a sus bits tras la frontera racional", () => {
    const r = generador(0xe0801), buf = new DataView(new ArrayBuffer(8));
    for (let i = 0; i < 800; i++) {
      buf.setUint32(0, r()); buf.setUint32(4, r());
      const x = buf.getFloat64(0);
      if (!Number.isFinite(x) || x === 0) continue;
      assert(Object.is(Q.aNumero(Q.desdeNumero(x)), x), `ida/vuelta IEEE índice ${i}`);
    }
  });
  test("400 propiedades del cuerpo racional con denominadores y signos variables", () => {
    const r = generador(0xe0802);
    const nuevo = () => q(BigInt(r() % 2001) - 1000n, BigInt(r() % 997 + 1));
    for (let i = 0; i < 400; i++) {
      const a = nuevo(), b = nuevo(), c = nuevo();
      mismoQ(Q.suma(a, b), Q.suma(b, a));
      mismoQ(Q.producto(a, Q.suma(b, c)), Q.suma(Q.producto(a, b), Q.producto(a, c)));
      mismoQ(Q.resta(Q.suma(a, b), b), a);
      if (!Q.esCero(b)) mismoQ(Q.cociente(Q.producto(a, b), b), a);
      for (const v of [a, Q.suma(a, b), Q.producto(a, b)]) {
        assert(v.d > 0n, `denominador índice ${i}`);
        mismoQ(v, q(v.n, v.d));
        const t = numRacional(v), u = numRacional({ n: -3n * v.n, d: -3n * v.d });
        assert(igualesN(t, u), "reducción única");
        igual(literal(t).hash, literal(u).hash);
      }
    }
  });
});

describe("E08 · algebraicos, reducción y límites exactos", () => {
  test("la negación conserva los extremos semiabiertos", () => {
    for (let n = -5; n <= 5; n++) {
      const a = desdeRacional(q(BigInt(n), 3n)), b = negadoA(a);
      assert(bienFormado(b), "el extremo incluido sigue incluido");
      assert(igualesA(b, desdeRacional(q(-BigInt(n), 3n))), "opuesto racional");
      assert(igualesA(negadoA(b), a), "involución");
    }
    const a: Algebraico = { polinomio: pol(0, -2, 0, 1), a: q(0n), b: q(2n) };
    assert(bienFormado(negadoA(a)), "el cero excluido no se vuelve raíz incluida");
    assert(igualesA(negadoA(negadoA(a)), a), "involución con raíz excluida");
  });
  test("reconstrucción racional general en polinomios reducibles", () => {
    for (let i = -25; i <= 25; i++) {
      const r = q(BigInt(13 * i + 1), BigInt(Math.abs(i) + 2));
      const p = P.productoPol([Q.negado(r), q(1n)], pol(1, 0, 1));
      const a: Algebraico = { polinomio: p, a: Q.resta(r, q(1n)), b: Q.suma(r, q(1n)) };
      const recuperado = racionalDe(a);
      assert(recuperado !== null, `raíz racional ${i}`);
      mismoQ(recuperado!, r);
      assert(igualesN(numAlgebraico(a), numRacional(r)), "desciende a Q");
    }
    igual(racionalDe(sqrt2), null, "irracional demostrado");
  });
  test("operaciones que regresan a Q descienden tras resultantes", () => {
    const a = numAlgebraico(sqrt2);
    assert(igualesN(productoN(a, a), numEntero(2)), "sqrt(2)^2=2");
    assert(igualesN(sumaN(a, numAlgebraico(negadoA(sqrt2))), numEntero(0)), "opuestos");
    assert(igualesN(productoN(a, numEntero(0)), numEntero(0)), "absorbente exacto");
  });
  test("signos diminutos se demuestran sin confundir agotamiento con cero", () => {
    const eps = q(1n, 1n << 1500n);
    const a: Algebraico = { polinomio: [Q.negado(eps), q(1n)], a: q(-1n), b: q(1n) };
    igual(signoA(a), 1);
    igual(signoA(negadoA(a)), -1);
    igual(signoA(desdeRacional(q(0n))), 0);
  });
  test("comparación sin separación en 400 pasos declara el límite", () => {
    const eps = q(1n, 1n << 1000n);
    const a: Algebraico = { ...desdeRacional(Q.suma(q(1n), eps)), a: q(0n), b: q(2n) };
    const b: Algebraico = { ...desdeRacional(Q.suma(q(1n), Q.producto(q(2n), eps))), a: q(0n), b: q(2n) };
    lanza(() => compararA(a, b), LimiteExacto);
    lanza(() => compararA(b, a), LimiteExacto);
  });
  test("el margen de aislamiento decrece también para raíces próximas", () => {
    const eps = q(1n, 1n << 60n);
    const a: Algebraico = { polinomio: [q(0n), Q.negado(eps), q(1n)], a: Q.cociente(eps, q(2n)), b: eps };
    const s = sumaA(a, desdeRacional(q(0n)));
    assert(s !== null && bienFormado(s), "margen variable logra aislar");
    assert(igualesA(s!, a), "a+0=a exacto");
  });
  test("agotamiento aritmético nunca crea un flotante y conserva el AST", () => {
    const a: Algebraico = { polinomio: [q(-2n, 1n << 1800n), q(0n), q(0n), q(1n)], a: q(0n), b: q(1n) };
    assert(bienFormado(a), "entrada válida con raíz muy pequeña");
    const n: Numero = { clase: "algebraico", valor: a };
    igual(sumaA(a, a), null, "aislamiento acotado");
    lanza(() => sumaN(n, n), LimiteExacto);
    const e = suma([literal(n), literal(n)]);
    assert(iguales(normalizar(e), e), "la expresión queda disponible");
    assert(esExacta(normalizar(e)), "conserva exactitud");
  });
  test("reducción agotada no etiqueta una raíz racional como irracional", () => {
    const eps = q(1n, 1n << 1000n);
    const a: Algebraico = { polinomio: P.productoPol([Q.negado(eps), q(1n)], pol(1, 0, 1)), a: q(0n), b: q(1n) };
    lanza(() => racionalDe(a), LimiteExacto);
  });
  test("la descomposición en radical separa el signo una sola vez", () => {
    for (const grado of [3, 5, 7]) {
      const p = [q(2n), ...Array.from({ length: grado - 1 }, () => q(0n)), q(1n)];
      const a: Algebraico = { polinomio: p, a: q(-2n), b: q(-1n) };
      const r = comoRadical(a)!;
      igual(r.signo, -1); igual(r.indice, grado); mismoQ(r.radicando, q(2n));
    }
  });
});

describe("E08 · coherencia de igualdad, orden y hash", () => {
  test("polinomios y refinamientos diferentes dan el mismo hash en todo el árbol", () => {
    const otras: Algebraico[] = [sqrt2, refinar(sqrt2),
      { polinomio: pol(-4, 0, 0, 0, 1), a: q(1n), b: q(2n) },
      { polinomio: pol(-6, 0, 3), a: q(1n), b: q(3n) }];
    const hojas = otras.map(a => literal(numAlgebraico(a)));
    for (const a of hojas) for (const b of hojas) {
      assert(iguales(a, b), "igualdad algebraica en literal");
      const pa = aplicacion("f", [suma([a, simbolo("x")])]);
      const pb = aplicacion("f", [suma([b, simbolo("x")])]);
      igual(pa.hash, pb.hash); assert(iguales(pa, pb), "igualdad de padres");
    }
    const distinto = literal(numAlgebraico({ polinomio: pol(-3, 0, 1), a: q(1n), b: q(2n) }));
    igual(distinto.hash, hojas[0].hash, "colisión deliberada");
    assert(!iguales(distinto, hojas[0]), "la estructura confirma");
  });
  test("NaN es un átomo reflexivo; los ceros con signo se distinguen", () => {
    const buf = new DataView(new ArrayBuffer(8));
    buf.setUint32(0, 0x7ff80000); buf.setUint32(4, 73);
    const a = numFlotante(NaN), b = numFlotante(buf.getFloat64(0));
    assert(igualesN(a, b), "payloads ignorados");
    igual(literal(a).hash, literal(b).hash);
    assert(iguales(literal(a), literal(b)), "reflexividad estructural NaN");
    assert(!igualesN(numFlotante(-0), numFlotante(0)), "signo observable por recíproco");
    lanza(() => signoN(a), RangeError);
  });
  test("orden transitivo y coherente en las tres clases y no finitos", () => {
    const ns = [numEntero(-100), numEntero(0), numRacional(q(1n, 1n << 2000n)), numEntero(2n ** 2000n),
      numAlgebraico(sqrt2), numAlgebraico(refinar(sqrt2)), ...[-Infinity, -1, -0, 0, Number.MIN_VALUE, 1, Infinity, NaN].map(numFlotante)];
    for (const a of ns) for (const b of ns) {
      igual(compararN(a, b), -compararN(b, a));
      igual(compararN(a, b) === 0, igualesN(a, b));
      if (igualesN(a, b)) igual(literal(a).hash, literal(b).hash);
      for (const c of ns) if (compararN(a, b) <= 0 && compararN(b, c) <= 0)
        assert(compararN(a, c) <= 0, "transitividad");
    }
  });
});

describe("E08 · normalización exacta y frontera IEEE", () => {
  test("agrupaciones IEEE distintas sobreviven construcción y normalización", () => {
    const f = (n: number) => literal(numFlotante(n));
    for (const [construir, a, b, c] of [[suma, f(1e16), f(-1e16), f(1)], [producto, f(1e308), f(1e308), f(1e-308)]] as const) {
      const izq = construir([construir([a, b]), c]), der = construir([a, construir([b, c])]);
      assert(!iguales(izq, der), "la asociación es dato");
      assert(normalizar(izq) === izq && normalizar(der) === der, "conserva la operación IEEE");
    }
  });
  test("no finitos y neutros aproximados no se convierten en exactos", () => {
    const x = simbolo("x");
    for (const n of [0, -0, 1, Infinity, -Infinity, NaN]) {
      const a = literal(numFlotante(n));
      for (const e of [suma([a, x]), producto([a, x]), potencia(x, a), resta(a, a)]) {
        assert(!esExacta(normalizar(e)), "procedencia preservada");
        assert(normalizar(e) === e, "sin álgebra IEEE implícita");
      }
      igual(siempreDefinida(a), Number.isFinite(n));
    }
    assert(!esExacto(sumaN(numFlotante(0), numEntero(1))), "aritmética mixta explícita marcada");
  });
  test("idempotencia al crear potencias de constantes numéricas", () => {
    const a = potencia(entero(2), entero(-5000));
    const e = producto([a, potencia(entero(2), entero(4999))]);
    const n = normalizar(e);
    assert(iguales(n, normalizar(n)), "nuevas potencias ya normalizadas");
  });
  test("el normalizador no oculta excepciones inesperadas", () => {
    const invalido = literal({ clase: "racional", valor: { n: 1n, d: 0n } });
    lanza(() => normalizar(suma([entero(1), invalido])), Error);
  });
  test("una aplicación de aridad inválida no autoriza borrar su dominio", () => {
    for (const args of [[], [entero(1), entero(2)]]) {
      const f = aplicacion("sin", args);
      assert(!siempreDefinida(f), "aridad rechazada");
      assert(!iguales(normalizar(producto([entero(0), f])), entero(0)), "no fabrica cero");
    }
  });
  test("300 expresiones racionales generadas conservan exactitud e idempotencia", () => {
    const r = generador(0xe0803), x = simbolo("x");
    const generar = (d: number): Expresion => {
      if (d === 0) return r() % 3 === 0 ? x : racional(q(BigInt(r() % 11) - 5n, BigInt(r() % 7 + 1)));
      const a = generar(d - 1), b = generar(d - 1);
      switch (r() % 5) {
        case 0: return suma([a, b]);
        case 1: return producto([a, b]);
        case 2: return resta(a, a);
        case 3: return potencia(a, entero(BigInt(r() % 5) - 2n));
        default: return aplicacion("sqrt", [a]);
      }
    };
    for (let i = 0; i < 300; i++) {
      const e = generar(3), n = normalizar(e);
      assert(esExacta(n), `exactitud índice ${i}`);
      assert(iguales(n, normalizar(n)), `idempotencia índice ${i}`);
    }
  });
});

const contexto: ContextoSimbolico = { uso: "presentar", variable: "x", supuestos: [] };
function verificarNormalizacion(original: Expresion, r: ResultadoNormalizacion): void {
  assert(verificarTrayectoria(original, r, r.contexto), "verificador final independiente");
  let actual = original;
  for (const paso of r.pasos) {
    assert(iguales(paso.origen, actual), "traza conectada");
    igual(verificarCandidato(actual, paso.propuesta, r.contexto).estado, "demostrada");
    actual = paso.propuesta.resultado;
  }
  assert(iguales(actual, r.expresion), "la salida está verificada");
}

describe("E08 · pasada estructural independiente", () => {
  const opciones = { reloj: () => 0, presupuesto: { candidatos: 4096 } };
  test("normaliza sin búsqueda, es independiente del uso y verifica cada paso", () => {
    const x = simbolo("x"), y = simbolo("y");
    const casos = [suma([producto([entero(2), x]), producto([entero(3), x])]),
      suma([y, producto([entero(1), suma([entero(2), x])]), x]),
      producto([entero(2), producto([entero(3), x])]),
      potencia(suma([entero(1), entero(1)]), entero(3))];
    for (const original of casos) {
      const a = normalizarEstructural(original, contexto, opciones);
      igual(a.estado, "normalizado"); verificarNormalizacion(original, a);
      const b = normalizarEstructural(a.expresion, contexto, opciones);
      igual(b.estado, "normalizado"); igual(b.pasos.length, 0);
      assert(iguales(a.expresion, b.expresion), "punto fijo");
      const otroUso = normalizarEstructural(original, { ...contexto, uso: "expandir" }, opciones);
      assert(iguales(a.expresion, otroUso.expresion), "no hay scoring");
    }
  });
  test("límites y cancelación dejan una salida verificada sin reclamar punto fijo", () => {
    const e = suma([entero(2), entero(3)]);
    for (const p of [{ candidatos: 0 }, { candidatos: 1 }, { milisegundos: 0 }, { bits: 3 }]) {
      const r = normalizarEstructural(e, contexto, { reloj: () => 0, presupuesto: p });
      igual(r.estado, "presupuesto"); verificarNormalizacion(e, r);
    }
    const r = normalizarEstructural(e, contexto, { cancelado: () => true });
    igual(r.estado, "cancelado"); assert(r.expresion === e, "original conservado");
    const potenciaGrande = potencia(entero(2), entero(129));
    igual(normalizarEstructural(potenciaGrande, contexto, opciones).estado, "presupuesto");
  });
  test("restricciones del fragmento y contradicciones siguen siendo explícitas", () => {
    for (const e of [literal(numFlotante(1)), literal(numAlgebraico(sqrt2)), aplicacion("f", [simbolo("x")])]) {
      const r = normalizarEstructural(e, contexto, opciones);
      igual(r.estado, "entrada-no-soportada"); assert(r.expresion === e, "conserva entrada");
    }
    const r = normalizarEstructural(simbolo("x"), { ...contexto, supuestos: [
      { simbolo: "x", propiedad: "positivo" }, { simbolo: "x", propiedad: "cero" }] }, opciones);
    igual(r.estado, "supuestos-inconsistentes");
  });
  test("200 expresiones parciales: certificados, punto fijo y agujeros conservados", () => {
    const x = simbolo("x"), inv = potencia(x, entero(-1)), r = generador(0xe0804);
    for (let i = 0; i < 200; i++) {
      const a = BigInt(r() % 7 + 1), b = BigInt(r() % 7 + 1);
      const base = i % 2 === 0 ? inv : aplicacion("sqrt", [x]);
      const t = producto([entero(a), base]);
      const original = suma([resta(t, t), producto([entero(b), suma([entero(1), x])]), entero(-b)]);
      const n = normalizarEstructural(original, contexto, opciones);
      igual(n.estado, "normalizado"); verificarNormalizacion(original, n);
      assert(esExacta(n.expresion), `exactitud ${i}`);
      const otra = normalizarEstructural(n.expresion, contexto, opciones);
      igual(otra.estado, "normalizado"); igual(otra.pasos.length, 0);
      const agujero = normalizarEstructural(resta(t, t), contexto, opciones);
      assert(!iguales(agujero.expresion, entero(0)), "no borra dominio parcial");
    }
  });
});
