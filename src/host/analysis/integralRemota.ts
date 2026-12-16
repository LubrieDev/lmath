import type { ResultadoCASHost, SesionCASHost } from "../cas/contrato";

// Only live blocks retain entries. Identical substituted sources can share a
// completed view; closing one owner cannot erase another owner's pending marker.
const vivas = new Map<string, Map<object, ResultadoCASHost | null>>();
export function obtenerIntegralRemota(source: string): { resultado: ResultadoCASHost | null } | undefined {
  const propietarios = vivas.get(source);
  if (!propietarios) return undefined;
  let resultado: ResultadoCASHost | null = null;
  for (const r of propietarios.values()) {
    resultado = r;
    if (r?.estado === "terminado") break;
  }
  return { resultado };
}
export function estadoIntegralesRemotas() {
  return { fuentes: vivas.size, propietarios: [...vivas.values()].reduce((n, v) => n + v.size, 0) };
}

/** Owns source identity across debounce, asynchronous calculation and teardown.
 * Invalidation happens immediately on parameter input, before any graph frame. */
export class IntegralRemota {
  private readonly token = {};
  private source?: string;
  private version = 0;
  private cerrada = false;
  constructor(private readonly sesion: SesionCASHost) {}
  private retirar(): void {
    if (this.source === undefined) return;
    const p = vivas.get(this.source); p?.delete(this.token);
    if (p && !p.size) vivas.delete(this.source);
  }
  invalidar(source: string): void {
    if (this.cerrada) return;
    this.version++; this.sesion.cancelar(); this.retirar(); this.source = source;
    let p = vivas.get(source); if (!p) { p = new Map(); vivas.set(source, p); }
    p.set(this.token, null);
  }
  async calcular(source: string): Promise<ResultadoCASHost | null> {
    if (this.cerrada) return null;
    if (source !== this.source) this.invalidar(source);
    const version = ++this.version;
    const r = await this.sesion.ejecutar({ tipo: "integral-panel", source });
    if (this.cerrada || version !== this.version || source !== this.source) return null;
    vivas.get(source)?.set(this.token, r); return r;
  }
  cerrar(): void {
    if (this.cerrada) return; this.cerrada = true; this.version++;
    this.retirar(); this.sesion.cerrar();
  }
}
