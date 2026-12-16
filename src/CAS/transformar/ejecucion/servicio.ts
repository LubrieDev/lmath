import { type TrabajoSimbolico, type ResultadoTrabajo } from "./trabajos";
import { medirDatos } from "./datos";
import { PLAZO_WORKER_MS } from "../../ejecucion/plazoSeguridad";

export type PuertoWorkerSimbolico = Pick<Worker, "postMessage" | "terminate" | "onmessage" | "onerror" | "onmessageerror">;
export interface OpcionesServicioWorker { readonly milisegundos?: number }
export type ResultadoInterrumpidoWorker = Exclude<ResultadoTrabajo, { estado: "terminado" }>;
interface Pendiente<R> {
  readonly id: number;
  readonly resolver: (r: R | ResultadoInterrumpidoWorker) => void;
  readonly temporizador: ReturnType<typeof setTimeout>;
}

/** Una instancia por consumidor. Última solicitud gana, incluso si llega tarde
 * una respuesta del worker terminado. El timer del hilo principal puede terminar
 * álgebra síncrona sin esperar a sus puntos de cooperación. */
export class ServicioSimbolicoWorker<S = TrabajoSimbolico, R = ResultadoTrabajo> {
  private worker?: PuertoWorkerSimbolico;
  private pendiente?: Pendiente<R>;
  private secuencia = 0;
  private cerrado = false;
  private readonly plazo: number;
  constructor(private readonly crearWorker: () => PuertoWorkerSimbolico, opciones: OpcionesServicioWorker = {}) {
    this.plazo = opciones.milisegundos ?? PLAZO_WORKER_MS;
    if (!Number.isSafeInteger(this.plazo) || this.plazo < 1 || this.plazo > 60000) throw new Error("Plazo worker inválido");
  }
  private terminar(r: R | ResultadoInterrumpidoWorker, destruir: boolean): void {
    const p = this.pendiente; this.pendiente = undefined;
    if (p) clearTimeout(p.temporizador);
    if (destruir && this.worker) {
      const w = this.worker; this.worker = undefined;
      w.onmessage = null; w.onerror = null; w.onmessageerror = null; w.terminate();
    }
    p?.resolver(r);
  }
  cancelar(): void { this.terminar({ estado: "cancelado", motivo: "cancelación solicitada" }, true); }
  cerrar(): void { this.cerrado = true; this.cancelar(); }

  ejecutar(trabajo: S): Promise<R | ResultadoInterrumpidoWorker> {
    if (this.cerrado) return Promise.resolve({ estado: "error", motivo: "Servicio cerrado" });
    this.terminar({ estado: "obsoleto", motivo: "parámetros reemplazados" }, !!this.pendiente);
    const inicio = performance.now();
    let copia: S;
    try { medirDatos(trabajo); copia = structuredClone(trabajo); }
    catch (e) { return Promise.resolve({ estado: "error", motivo: String(e) }); }
    const restante = this.plazo - (performance.now() - inicio);
    if (restante <= 0) return Promise.resolve({ estado: "presupuesto", motivo: "transporte de entrada" });
    const id = ++this.secuencia;
    return new Promise(resolver => {
      const temporizador = setTimeout(() => this.terminar({ estado: "presupuesto", motivo: "plazo global worker" }, true), restante);
      this.pendiente = { id, resolver, temporizador };
      try {
        const w = this.worker ?? (this.worker = this.crearWorker());
        w.onmessage = (evento: MessageEvent<{ version: number; id: number; resultado: R | ResultadoInterrumpidoWorker }>) => {
          if (this.worker !== w || this.pendiente?.id !== id) return;
          const r = evento.data;
          if (!r || r.version !== 1 || r.id !== id) return;
          if (performance.now() - inicio >= this.plazo) {
            this.terminar({ estado: "presupuesto", motivo: "plazo global worker" }, true); return;
          }
          this.terminar(r.resultado, false);
        };
        w.onerror = () => { if (this.worker === w && this.pendiente?.id === id)
          this.terminar({ estado: "error", motivo: "Fallo del worker" }, true); };
        w.onmessageerror = () => { if (this.worker === w && this.pendiente?.id === id)
          this.terminar({ estado: "error", motivo: "Respuesta no transportable" }, true); };
        const s = { version: 1, id, trabajo: copia, milisegundos: restante };
        w.postMessage(s);
      } catch (e) { this.terminar({ estado: "error", motivo: String(e) }, true); }
    });
  }
}
