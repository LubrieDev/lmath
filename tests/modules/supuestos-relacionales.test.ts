import { describe, test, igual, assert } from "../runner";
import {
  type ContextoSimbolico, type FormulaSupuestos, type Expresion, type OperadorSupuesto,
  type IntervaloExacto, type RegionCompleja, analizarSupuestos, consultarSupuesto,
  consultarRelacionSupuestos as relacion, partirCasosSigno, consultarRamaCompleja,
  buscarTransformacion, normalizarEstructural, verificarTrayectoria, verificarRelacion,
  entero, racional, simbolo, suma, producto, resta, potencia, aplicacion, iguales,
} from "../../src/CAS/api";
import { rac, type Racional } from "../../src/math/racional";

const x = simbolo("x"), y = simbolo("y"), z = simbolo("z"), cero = entero(0), uno = entero(1);
const base: ContextoSimbolico = { uso: "presentar", variable: "x", supuestos: [] };
const opciones = { reloj: () => 0, presupuesto: { milisegundos: 10000 } };
const cmp = (a: Expresion, operador: OperadorSupuesto, b: Expresion = cero): FormulaSupuestos => ({ tipo: "comparacion", izquierda: a, operador, derecha: b });
const yTodos = (...condiciones: FormulaSupuestos[]): FormulaSupuestos => ({ tipo: "y", condiciones });
const oAlguno = (...condiciones: FormulaSupuestos[]): FormulaSupuestos => ({ tipo: "o", condiciones });
const ctx = (condiciones: FormulaSupuestos): ContextoSimbolico => ({ ...base, condiciones });
const intervalo = (a?: Racional, b?: Racional, cerradoA = true, cerradoB = true): IntervaloExacto => ({
  inferior: a && { valor: a, cerrado: cerradoA }, superior: b && { valor: b, cerrado: cerradoB },
});
const intervaloX = (a?: Racional, b?: Racional, ca = true, cb = true): FormulaSupuestos => ({ tipo: "intervalo", simbolo: "x", ...intervalo(a, b, ca, cb) });

