/** Agrupa eventos de entrada: el trabajo lee el estado más reciente una vez por
 * frame. El desmontaje cancela el trabajo, incluso si ya estaba encolado. */
export function agruparPorFrame(
  ejecutar: () => void,
  pedir: (callback: () => void) => number,
  cancelar: (id: number) => void,
): { solicitar: () => void; destruir: () => void } {
  let frame: number | null = null, destruido = false;
  return {
    solicitar() {
      if (destruido || frame !== null) return;
      frame = pedir(() => {
        frame = null;
        if (!destruido) ejecutar();
      });
    },
    destruir() {
      destruido = true;
      if (frame !== null) cancelar(frame);
      frame = null;
    },
  };
}
