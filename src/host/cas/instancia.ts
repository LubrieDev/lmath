import { PlanificadorCASHost } from "./planificador";
import { codigoWorkerCASHost } from "./codigoWorker";

/** One owner per plugin, lazy Blob creation, no platform globals at construction.
 * Close the pool before revoking its URL. A reload creates a fresh owner. */
export class InstanciaCASHost {
  private url?: string;
  private cerrada = false;
  readonly planificador = new PlanificadorCASHost(() => {
    if (this.cerrada) throw new Error("CAS del plugin cerrado");
    const codigo = codigoWorkerCASHost();
    if (codigo === null || typeof Worker === "undefined") throw new Error("Worker del CAS no disponible");
    this.url ??= URL.createObjectURL(new Blob([codigo], { type: "text/javascript" }));
    return new Worker(this.url, { name: "lmath-cas" });
  });
  cerrar(): void {
    if (this.cerrada) return; this.cerrada = true;
    this.planificador.cerrar();
    if (this.url) { URL.revokeObjectURL(this.url); this.url = undefined; }
  }
}