describe("E12 · relaciones exactas, intervalos y disyunciones", () => {
  test("transitividad mezcla límites estrictos y cerrados", () => {
    const c = ctx(yTodos(cmp(x, "<", y), cmp(y, "<=", z)));
    igual(relacion(x, "<", z, c), "demostrado");
    igual(relacion(z, "<=", x, c), "refutado");
    igual(consultarSupuesto(resta(z, x), "positivo", c), "demostrado");
  });
  test("un ciclo estricto se detecta; el cerrado demuestra igualdad", () => {
    igual(analizarSupuestos(ctx(yTodos(cmp(x, "<", y), cmp(y, "<=", x)))).estado, "inconsistente");
    const c = ctx(yTodos(cmp(x, "<=", y), cmp(y, "<=", x)));
    igual(analizarSupuestos(c).estado, "compatible"); igual(relacion(x, "=", y, c), "demostrado");
  });
  test("intervalos abiertos no se convierten en cerrados", () => {
    const abierto = ctx(intervaloX(rac(0n), rac(1n), false, false));
    igual(consultarSupuesto(x, "positivo", abierto), "demostrado");
    igual(relacion(x, "<", uno, abierto), "demostrado");
    const cerrado = ctx(intervaloX(rac(0n), rac(1n)));
    igual(consultarSupuesto(x, "positivo", cerrado), "desconocido");
    igual(consultarSupuesto(x, "noNegativo", cerrado), "demostrado");
  });
  test("intervalos vacíos, puntos y extremos infinitos explícitos", () => {
    for (const f of [intervaloX(rac(1n), rac(0n)), intervaloX(rac(1n), rac(1n), false)])
      igual(analizarSupuestos(ctx(f)).estado, "inconsistente");
    igual(relacion(x, "=", uno, ctx(intervaloX(rac(1n), rac(1n)))), "demostrado");
    igual(consultarSupuesto(x, "negativo", ctx(intervaloX(undefined, rac(0n), false, false))), "demostrado");
  });
  test("racionales cercanos se distinguen sin convertir a Number", () => {
    const a = rac(100000000000000000000n, 100000000000000000001n);
    igual(relacion(x, "<", uno, ctx(intervaloX(a, a))), "demostrado");
    igual(consultarSupuesto(x, "entero", ctx(intervaloX(a, a))), "refutado");
  });
  test("normalización afín admite escalas racionales y coeficientes negativos", () => {
    const d = producto([racional(rac(-2n, 3n)), resta(x, y)]);
    const c = ctx(cmp(d, "<", entero(-2)));
    igual(relacion(resta(x, y), ">", entero(3), c), "demostrado");
  });
  test("casos constantes degenerados no crean símbolos ni condiciones falsas", () => {
    igual(analizarSupuestos(ctx(cmp(resta(x, x), "=", cero))).estado, "compatible");
    igual(analizarSupuestos(ctx(cmp(resta(x, x), "!=", cero))).estado, "inconsistente");
    igual(relacion(resta(x, x), "=", cero, base), "demostrado");
  });
  test("una disyunción exige el hecho en todas las alternativas", () => {
    const c = ctx(oAlguno(cmp(x, "<", entero(-1)), cmp(x, ">", uno)));
    igual(analizarSupuestos(c).ramas, 2);
    igual(consultarSupuesto(x, "noCero", c), "demostrado");
    igual(consultarSupuesto(x, "positivo", c), "desconocido");
    igual(relacion(x, "=", cero, c), "refutado");
  });
  test("ramas contradictorias se eliminan sin contaminar las restantes", () => {
    const c = ctx(oAlguno(yTodos(cmp(x, "<"), cmp(x, ">")), cmp(x, ">", uno)));
    igual(analizarSupuestos(c).ramas, 1); igual(consultarSupuesto(x, "positivo", c), "demostrado");
  });
  test("conjunción vacía es verdadera y disyunción vacía es inconsistente", () => {
    igual(analizarSupuestos(ctx(yTodos())).estado, "compatible");
    igual(analizarSupuestos(ctx(oAlguno())).estado, "inconsistente");
    igual(consultarSupuesto(x, "positivo", ctx(oAlguno())), "desconocido", "sin explosión lógica");
  });
  test("desigualdad no nula se divide en dos ramas y respeta límites", () => {
    const c = ctx(yTodos(cmp(x, "!=", y), cmp(x, ">=", y)));
    igual(relacion(x, ">", y, c), "demostrado");
    igual(analizarSupuestos(ctx(yTodos(cmp(x, "!=", y), cmp(x, "=", y)))).estado, "inconsistente");
  });
  test("integridad detecta intervalos sin enteros y diferencias fraccionarias", () => {
    const c = { ...ctx(intervaloX(rac(0n), rac(1n), false, false)), supuestos: [{ simbolo: "x", propiedad: "entero" as const }] };
    igual(analizarSupuestos(c).estado, "inconsistente");
    const d = { ...ctx(cmp(resta(x, y), "=", racional(rac(1n, 2n)))), supuestos: [
      { simbolo: "x", propiedad: "entero" as const }, { simbolo: "y", propiedad: "entero" as const },
    ] };
    igual(analizarSupuestos(d).estado, "inconsistente");
  });
  test("redondeo entero usa suelo también para números negativos", () => {
    const c = { ...ctx(intervaloX(rac(-3n, 2n), rac(-1n, 2n))), supuestos: [{ simbolo: "x", propiedad: "entero" as const }] };
    igual(relacion(x, "=", entero(-1), c), "demostrado");
  });
  test("no infiere relaciones entre símbolos desconectados", () => {
    igual(relacion(x, "<", y, ctx(cmp(z, ">"))), "desconocido");
    igual(relacion(x, "=", x, base), "demostrado");
  });
  test("no se usa álgebra que pierda dominio al leer condiciones", () => {
    for (const e of [producto([cero, potencia(x, entero(-1))]), potencia(x, entero(0)), producto([x, y]), suma([x, y])]) {
      const c = ctx(cmp(e, ">"));
      igual(analizarSupuestos(c).estado, "no-soportado");
      igual(consultarSupuesto(x, "positivo", c), "desconocido");
    }
  });
});

