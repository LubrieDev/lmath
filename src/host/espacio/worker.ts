import { atender, type AlWorker3D } from "./turnos";

const canal = new MessageChannel();
let pendiente: (() => void) | null = null;
canal.port1.onmessage = () => { const seguir = pendiente; pendiente = null; seguir?.(); };

const recibir = atender(
  (r, memoria) => globalThis.postMessage(r, { transfer: memoria }),
  (seguir) => { pendiente = seguir; canal.port2.postMessage(null); },
);
globalThis.onmessage = (e: MessageEvent) => recibir(e.data as AlWorker3D);
