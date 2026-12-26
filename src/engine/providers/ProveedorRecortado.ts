import type { Geometria, ProveedorGeometria, Rama, Tolerancia, Viewport } from "../contracts";

/** Decide si un punto trazado no es de la curva; `dx` y `dy` miden un píxel. */
export type Sobra = (x: number, y: number, dx: number, dy: number) => boolean;
export interface Recorte {
  readonly sobra?: Sobra;
  readonly sobraRama?: (r: Rama) => boolean;
  /** Mira también entre los vértices y afina el punto del corte. */
  readonly fino?: boolean;
}

/** Quita del trazado lo que no cumple la ecuación escrita. */
export class ProveedorRecortado implements ProveedorGeometria {
  public readonly objetoId: string;
  constructor(private readonly interno: ProveedorGeometria, private readonly recorte: Recorte) { this.objetoId = interno.objetoId; }

  geometria(viewport: Viewport, tolerancia: Tolerancia): Geometria {
    const g = this.interno.geometria(viewport, tolerancia), { sobra, sobraRama, fino = false } = this.recorte;
    const dx = (viewport.domX[1] - viewport.domX[0]) / viewport.anchoPx, dy = (viewport.domY[1] - viewport.domY[0]) / viewport.altoPx;
    const ramas = sobraRama ? g.ramas.filter((r) => !sobraRama(r)) : g.ramas;
    if (!sobra) return ramas.length === g.ramas.length ? g : { ...g, ramas, puntosNotables: ramas.length ? g.puntosNotables : [] };
    const fuera = (x: number, y: number): boolean => sobra(x, y, dx, dy);
    return {
      ...g,
      ramas: ramas.flatMap((r) => recortar(fino ? conPuntosCada(r, 2 * dx, 2 * dy) : r, fuera, fino)),
      puntosNotables: g.puntosNotables.filter(({ punto }) => !fuera(punto.x, punto.y)),
    };
  }
}

/** Una recta llega con sus dos extremos: sin puntos en medio, tirar uno la borra entera. */
function conPuntosCada(r: Rama, dx: number, dy: number): Rama {
  const n = r.puntos.length / 2, xs: number[] = [], ts: number[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b] = [r.puntos[2 * i], r.puntos[2 * i + 1]], [c, d] = [r.puntos[2 * i + 2], r.puntos[2 * i + 3]];
    const pasos = i + 1 < n ? Math.max(1, Math.min(4000, Math.ceil(Math.max(Math.abs(c - a) / dx, Math.abs(d - b) / dy)) || 1)) : 1;
    for (let k = 0; k < pasos; k++) {
      const t = k / pasos;
      xs.push(k ? a + t * (c - a) : a, k ? b + t * (d - b) : b);
      if (r.parametro) ts.push(k ? r.parametro[i] + t * (r.parametro[i + 1] - r.parametro[i]) : r.parametro[i]);
    }
  }
  return xs.length === r.puntos.length ? r : { ...r, puntos: Float64Array.from(xs), ...(r.parametro ? { parametro: Float64Array.from(ts) } : {}) };
}

function recortar(r: Rama, sobra: (x: number, y: number) => boolean, fino: boolean): Rama[] {
  const n = r.puntos.length / 2, fuera = Array.from({ length: n }, (_, i) => sobra(r.puntos[2 * i], r.puntos[2 * i + 1]));
  if (!fuera.includes(true)) return [r];
  const salen: Rama[] = [], en = (i: number, j: number, t: number): number[] => [0, 1].map((k) => r.puntos[2 * i + k] + t * (r.puntos[2 * j + k] - r.puntos[2 * i + k]));
  /** El último punto bueno entre el vértice `i`, que lo es, y `j`, que no. */
  const borde = (i: number, j: number): { p: number[]; t: number } => {
    let a = 0, b = 1;
    for (let k = 0; k < 24; k++) { const m = (a + b) / 2, [x, y] = en(i, j, m); if (sobra(x, y)) b = m; else a = m; }
    return { p: en(i, j, a), t: r.parametro ? r.parametro[i] + a * (r.parametro[j] - r.parametro[i]) : 0 };
  };
  for (let i = 0; i < n; i++) {
    if (fuera[i]) continue;
    let j = i;
    while (j + 1 < n && !fuera[j + 1]) j++;
    const antes = fino && i > 0 ? borde(i, i - 1) : null, despues = fino && j + 1 < n ? borde(j, j + 1) : null;
    const puntos = Float64Array.from([...(antes?.p ?? []), ...r.puntos.subarray(2 * i, 2 * j + 2), ...(despues?.p ?? [])]);
    if (puntos.length >= 4) salen.push({ ...r, puntos, cerrada: false, ...(r.parametro ? { parametro: Float64Array.from([...(antes ? [antes.t] : []), ...r.parametro.subarray(i, j + 1), ...(despues ? [despues.t] : [])]) } : {}) });
    i = j;
  }
  return salen;
}
