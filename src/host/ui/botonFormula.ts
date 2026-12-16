// El botón que abre el panel de fórmula en el reparto FLOTANTE, donde el bloque es el plano y la
// fórmula una tarjeta encima. En el reparto por columnas se esconde. Un solo botón para todos los
// bloques; lo que se cierra al pulsarlo lo decide cada bloque, aquí solo se monta y se dibuja.

import { MarkdownRenderChild, type MarkdownPostProcessorContext } from "obsidian";

import { MARGEN_FLOTANTE, ladoIcono, type Reparto } from "./reparto";
import { ponerTooltip, montarIcono, montarEtiquetaMath } from "./controles";
import { t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";

/**
 * Monta el botón y devuelve su `sincronizar`, que el bloque llama cada vez que cambia el reparto o
 * el estado del panel.
 *
 * Va abajo a la izquierda, donde llega el pulgar y no se mueve según haya ⓘ o no. Comparte la
 * esquina con el ⌖ y los puntos de color, por eso publica `--lmath-hueco-formula`. Muestra lo que
 * hará: `f(x)` cuando abrirá, ✕ cuando cerrará.
 */
export function montarBotonFormula(
  plugin: PluginConAjustes,
  wrap: HTMLElement,
  ctx: MarkdownPostProcessorContext,
  reparto: Reparto,
  alPulsar: () => void,
  glifoFormula = "f(x)"
): () => void {
  const lado = reparto.ladoChip;
  // `lmath-sobre-panel`: es el interruptor entre las dos caras del bloque, así que sobrevive al modo fórmula.
  const boton = wrap.createDiv({ cls: "lmath-sobre-panel" });

  const enModoFormula = () => reparto.estrecho && reparto.abierto && !!reparto.panelCompleto;

  const estilo = () => {
    boton.style.cssText =
      `position:absolute; bottom:${MARGEN_FLOTANTE}px; left:${MARGEN_FLOTANTE}px; ` +
      `height:${lado}px; min-width:${lado}px; padding:0 8px; box-sizing:border-box; ` +
      // `display` va aquí: esta función escribe todo el estilo de una vez y una visibilidad puesta
      // desde fuera se perdería en el siguiente repintado.
      `display:${reparto.estrecho ? "flex" : "none"}; ` +
      "z-index:7;";
    boton.toggleClass("lmath-boton-barra", true);
    boton.toggleClass("lmath-activo", reparto.abierto);
  };

  // El glifo solo se repinta cuando cambia: la etiqueta pasa por MarkdownRenderer.
  //
  // Con el panel a pantalla el botón cambia de modo, no cierra nada, así que el glifo es el
  // destino (el plano) y no una ✕. Con la tarjeta flotante sí hay algo encima y la ✕ es exacta.
  const glifo = () => {
    const nombre = !reparto.abierto ? "formula" : enModoFormula() ? "plano" : "cerrar";
    if (boton.dataset.glifo === nombre) return;
    boton.dataset.glifo = nombre;
    boton.empty();
    if (nombre === "formula") montarEtiquetaMath(plugin, boton, glifoFormula, ctx);
    else montarIcono(boton, nombre === "plano" ? "cartesian_plane" : "cerrar", ladoIcono(lado));
    ponerTooltip(boton, nombre === "formula"
      ? t().botones.verFormula
      : nombre === "plano" ? t().botones.verPlano : t().botones.cerrarFormula);
  };

  // El ancho se MIDE: la etiqueta llega después (KaTeX) y en _vector cambia con la entrada.
  // Oculto (reparto por columnas) mide 0 y el hueco desaparece.
  const medida = new ResizeObserver(() => {
    const ancho = boton.offsetWidth;
    wrap.setCssProps({ "--lmath-hueco-formula": ancho ? `${ancho + 6}px` : "0px" });
  });
  medida.observe(boton, { box: "border-box" });
  const vida = new MarkdownRenderChild(boton);
  vida.register(() => medida.disconnect());
  ctx.addChild(vida);

  boton.addEventListener("click", (e) => {
    e.stopPropagation();
    alPulsar();
  });

  const sincronizar = () => {
    estilo();
    glifo();
    // En modo fórmula la clase apaga todo el contenido del plano salvo lo marcado como
    // `lmath-sobre-panel`. Es una regla de estilos y no una lista: un chip nuevo nace ya apagado.
    wrap.toggleClass("lmath-modo-formula", enModoFormula());
  };
  sincronizar();
  return sincronizar;
}
