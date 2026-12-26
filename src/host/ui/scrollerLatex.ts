// El panel de fórmula con scroll y fades, compartido por los bloques que muestran una fórmula.

import {
  MarkdownRenderChild,
  MarkdownRenderer,
  type MarkdownPostProcessorContext,
} from "obsidian";

import {
  PAD_SUP_PANEL, PAD_LADO_PANEL, HUECO_TARJETAS,
  ALTO_TARJETA, ALTO_TARJETA_MAX, pieDelBoton, aplicarCajaPanel,
  type Reparto,
} from "./reparto";
import type { PluginConAjustes } from "../ajustes";
import { conLimitesDebajo } from "./limitesDebajo";

// Estilo de una tarjeta de fórmula: "enmarcado" (caja redondeada, la que usa el panel: una
// expresión = una tarjeta) o "plano" (sin recuadro, llena el hueco).
export type EstiloTarjeta = "plano" | "enmarcado";

/**
 * Crea el panel de fórmulas: un contenedor con una o varias áreas de scroll horizontal, cada una
 * con su overlay de fade en los bordes. El overlay es hermano del área, no hijo: un elemento
 * absolute dentro de un scroller se desplazaría con el contenido.
 *
 * Una expresión = una tarjeta: `renderLatex` crea un área independiente por fórmula, con su
 * propia scrollbar, fades, centrado, rueda y observador de tamaño. Con varias (vista «ambas») se
 * apilan en columna y se desplaza una sin mover la otra.
 */
