import type { Geometria, ProveedorGeometria, Tolerancia, Viewport } from "../contracts";
import { unirSinRepetir } from "../analysis/ramasRepetidas";

/** Los factores de una ecuación `F·G = 0`, como un solo objeto. */
export class ProveedorFactores implements ProveedorGeometria {
  constructor(
    public readonly objetoId: string,
    private readonly factores: readonly ProveedorGeometria[],
  ) {}

  geometria(viewport: Viewport, tolerancia: Tolerancia): Geometria {
    return unirSinRepetir(this.factores.map((p) => p.geometria(viewport, tolerancia)), viewport);
  }
}
