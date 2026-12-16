import { calcularCASHost } from "./calcular";
import { medirDatos } from "../../CAS/api";
import type { TrabajoCASHost, ResultadoCASHost } from "./contrato";

/** The release bundles this browser entry as source inside main.js. No DOM,
 * Obsidian module, remote code or Node API is needed in the worker realm. */
globalThis.onmessage = (e: MessageEvent) => {
  const p = e.data as { version?: unknown; id?: unknown; trabajo?: unknown; milisegundos?: unknown } | null;
  if (!p || p.version !== 1 || !Number.isSafeInteger(p.id) || (p.id as number) <= 0) return;
  let resultado: ResultadoCASHost;
  try {
    medirDatos(p.trabajo);
    resultado = typeof p.milisegundos === "number" ? calcularCASHost(p.trabajo as TrabajoCASHost, p.milisegundos)
      : { estado: "entrada-invalida", motivo: "Falta el plazo de la solicitud" };
    medirDatos(resultado);
  } catch (e) { resultado = { estado: "error", motivo: e instanceof Error ? e.message : String(e) }; }
  globalThis.postMessage({ version: 1, id: p.id, resultado });
};
