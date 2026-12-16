import { describe, test, assert, igual } from "../runner";
import { buscarTransformacion, normalizarEstructural, verificarTrayectoria, iguales,
  suma, entero, simbolo, cociente, leerEntradaSimbolica, ejecutarProveedorExacto, verificarProveedorExacto,
  terminoEscalar, ligarTermino, sustituirLibres, equivalentesAlfa, variablesLibres,
  type ContextoSimbolico, type Expresion } from "../../src/CAS/api";
import { construir, evaluar, modeloDe, fraccion, sumar, multiplicar, propiedad, reducir,
  type Modelo, type Fraccion } from "../referencia/generador-simbolico";

const c: ContextoSimbolico = { uso: "presentar", variable: "x", supuestos: [] };
const opciones = { reloj: () => 0, presupuesto: { candidatos: 256, estados: 24, expansiones: 12, profundidad: 3 } };
function comparar(a: Modelo, b: Expresion): void {
  const m = modeloDe(b);
  for (const x of [-2n, -1n, 0n, 1n, 2n]) for (const y of [-1n, 0n, 2n]) {
    const valores = { x: fraccion(x), y: fraccion(y) };
    const u = evaluar(a, valores), v = evaluar(m, valores);
    igual(u === null, v === null, `dominio x=${x},y=${y}`);
    if (u && v) igual(`${u[0]}/${u[1]}`, `${v[0]}/${v[1]}`, `valor x=${x},y=${y}`);
  }
}

