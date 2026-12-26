// El botón que enseña y quita el panel de fórmula. En el reparto FLOTANTE, donde el bloque es el
// plano y la fórmula una tarjeta encima, la abre; por columnas, la aparta a un lado. Un solo botón
// para todos los bloques; lo que se cierra al abrirla lo decide cada bloque.

import { MarkdownRenderChild, type MarkdownPostProcessorContext } from "obsidian";

import { MARGEN_FLOTANTE, alternarPlegado, ladoIcono, type Reparto } from "./reparto";
import { ponerTooltip, montarIcono, montarEtiquetaMath } from "./controles";
import type { NombreIcono } from "./iconos";
import { t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";

export interface Vuelta { readonly icono: NombreIcono; readonly titulo: () => string }
export const AL_PLANO: Vuelta = { icono: "plane", titulo: () => t().botones.verPlano };

/**
 * Monta el botón y devuelve su `sincronizar`, que el bloque llama cada vez que cambia el reparto o
 * el estado del panel.
 *
 * Va en la esquina inferior izquierda del BLOQUE, no del plano: así no se mueve al apartar la
 * fórmula. Cuando esa esquina es del plano la comparte con el ⌖ y los puntos de color, por eso publica `--lmath-hueco-formula`. Muestra lo que
 * hará: `f(x)` cuando abrirá, ✕ cuando cerrará.
 */
export function montarBotonFormula(
  plugin: PluginConAjustes,
  wrap: HTMLElement,
  ctx: MarkdownPostProcessorContext,
  reparto: Reparto,
  alPulsar: () => void,
  glifoFormula = "f(x)",
  vuelta: Vuelta = AL_PLANO,
): () => void {
  const lado = reparto.ladoChip;
  // `lmath-sobre-panel`: es el interruptor entre las dos caras del bloque, así que sobrevive al modo fórmula.
  const boton = (wrap.parentElement ?? wrap).createDiv({ cls: "lmath-sobre-panel" });

  const enModoFormula = () => reparto.estrecho && reparto.abierto && !!reparto.panelCompleto;

  const estilo = () => {
    boton.style.cssText =
      `position:absolute; bottom:${MARGEN_FLOTANTE}px; left:${MARGEN_FLOTANTE}px; ` +
      `height:${lado}px; min-width:${lado}px; padding:0 ${reparto.estrecho ? 8 : 0}px; box-sizing:border-box; ` +
      "display:flex; z-index:7;";
    boton.toggleClass("lmath-boton-barra", true);
    boton.toggleClass("lmath-activo", reparto.abierto);
  };

  // El glifo solo se repinta cuando cambia: la etiqueta pasa por MarkdownRenderer.
  //
  // Con el panel a pantalla el botón cambia de modo, no cierra nada, así que el glifo es el
  // destino (el plano) y no una ✕. Con la tarjeta flotante sí hay algo encima y la ✕ es exacta.
  const glifo = () => {
    const nombre = !reparto.estrecho ? (reparto.plegado ? "desplegar" : "plegar")
      : !reparto.abierto ? "formula" : enModoFormula() ? "plano" : "cerrar";
    if (boton.dataset.glifo === nombre) return;
    boton.dataset.glifo = nombre;
    boton.empty();
    if (nombre === "formula") montarEtiquetaMath(plugin, boton, glifoFormula, ctx);
    else montarIcono(boton, nombre === "plano" ? vuelta.icono : nombre === "cerrar" ? "close" : "panel_left", ladoIcono(lado));
    ponerTooltip(boton, nombre === "formula" || nombre === "desplegar"
      ? t().botones.verFormula
      : nombre === "plano" ? vuelta.titulo() : t().botones.cerrarFormula);
  };

  // El ancho se MIDE: la etiqueta llega después (KaTeX) y en _vector cambia con la entrada.
  const publicarHueco = () => {
    const ancho = reparto.estrecho || reparto.plegado ? boton.offsetWidth : 0;
    wrap.setCssProps({ "--lmath-hueco-formula": ancho ? `${ancho + 6}px` : "0px" });
  };
  const medida = new ResizeObserver(publicarHueco);
  medida.observe(boton, { box: "border-box" });
  const vida = new MarkdownRenderChild(boton);
  vida.register(() => medida.disconnect());
  ctx.addChild(vida);

  boton.addEventListener("click", (e) => {
    e.stopPropagation();
    if (reparto.estrecho) { alPulsar(); return; }
    alternarPlegado(reparto);
    sincronizar();
  });

  const sincronizar = () => {
    estilo();
    glifo();
    publicarHueco();
    // En modo fórmula la clase apaga todo el contenido del plano salvo lo marcado como
    // `lmath-sobre-panel`. Es una regla de estilos y no una lista: un chip nuevo nace ya apagado.
    wrap.toggleClass("lmath-modo-formula", enModoFormula());
  };
  sincronizar();
  return sincronizar;
}
