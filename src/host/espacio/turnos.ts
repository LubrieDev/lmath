import { componer, type Composicion3D, type Encargo3D } from "../../espacio/trabajo";

export type AlWorker3D = { readonly id: number; readonly encargo: Encargo3D } | { readonly cancelar: number };
export interface DelWorker3D { readonly id: number; readonly composicion?: Composicion3D; readonly error?: string }

/** Tiempo seguido de cálculo antes de volver a mirar si han llegado mensajes. */
const TROZO_MS = 8;

function memoriaDe(c: Composicion3D): ArrayBuffer[] {
  const usada = new Set<ArrayBuffer>();
  const anotar = (...datos: readonly { readonly buffer: ArrayBufferLike }[]): void => { for (const d of datos) usada.add(d.buffer as ArrayBuffer); };
  for (const p of c.piezas) {
    if (p.clase === "curva") anotar(p.tramos);
    if (p.clase === "superficie") anotar(p.malla.posiciones, p.malla.normales, p.malla.uv, p.malla.indices, p.borde, ...p.niveles.map((n) => n.tramos));
  }
  return [...usada];
}

/** Reparte el hilo entre los encargos de todos los bloques: primero lo que se está arrastrando. */
export function atender(
  responder: (r: DelWorker3D, memoria: ArrayBuffer[]) => void, ceder: (seguir: () => void) => void, ahora: () => number = () => performance.now(),
): (m: AlWorker3D) => void {
  const tareas = new Map<number, { readonly rapido: boolean; readonly pasos: ReturnType<typeof componer> }>();
  let citado = false;
  const citar = (): void => { if (!citado && tareas.size > 0) { citado = true; ceder(trozo); } };
  const trozo = (): void => {
    citado = false;
    const limite = ahora() + TROZO_MS;
    while (tareas.size > 0 && ahora() < limite) {
      const [id, tarea] = [...tareas].find(([, t]) => t.rapido) ?? [...tareas][0];
      try {
        const paso = tarea.pasos.next();
        if (!paso.done) continue;
        tareas.delete(id);
        responder({ id, composicion: paso.value }, memoriaDe(paso.value));
      } catch (e) {
        tareas.delete(id);
        responder({ id, error: e instanceof Error ? e.message : String(e) }, []);
      }
    }
    citar();
  };
  return (m) => {
    if ("cancelar" in m) tareas.delete(m.cancelar);
    else tareas.set(m.id, { rapido: m.encargo.rapido, pasos: componer(m.encargo) });
    citar();
  };
}