describe("E17 · propiedades generadas con reducción reproducible", () => {
  test("normalización conserva valores y puntos indefinidos del modelo independiente", () => propiedad("dominio normalización", m => {
    const e = construir(m), r = normalizarEstructural(e, c, { reloj: () => 0 });
    assert(verificarTrayectoria(e, r, c), "trayectoria normalización"); comparar(m, r.expresion);
  }));
  test("punto fijo completo es idempotente sin pasos adicionales", () => propiedad("punto fijo", m => {
    const a = normalizarEstructural(construir(m), c, { reloj: () => 0 });
    igual(a.estado, "normalizado", "corpus pequeño completa normalización");
    const b = normalizarEstructural(a.expresion, c, { reloj: () => 0 });
    igual(b.estado, "normalizado"); assert(iguales(a.expresion, b.expresion), "idempotencia"); igual(b.pasos.length, 0);
  }));
  test("búsqueda acotada conserva dominio y certificados con diversidad activada y desactivada", () => propiedad("dominio búsqueda", m => {
    const e = construir(m);
    for (const diversidad of [true, false]) {
      const r = buscarTransformacion(e, c, { ...opciones, diversidad });
      assert(verificarTrayectoria(e, r, c), "certificado búsqueda"); comparar(m, r.expresion);
      assert(r.estadisticas.estados <= 24 && r.estadisticas.candidatos <= 256, "recursos acotados");
    }
  }));
  test("sumar uno al extremo de una trayectoria nunca pasa como certificado", () => propiedad("mutación extremo", m => {
    const e = construir(m), r = buscarTransformacion(e, c, opciones);
    assert(!verificarTrayectoria(e, { ...r, expresion: suma([r.expresion, entero(1)]) }, c), "resultado alterado rechazado");
  }));
  test("cancelaciones y truncamientos conservan una trayectoria segura", () => propiedad("parada segura", m => {
    const e = construir(m);
    for (const r of [buscarTransformacion(e, c, { ...opciones, cancelado: () => true }),
      buscarTransformacion(e, c, { ...opciones, presupuesto: { candidatos: 1, estados: 2 } })]) {
      assert(verificarTrayectoria(e, r, c), "trayectoria parada"); comparar(m, r.expresion);
    }
  }));
  test("proveedor polinómico coincide con evaluación exacta independiente", () => propiedad("proveedor exacto", m => {
    // Ambas variables se especializan en x, conservando el fragmento univariado total.
    const renombrar = (a: Modelo): Modelo => a.tipo === "s" ? { ...a, nombre: "x" }
      : a.tipo === "potencia" ? { ...a, base: renombrar(a.base) }
        : a.tipo === "suma" || a.tipo === "producto" ? { ...a, hijos: a.hijos.map(renombrar) } : a;
    const a = renombrar(m), peticion = { operacion: "polinomio" as const, variable: "x", expresion: construir(a) };
    const r = ejecutarProveedorExacto(peticion, { reloj: () => 0 });
    assert(r.estado === "calculado", "corpus total calculado");
    if (r.estado !== "calculado" || r.valor.operacion !== "polinomio") throw new Error("polinomio esperado");
    igual(verificarProveedorExacto(peticion, r.valor, { reloj: () => 0 }).estado, "demostrada");
    for (const x of [-2n, 0n, 3n]) {
      let valor: Fraccion = [0n, 1n];
      for (const q of [...r.valor.polinomio].reverse()) valor = sumar(multiplicar(valor, [x, 1n]), [q.n, q.d]);
      const esperado = evaluar(a, { x: [x, 1n] });
      assert(!!esperado && valor[0] === esperado[0] && valor[1] === esperado[1], "evaluación de coeficientes");
    }
  }, false));
  test("contextos generados con no nulidad no autorizan reutilización sin ella", () => {
    for (let i = 0; i < 64; i++) {
      const nombre = `p_${i}`, e = cociente(simbolo(nombre), simbolo(nombre));
      const contexto = { ...c, supuestos: [{ simbolo: nombre, propiedad: "noCero" as const }] };
      const r = buscarTransformacion(e, contexto, opciones);
      assert(iguales(r.expresion, entero(1)), "cancela bajo hipótesis");
      assert(verificarTrayectoria(e, r, contexto), "certificado en contexto");
      assert(!verificarTrayectoria(e, r, c), "hipótesis retirada");
    }
  });
  test("decimales generados conservan sus dígitos en ambos perfiles", () => {
    for (let i = 0; i < 64; i++) for (const perfil of ["matematico", "lmath"] as const) {
      const texto = `0.${9007199254740993n + BigInt(i)}`;
      const r = leerEntradaSimbolica(texto, perfil);
      assert(!!r, "lectura exacta");
      const valor = evaluar(modeloDe(r!.expresion), {}), esperado = fraccion(9007199254740993n + BigInt(i), 10n ** 16n);
      assert(!!valor && valor[0] === esperado[0] && valor[1] === esperado[1], "dígitos sin double");
    }
  });
  test("sustitución generada respeta sombras y extremos dependientes", () => {
    const t = terminoEscalar;
    for (let i = 0; i < 64; i++) {
      const x = simbolo(`x_${i}`), y = simbolo(`y_${i}`), u = simbolo(`u_${i}`), v = simbolo(`v_${i}`);
      const integral = (s: string, cuerpo: ReturnType<typeof t> | ReturnType<typeof ligarTermino>, superior = t(entero(1))) =>
        ligarTermino(s, cuerpo, { tipo: "integral-definida", inferior: t(entero(0)), superior });
      const a = integral(x.nombre, integral(x.nombre, t(suma([x, y])), t(x)));
      const b = sustituirLibres(a, new Map([[y.nombre, t(x)]]));
      const esperado = integral(u.nombre, integral(v.nombre, t(suma([v, x])), t(u)));
      assert(equivalentesAlfa(b, esperado), "renombrado sin captura");
      igual(variablesLibres(b).join(","), x.nombre, "imagen libre");
    }
  });
  test("el reductor conserva un fallo conocido y entrega un caso menor", () => {
    const cero: Modelo = { tipo: "q", n: "0", d: "1" };
    const agujero: Modelo = { tipo: "potencia", base: cero, k: 0 };
    const entrada: Modelo = { tipo: "suma", hijos: [{ tipo: "q", n: "7", d: "1" }, { tipo: "producto", hijos: [agujero, cero] }] };
    const r = reducir(entrada, a => evaluar(a, {}) === null);
    igual(JSON.stringify(r), JSON.stringify(agujero), "contraejemplo 0^0 reducido");
  });
});