describe("E12 · integración en pruebas, casos, dominio y regularidad", () => {
  test("signo de diferencia permite transformar módulo y verifica con el contexto del consumidor", () => {
    const c = ctx(cmp(x, ">", y)), e = aplicacion("abs", [resta(x, y)]);
    const r = buscarTransformacion(e, c, opciones);
    assert(!iguales(e, r.expresion), "el módulo se transforma");
    assert(verificarTrayectoria(e, r, c), "prueba relacional");
    assert(!verificarTrayectoria(e, r, base), "no importar los supuestos del resultado");
    assert(r.pasos.some(p => !!p.evidencia.condiciones), "condiciones retenidas en evidencia");
  });
  test("cancelación usa ambas ramas no nulas y no inventa un signo", () => {
    const c = ctx(oAlguno(cmp(x, "<"), cmp(x, ">"))), e = producto([x, potencia(x, entero(-1))]);
    const r = buscarTransformacion(e, c, opciones);
    assert(iguales(r.expresion, uno), "cancelación demostrada");
    assert(verificarTrayectoria(e, r, c), "dominio condicional retenido");
    igual(consultarSupuesto(aplicacion("abs", [x]), "positivo", c), "demostrado");
  });
  test("contextos contradictorios paran búsqueda y normalización", () => {
    const c = ctx(yTodos(cmp(x, "<", y), cmp(y, "<=", x)));
    igual(buscarTransformacion(x, c, opciones).parada, "supuestos-inconsistentes");
    igual(normalizarEstructural(x, c, opciones).estado, "supuestos-inconsistentes");
    assert(!verificarTrayectoria(x, { expresion: x, pasos: [] }, c), "ni prueba vacía por explosión");
  });
  test("instantánea profunda conserva extremos frente a mutación del llamador", () => {
    const inferior = { valor: rac(1n), cerrado: true }, superior = { valor: rac(2n), cerrado: true };
    const c = ctx({ tipo: "intervalo", simbolo: "x", inferior, superior });
    const e = potencia(x, entero(0)); let cambio = false;
    const r = normalizarEstructural(e, c, { ...opciones, cancelado: () => {
      if (!cambio) { inferior.valor = rac(0n); superior.valor = rac(0n); cambio = true; } return false;
    } });
    assert(iguales(r.expresion, uno), "se usa el contexto capturado");
    assert(verificarTrayectoria(e, r, r.contexto), "instantánea verificable");
    assert(!verificarTrayectoria(e, r, c), "nuevo contexto no justifica 0^0");
    assert(Object.isFrozen(r.contexto.condiciones), "fórmula congelada");
  });
  test("base logarítmica variable debe ser positiva y distinta de uno", () => {
    const log = aplicacion("log", [x, y]), c = ctx(yTodos(cmp(x, ">"), cmp(y, ">"), cmp(y, "!=", uno)));
    igual(consultarSupuesto(log, "definida", c), "demostrado");
    igual(consultarSupuesto(log, "definida", ctx(yTodos(cmp(x, ">"), cmp(y, "=", uno)))), "refutado");
    igual(consultarSupuesto(log, "definida", ctx(yTodos(cmp(x, ">"), cmp(y, ">")))), "desconocido");
  });
  test("partición por signo conserva tres casos y marca degenerados imposibles", () => {
    const casos = partirCasosSigno(resta(x, uno), ctx(cmp(x, ">=")));
    igual(casos.length, 3);
    for (const c of casos) {
      igual(c.analisis.estado, "compatible"); igual(consultarSupuesto(resta(x, uno), c.caso, c.contexto), "demostrado");
    }
    const constantes = partirCasosSigno(resta(x, x), base);
    igual(constantes[0].analisis.estado, "inconsistente"); igual(constantes[1].analisis.estado, "compatible"); igual(constantes[2].analisis.estado, "inconsistente");
  });
  test("regularidad distingue dominio puntual de regularidad local", () => {
    const c = ctx(cmp(x, ">"));
    for (const e of [aplicacion("sqrt", [x]), potencia(x, racional(rac(2n, 3n))), aplicacion("log", [x, entero(2)]), aplicacion("abs", [x])])
      igual(consultarSupuesto(e, "analitica", c), "demostrado");
    const enCero = ctx(cmp(x, "="));
    igual(consultarSupuesto(aplicacion("sqrt", [x]), "definida", enCero), "demostrado");
    igual(consultarSupuesto(aplicacion("sqrt", [x]), "derivable", enCero), "desconocido");
    igual(consultarSupuesto(aplicacion("abs", [x]), "continua", base), "demostrado");
    igual(consultarSupuesto(aplicacion("abs", [x]), "derivable", enCero), "desconocido");
  });
  test("polinomios y funciones enteras son regulares; polos no se ocultan", () => {
    for (const e of [potencia(x, entero(3)), suma([aplicacion("sin", [x]), aplicacion("exp", [x])])])
      igual(consultarSupuesto(e, "analitica", base), "demostrado");
    const polo = potencia(x, entero(-1));
    igual(consultarSupuesto(polo, "continua", ctx(cmp(x, "="))), "refutado");
    igual(consultarSupuesto(polo, "analitica", ctx(cmp(x, "!="))), "demostrado");
    igual(consultarSupuesto(polo, "analitica", base), "desconocido");
  });
  test("vecindad perforada alrededor de otro centro conserva su alcance local", () => {
    const d = resta(x, entero(3)), e = producto([d, potencia(d, entero(-1))]);
    const r = buscarTransformacion(e, ctx(cmp(x, "!=", entero(3))), opciones);
    assert(iguales(r.expresion, uno), "cancelación condicional");
    const vecindad = { variable: "x", punto: entero(3), radio: uno, lado: "ambos" as const, perforada: true };
    igual(verificarRelacion({ tipo: "local", original: e, resultado: uno, vecindad }, { tipo: "local", pasos: r.pasos }, base).estado, "demostrada");
    igual(verificarRelacion({ tipo: "local", original: e, resultado: uno, vecindad: { ...vecindad, perforada: false } }, { tipo: "local", pasos: r.pasos }, base).estado, "rechazada");
    assert(!verificarTrayectoria(e, r, base), "prueba local no global");
  });
});

