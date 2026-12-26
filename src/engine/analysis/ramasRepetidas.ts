import type { Geometria, Viewport } from "../contracts";

/** Fracción de la vista por debajo de la cual dos trazos son el mismo. */
const IGUALES = 1e-9;

function distintos<T>(todos: readonly T[], tol: number, clase: (t: T) => string, coordenadas: (t: T) => ArrayLike<number>): T[] {
  const vistos = new Map<string, ArrayLike<number>[]>();
  return todos.filter((t) => {
    const cs = coordenadas(t), celda = Math.floor(cs[0] / tol / 4), base = `${clase(t)}:${cs.length}:`;
    for (const d of [-1, 0, 1])
      for (const v of vistos.get(base + (celda + d)) ?? []) {
        let i = 0;
        while (i < cs.length && Math.abs(v[i] - cs[i]) <= tol) i++;
        if (i === cs.length) return false;
      }
    vistos.set(base + celda, [...(vistos.get(base + celda) ?? []), cs]);
    return true;
  });
}

/**
 * Junta las geometrías de varios factores sin repetir lo que comparten: en `x·sin x = 0` la recta
 * `x = 0` es solución de los dos. Se queda la primera, así que las exactas van delante.
 */
export function unirSinRepetir(gs: readonly Geometria[], vp: Viewport): Geometria {
  const tol = IGUALES * Math.max(vp.domX[1] - vp.domX[0], vp.domY[1] - vp.domY[0]);
  return {
    ramas: distintos(gs.flatMap((g) => g.ramas), tol, () => "", (r) => r.puntos),
    puntosNotables: distintos(gs.flatMap((g) => g.puntosNotables), tol, (p) => p.tipo, (p) => [p.punto.x, p.punto.y]),
    singularidades: gs.flatMap((g) => g.singularidades),
    asintotas: gs.flatMap((g) => g.asintotas),
    puntosSueltos: gs.flatMap((g) => g.puntosSueltos ?? []),
  };
}