export function crearScrollerLatex(
  plugin: PluginConAjustes,
  contenedor: HTMLElement,
  ctx: MarkdownPostProcessorContext,
  limpieza: MarkdownRenderChild,
  reparto: Reparto
): {
  panelLatex: HTMLElement;
  /** La caja de las tarjetas, para apagarla cuando el panel enseña otra vista (los mandos). */
  zona: HTMLElement;
  renderLatex: (latex: string | readonly string[]) => Promise<void>;
} {
  // Las constantes de layout (`ui/reparto`) se derivan entre sí para que una tarjeta única case
  // exactamente con una ranura del par «ambas».
  const panelLatex = contenedor.createDiv({ cls: "lmath-latex" });
  reparto.panel = panelLatex;
  aplicarCajaPanel(reparto);

  // Aloja las áreas de scroll y `renderLatex` la reconstruye en cada cambio de vista. Es hermana
  // de la barra de toggle, así que vaciarla no borra la barra.
  const zona = panelLatex.createDiv();
  // Sin overflow propio: cada tarjeta tiene su scroll vertical interno.
  zona.setCssStyles({
    position: "absolute", inset: "0", display: "flex", flexDirection: "column", boxSizing: "border-box",
  });

  // KaTeX puede dejar 1–2px de desbordamiento sub-pixel aunque la fórmula quepa.
  const TOLERANCIA_SCROLL = 3;
  /** Por debajo, unos 14 px, la fórmula deja de leerse bien y es mejor desplazarla. */
  const ESCALA_MINIMA = 0.58;

  // En el panel flotante la tarjeta llena la columna (el panel es sitio dedicado a la fórmula);
  // en columnas, el alto de ranura mantiene la misma presentación entre bloques. Llenar reutiliza
  // el reparto de «ambas» (`flex:1 1 0`), y al ser una función, girar el teléfono lo resuelve el
  // siguiente refresco sin reconstruir tarjetas.
  let formulasVisibles = 1;
  const tarjetasLlenan = () => formulasVisibles > 1 || reparto.estrecho || reparto.ficha === true;
  // Cuando las tarjetas llenan, la zona reserva arriba la barra de toggle; con una sola en
  // columnas, el alto de ranura ya la mantiene lejos.
  const aplicarGeometriaZona = () => {
    const llenan = tarjetasLlenan();
    const pie = reparto.estrecho && !reparto.ficha ? PAD_LADO_PANEL : pieDelBoton(reparto.ladoChip);
    zona.style.padding = llenan
      ? `${reparto.sinBarra ? PAD_LADO_PANEL : PAD_SUP_PANEL}px ${PAD_LADO_PANEL}px ${pie}px ${PAD_LADO_PANEL}px`
      : `${PAD_LADO_PANEL}px`;
    zona.style.gap = `${HUECO_TARJETAS}px`;
    zona.style.justifyContent = llenan ? "flex-start" : "center";
  };
  aplicarGeometriaZona();
  // La zona está a `inset:0`: cambia de tamaño exactamente cuando lo hace el panel. Su padding no
  // altera su caja, así que reaplicarlo aquí no se realimenta.
  const observadorZona = new ResizeObserver(() => aplicarGeometriaZona());
  observadorZona.observe(zona);
  limpieza.register(() => observadorZona.disconnect());

  // Un área de scroll horizontal autónoma dentro de `padre`. "enmarcado" la envuelve en una caja
  // con `--lmath-tarjeta`, que es también el color de los fades laterales: los dos se mueven
  // juntos. `compartirAlto` (layout, no aspecto): con true la tarjeta reparte la columna sin
  // crecer; con false arranca en `ALTO_TARJETA` y crece con el contenido hasta `ALTO_TARJETA_MAX`.
  // `soltar` retira sus oyentes globales.
  const crearArea = (
    padre: HTMLElement,
    estilo: EstiloTarjeta,
    compartirAlto: boolean
  ): { area: HTMLElement; actualizarFade: () => void; soltar: () => void } => {
    const enmarcado = estilo === "enmarcado";
    // Reparte la columna con varias tarjetas y siempre en flotante. Es una función: cruzar el
    // umbral de ancho cambia el comportamiento sin reconstruir nada.
    const llenar = () => compartirAlto || reparto.estrecho;
    const flexMarco = llenar()
      ? "flex:1 1 0;"
      : `flex:0 0 auto; height:${ALTO_TARJETA}px;`;
    const marco = padre.createDiv();
    marco.style.cssText =
      "position:relative; overflow:hidden; min-height:0; " + flexMarco +
      (enmarcado
        ? " border:1px solid var(--lmath-borde-tarjeta); " +
          "border-radius:var(--lmath-formula-tarjeta-radio); " +
          "background:var(--lmath-tarjeta);"
        : "");

    // Centra la fórmula si cabe y la deja recorrible si desborda (`safe center`). Llena el marco,
    // que siempre tiene alto definido, así que el interior es idéntico con una o varias tarjetas.
    const area = marco.createDiv({ cls: "lmath-latex" });
    // `safe center` también en vertical: si desborda a lo alto, el inicio queda alcanzable.
    area.style.cssText =
      "width:100%; height:100%; box-sizing:border-box; " +
      `padding:${enmarcado ? (compartirAlto ? "1px 16px" : "8px 16px") : "24px"}; ` +
      "display:flex; align-items:safe center; justify-content:safe center; " +
      "overflow-x:hidden; overflow-y:hidden;";
    // `--lmath-scrollbar` es la `scrollbar-color` completa (barra y carril), por tema.
    area.setCssStyles({ scrollbarWidth: "thin", scrollbarColor: "var(--lmath-scrollbar)" });

    // Hermano del área, ceñido al marco redondeado con el mismo recorte.
    const fadeOverlay = marco.createDiv();
    fadeOverlay.style.cssText =
      "position:absolute; inset:0; pointer-events:none; overflow:hidden; " +
      (enmarcado ? "border-radius:var(--lmath-formula-tarjeta-radio);" : "");
    const fadeColor = "var(--lmath-tarjeta)";
    const fadeIzq = fadeOverlay.createDiv();
    fadeIzq.style.cssText =
      "position:absolute; top:0; bottom:0; left:0; width:32px; opacity:0; " +
      "transition:opacity var(--lmath-duracion) ease; " +
      `background:linear-gradient(to right, ${fadeColor}, transparent);`;
    const fadeDer = fadeOverlay.createDiv();
    fadeDer.style.cssText =
      "position:absolute; top:0; bottom:0; right:0; width:32px; opacity:0; " +
      "transition:opacity var(--lmath-duracion) ease; " +
      `background:linear-gradient(to left, ${fadeColor}, transparent);`;

    const actualizarFade = () => {
      const max = area.scrollWidth - area.clientWidth;
      const desborda = max > TOLERANCIA_SCROLL;
      // La barra horizontal consume alto, no ancho: alternar overflow-x no provoca oscilación.
      area.style.overflowX = desborda ? "auto" : "hidden";
      area.tabIndex = desborda || area.scrollHeight - area.clientHeight > TOLERANCIA_SCROLL ? 0 : -1;
      const sl = area.scrollLeft;
      fadeIzq.style.opacity = desborda && sl > 0 ? "1" : "0";
      fadeDer.style.opacity = desborda && sl < max - 1 ? "1" : "0";
    };
    area.addEventListener("scroll", actualizarFade);

    // La tarjeta única se queda en `ALTO_TARJETA` mientras la fórmula cabe y solo crece cuando el
    // contenido lo supera; si ni el techo alcanza, gana scroll vertical. Las del par no crecen.
    const alturaNecesaria = () => ((area.firstElementChild as HTMLElement | null)?.scrollHeight ?? 0) + (enmarcado ? 16 : 48) + 2;
    // Antes que una barra, una letra menor. Varias pasadas: el relleno del área no encoge con ella.
    const ajustarLetra = () => {
      area.setCssStyles({ fontSize: "" });
      let escala = 1;
      for (let pasada = 0; pasada < 4 && escala > ESCALA_MINIMA; pasada++) {
        const libre = llenar() ? area.clientHeight : ALTO_TARJETA_MAX, necesario = alturaNecesaria();
        const aLoAncho = area.scrollWidth - area.clientWidth > TOLERANCIA_SCROLL ? area.clientWidth / area.scrollWidth : 1;
        const aLoAlto = libre > 0 && necesario - libre > TOLERANCIA_SCROLL ? libre / necesario : 1;
        const cabe = Math.min(aLoAncho, aLoAlto);
        if (cabe >= 1) break;
        escala = Math.max(ESCALA_MINIMA, escala * cabe);
        area.setCssStyles({ fontSize: `calc(var(--lmath-texto-formula) * ${escala.toFixed(3)})` });
      }
    };
    const ajustarAlto = () => {
      if (llenar()) {
        // El alto lo pone el flex. Se borra el alto en línea de la otra rama, o al girar a
        // flotante la tarjeta quedaría clavada en el alto de ranura.
        marco.setCssStyles({ flex: "1 1 0", height: "" });
      } else {
        marco.setCssStyles({ flex: "0 0 auto" });
        // Se mide el alto intrínseco del hijo, no `area.scrollHeight`: este nunca baja de
        // `clientHeight`, así que fijar el alto del marco realimentaba la medición y la tarjeta
        // se atascaba en el techo. El hijo no se estira (`safe center`), así que su medida es
        // estable y el crecimiento, reversible.
        const necesario = alturaNecesaria();
        const alto = necesario > ALTO_TARJETA + TOLERANCIA_SCROLL
          ? Math.min(ALTO_TARJETA_MAX, necesario)   // supera el mínimo → altura dinámica
          : ALTO_TARJETA;                           // cabe → se queda en el mínimo
        marco.style.height = `${alto}px`;
      }
      area.style.overflowY =
        area.scrollHeight - area.clientHeight > TOLERANCIA_SCROLL ? "auto" : "hidden";
    };
    // Refresco completo para el render inicial y los cambios de tamaño; el scroll solo actualiza
    // los fades (el tamaño no cambia).
    const refrescar = () => { ajustarLetra(); ajustarAlto(); actualizarFade(); };

    // La rueda recorre el ancho siempre que la fórmula desborde en X, aunque también sea alta.
    // Sin desbordamiento horizontal se conserva el scroll vertical nativo.
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return; // conservar zoom y gestos de pellizco
      if (area.scrollWidth - area.clientWidth <= TOLERANCIA_SCROLL) return;
      // No sumar ejes opuestos de un trackpad: podrían anularse y parecer inmóviles.
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta === 0) return;
      const unidad = e.deltaMode === 1
        ? parseFloat(window.getComputedStyle(area).fontSize) || 16
        : e.deltaMode === 2 ? area.clientWidth : 1;
      e.preventDefault();
      const desplazamiento = delta * unidad;
      area.scrollLeft += Math.max(-40, Math.min(40, desplazamiento));
    };
    area.addEventListener("wheel", onWheel, { passive: false });

    // El layout de KaTeX no está medido hasta el siguiente frame, y sus fuentes asíncronas
    // reajustan el ancho real.
    window.addEventListener("resize", refrescar);
    // Medir dentro de la entrega del observador realimenta el mismo layout (sobre todo al montar
    // varias tarjetas en estrecho): se agrupa al siguiente frame.
    let frameMedicion: number | null = null;
    let soltada = false;
    const observador = new ResizeObserver(() => {
      if (soltada || frameMedicion !== null) return;
      frameMedicion = window.requestAnimationFrame(() => {
        frameMedicion = null;
        if (!soltada) refrescar();
      });
    });
    observador.observe(area);
    const soltar = () => {
      soltada = true;
      if (frameMedicion !== null) window.cancelAnimationFrame(frameMedicion);
      frameMedicion = null;
      window.removeEventListener("resize", refrescar);
      observador.disconnect();
    };
    return { area, actualizarFade: refrescar, soltar };
  };

  // Se sueltan al re-renderizar o al destruir el bloque.
  let soltarAreas: () => void = () => {};
  let version = 0;
  let destruido = false;
  limpieza.register(() => {
    destruido = true;
    version++;
    soltarAreas();
  });

  // Suelta las áreas previas y crea una tarjeta enmarcada por fórmula. La zona reserva siempre
  // los mismos márgenes, así una sola fórmula queda colocada igual en todos los bloques.
  const renderLatex = async (latex: string | readonly string[]) => {
    if (destruido) return;
    const actual = ++version;
    soltarAreas();
    zona.empty();
    const formulas = typeof latex === "string" ? [latex] : latex;
    const compartirAlto = formulas.length > 1;
    // La geometría de la zona depende de cuántas fórmulas hay (se sabe aquí) y del reparto (que
    // puede cambiar después, al girar).
    formulasVisibles = formulas.length;
    reparto.formulas = formulas;
    aplicarGeometriaZona();

    const areas: Array<{ area: HTMLElement; actualizarFade: () => void }> = [];
    const disposers: Array<() => void> = [];
    let frame: number | null = null;
    const soltar = () => {
      disposers.splice(0).forEach((d) => d());
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
    };
    // Antes del primer await: otra vista o la descarga del bloque pueden llegar mientras
    // MarkdownRenderer trabaja.
    soltarAreas = soltar;
    try {
      for (const formula of formulas) {
        const a = crearArea(zona, "enmarcado", compartirAlto);
        areas.push(a);
        disposers.push(a.soltar);
        await MarkdownRenderer.render(
          plugin.app, "$$" + conLimitesDebajo(formula) + "$$", a.area, ctx.sourcePath, limpieza
        );
        if (actual !== version) return;
        a.area.scrollLeft = 0;
        // Keep the supplied LaTeX intact. Overflow belongs to the scroll area;
        // pane width must never introduce additional rows into an expression.
      }
    } catch (error) {
      soltar();
      throw error;
    }
    // Tras medir el layout se centra el scroll vertical: una fórmula que desborda a lo alto se ve
    // centrada en vez de arrancar pegada arriba.
    frame = window.requestAnimationFrame(() => {
      frame = null;
      if (actual !== version) return;
      areas.forEach((a) => {
        a.actualizarFade();
        const maxY = a.area.scrollHeight - a.area.clientHeight;
        if (maxY > TOLERANCIA_SCROLL) a.area.scrollTop = maxY / 2;
      });
    });
  };

  return { panelLatex, zona, renderLatex };
}