describe("E12 · ramas complejas principales separadas", () => {
  const region = (real: IntervaloExacto, imaginaria = intervalo(rac(0n), rac(0n))): RegionCompleja => ({ real, imaginaria });
  const log = { funcion: "log-principal" as const }, raiz = { funcion: "raiz-principal" as const };
  test("fuera del corte ambas ramas son holomorfas", () => {
    for (const r of [region(intervalo(rac(1n), rac(2n))), region(intervalo(), intervalo(rac(0n), undefined, false))])
      for (const op of [log, raiz]) igual(consultarRamaCompleja(op, r, "holomorfa").dictamen, "demostrado");
  });
  test("valor en eje negativo no implica continuidad ni holomorfía", () => {
    const r = region(intervalo(rac(-2n), rac(-1n)));
    for (const op of [log, raiz]) {
      igual(consultarRamaCompleja(op, r, "definida").dictamen, "demostrado");
      igual(consultarRamaCompleja(op, r, "continua").dictamen, "refutado");
      igual(consultarRamaCompleja(op, r, "holomorfa").dictamen, "refutado");
    }
  });
  test("raíz principal en cero es continua, pero no holomorfa", () => {
    const r = region(intervalo(rac(0n), rac(0n)));
    igual(consultarRamaCompleja(raiz, r, "definida").dictamen, "demostrado");
    igual(consultarRamaCompleja(raiz, r, "continua").dictamen, "demostrado");
    igual(consultarRamaCompleja(raiz, r, "holomorfa").dictamen, "refutado");
    igual(consultarRamaCompleja(log, r, "definida").dictamen, "refutado");
  });
  test("región que mezcla el corte y su exterior queda desconocida", () => {
    const r = region(intervalo(rac(-2n), rac(-1n)), intervalo(rac(-1n), rac(1n)));
    igual(consultarRamaCompleja(log, r, "definida").dictamen, "demostrado");
    igual(consultarRamaCompleja(log, r, "holomorfa").dictamen, "desconocido");
  });
  test("potencias enteras no adquieren corte artificial", () => {
    const r = region(intervalo(rac(-2n), rac(-1n)));
    igual(consultarRamaCompleja({ funcion: "potencia-principal", exponente: rac(2n) }, r, "holomorfa").dictamen, "demostrado");
    igual(consultarRamaCompleja({ funcion: "potencia-principal", exponente: rac(1n, 2n) }, r, "holomorfa").dictamen, "refutado");
    const origen = region(intervalo(rac(0n), rac(0n)));
    igual(consultarRamaCompleja({ funcion: "potencia-principal", exponente: rac(0n) }, origen, "definida").dictamen, "refutado");
    igual(consultarRamaCompleja({ funcion: "potencia-principal", exponente: rac(2n) }, origen, "holomorfa").dictamen, "demostrado");
  });
  test("regiones vacías o mal formadas no generan verdades por vacuidad", () => {
    igual(consultarRamaCompleja(log, region(intervalo(rac(1n), rac(0n))), "definida").estado, "entrada-invalida");
    igual(consultarRamaCompleja(log, region(intervalo(rac(0n), rac(0n), false)), "holomorfa").dictamen, "desconocido");
    igual(consultarRamaCompleja(log, region(intervalo()), "definida", { cancelado: () => true }).estado, "cancelado");
  });
  test("análisis complejo no permite reinterpretar una raíz real indefinida", () => {
    igual(consultarSupuesto(aplicacion("sqrt", [entero(-1)]), "definida", base), "refutado");
    igual(consultarRamaCompleja(raiz, region(intervalo(rac(-1n), rac(-1n))), "definida").dictamen, "demostrado");
  });
});

