import type { CampoEscalar, Geometria, ProveedorGeometria, Tolerancia, Viewport } from "../contracts";
import { raicesEnVista } from "../analysis/raicesEnVista";
import { ProveedorRectas } from "./ProveedorRectas";
import type { RestriccionDominio } from "../parsing/restriccionDominio";

/** `F = 0` con una sola variable y sin raíces exactas: las busca en la vista, igual en las dos pasadas. */
export class ProveedorRectasMuestreadas implements ProveedorGeometria {
  constructor(
    public readonly objetoId: string,
    private readonly F: CampoEscalar,
    private readonly eje: "x" | "y",
    private readonly restriccion: RestriccionDominio | null,
    private readonly respaldo: ProveedorGeometria,
    private readonly bordesIncluidos: boolean,
  ) {}

  geometria(vp: Viewport, tolerancia: Tolerancia): Geometria {
    const r = this.restriccion, otra = r && r.variable !== this.eje && Number.isFinite(r.min) ? r.min : r && r.variable !== this.eje && Number.isFinite(r.max) ? r.max : 0;
    const enX = this.eje === "x", g = enX ? (v: number) => this.F.eval(v, otra) : (v: number) => this.F.eval(otra, v);
    const raices = raicesEnVista(g, ...(enX ? vp.domX : vp.domY), { bordesIncluidos: this.bordesIncluidos });
    if (raices === null) return this.respaldo.geometria(vp, tolerancia);
    return new ProveedorRectas(this.objetoId, enX ? raices : [], enX ? [] : raices, r, "best-effort").geometria(vp);
  }
}
