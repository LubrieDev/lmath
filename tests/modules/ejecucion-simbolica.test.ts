import { describe, test, assert, igual } from "../runner";
import { plazoSeguridad } from "../../src/CAS/api";
import { buscarTransformacion, MotorTrabajosSimbolicos, type TrabajoSimbolico, type ResultadoTrabajo,
  type ResultadoTransformacion, type ContextoSimbolico, type Expresion, entero, simbolo, suma, producto, potencia,
  aplicacion, cociente, iguales, verificarTrayectoria, verificarProveedorExacto, verificarCalculo,
  TRANSFORMACIONES_GENERALES } from "../../src/CAS/api";
import { medirDatos, claveDatos } from "../../src/CAS/transformar/ejecucion/datos";

const x = simbolo("x"), y = simbolo("y");
const c: ContextoSimbolico = { uso: "presentar", variable: "x", supuestos: [] };
const buscar = (expresion: Expresion = entero(3), contexto = c): Extract<TrabajoSimbolico, { tipo: "buscar" }> => ({ tipo: "buscar", expresion, contexto });
function terminado(r: ResultadoTrabajo): Extract<ResultadoTrabajo, { estado: "terminado" }> {
  assert(r.estado === "terminado", `terminado: ${r.estado}`);
  return r as Extract<ResultadoTrabajo, { estado: "terminado" }>;
}
const fallo = (fn: () => unknown): boolean => { try { fn(); return false; } catch { return true; } };

describe("ejecución simbólica · retención y diversidad", () => {
  test("presupuesto de retención conserva la entrada y explica la parada", () => {
    const e = suma([x, entero(0)]), r = buscarTransformacion(e, c, { reloj: () => 0, presupuesto: { bytesRetenidos: 1 } });
    igual(r.parada, "presupuesto"); igual(r.limite, "bytesRetenidos");
    assert(r.expresion === e, "entrada intacta"); igual(r.pasos.length, 0);
  });
  test("la retención acumulada detiene candidatos sin romper certificados", () => {
    const e = producto([suma([x, entero(1)]), suma([y, entero(2)])]);
    const todo = buscarTransformacion(e, c, { reloj: () => 0 });
    const r = buscarTransformacion(e, c, { reloj: () => 0, presupuesto: { bytesRetenidos: 4000 } });
    igual(r.parada, "presupuesto"); igual(r.limite, "bytesRetenidos");
    assert(r.estadisticas.bytesRetenidos <= 4000, "cota acumulada");
    assert(todo.estadisticas.bytesRetenidos > r.estadisticas.bytesRetenidos, "peso crece por estados");
    assert(verificarTrayectoria(e, r, c), "mejor trayectoria válida");
  });
  test("rechaza presupuestos de memoria negativos, no finitos y excesivos", () => {
    for (const bytesRetenidos of [-1, NaN, Infinity, 2 ** 30])
      assert(fallo(() => buscarTransformacion(x, c, { presupuesto: { bytesRetenidos } })), "presupuesto inválido");
  });
  test("diversidad conserva formas y no altera el filtro matemático", () => {
    const e = producto([suma([x, entero(1)]), suma([y, entero(2)])]);
    const formas: number[] = [];
    for (const diversidad of [true, false]) {
      const presupuesto = { ancho: 3, profundidad: 3, expansiones: 12, estados: 64, candidatos: 128 };
      const a = buscarTransformacion(e, c, { reloj: () => 0, diversidad, presupuesto });
      const b = buscarTransformacion(e, c, { reloj: () => 0, diversidad, presupuesto });
      assert(iguales(a.expresion, b.expresion), "desempate reproducible");
      igual(JSON.stringify(a.estadisticas), JSON.stringify(b.estadisticas));
      assert(a.estadisticas.fronteraMaxima <= 3, "ancho acotado");
      assert(a.estadisticas.formasMaximas >= 2, "formas algebraicas diferentes exploradas");
      assert(verificarTrayectoria(e, a, c), "certificación independiente");
      formas.push(a.estadisticas.formasMaximas);
    }
    assert(formas[0] > formas[1], "reserva diversidad cuando el scoring agota el haz con formas similares");
  });
  test("cubre agotamiento temporal dentro de un detector síncrono", () => {
    // El reloj es un plazo de SEGURIDAD: un detector que cuesta 100 ms simulados no basta para
    // cortar (antes sí: el límite eran 50 ms). Uno que se cuelga por encima del plazo, sí.
    for (const [coste, corta] of [[100, false], [plazoSeguridad(50) + 1, true]] as const) {
      let tiempo = 0;
      const t = { ...TRANSFORMACIONES_GENERALES[0], coincide: () => { tiempo += coste; return false; } };
      const r = buscarTransformacion(x, c, { reloj: () => tiempo, transformaciones: [t] });
      if (corta) { igual(r.parada, "presupuesto"); igual(r.limite, "tiempo"); igual(r.estadisticas.milisegundos, coste); }
      else assert(r.parada !== "presupuesto" || r.limite !== "tiempo", `${coste} ms simulados no agotan el plazo de seguridad`);
    }
  });
  test("relojes inválidos y regresivos son errores explícitos", () => {
    assert(fallo(() => buscarTransformacion(x, c, { reloj: () => NaN })), "NaN no prueba agotamiento");
    let t = 10;
    assert(fallo(() => buscarTransformacion(x, c, { reloj: () => t-- })), "regresión del reloj");
  });
  test("la medición acepta DAG, rechaza ciclos, accesores y bigint excesivo", () => {
    assert(medirDatos([x, x]) > medirDatos([x]), "copias conservadoras");
    const ciclo: unknown[] = []; ciclo.push(ciclo);
    assert(fallo(() => medirDatos(ciclo)), "ciclo");
    assert(fallo(() => medirDatos({ get valor() { throw new Error("no invocar"); } })), "accesor");
    assert(fallo(() => medirDatos(1n << 20000n)), "bigint acotado antes de texto");
  });
  test("la clave tipada distingue clases numéricas y ordena propiedades", () => {
    assert(claveDatos(2n) !== claveDatos(2), "bigint versus number");
    assert(claveDatos(-0) !== claveDatos(0), "cero con signo");
    assert(claveDatos(undefined) !== claveDatos(null), "ausencia versus null");
    igual(claveDatos({ a: 1, b: 2 }), claveDatos({ b: 2, a: 1 }));
  });
});

