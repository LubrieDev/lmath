import { describe, test, igual, assert } from "../runner";
import {
  type ContextoSimbolico, type PeticionPreparacion, type ResultadoPreparacion, type ProblemaSoluciones,
  type PredicadoSimbolico, type FormulaSupuestos, type Expresion,
  prepararOperacion, verificarPreparacion, verificarTrayectoria,
  entero, simbolo, suma, producto, potencia, resta, aplicacion, terminoEscalar, ligarTermino, iguales,
} from "../../src/CAS/api";
import { puntuar, compararPuntuacion } from "../../src/CAS/transformar/coste";

const x = simbolo("x"), y = simbolo("y"), z = simbolo("z"), cero = entero(0), uno = entero(1);
const c: ContextoSimbolico = { uso: "presentar", variable: "x", supuestos: [] };
const opciones = { busqueda: { reloj: () => 0 } };
const cmp = (izquierda: Expresion, operador: "=" | "<" | ">" | "!=" | ">=", derecha: Expresion = cero): FormulaSupuestos => ({ tipo: "comparacion", izquierda, operador, derecha });
const pred = (a: Expresion, b: Expresion = cero, operador: PredicadoSimbolico["operador"] = "="): PredicadoSimbolico => ({ izquierda: terminoEscalar(a), derecha: terminoEscalar(b), operador });
const problema = (predicados: readonly PredicadoSimbolico[], incognitas = ["x"], restricciones: readonly PredicadoSimbolico[] = []): ProblemaSoluciones => ({ tipo: "soluciones", incognitas, predicados, restricciones });
type Preparada = Exclude<ResultadoPreparacion, { estado: "rechazada" }>;
function preparar(s: PeticionPreparacion, contexto = c): Preparada {
  const r = prepararOperacion(s, contexto, opciones);
  if (r.estado === "rechazada") throw new Error(r.motivo);
  assert(verificarPreparacion(s, r, contexto), `certificado ${s.tipo}`);
  return r;
}
function expresion(r: Preparada): Expresion {
  if (!("expresion" in r.salida)) throw new Error("salida no escalar");
  return r.salida.expresion;
}

