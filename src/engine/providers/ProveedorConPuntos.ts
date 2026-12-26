import type { Geometria, ProveedorGeometria, Punto, PuntoSuelto, Tolerancia, Viewport } from "../contracts";

export interface PuntosDeCurva {
  readonly sueltos: readonly PuntoSuelto[];
  /** Puntos que la curva ya recorre y conviene señalar, como un cruce consigo misma. */
  readonly notables: readonly Punto[];
}

/**
 * Añade a una curva los puntos que se deducen de su ecuación y no de su trazado. Se calculan en la
 * pasada final; durante un gesto se repiten los últimos, que están en coordenadas del plano.
 */
export class ProveedorConPuntos implements ProveedorGeometria {
  public readonly objetoId: string;
  private ultimos: PuntosDeCurva = { sueltos: [], notables: [] };

  constructor(
    private readonly interno: ProveedorGeometria,
    private readonly puntosEn: (vp: Viewport) => PuntosDeCurva,
  ) { this.objetoId = interno.objetoId; }

  geometria(viewport: Viewport, tolerancia: Tolerancia): Geometria {
    const g = this.interno.geometria(viewport, tolerancia);
    const final = tolerancia.pasada === "final";
    if (final) this.ultimos = this.puntosEn(viewport);
    const { sueltos, notables } = this.ultimos;
    if (sueltos.length === 0 && notables.length === 0) return g;
    const px = (viewport.domX[1] - viewport.domX[0]) / viewport.anchoPx, py = (viewport.domY[1] - viewport.domY[0]) / viewport.altoPx;
    const cerca = (p: Punto, q: Punto): boolean => Math.abs(p.x - q.x) <= px / 2 && Math.abs(p.y - q.y) <= py / 2;
    const propios = g.puntosNotables.filter((n) => !sueltos.some((s) => cerca(s.punto, n.punto)));
    return {
      ...g,
      puntosSueltos: [...(g.puntosSueltos ?? []), ...sueltos],
      puntosNotables: final ? [...propios, ...notables.map((punto) => ({ punto, tipo: "otro" as const, objetoId: this.objetoId }))] : propios,
    };
  }
}