describe("ejecución simbólica · caché verificada y contextual", () => {
  test("hits conservan exactitud y devuelven copias aisladas", () => {
    const motor = new MotorTrabajosSimbolicos(), s = buscar();
    const a = terminado(motor.ejecutar(s)), b = terminado(motor.ejecutar(s));
    assert(!a.cache && b.cache, "segundo hit");
    const rb = b.valor as ResultadoTransformacion;
    (rb as { expresion: unknown }).expresion = x;
    const rc = terminado(motor.ejecutar(s)).valor as ResultadoTransformacion;
    assert(iguales(rc.expresion, entero(3)), "mutación no contamina el cache");
    assert(verificarTrayectoria(entero(3), rc, c), "certificado tras hit");
  });
  test("uso y variable se incluyen aunque no cambie la expresión", () => {
    const motor = new MotorTrabajosSimbolicos();
    terminado(motor.ejecutar(buscar()));
    for (const contexto of [{ ...c, uso: "derivar" as const }, { ...c, variable: "y" }])
      assert(!terminado(motor.ejecutar(buscar(entero(3), contexto))).cache, "contextos separados");
  });
  test("supuestos ajenos no permiten cancelar un agujero de dominio", () => {
    const motor = new MotorTrabajosSimbolicos(), e = cociente(x, x);
    const positivo = { ...c, supuestos: [{ simbolo: "x", propiedad: "positivo" as const }] };
    const a = terminado(motor.ejecutar(buscar(e, positivo))).valor as ResultadoTransformacion;
    const b = terminado(motor.ejecutar(buscar(e))).valor as ResultadoTransformacion;
    assert(iguales(a.expresion, entero(1)), "cancelación demostrada");
    assert(!iguales(b.expresion, entero(1)), "conserva x=0 excluido");
    assert(verificarTrayectoria(e, b, c), "dominio del consumidor");
  });
  test("condiciones y extremos exactos participan en la clave", () => {
    const motor = new MotorTrabajosSimbolicos();
    for (const n of [0n, 1n]) {
      const contexto: ContextoSimbolico = { ...c, condiciones: { tipo: "intervalo", simbolo: "x",
        inferior: { valor: { n, d: 1n }, cerrado: false } } };
      assert(!terminado(motor.ejecutar(buscar(entero(3), contexto))).cache, "intervalos distintos");
    }
    igual(motor.estadisticasCache().entradas, 2);
  });
  test("una colisión de hash no decide un hit", () => {
    const motor = new MotorTrabajosSimbolicos();
    const a = { ...x, hash: 123 }, b = { ...y, hash: 123 };
    terminado(motor.ejecutar(buscar(a)));
    const r = terminado(motor.ejecutar(buscar(b)));
    assert(!r.cache, "compara toda la estructura");
    assert(iguales((r.valor as ResultadoTransformacion).expresion, b), "símbolo correcto");
  });
  test("presupuestos y diversidad se incluyen sin reutilizar búsquedas truncadas", () => {
    const motor = new MotorTrabajosSimbolicos();
    terminado(motor.ejecutar(buscar()));
    for (const s of [{ ...buscar(), presupuesto: { profundidad: 0 } }, { ...buscar(), diversidad: false }])
      assert(!terminado(motor.ejecutar(s)).cache, "política distinta");
    const s: TrabajoSimbolico = { ...buscar(), presupuesto: { candidatos: 0 } };
    assert(!terminado(motor.ejecutar(s)).cache && !terminado(motor.ejecutar(s)).cache, "truncamiento no se memoriza");
  });
  test("la operación principal no colisiona con potencia racional real", () => {
    const motor = new MotorTrabajosSimbolicos();
    const e = potencia(x, entero(2)), p = aplicacion("potenciaReal", [x, entero(2)]);
    terminado(motor.ejecutar(buscar(e)));
    assert(!terminado(motor.ejecutar(buscar(p))).cache, "semánticas de origen distintas");
  });
  test("LRU expulsa la entrada menos reciente y respeta bytes", () => {
    const motor = new MotorTrabajosSimbolicos({ entradas: 2, bytes: 100000 });
    for (const n of [1, 2, 1, 3]) terminado(motor.ejecutar(buscar(entero(n))));
    const r = motor.estadisticasCache();
    igual(r.entradas, 2); igual(r.hits, 1); igual(r.expulsiones, 1); assert(r.bytes <= 100000, "peso acotado");
    assert(!terminado(motor.ejecutar(buscar(entero(2)))).cache, "dos expulsado");
    motor.limpiarCache(); igual(motor.estadisticasCache().bytes, 0);
  });
  test("caché cero y entradas que no caben no se almacenan", () => {
    for (const limites of [{ entradas: 0, bytes: 100000 }, { entradas: 10, bytes: 1 }]) {
      const motor = new MotorTrabajosSimbolicos(limites);
      terminado(motor.ejecutar(buscar()));
      assert(!terminado(motor.ejecutar(buscar())).cache, "cache deshabilitado o demasiado pequeño");
      igual(motor.estadisticasCache().bytes, 0);
    }
  });
  test("límites inválidos y solicitudes cíclicas no alcanzan el álgebra", () => {
    assert(fallo(() => new MotorTrabajosSimbolicos({ entradas: 129, bytes: 10 })), "techo");
    const motor = new MotorTrabajosSimbolicos(), s = buscar() as unknown as Record<string, unknown>; s.ciclo = s;
    igual(motor.ejecutar(s as unknown as TrabajoSimbolico).estado, "error");
    igual(motor.ejecutar(buscar(), 0).estado, "error");
  });
  test("un plazo mínimo no guarda resultados incompletos", () => {
    const motor = new MotorTrabajosSimbolicos();
    igual(motor.ejecutar(buscar(), Number.MIN_VALUE).estado, "presupuesto");
    igual(motor.estadisticasCache().entradas, 0);
  });
  test("el plazo global no corrige silenciosamente presupuestos inválidos", () => {
    const motor = new MotorTrabajosSimbolicos();
    igual(motor.ejecutar({ ...buscar(), presupuesto: { milisegundos: Infinity } }).estado, "error");
    for (const milisegundos of [Infinity, 0.5, 10001]) {
      const s: TrabajoSimbolico = { tipo: "exacto", peticion: { operacion: "factorizar", polinomio: [{ n: 1n, d: 1n }] },
        presupuesto: { milisegundos } };
      igual(motor.ejecutar(s).estado, "error");
    }
    igual(motor.estadisticasCache().entradas, 0);
  });
  test("proveedor exacto preserva polos y los vuelve a comprobar tras caché", () => {
    const motor = new MotorTrabajosSimbolicos();
    const s: TrabajoSimbolico = { tipo: "exacto", peticion: { operacion: "fraccion", expresion: cociente(x, x), variable: "x" } };
    terminado(motor.ejecutar(s)); const r = terminado(motor.ejecutar(s));
    assert(r.cache && r.tipo === "exacto" && r.valor.estado === "calculado", "exacto verificado");
    if (r.tipo === "exacto" && r.valor.estado === "calculado")
      igual(verificarProveedorExacto(s.peticion, r.valor.valor).estado, "demostrada");
  });
  test("resultados de proveedores agotados no entran en caché", () => {
    const motor = new MotorTrabajosSimbolicos();
    const s: TrabajoSimbolico = { tipo: "exacto", peticion: { operacion: "radical", radicando: { n: 2n, d: 1n }, indice: 2 },
      presupuesto: { operaciones: 0 } };
    for (let i = 0; i < 2; i++) {
      const r = terminado(motor.ejecutar(s)); assert(!r.cache, "no es prueba ni cache hit");
      assert("estado" in r.valor && r.valor.estado === "presupuesto", "diagnóstico conservado");
    }
    igual(motor.estadisticasCache().entradas, 0);
  });
  test("integral propia y contexto se verifican antes de memorizar", () => {
    const motor = new MotorTrabajosSimbolicos(), contexto: ContextoSimbolico = { ...c, uso: "integrar" };
    const s: TrabajoSimbolico = { tipo: "integral", contexto, peticion: { tipo: "integral-propia", variable: "x",
      integrando: potencia(x, entero(2)), inferior: entero(1), superior: entero(2) } };
    terminado(motor.ejecutar(s)); const r = terminado(motor.ejecutar(s));
    assert(r.cache && r.tipo === "integral" && r.valor.estado === "demostrada", "cálculo comprobado");
    if (r.tipo === "integral" && r.valor.estado === "demostrada") assert(verificarCalculo(s.peticion, r.valor, contexto), "extremos/primitiva");
  });
});