describe("E13 · perfiles y preparación de cálculo", () => {
  test("derivación conserva potencia compacta; integración favorece suma de potencias", () => {
    const e = potencia(suma([x, uno]), entero(2));
    const d = preparar({ tipo: "derivacion", variable: "x", expresion: e });
    const i = preparar({ tipo: "integracion", variable: "x", expresion: e });
    assert(expresion(d).clase === "potencia", "representación compacta para regla de cadena");
    assert(expresion(i).clase === "suma", "representación por términos para integración");
    igual(d.contexto.uso, "derivar"); igual(i.contexto.uso, "integrar");
    assert(d.obligaciones.every(o => o.dictamen === "demostrado"), "regularidad y entorno");
  });
  test("el perfil de integración depende de la variable solicitada", () => {
    const compacto = potencia(suma([x, uno]), entero(2)), expandido = suma([potencia(x, entero(2)), producto([entero(2), x]), uno]);
    assert(compararPuntuacion(puntuar(expandido, { ...c, uso: "integrar" }), puntuar(compacto, { ...c, uso: "integrar" })) < 0, "integrar en x");
    assert(compararPuntuacion(puntuar(compacto, { ...c, uso: "integrar", variable: "y" }), puntuar(expandido, { ...c, uso: "integrar", variable: "y" })) < 0, "constante en y");
  });
  test("una igualdad en x=0 no demuestra igualdad de derivadas", () => {
    const s: PeticionPreparacion = { tipo: "derivacion", variable: "x", expresion: aplicacion("abs", [x]) };
    const contexto = { ...c, condiciones: cmp(x, "=") }, r = preparar(s, contexto);
    assert(r.estado !== "preparada", "no listo para derivar en un punto aislado");
    assert(r.obligaciones.some(o => o.tipo === "entorno-abierto-en-variable" && o.dictamen === "desconocido"), "guarda de entorno");
    assert(!verificarPreparacion(s, { ...r, estado: "preparada" }, contexto), "no falsear preparación completa");
  });
  test("restricciones cerradas e integridad en la variable dejan obligación abierta", () => {
    for (const contexto of [{ ...c, condiciones: cmp(x, ">=") }, { ...c, supuestos: [{ simbolo: "x", propiedad: "entero" as const }] }]) {
      const r = preparar({ tipo: "derivacion", expresion: x, variable: "x" }, contexto);
      igual(r.estado, "requiere-condiciones");
      igual(r.obligaciones[0].dictamen, "desconocido");
    }
  });
  test("una igualdad sobre un parámetro no congela la variable de derivación", () => {
    const r = preparar({ tipo: "derivacion", expresion: suma([x, y]), variable: "x" }, { ...c, condiciones: cmp(y, "=") });
    igual(r.obligaciones[0].dictamen, "demostrado");
    igual(r.obligaciones[1].dictamen, "demostrado");
  });
  test("hipótesis estrictas no lineales no justifican apertura por su notación", () => {
    const r = preparar({ tipo: "derivacion", expresion: x, variable: "x" }, { ...c, condiciones: cmp(aplicacion("sqrt", [x]), "<", uno) });
    igual(r.obligaciones[0].dictamen, "desconocido");
    assert(r.estado !== "preparada", "sqrt(x)<1 incluye un borde de dominio");
  });
  test("continuidad para integrar y derivabilidad son obligaciones distintas", () => {
    const e = aplicacion("abs", [x]);
    const i = preparar({ tipo: "integracion", expresion: e, variable: "x" });
    const d = preparar({ tipo: "derivacion", expresion: e, variable: "x" });
    igual(i.estado, "preparada"); igual(d.estado, "requiere-condiciones");
    igual(i.obligaciones[1].tipo, "continuidad-local"); igual(d.obligaciones[1].tipo, "derivabilidad-local");
  });
  test("un polo no se declara integrable por preparar su representación", () => {
    const r = preparar({ tipo: "integracion", expresion: potencia(x, entero(-1)), variable: "x" });
    igual(r.obligaciones[1].dictamen, "desconocido");
    assert(r.estado !== "preparada", "continuidad sin demostrar");
    igual(r.alcance, "preparacion");
  });
  test("variable incorrecta y condiciones contradictorias se rechazan", () => {
    const s: PeticionPreparacion = { tipo: "derivacion", expresion: x, variable: "y" };
    igual(prepararOperacion(s, c, opciones).estado, "rechazada");
    igual(prepararOperacion({ ...s, variable: "x" }, { ...c, condiciones: { tipo: "y", condiciones: [cmp(x, ">"), cmp(x, "<")] } }, opciones).estado, "rechazada");
  });
});

