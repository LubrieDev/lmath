/** Filas que ocupan a la derecha inicio, +, − e imagen; debajo va ⓘ. */
const FILAS_FIJAS = 4;

/**
 * «Deshacer» y «guardar», encima de ⓘ. En un plano bajo, como el de un teléfono, no caben en la
 * columna y taparían el chip de imagen: van en fila, junto a ⓘ o junto al de imagen si el suelo
 * del plano ya está ocupado.
 */
export function colocarCambios(wrap: HTMLElement, cambios: HTMLElement, lado: number, enFila: "info" | "imagen" = "info"): () => void {
  const paso = lado + 4, columna = 8 + paso;
  const colocar = (): void => {
    const caben = wrap.clientHeight >= 14 + (FILAS_FIJAS + 2) * paso + lado;
    cambios.toggleClass("lmath-en-fila", !caben);
    cambios.setCssStyles(caben ? { right: "8px", bottom: `${columna}px`, top: "" }
      : enFila === "info" ? { right: `${columna}px`, bottom: "8px", top: "" }
      : { right: `${columna}px`, bottom: "", top: `${6 + (FILAS_FIJAS - 1) * paso}px` });
  };
  colocar();
  const observador = new ResizeObserver(colocar);
  observador.observe(wrap);
  return () => observador.disconnect();
}
