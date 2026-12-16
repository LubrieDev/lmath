import { MotorTrabajosSimbolicos, type PeticionWorker, type RespuestaWorker } from "./trabajos";

/** Entrada exclusiva del bundle worker; no importarla desde la fachada. */
const puerto = globalThis as unknown as {
  onmessage: (evento: MessageEvent<PeticionWorker>) => void;
  postMessage: (respuesta: RespuestaWorker) => void;
};
const motor = new MotorTrabajosSimbolicos();
puerto.onmessage = ({ data: s }) => {
  if (s.version !== 1 || !Number.isSafeInteger(s.id)) return;
  puerto.postMessage({ version: 1, id: s.id, resultado: motor.ejecutar(s.trabajo, s.milisegundos) });
};
