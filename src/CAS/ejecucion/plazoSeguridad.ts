// ejecución · plazo de SEGURIDAD (no presupuesto)
//
// El trabajo del CAS se acota con contadores DETERMINISTAS: operaciones, celdas, bits, grado,
// nodos, profundidad, candidatos, estados… Dados los mismos datos, agotan en el mismo punto en
// cualquier máquina, así que el resultado —exacto, parcial o «no cabe»— es reproducible.
//
// El reloj ya no decide resultados. Hasta la 2.1.0 cada consumidor cortaba a los 16–32 ms, y en
// la práctica ese era el límite que mandaba: una primera llamada en frío, un móvil o una máquina
// cargada agotaban el reloj antes que las operaciones, y la MISMA fórmula salía simplificada o
// no, exacta o aproximada, según la velocidad del equipo (`sin²x+cos²x` → `1` solo en caliente;
// `x³=2, y=x, y³=2` → `(∛2, ∛2)` o `≈(1.26, 1.26)`).
//
// Ahora el valor de tiempo de cada consumidor se trata como NOMINAL —lo que se espera que tarde en
// una máquina de referencia— y lo que se aplica es un plazo de seguridad bastante mayor. Solo
// salta ante un caso patológico en el que los contadores no bastan para frenar el trabajo, y su
// único papel es que la interfaz no se quede colgada; cuando salta, el resultado sigue
// declarándose «presupuesto», nunca se presenta como completo.
//
// Los valores que SE RESTAN del tiempo transcurrido (el «tiempo restante» que un consumidor pasa
// a sus pasos internos) parten ya de este plazo, de modo que no se escala dos veces.

/** Cuántas veces el tiempo nominal se da como margen antes de interrumpir por reloj. */
export const FACTOR_PLAZO_SEGURIDAD = 40;
/**
 * Ningún plazo de seguridad baja de aquí. Medido en un portátil (2026-11-22): agotar 40 000
 * operaciones —el contador típico de un consumidor de 24 ms nominales— cuesta ~25 ms en caliente
 * y ~50 ms en frío. Un móvil diez veces más lento llega a ~0,5 s; 2 s deja un margen de 4× sobre
 * ese peor caso realista, así que el contador determinista se agota mucho antes que el reloj.
 */
export const PLAZO_SEGURIDAD_MINIMO_MS = 2000;
/** Ni sube de aquí: el máximo que ya admitía `presupuestoExactoDe` y la cuadratura (10 s). Solo un
 *  caso patológico, cuyos contadores no basten para frenarlo, puede llegar a consumirlo. */
export const PLAZO_SEGURIDAD_MAXIMO_MS = 10000;

/**
 * Plazo de seguridad de un trabajo en un WORKER (otro hilo). Es mayor que el techo general porque
 * no bloquea la interfaz —el panel muestra «Calculando…»— y porque incluye el arranque en frío del
 * hilo. Medido (2026-11-22): dos integrales RootSum con arranque tardan ~2,6 s en un portátil, unos
 * 26 s en un móvil diez veces más lento; por debajo de eso, «más lento» volvería a ser «sin
 * resultado». Solo existe para terminar un hilo colgado.
 */
export const PLAZO_WORKER_MS = 30000;

/** El plazo de seguridad que corresponde a un tiempo nominal (ms). */
export function plazoSeguridad(nominalMs: number): number {
  if (!Number.isFinite(nominalMs) || nominalMs <= 0) return PLAZO_SEGURIDAD_MINIMO_MS;
  return Math.min(PLAZO_SEGURIDAD_MAXIMO_MS,
    Math.max(PLAZO_SEGURIDAD_MINIMO_MS, Math.ceil(nominalMs * FACTOR_PLAZO_SEGURIDAD)));
}
