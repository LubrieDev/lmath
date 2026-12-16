// Piezas de interfaz que montan todos los bloques: tooltip, iconos, glifos de unidad y etiquetas
// matemáticas.

import {
  MarkdownRenderChild,
  MarkdownRenderer,
  setTooltip,
  type Component,
  type MarkdownPostProcessorContext,
} from "obsidian";

import { ICONO, GLIFO_UNIDAD } from "./iconos";
import { t } from "../../i18n";
import type { UnidadTrig } from "../../trig/bloqueTrig";
import type { PluginConAjustes } from "../ajustes";

/**
 * Tooltip de los controles: el de Obsidian (`setTooltip`, sin `title` nativo duplicado), siempre
 * arriba: el cursor está justo encima de lo que señala, y un tooltip debajo taparía el control.
 */
export function ponerTooltip(el: HTMLElement, texto: string): void {
  setTooltip(el, texto, { placement: "top" });
}

/**
 * Rótulo accesible de un control con semántica ARIA propia (`role="slider"`, `role="group"`).
 * Obsidian deriva un tooltip del `aria-label` sin pasar por `setTooltip`, así que su posición se
 * fija con `data-tooltip-position`; si no, aparecía debajo, tapando el deslizador al arrastrar.
 */
export function ponerEtiquetaAccesible(el: HTMLElement, texto: string): void {
  el.setAttribute("aria-label", texto);
  el.setAttribute("data-tooltip-position", "top");
}

/** Crea el botón-icono de opciones. `titulo` es su tooltip cerrado; icono y resaltado los ponen
 *  `iconoBotonOpciones` y `estiloBotonOpciones`. */
export function crearBotonOpciones(barra: HTMLElement, titulo: string): HTMLElement {
  const b = barra.createDiv();
  iconoBotonOpciones(b, false, titulo);
  return b;
}

/** Pone ☰ con el menú cerrado y ✕ abierto, con el tooltip de esa acción (`titulo` es el del
 *  estado cerrado). Solo repinta cuando el glifo cambia. */
export function iconoBotonOpciones(b: HTMLElement, abierto: boolean, titulo: string): void {
  const nombre = abierto ? "cerrar" : "menu";
  if (b.dataset.icono === nombre) return;
  b.dataset.icono = nombre;
  b.empty();
  montarIcono(b, nombre, 18);
  ponerTooltip(b, abierto ? t().botones.cerrarMenu : titulo);
}

/** Pinta un icono de `ICONO` como <svg> hijo de `el`, heredando el color (`fill:currentColor`). */
export function montarIcono(el: HTMLElement, nombre: keyof typeof ICONO, px: number): void {
  const svg = el.createSvg("svg", {
    attr: { viewBox: "0 -960 960 960", width: px, height: px, fill: "currentColor" },
  });
  svg.createSvg("path", { attr: { d: ICONO[nombre] } });
}

/**
 * Pinta el glifo de una unidad (θ con su subíndice) contenido en una caja de `px` de lado. Los
 * glifos no son exactamente cuadrados: se escala por la dimensión que ate y la otra sale de la
 * proporción de su caja.
 */
export function montarGlifoUnidad(el: HTMLElement, unidad: UnidadTrig, px: number): void {
  const { caja, d } = GLIFO_UNIDAD[unidad];
  const [, , ancho, alto] = caja.split(" ").map(Number);
  const escala = px / Math.max(ancho, alto);
  const svg = el.createSvg("svg", {
    attr: {
      viewBox: caja,
      width: Math.round(ancho * escala),
      height: Math.round(alto * escala),
      fill: "currentColor",
    },
  });
  svg.createSvg("path", { attr: { d } });
}

/** LaTeX en línea como etiqueta de un botón: pinta `$tex$` con KaTeX y desenvuelve el `<p>`. El
 *  color lo hereda del botón. */
export function montarEtiquetaMath(
  plugin: PluginConAjustes,
  el: HTMLElement, tex: string, ctx: MarkdownPostProcessorContext
): void {
  // Ciclo de vida atado al bloque (vía ctx), nunca al plugin: su vida es demasiado larga y fugaría.
  const hijo = new MarkdownRenderChild(el);
  ctx.addChild(hijo);
  pintarMathEnLinea(plugin, el, tex, ctx.sourcePath, hijo);
}

/**
 * Igual, pero con el componente puesto desde fuera: para lo que se repinta, donde un
 * `MarkdownRenderChild` por render iría acumulando hijos. `respaldo` es el texto que queda si el
 * render no se completa: un cuadro en blanco es peor que uno feo.
 */
export function pintarMathEnLinea(
  plugin: PluginConAjustes,
  el: HTMLElement, tex: string, sourcePath: string,
  componente: Component, respaldo?: string
): void {
  pintarLineaPanel(plugin, el, `$${tex}$`, sourcePath, componente, respaldo);
}

/**
 * Una línea de un cuadro ⓘ que mezcla prosa y matemática entre `$` (`Intersección Y: $…$`). Los
 * delimitadores los pone cada traducción, porque solo el texto sabe dónde empieza la matemática.
 * Sin `$` no se llama al renderizador.
 */
export function pintarLineaPanel(
  plugin: PluginConAjustes,
  el: HTMLElement, linea: string, sourcePath: string,
  componente: Component, respaldo?: string
): void {
  el.empty();
  // Bidi aislado por línea: una traducción árabe se alinea a la derecha sin invertir el contenedor.
  el.setAttr("dir", "auto");
  if (!linea.includes("$")) { el.setText(linea); return; }
  void MarkdownRenderer.render(plugin.app, linea, el, sourcePath, componente)
    .then(() => {
      // El renderizador envuelve en `<p>`, un bloque con márgenes: se desenvuelve.
      const p = el.querySelector("p");
      if (p) { while (p.firstChild) el.appendChild(p.firstChild); p.remove(); }
    })
    .catch(() => { el.setText(respaldo ?? linea); });
}
