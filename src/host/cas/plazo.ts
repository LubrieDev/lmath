import { PLAZO_WORKER_MS } from "../../CAS/api";

/**
 * Plazo del worker del host: el mismo plazo de SEGURIDAD que cualquier trabajo del CAS en otro hilo
 * (ver `PLAZO_WORKER_MS`). Los 2 s de antes decidían resultados en equipos lentos; ahora el plazo
 * solo termina un hilo colgado, y cuando vence el resultado se declara «presupuesto».
 */
export const PLAZO_WORKER_HOST_MS = PLAZO_WORKER_MS;
