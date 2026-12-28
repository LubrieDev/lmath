import type { MarkdownRenderChild } from "obsidian";

/**
 * La barra del toggle del panel y el desplegable que cuelga de ella, comunes a los bloques con
 * panel de fórmula; qué va dentro lo decide cada panel. A diferencia del popover ⓘ, un menú sí se
 * cierra al pulsar fuera. `barra` se crea antes que `menu` para que el desplegable quede por
 * delante en el orden del documento.
 */
export function crearMenuDesplegable(panelLatex: HTMLElement): {
  barra: HTMLElement;
  menu: HTMLElement;
  caja: HTMLElement;
  itemEstilo: (el: HTMLElement, habilitado: boolean) => void;
} {
  const franja = panelLatex.createDiv({ cls: "lmath-barra-franja" });

  const barra = franja.createDiv({ cls: "lmath-barra-pista" });

  const menu = panelLatex.createDiv({ cls: "lmath-menu-ancla" });
  const caja = menu.createDiv({ cls: "lmath-menu" });

  // Una opción deshabilitada (no produciría cambio) se oscurece y no recibe clics.
  const itemEstilo = (el: HTMLElement, habilitado: boolean) => {
    el.toggleClass("lmath-menu-item", true);
    el.toggleClass("lmath-deshabilitado", !habilitado);
  };

  return { barra, menu, caja, itemEstilo };
}

/**
 * Cierra el desplegable al pulsar FUERA de la barra y del menú. Se registra en la limpieza
 * del bloque: es un listener del documento y sobreviviría al bloque que lo puso.
 */
export function cerrarMenuAlPulsarFuera(
  barra: HTMLElement, caja: HTMLElement, limpieza: MarkdownRenderChild, cerrar: () => void
): void {
  const onDocDown = (e: MouseEvent) => {
    if (!barra.contains(e.target as Node) && !caja.contains(e.target as Node)) cerrar();
  };
  document.addEventListener("mousedown", onDocDown);
  limpieza.register(() => document.removeEventListener("mousedown", onDocDown));
}
