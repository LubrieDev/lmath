import { describe, test, assert, igual } from "../runner";
import {
  type TerminoSimbolico, type ContextoSimbolico, type ProblemaSoluciones,
  type PredicadoSimbolico, type PruebaPredicado, type VecindadLocal,
  terminoEscalar as t, componerTerminos, ligarTermino, variablesLibres, sustituirLibres,
  equivalentesAlfa, validarAmbito, ErrorAmbito, verificarRelacion, parametrosDelProblema, especializarProblema,
  simbolo, entero, suma, producto, potencia, aplicacion, familia, rama, condicionado,
  literal, numFlotante, racional, racionales as Q, buscarTransformacion, normalizarEstructural,
} from "../../src/CAS/api";

const x = simbolo("x"), y = simbolo("y"), z = simbolo("z"), cero = t(entero(0)), uno = t(entero(1));
const c: ContextoSimbolico = { uso: "presentar", variable: "x", supuestos: [] };
const opciones = { reloj: () => 0 };
const integral = (variable: string, cuerpo: TerminoSimbolico, inferior = cero, superior = uno) =>
  ligarTermino(variable, cuerpo, { tipo: "integral-definida", inferior, superior });
const sigma = (variable: string, cuerpo: TerminoSimbolico, inferior = cero, superior = uno) =>
  ligarTermino(variable, cuerpo, { tipo: "sumatorio", inferior, superior });
const limite = (variable: string, cuerpo: TerminoSimbolico, punto = cero, lado: "ambos" | "izquierda" | "derecha" = "ambos") =>
  ligarTermino(variable, cuerpo, { tipo: "limite", punto, lado });
const sub = (a: TerminoSimbolico, nombre: string, b: TerminoSimbolico) => sustituirLibres(a, new Map([[nombre, b]]));
const alfa = (a: TerminoSimbolico, b: TerminoSimbolico) => assert(equivalentesAlfa(a, b), "equivalencia alfa");
function falla(fn: () => unknown, motivo: ErrorAmbito["motivo"]): void {
  let error: unknown; try { fn(); } catch (e) { error = e; }
  assert(error instanceof ErrorAmbito && error.motivo === motivo, `error explícito: ${motivo}`);
}
const pred = (izquierda: TerminoSimbolico, derecha = cero, operador: PredicadoSimbolico["operador"] = "="): PredicadoSimbolico =>
  ({ operador, izquierda, derecha });
const problema = (predicados: readonly PredicadoSimbolico[], restricciones: readonly PredicadoSimbolico[] = [], incognitas = ["x"]): ProblemaSoluciones =>
  ({ tipo: "soluciones", incognitas, predicados, restricciones });
const pruebaAlfa: PruebaPredicado = { izquierda: { tipo: "alfa" }, derecha: { tipo: "alfa" } };
const vecindad: VecindadLocal = { variable: "x", punto: entero(0), radio: entero(1), lado: "ambos", perforada: true };

