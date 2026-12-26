// Piezas de interfaz que montan todos los bloques: tooltip, iconos y etiquetas
// matemáticas.

import {
  MarkdownRenderChild,
  MarkdownRenderer,
  setTooltip,
  type Component,
  type MarkdownPostProcessorContext,
} from "obsidian";

import { ICONO, LIENZO_ICONO, type NombreIcono, type TrazoIcono } from "./iconos";
import { t } from "../../i18n";
import { conLimitesDebajo } from "./limitesDebajo";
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
  montarIcono(b, abierto ? "close" : "list", 18);
  ponerTooltip(b, abierto ? t().botones.cerrarMenu : titulo);
}

/**
 * Pinta un icono de `ICONO`. `px` es el lado óptico: el lienzo de Design deja aire alrededor del
 * dibujo, así que el <svg> sale una cuarta parte más alto. Alto y ancho conservan la paridad de
 * `px` para que las astas centradas caigan en mitad de un píxel (ver `ladoIcono`).
 */
export function montarIcono(el: HTMLElement, nombre: NombreIcono, px: number): void {
  const alto = 2 * Math.floor((px * 1.25 - px % 2) / 2) + px % 2;
  const ideal = alto * LIENZO_ICONO.ancho / LIENZO_ICONO.alto;
  const ancho = 2 * Math.ceil((ideal - px % 2) / 2) + px % 2;
  const svg = el.createSvg("svg", {
    attr: {
      class: `lmath-icono-${nombre}`,
      viewBox: `0 0 ${LIENZO_ICONO.ancho} ${LIENZO_ICONO.alto}`, width: ancho, height: alto,
      fill: "none", stroke: "currentColor", "stroke-width": LIENZO_ICONO.trazo,
      "stroke-linecap": "round", "stroke-linejoin": "round",
    },
  });
  const trazos: readonly TrazoIcono[] = ICONO[nombre];
  for (const { d, relleno, sinTrazo } of trazos) {
    svg.createSvg("path", { attr: { d, ...(relleno && { fill: "currentColor" }), ...(sinTrazo && { stroke: "none" }) } });
  }
}

export function ponerDelante(el: HTMLElement, nombre: NombreIcono): void {
  el.addClass("lmath-con-icono");
  montarIcono(el, nombre, 16);
  el.prepend(el.lastElementChild!);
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
  void MarkdownRenderer.render(plugin.app, conLimitesDebajo(linea), el, sourcePath, componente)
    .then(() => {
      // El renderizador envuelve en `<p>`, un bloque con márgenes: se desenvuelve.
      const p = el.querySelector("p");
      if (p) { while (p.firstChild) el.appendChild(p.firstChild); p.remove(); }
    })
    .catch(() => { el.setText(respaldo ?? linea); });
}