describe("E13 · ecuaciones, sistemas y desigualdades", () => {
  test("prepara ecuación por congruencia y preserva ambas partes", () => {
    const s: PeticionPreparacion = { tipo: "ecuacion", problema: problema([pred(potencia(suma([x, uno]), entero(2)), entero(4))]) };
    const r = preparar(s);
    if (!("problema" in r.salida)) throw new Error("problema");
    const izq = r.salida.problema.predicados[0].izquierda;
    assert(izq.tipo === "escalar" && izq.expresion.clase === "suma", "expansión para resolver");
    igual(r.certificado.tipo, "soluciones");
  });
  test("sistema conserva orden de incógnitas, predicados y restricciones", () => {
    const s: PeticionPreparacion = { tipo: "sistema", problema: problema([pred(suma([x, x]), y), pred(suma([y, y]), entero(2))], ["y", "x"], [pred(x, cero, "!=")]) };
    const r = preparar(s);
    if (!("problema" in r.salida)) throw new Error("problema");
    igual(r.salida.problema.incognitas.join(","), "y,x"); igual(r.salida.problema.restricciones.length, 1);
    assert(!verificarPreparacion(s, { ...r, salida: { ...r.salida, problema: { ...r.salida.problema, incognitas: ["x", "y"] } } }, c), "no reordenar coordenadas");
  });
  test("restricciones no se convierten en hipótesis globales para borrar agujeros", () => {
    const e = producto([x, potencia(x, entero(-1))]);
    const s: PeticionPreparacion = { tipo: "ecuacion", problema: problema([pred(e, uno)], ["x"], [pred(x, cero, "!=")]) };
    const r = preparar(s);
    if (!("problema" in r.salida)) throw new Error("problema");
    const a = r.salida.problema.predicados[0].izquierda;
    assert(a.tipo === "escalar" && !iguales(a.expresion, uno), "dominio original conservado en el miembro");
    assert(!verificarPreparacion(s, { ...r, salida: { ...r.salida, problema: { ...r.salida.problema, restricciones: [] } } }, c), "restricción no eliminable");
  });
  test("desigualdad prefiere factores y conserva orientación", () => {
    const e = suma([producto([x, y]), producto([x, z])]);
    const s: PeticionPreparacion = { tipo: "desigualdad", problema: problema([pred(e, cero, ">=")]) }, r = preparar(s);
    if (!("problema" in r.salida)) throw new Error("problema");
    const a = r.salida.problema.predicados[0];
    assert(a.izquierda.tipo === "escalar" && a.izquierda.expresion.clase === "producto", "factores para análisis de signos");
    igual(a.operador, ">=");
    assert(!verificarPreparacion(s, { ...r, salida: { ...r.salida, problema: { ...r.salida.problema, predicados: [{ ...a, operador: "<=" }] } } }, c), "no cambiar orientación");
  });
  test("no divide una desigualdad por un parámetro de signo desconocido", () => {
    const s: PeticionPreparacion = { tipo: "desigualdad", problema: problema([pred(producto([x, y]), cero, ">")]) }, r = preparar(s);
    if (!("problema" in r.salida)) throw new Error("problema");
    const falsa = { ...r.salida, problema: problema([pred(x, cero, ">")]) };
    assert(!verificarPreparacion(s, { ...r, salida: falsa }, c), "y podría ser cero o negativo");
  });
  test("perfiles incompatibles con el problema se rechazan", () => {
    for (const s of [
      { tipo: "ecuacion" as const, problema: problema([pred(x, cero, "<")]) },
      { tipo: "desigualdad" as const, problema: problema([pred(x)]) },
      { tipo: "sistema" as const, problema: problema([pred(x, cero, "<=")]) },
      { tipo: "ecuacion" as const, problema: problema([pred(x), pred(y)]) },
    ]) igual(prepararOperacion(s, c, opciones).estado, "rechazada");
  });
  test("términos ligados se conservan sin aplicar hipótesis libres a sus cuerpos", () => {
    const t = ligarTermino("x", terminoEscalar(aplicacion("abs", [x])), { tipo: "integral-definida", inferior: terminoEscalar(entero(-1)), superior: terminoEscalar(uno) });
    const s: PeticionPreparacion = { tipo: "ecuacion", problema: problema([{ izquierda: t, derecha: terminoEscalar(cero), operador: "=" }]) };
    const r = preparar(s, { ...c, supuestos: [{ simbolo: "x", propiedad: "positivo" }] });
    igual(r.estado, "parcial"); assert(r.conservados > 0, "ligadura reconocida como conservada");
    if (!("problema" in r.salida)) throw new Error("problema");
    const a = r.salida.problema.predicados[0].izquierda;
    assert(a.tipo === "ligadura" && a.cuerpo.tipo === "escalar" && a.cuerpo.expresion.clase === "aplicacion", "abs del ligado permanece");
  });
});