describe("E10 · ámbitos y sustitución sin captura", () => {
  test("los extremos y el punto pertenecen al ámbito exterior", () => {
    for (const e of [integral("x", t(suma([x, y])), t(x), t(z)), sigma("x", t(suma([x, y])), t(x), t(z))])
      igual(variablesLibres(e).join(","), "x,z,y");
    igual(variablesLibres(limite("x", t(suma([x, y])), t(x))).join(","), "x,y");
  });
  test("un ligado bloquea sustitución en el cuerpo, pero no en los extremos", () => {
    alfa(sub(integral("x", t(x), t(x), t(y)), "x", t(z)), integral("x", t(x), t(z), t(y)));
    alfa(sub(limite("x", t(x), t(x)), "x", t(z)), limite("x", t(x), t(z)));
  });
  test("renombra ligados antes de introducir una variable libre", () => {
    const a = integral("x", t(suma([x, y]))), r = sub(a, "y", t(x));
    alfa(r, integral("u", t(suma([simbolo("u"), x]))));
    igual(variablesLibres(r).join(","), "x");
    assert(!equivalentesAlfa(r, integral("x", t(suma([x, x])))), "no captura");
    igual(variablesLibres(a).join(","), "y", "no muta el original");
  });
  test("nombres frescos evitan libres, ligados y nombres de las imágenes", () => {
    const e = integral("x", integral("x_1", t(suma([x, y, simbolo("x_2")]))));
    const r = sub(e, "y", t(x));
    assert(r.tipo === "ligadura" && r.variable === "x_3", "nombre fresco determinista");
    alfa(r, sub(e, "y", t(x)));
    igual(variablesLibres(r).join(","), "x,x_2");
  });
  test("sombras anidadas y extremos dependientes del ligado exterior", () => {
    const a = integral("x", integral("x", t(suma([x, y])), cero, t(x)));
    const r = sub(a, "y", t(x));
    const u = simbolo("u"), v = simbolo("v");
    alfa(r, integral("u", integral("v", t(suma([v, x])), cero, t(u))));
    igual(variablesLibres(r).join(","), "x");
  });
  test("la sustitución es simultánea y no recorre las imágenes insertadas", () => {
    const r = sustituirLibres(t(suma([x, y])), new Map([["x", t(y)], ["y", uno]]));
    alfa(r, t(suma([y, entero(1)])));
    alfa(sustituirLibres(t(x), new Map([["x", t(y)], ["y", t(x)]])), t(y));
  });
  test("una imagen con ligaduras se inserta dentro de operaciones escalares", () => {
    const r = sub(t(aplicacion("sin", [potencia(x, entero(2))])), "x", integral("x", t(x)));
    alfa(r, componerTerminos({ tipo: "aplicacion", funcion: "sin" }, [
      componerTerminos({ tipo: "potencia" }, [integral("u", t(simbolo("u"))), t(entero(2))]),
    ]));
    igual(variablesLibres(r).length, 0);
  });
  test("igualdad alfa distingue referencias libres y niveles de ligadura", () => {
    alfa(integral("x", t(x)), integral("y", t(y)));
    assert(!equivalentesAlfa(integral("x", t(y)), integral("y", t(y))), "libre frente a ligado");
    assert(!equivalentesAlfa(integral("x", integral("y", t(x))), integral("x", integral("x", t(x)))), "ligado exterior frente a interior");
    assert(!equivalentesAlfa(integral("x", t(x), t(x)), integral("y", t(y), t(y))), "extremos libres distintos");
  });
  test("no confunde operadores, orientación, lateralidad ni semántica de potencia", () => {
    assert(!equivalentesAlfa(integral("x", t(x)), sigma("x", t(x))), "integral y sumatorio");
    assert(!equivalentesAlfa(integral("x", t(x)), integral("x", t(x), uno, cero)), "orientación");
    assert(!equivalentesAlfa(limite("x", t(x), cero, "izquierda"), limite("x", t(x), cero, "derecha")), "lateralidad");
    const ex = racional(Q.rac(1n, 5n));
    assert(!equivalentesAlfa(sub(t(potencia(y, ex)), "y", t(x)), t(aplicacion("potenciaReal", [x, ex]))), "no cambia la operación");
    const exacto = racional(Q.desdeDecimal("0.33333333333333337")!);
    alfa(sub(t(y), "y", t(exacto)), t(exacto));
  });
  test("la representación heredada y los flotantes no se reinterpretan", () => {
    for (const e of [familia("k", "enteros", x), rama(0, [x, y]), condicionado(x, { tipo: "noCero", expr: y }), literal(numFlotante(1))])
      falla(() => t(e), "no-soportado");
  });
  test("aridad y límites se comprueban antes de recorrer o reconstruir", () => {
    falla(() => componerTerminos({ tipo: "potencia" }, [t(x)]), "no-soportado");
    falla(() => componerTerminos({ tipo: "aplicacion", funcion: "sin" }, [t(x), t(y)]), "no-soportado");
    falla(() => validarAmbito(t(x), { nodos: 1, profundidad: NaN }), "presupuesto");
    const ciclico: { tipo: "ligadura"; variable: string; cuerpo: TerminoSimbolico; operador: { tipo: "limite"; punto: TerminoSimbolico; lado: "ambos" } } =
      { tipo: "ligadura", variable: "x", cuerpo: t(x), operador: { tipo: "limite", punto: cero, lado: "ambos" } };
    ciclico.cuerpo = ciclico;
    falla(() => variablesLibres(ciclico), "presupuesto");
    falla(() => sustituirLibres(t(suma([x, x])), new Map([["x", t(suma([y, y]))]]), { nodos: 4, profundidad: 10 }), "presupuesto");
  });
  test("250 familias generadas conservan libres y renombrado alfa", () => {
    for (let i = 0; i < 250; i++) {
      const v = `v${i}`, w = `w${i}`, parametro = `p${i}`;
      const a = integral(v, t(suma([simbolo(v), simbolo(parametro), entero(i)])), cero, t(simbolo(parametro)));
      const b = integral(w, t(suma([simbolo(w), simbolo(parametro), entero(i)])), cero, t(simbolo(parametro)));
      alfa(a, b);
      const r = sub(a, parametro, t(simbolo(v)));
      igual(variablesLibres(r).join(","), v);
      alfa(r, integral(w, t(suma([simbolo(w), simbolo(v), entero(i)])), cero, t(simbolo(v))));
    }
  });
});