describe("E12 · recursos y propiedades", () => {
  test("presupuesto y cancelación se distinguen de contradicción", () => {
    const c = ctx(yTodos(cmp(x, "<", y), cmp(y, "<", z)));
    igual(analizarSupuestos(c, { presupuesto: { operaciones: 1 } }).estado, "presupuesto");
    igual(analizarSupuestos(c, { cancelado: () => true }).estado, "cancelado");
    igual(relacion(x, "<", z, c, { presupuesto: { operaciones: 1 } }), "desconocido");
  });
  test("explosión de disyunciones se corta antes de reservar todas las ramas", () => {
    const fs = Array.from({ length: 6 }, (_, i) => cmp(simbolo(`a${i}`), "!="));
    const c = ctx(yTodos(...fs));
    igual(analizarSupuestos(c).estado, "presupuesto");
    igual(consultarSupuesto(x, "positivo", c), "desconocido");
  });
  test("ciclos en fórmulas y exceso de símbolos se rechazan", () => {
    const fs: FormulaSupuestos[] = [], f: FormulaSupuestos = { tipo: "y", condiciones: fs }; fs.push(f);
    igual(analizarSupuestos(ctx(f)).estado, "entrada-invalida");
    const c = ctx(yTodos(...Array.from({ length: 13 }, (_, i) => cmp(simbolo(`a${i}`), ">"))));
    igual(analizarSupuestos(c).estado, "presupuesto");
  });
  test("120 familias exactas verifican transitividad y contradicciones estrictas", () => {
    for (let i = 1; i <= 120; i++) {
      const a = racional(rac(BigInt(i), 13n)), b = racional(rac(BigInt(i + 1), 13n));
      const c = ctx(yTodos(cmp(resta(x, y), "<=", a), cmp(y, "<", b)));
      igual(relacion(x, "<", suma([a, b]), c), "demostrado");
      igual(analizarSupuestos(ctx(yTodos(c.condiciones!, cmp(x, ">=", suma([a, b]))))).estado, "inconsistente");
    }
  });
  test("100 familias de disyunciones e integridad respetan extremos y certificados", () => {
    for (let i = 1; i <= 100; i++) {
      const c = ctx(oAlguno(cmp(x, "<", entero(-i)), cmp(x, ">", entero(i))));
      igual(consultarSupuesto(x, "noCero", c), "demostrado");
      const d = { ...ctx(intervaloX(rac(BigInt(2 * i - 1), 2n), rac(BigInt(2 * i + 1), 2n))), supuestos: [{ simbolo: "x", propiedad: "entero" as const }] };
      igual(relacion(x, "=", entero(i), d), "demostrado");
    }
  });
});