describe("E13 · límites, certificados y presupuestos", () => {
  const vecindad = { variable: "x", punto: entero(3), radio: uno, lado: "ambos" as const, perforada: true };
  test("preparación de límite usa equivalencia local, sin afirmar su existencia", () => {
    const d = resta(x, entero(3)), e = producto([d, potencia(d, entero(-1))]);
    const s: PeticionPreparacion = { tipo: "limite", expresion: e, vecindad }, r = preparar(s);
    assert(iguales(expresion(r), uno), "cancelación solo local"); igual(r.certificado.tipo, "local");
    if (r.certificado.tipo !== "local") throw new Error("local");
    assert(!verificarTrayectoria(e, { expresion: expresion(r), pasos: r.certificado.pasos }, c), "no es equivalencia global");
    igual(r.obligaciones.length, 0); igual(r.alcance, "preparacion");
  });
  test("cambiar radio, centro, lado o perforación invalida el resultado preparado", () => {
    const s: PeticionPreparacion = { tipo: "limite", expresion: x, vecindad }, r = preparar(s);
    for (const v of [{ ...vecindad, radio: entero(2) }, { ...vecindad, punto: cero }, { ...vecindad, lado: "derecha" as const }, { ...vecindad, perforada: false }])
      assert(!verificarPreparacion(s, { ...r, salida: { tipo: "limite", expresion: x, vecindad: v } }, c), "vecindad ajena");
    igual(prepararOperacion({ ...s, vecindad: { ...vecindad, perforada: false } }, c, opciones).estado, "rechazada");
  });
  test("un certificado de preparación de integral no se convierte en derivada", () => {
    const s: PeticionPreparacion = { tipo: "integracion", expresion: x, variable: "x" }, r = preparar(s);
    assert(!verificarPreparacion(s, { ...r, salida: { tipo: "derivacion", expresion: x, variable: "x" } }, c), "perfil ajeno");
    assert(!verificarPreparacion(s, { ...r, obligaciones: [] }, c), "obligaciones no suprimibles");
  });
  test("el verificador no importa las condiciones del resultado", () => {
    const s: PeticionPreparacion = { tipo: "derivacion", expresion: aplicacion("abs", [x]), variable: "x" };
    const r = preparar(s, { ...c, condiciones: cmp(x, ">") });
    assert(!verificarPreparacion(s, r, c), "contexto consumidor sin signo");
  });
  test("presupuesto global de llamadas conserva miembros restantes y certifica el conjunto", () => {
    const s: PeticionPreparacion = { tipo: "sistema", problema: problema([pred(suma([x, x])), pred(suma([y, y]))], ["x", "y"]) };
    const r = prepararOperacion(s, c, { ...opciones, busquedas: 1 });
    if (r.estado === "rechazada") throw new Error(r.motivo);
    igual(r.estado, "parcial"); igual(r.paradas.length, 1); igual(r.conservados, 3);
    assert(verificarPreparacion(s, r, c), "certifica también los conservados");
  });
  test("cancelación y presupuesto cero conservan entradas sin declarar exploración completa", () => {
    const s: PeticionPreparacion = { tipo: "derivacion", expresion: suma([x, x]), variable: "x" };
    for (const opts of [{ ...opciones, busquedas: 0 }, { busqueda: { ...opciones.busqueda, cancelado: () => true } }]) {
      const r = prepararOperacion(s, c, opts);
      if (r.estado === "rechazada") throw new Error(r.motivo);
      igual(r.estado, "parcial"); assert(iguales(expresion(r), s.expresion), "incumbente original");
      assert(verificarPreparacion(s, r, c), "identidad aun tras cancelación");
    }
  });
  test("rechaza límites inválidos de llamadas y resultados alterados", () => {
    const s: PeticionPreparacion = { tipo: "derivacion", expresion: suma([x, x]), variable: "x" };
    for (const busquedas of [-1, 0.5, Infinity, 257]) igual(prepararOperacion(s, c, { busquedas }).estado, "rechazada");
    const r = preparar(s);
    assert(!verificarPreparacion(s, { ...r, salida: { ...s, expresion: entero(7) } }, c), "resultado falso");
  });
  test("60 familias de seis perfiles conservan certificados y rechazan alteraciones", () => {
    for (let i = 1; i <= 60; i++) {
      const e = suma([producto([entero(i), x]), x]);
      const solicitudes: PeticionPreparacion[] = [
        { tipo: "derivacion", expresion: e, variable: "x" }, { tipo: "integracion", expresion: e, variable: "x" },
        { tipo: "ecuacion", problema: problema([pred(e)]) }, { tipo: "sistema", problema: problema([pred(e), pred(y)], ["x", "y"]) },
        { tipo: "desigualdad", problema: problema([pred(e, cero, ">=")]) }, { tipo: "limite", expresion: e, vecindad },
      ];
      for (const s of solicitudes) {
        const r = preparar(s);
        if ("expresion" in s) assert(!verificarPreparacion(s, { ...r, salida: { ...s, expresion: entero(1000 + i) } }, c), "cambio escalar detectado");
      }
    }
  });
});