describe("E10 · relaciones y problemas", () => {
  test("prueba alfa certifica términos formales sin resolver integrales", () => {
    igual(verificarRelacion({ tipo: "expresiones", original: integral("x", t(x)), resultado: integral("y", t(y)) },
      { tipo: "expresiones", prueba: { tipo: "alfa" } }, c).estado, "demostrada");
  });
  test("trayectorias escalares conservan el contrato de dominio global", () => {
    const original = suma([x, x]), r = normalizarEstructural(original, c, opciones);
    igual(verificarRelacion({ tipo: "expresiones", original: t(original), resultado: t(r.expresion) },
      { tipo: "expresiones", prueba: { tipo: "trayectoria", pasos: r.pasos } }, c).estado, "demostrada");
    igual(verificarRelacion({ tipo: "expresiones", original: t(original), resultado: t(entero(7)) },
      { tipo: "expresiones", prueba: { tipo: "trayectoria", pasos: r.pasos } }, c).estado, "rechazada");
  });
  test("el contexto exterior no se aplica al símbolo ligado homónimo", () => {
    const original = aplicacion("abs", [x]), positivo: ContextoSimbolico = { ...c, supuestos: [{ simbolo: "x", propiedad: "positivo" }] };
    const r = buscarTransformacion(original, positivo, opciones);
    igual(verificarRelacion({ tipo: "expresiones", original: integral("x", t(original)), resultado: integral("x", t(x)) },
      { tipo: "expresiones", prueba: { tipo: "trayectoria", pasos: r.pasos } }, positivo).estado, "rechazada");
  });
  test("los parámetros excluyen incógnitas y ligados, incluyen restricciones", () => {
    const p = problema([pred(integral("y", t(producto([x, y, z]))))], [pred(t(simbolo("a")), cero, "!=")]);
    igual(parametrosDelProblema(p).join(","), "z,a");
  });
  test("especializar parámetros conserva restricciones y evita captura", () => {
    const a = simbolo("a");
    const p = problema([pred(integral("y", t(suma([y, a]))), t(x))], [pred(t(a), cero, "!=")]);
    const r = especializarProblema(p, new Map([["a", t(y)]]));
    alfa(r.predicados[0].izquierda, integral("u", t(suma([simbolo("u"), y]))));
    alfa(r.restricciones[0].izquierda, t(y));
    igual(parametrosDelProblema(r).join(","), "y");
    igual(parametrosDelProblema(p).join(","), "a", "no modifica el original");
    falla(() => especializarProblema(p, new Map([["x", uno]])), "no-soportado");
    falla(() => especializarProblema(p, new Map([["a", t(x)]])), "no-soportado");
    const singular = especializarProblema(p, new Map([["a", cero]]));
    alfa(singular.restricciones[0].izquierda, cero); // 0 != 0 sigue explícito; no inventa soluciones.
    igual(singular.restricciones[0].operador, "!=");
  });
  test("congruencia certificada preserva soluciones de ecuaciones y desigualdades", () => {
    const original = suma([x, x]), r = normalizarEstructural(original, c, opciones);
    for (const operador of ["=", "!=", "<", "<=", ">", ">="] as const) {
      const a = problema([pred(t(original), uno, operador)]), b = problema([pred(t(r.expresion), uno, operador)]);
      igual(verificarRelacion({ tipo: "soluciones", original: a, resultado: b }, { tipo: "soluciones",
        predicados: [{ izquierda: { tipo: "trayectoria", pasos: r.pasos }, derecha: { tipo: "alfa" } }], restricciones: [] }, c).estado, "demostrada");
    }
  });
  test("sistemas preservan todos los miembros y restricciones", () => {
    const a = problema([pred(t(x)), pred(t(y), uno)], [pred(t(z), cero, "!=")], ["x", "y"]);
    const cert = { tipo: "soluciones" as const, predicados: [pruebaAlfa, pruebaAlfa], restricciones: [pruebaAlfa] };
    igual(verificarRelacion({ tipo: "soluciones", original: a, resultado: a }, cert, c).estado, "demostrada");
    for (const b of [{ ...a, restricciones: [] }, { ...a, predicados: a.predicados.slice(1) },
      { ...a, incognitas: ["y", "x"] }, { ...a, incognitas: ["x", "x"] },
      { ...a, predicados: [pred(t(x), cero, "<"), a.predicados[1]] }])
      igual(verificarRelacion({ tipo: "soluciones", original: a, resultado: b }, cert, c).estado, "rechazada");
  });
  test("la igualdad de soluciones no se decide por igualdad de expresiones", () => {
    // x=0 y x²=0 sí tienen las mismas soluciones reales, pero x y x² no son la misma función.
    const a = problema([pred(t(x))]), b = problema([pred(t(potencia(x, entero(2))))]);
    igual(verificarRelacion({ tipo: "soluciones", original: a, resultado: b }, undefined, c).estado, "desconocida");
    igual(verificarRelacion({ tipo: "soluciones", original: a, resultado: b },
      { tipo: "expresiones", prueba: { tipo: "alfa" } }, c).estado, "rechazada");
  });
  test("x/x=1 se demuestra localmente en cero perforado, nunca globalmente", () => {
    const original = producto([x, potencia(x, entero(-1))]);
    const r = buscarTransformacion(original, { ...c, supuestos: [{ simbolo: "x", propiedad: "noCero" }] }, opciones);
    alfa(t(r.expresion), uno);
    const certificado = { tipo: "local" as const, pasos: r.pasos };
    const local = verificarRelacion({ tipo: "local", original, resultado: entero(1), vecindad }, certificado, c);
    igual(local.estado, "demostrada");
    assert(local.estado === "demostrada" && local.relacion === "local" && local.vecindad.perforada, "el resultado transporta la vecindad");
    igual(verificarRelacion({ tipo: "expresiones", original: t(original), resultado: uno }, certificado, c).estado, "rechazada");
    igual(verificarRelacion({ tipo: "expresiones", original: t(original), resultado: uno },
      { tipo: "expresiones", prueba: { tipo: "trayectoria", pasos: r.pasos } }, c).estado, "rechazada");
    igual(verificarRelacion({ tipo: "local", original, resultado: entero(1), vecindad: { ...vecindad, perforada: false } }, certificado, c).estado, "rechazada");
    igual(c.supuestos.length, 0, "hechos locales no se filtran");
  });
  test("la lateralidad justifica signo solo en el entorno solicitado", () => {
    const original = aplicacion("abs", [x]);
    const r = buscarTransformacion(original, { ...c, supuestos: [{ simbolo: "x", propiedad: "positivo" }] }, opciones);
    for (const lado of ["ambos", "izquierda", "derecha"] as const)
      igual(verificarRelacion({ tipo: "local", original, resultado: x, vecindad: { ...vecindad, lado } },
        { tipo: "local", pasos: r.pasos }, c).estado, lado === "derecha" ? "demostrada" : "rechazada");
  });
  test("no admite radios inválidos, centros simbólicos ni contradicciones", () => {
    const certificado = { tipo: "local" as const, pasos: [] };
    for (const v of [{ ...vecindad, radio: entero(0) }, { ...vecindad, radio: entero(-1) },
      { ...vecindad, punto: y }, { ...vecindad, variable: "y" }])
      igual(verificarRelacion({ tipo: "local", original: x, resultado: x, vecindad: v }, certificado, c).estado, "rechazada");
    igual(verificarRelacion({ tipo: "local", original: x, resultado: x, vecindad }, certificado,
      { ...c, supuestos: [{ simbolo: "x", propiedad: "cero" }] }).estado, "rechazada");
    igual(verificarRelacion({ tipo: "local", original: x, resultado: x, vecindad: { ...vecindad, punto: entero(3) } }, certificado, c).estado, "demostrada");
  });
  test("quitar un agujero de una ecuación exige conservar su restricción", () => {
    const a = problema([pred(t(producto([x, potencia(x, entero(-1))])), uno)]), b = problema([pred(uno, uno)]);
    igual(verificarRelacion({ tipo: "soluciones", original: a, resultado: b },
      { tipo: "soluciones", predicados: [pruebaAlfa], restricciones: [] }, c).estado, "rechazada");
  });
  test("un certificado no importa supuestos ajenos ni confianza por colisión de hash", () => {
    const original = aplicacion("abs", [x]);
    const r = buscarTransformacion(original, { ...c, supuestos: [{ simbolo: "x", propiedad: "positivo" }] }, opciones);
    const a = problema([pred(t(original))]), b = problema([pred(t(x))]);
    igual(verificarRelacion({ tipo: "soluciones", original: a, resultado: b }, { tipo: "soluciones",
      predicados: [{ izquierda: { tipo: "trayectoria", pasos: r.pasos }, derecha: { tipo: "alfa" } }], restricciones: [] }, c).estado, "rechazada");
    const falso = { ...y, hash: x.hash };
    assert(!equivalentesAlfa(t(x), t(falso)), "la estructura decide");
  });
  test("160 congruencias generadas comprueban certificados, no muestras", () => {
    for (let i = 1; i <= 160; i++) {
      const original = suma([producto([entero(i), x]), x]), r = normalizarEstructural(original, c, opciones);
      const a = problema([pred(t(original), t(entero(i)))]), b = problema([pred(t(r.expresion), t(entero(i)))]);
      const certificado = { tipo: "soluciones" as const, predicados: [{ izquierda: { tipo: "trayectoria" as const, pasos: r.pasos }, derecha: { tipo: "alfa" as const } }], restricciones: [] };
      igual(verificarRelacion({ tipo: "soluciones", original: a, resultado: b }, certificado, c).estado, "demostrada");
      igual(verificarRelacion({ tipo: "soluciones", original: a, resultado: problema([pred(t(r.expresion), t(entero(i + 1)))]) }, certificado, c).estado, "rechazada");
    }
  });
});
