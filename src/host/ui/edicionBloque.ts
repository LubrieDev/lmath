// El acceso al código del bloque en táctil. El botón `</>` de Obsidian aparece al pasar el ratón,
// así que en el móvil no existe, y los lienzos se quedan los toques (`touch-action:none`): sin
// este chip, un bloque renderizado en el teléfono no tendría forma de llegar a su fuente.

import { MarkdownView, type MarkdownPostProcessorContext } from "obsidian";

import { ladoIcono, MARGEN_FLOTANTE } from "./reparto";
import { ponerTooltip, montarIcono } from "./controles";
import { t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";

/**
 * Chip ✎ en la esquina superior izquierda. Solo en táctil: con ratón basta el `</>` de Obsidian.
 * Va apartado de los demás chips porque no actúa dentro del bloque sino que sale al código, y es
 * la única esquina despejada con la fórmula abierta.
 *
 * `contenedor` es el elemento con el que `getSectionInfo` localiza el bloque en el fichero.
 */
export function montarChipEditar(
  plugin: PluginConAjustes,
  wrap: HTMLElement,
  contenedor: HTMLElement,
  ctx: MarkdownPostProcessorContext,
  lado: number
): HTMLElement {
  // `lmath-sobre-panel`: sobrevive al modo fórmula, donde corregir lo escrito sigue teniendo sentido.
  const btn = wrap.createDiv({ cls: "lmath-sobre-panel" });
  ponerTooltip(btn, t().botones.editarBloque);
  btn.style.cssText =
    `position:absolute; top:6px; left:${MARGEN_FLOTANTE}px; ` +
    `width:${lado}px; height:${lado}px; ` +
    "z-index:7;";
  btn.toggleClass("lmath-chip", true);
  montarIcono(btn, "editar", ladoIcono(lado));
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    irAlCodigoDelBloque(plugin, contenedor, ctx);
  });
  return btn;
}

/**
 * Lleva el cursor al código de este bloque, como el `</>` de Obsidian en escritorio:
 *
 *  1. `getSectionInfo` da las líneas; es null fuera de un fichero editable (vista previa,
 *     embebido, canvas), y ahí no se hace nada.
 *  2. La vista activa tiene que ser del mismo fichero: si no, el chip de un bloque embebido
 *     movería el cursor de otra nota.
 *  3. En lectura no hay cursor: primero se pasa a edición y el salto se hace después.
 *
 * El cursor cae al final del cuerpo, nunca en las vallas, así que en Live Preview el bloque se
 * abre mostrando su fuente.
 */
export function irAlCodigoDelBloque(
  plugin: PluginConAjustes,
  el: HTMLElement,
  ctx: MarkdownPostProcessorContext
): void {
  const seccion = ctx.getSectionInfo(el);
  if (!seccion) return;

  const vista = plugin.app.workspace.getActiveViewOfType(MarkdownView);
  if (!vista || vista.file?.path !== ctx.sourcePath) return;

  /**
   * Final del cuerpo: `lineEnd` es la valla de cierre (se comprueba). Con el bloque vacío no hay
   * línea de cuerpo y se cae al comienzo del hueco.
   */
  const finDelCuerpo = (): { line: number; ch: number } => {
    const editor = vista.editor;
    const esValla = (n: number) => editor.getLine(n)?.trimStart().startsWith("```") ?? false;
    const ultima = esValla(seccion.lineEnd) ? seccion.lineEnd - 1 : seccion.lineEnd;
    if (ultima <= seccion.lineStart) return { line: seccion.lineStart + 1, ch: 0 };
    return { line: ultima, ch: editor.getLine(ultima).length };
  };

  const irAlBloque = () => {
    const destino = finDelCuerpo();
    vista.editor.setCursor(destino);
    // Tras cambiar de modo el bloque puede haber quedado fuera de pantalla, y en el móvil sube el
    // teclado.
    vista.editor.scrollIntoView({ from: destino, to: destino }, true);
    vista.editor.focus();
  };

  if (vista.getMode() === "preview") {
    // El editor no está listo hasta que la vista se reconstruye: el salto va en el `then`.
    void vista.setState({ ...vista.getState(), mode: "source" }, { history: false })
      .then(irAlBloque);
  } else {
    irAlBloque();
  }
}
