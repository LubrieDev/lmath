import type { CalidadRama, Geometria, ProveedorGeometria, PuntoNotable, Rama, Viewport } from "../contracts";
import type { RestriccionDominio } from "../parsing/restriccionDominio";

/** Rectas paralelas a los ejes: `x = a` y `y = b`, con dos vértices cada una. */
export class ProveedorRectas implements ProveedorGeometria {
  constructor(
    public readonly objetoId: string,
    private readonly verticales: readonly number[],
    private readonly horizontales: readonly number[],
    private readonly restriccion: RestriccionDominio | null = null,
    private readonly calidad: CalidadRama = "exacta",
  ) {}

  geometria(vp: Viewport): Geometria {
    const [x0, x1] = this.recortar(vp.domX, "x"), [y0, y1] = this.recortar(vp.domY, "y");
    const ramas: Rama[] = [], puntosNotables: PuntoNotable[] = [], comun = { cerrada: false, calidad: this.calidad, objetoId: this.objetoId } as const;
    if (x0 > x1 || y0 > y1) return { ramas, puntosNotables, singularidades: [], asintotas: [] };
    for (const a of this.verticales) {
      if (a < x0 || a > x1) continue;
      ramas.push({ ...comun, puntos: Float64Array.of(a, y0, a, y1) });
      if (y0 <= 0 && 0 <= y1) puntosNotables.push({ punto: { x: a, y: 0 }, tipo: "raiz", objetoId: this.objetoId });
    }
    for (const b of this.horizontales) {
      if (b < y0 || b > y1) continue;
      ramas.push({ ...comun, puntos: Float64Array.of(x0, b, x1, b), parametro: Float64Array.of(x0, x1) });
      if (x0 <= 0 && 0 <= x1) puntosNotables.push({ punto: { x: 0, y: b }, tipo: "interseccion-y", objetoId: this.objetoId });
    }
    return { ramas, puntosNotables, singularidades: [], asintotas: [] };
  }

  private recortar(dom: readonly [number, number], eje: "x" | "y"): [number, number] {
    const r = this.restriccion;
    return r && r.variable === eje ? [Math.max(dom[0], r.min), Math.min(dom[1], r.max)] : [dom[0], dom[1]];
  }
}
