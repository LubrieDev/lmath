import { ServicioSimbolicoWorker, type PuertoWorkerSimbolico } from "../../CAS/api";
import { validarResultadoCASHost, TIPOS_TRABAJO_CAS_HOST, type TrabajoCASHost, type ResultadoCASHost, type SesionCASHost } from "./contrato";
import { PLAZO_WORKER_HOST_MS } from "./plazo";

interface Tarea {
  readonly cliente: number;
  readonly trabajo: TrabajoCASHost;
  readonly resolver: (r: ResultadoCASHost) => void;
}
interface Plaza {
  readonly servicio: ServicioSimbolicoWorker<TrabajoCASHost, ResultadoCASHost>;
  tarea?: Tarea;
}
/** A fixed worker ceiling, a FIFO queue and last-request ownership PER block.
 * Blocks are never refused: each one holds at most one request, so the queue is bounded by the open
 * blocks, and a note may have any number of them. For the same reason the deadline covers only the
 * run, never the wait behind other blocks.
 * A replacement cannot cancel a different block. Closed clients release queued
 * work and running synchronous algebra; an empty pool releases all warm workers. */
export class PlanificadorCASHost {
  private readonly plazas: Plaza[];
  private readonly clientes = new Set<number>();
  private readonly puertos = new Set<PuertoWorkerSimbolico>();
  private cola: Tarea[] = [];
  private serial = 0;
  private cerrado = false;
  constructor(crearWorker: () => PuertoWorkerSimbolico, opciones: { concurrencia?: number; milisegundos?: number } = {}) {
    const n = opciones.concurrencia ?? 2;
    if (!Number.isSafeInteger(n) || n < 1 || n > 4)
      throw new Error("Capacidad del planificador inválida");
    this.plazas = Array.from({ length: n }, () => ({ servicio: new ServicioSimbolicoWorker<TrabajoCASHost, ResultadoCASHost>(() => {
      const w = crearWorker(); this.puertos.add(w);
      return {
        get onmessage() { return w.onmessage; }, set onmessage(fn) { w.onmessage = fn; },
        get onerror() { return w.onerror; }, set onerror(fn) { w.onerror = fn; },
        get onmessageerror() { return w.onmessageerror; }, set onmessageerror(fn) { w.onmessageerror = fn; },
        postMessage: data => w.postMessage(data),
        terminate: () => { this.puertos.delete(w); w.terminate(); },
      };
    }, { milisegundos: opciones.milisegundos ?? PLAZO_WORKER_HOST_MS }) }));
  }
  estado() { return { clientes: this.clientes.size, pendientes: this.cola.length,
    ejecutando: this.plazas.filter(p => p.tarea).length, workers: this.puertos.size, cerrado: this.cerrado }; }
  private retirar(cliente: number, estado: "cancelado" | "obsoleto"): void {
    for (const t of this.cola.filter(t => t.cliente === cliente)) t.resolver({ estado, motivo: "Solicitud retirada" });
    this.cola = this.cola.filter(t => t.cliente !== cliente);
    for (const p of this.plazas) if (p.tarea?.cliente === cliente) {
      const t = p.tarea; p.tarea = undefined;
      t.resolver({ estado, motivo: "Solicitud retirada" }); p.servicio.cancelar();
    }
  }
  private drenar(): void {
    if (this.cerrado) return;
    for (const p of this.plazas) {
      if (p.tarea || !this.cola.length) continue;
      const t = this.cola.shift()!; p.tarea = t;
      void p.servicio.ejecutar(t.trabajo).then(r => {
        if (p.tarea !== t) return;
        p.tarea = undefined;
        if (!validarResultadoCASHost(r, t.trabajo)) {
          p.servicio.cancelar();
          t.resolver({ estado: "error", motivo: "Respuesta inválida o sin identidad de entrada" });
        } else t.resolver(r);
        this.drenar();
      });
    }
  }
  crearSesion(): SesionCASHost {
    const id = ++this.serial;
    if (!this.cerrado) this.clientes.add(id);
    let cerrada = false;
    return {
      ejecutar: trabajo => {
        if (cerrada || this.cerrado) return Promise.resolve({ estado: "cancelado", motivo: "Consumidor cerrado" });
        this.retirar(id, "obsoleto");
        if (!trabajo || !TIPOS_TRABAJO_CAS_HOST.includes(trabajo.tipo) || typeof trabajo.source !== "string" || trabajo.source.length > 32768) {
          this.drenar();
          return Promise.resolve({ estado: "no-soportado", motivo: "Entrada fuera del límite del host" });
        }
        return new Promise<ResultadoCASHost>(resolver => {
          this.cola.push({ cliente: id, trabajo: { ...trabajo }, resolver }); this.drenar();
        });
      },
      cancelar: () => { this.retirar(id, "cancelado"); this.drenar(); },
      cerrar: () => {
        if (cerrada) return; cerrada = true; this.retirar(id, "cancelado"); this.clientes.delete(id);
        if (!this.clientes.size) for (const p of this.plazas) p.servicio.cancelar();
        this.drenar();
      },
    };
  }
  cerrar(): void {
    if (this.cerrado) return; this.cerrado = true;
    for (const id of this.clientes) this.retirar(id, "cancelado");
    this.clientes.clear(); for (const p of this.plazas) p.servicio.cerrar();
  }
}
