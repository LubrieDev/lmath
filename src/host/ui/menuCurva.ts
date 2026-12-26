import type { MarkdownPostProcessorContext, MarkdownRenderChild } from "obsidian";
import type { PluginConAjustes } from "../ajustes";
import { t } from "../../i18n";
import { escribirDesdeMenu, olvidarMenu, recuperarEstado, type MenuAbierto } from "../estadoBloque";
import { montarIcono, pintarLineaPanel } from "./controles";
import { MARGEN_FLOTANTE } from "./reparto";

export interface OpcionCurva {
  readonly texto: string;
  /** Ya está pedida en el bloque: elegirla la quita. */
  readonly marcada: boolean;
  readonly accion: () => void;
  /** Lleva a otra lista del mismo menú en vez de escribir en la nota. */
  readonly rama?: boolean;
}

export interface MenuCurva {
  readonly abrir: (x: number, y: number, opciones: readonly OpcionCurva[]) => void;
  readonly cerrar: () => void;
  /** El botón que lo abre también lo cierra. */
  readonly colgarDe: (boton: HTMLElement, abrir: () => void) => void;
  /** Cómo volver a abrirlo si el bloque se rehízo por una opción suya. */
  readonly alRehacer: (abrir: (x: number, y: number) => void) => void;
}

const SEPARACION = 10;
/** Lo que tarda como mucho el bloque en rehacerse: hasta entonces sus opciones son las de antes. */
const ESPERA_ESCRITURA_MS = 700;

/** El menú que se abre al pulsar una curva, junto al punto pulsado y siempre dentro del plano. */
export function montarMenuCurva(
  plugin: PluginConAjustes, wrap: HTMLElement, lienzo: HTMLElement,
  ctx: MarkdownPostProcessorContext, limpieza: MarkdownRenderChild, source: string,
  { titulo = t().menuCurva.titulo, clase = "", clave = "curva" } = {},
): MenuCurva {
  const caja = wrap.createDiv({ cls: `lmath-menu lmath-menu-curva ${clase}`.trim(), attr: { role: "menu", tabindex: "-1" } });
  caja.setAttr("aria-label", titulo);
  let abierto = false, origen = { x: 0, y: 0 }, duenno: HTMLElement | null = null;
  /** Dónde estaba el menú que acaba de cerrar esta misma pulsación: repetirla ahí no lo reabre. */
  let cerradoEn: { readonly x: number; readonly y: number } | null = null;
  let rama: number | null = null, ocupado = 0;

  const cerrar = () => {
    if (!abierto) return;
    const teniaFoco = caja.contains(caja.doc.activeElement);
    abierto = false;
    olvidarMenu(ctx.sourcePath, source);
    caja.removeClass("lmath-abierto");
    duenno?.setAttr("aria-expanded", "false");
    if (teniaFoco) lienzo.focus({ preventScroll: true });
  };
  const colocar = () => {
    const tope = (v: number, max: number) => Math.max(MARGEN_FLOTANTE, Math.min(v, max - MARGEN_FLOTANTE));
    const { offsetWidth: w, offsetHeight: h } = caja;
    const derecha = origen.x + SEPARACION + w <= wrap.clientWidth - MARGEN_FLOTANTE;
    caja.setCssStyles({
      left: `${tope(derecha ? origen.x + SEPARACION : origen.x - SEPARACION - w, wrap.clientWidth - w)}px`,
      top: `${tope(origen.y - h / 2, wrap.clientHeight - h)}px`,
    });
  };
  const items = () => Array.from(caja.querySelectorAll<HTMLElement>(".lmath-menu-item"));

  caja.addEventListener("keydown", (e) => {
    const todos = items(), i = todos.indexOf(caja.doc.activeElement as HTMLElement);
    if (e.key === "Escape" || e.key === "Tab") cerrar();
    else if (e.key === "ArrowDown") todos[(i + 1) % todos.length]?.focus();
    else if (e.key === "ArrowUp") todos[(i <= 0 ? todos.length : i) - 1]?.focus();
    else if ((e.key === "Enter" || e.key === " ") && i >= 0) todos[i].click();
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  const alPulsarFuera = (e: Event) => {
    const donde = e.target as Node;
    cerradoEn = null;
    if (!abierto || caja.contains(donde) || duenno?.contains(donde)) return;
    if (lienzo.contains(donde)) cerradoEn = origen;
    cerrar();
  };
  const doc = wrap.doc;
  doc.addEventListener("pointerdown", alPulsarFuera, true);
  limpieza.register(() => doc.removeEventListener("pointerdown", alPulsarFuera, true));
  // Las fórmulas de las opciones se componen después de abrir y cambian el ancho.
  const medida = new ResizeObserver(() => { if (abierto) colocar(); });
  medida.observe(caja);
  limpieza.register(() => medida.disconnect());
  limpieza.register(() => wrap.win.clearTimeout(ocupado));

  const elegir = (o: OpcionCurva, i: number, conTeclado: boolean) => {
    if (o.rama) { o.accion(); rama = i; return; }
    if (ocupado) return;
    ocupado = wrap.win.setTimeout(() => { ocupado = 0; }, ESPERA_ESCRITURA_MS);
    escribirDesdeMenu({ clave, origen, rama, scroll: caja.scrollTop, foco: conTeclado ? i : null }, o.accion);
  };
  const volver = (previo: MenuAbierto, abrir: (x: number, y: number) => void) => {
    caja.addClass("lmath-sin-transicion");
    abrir(previo.origen.x, previo.origen.y);
    if (previo.rama !== null) items()[previo.rama]?.click();
    caja.scrollTop = previo.scroll;
    if (previo.foco !== null) items()[Math.min(previo.foco, items().length - 1)]?.focus({ preventScroll: true });
    wrap.win.requestAnimationFrame(() => caja.removeClass("lmath-sin-transicion"));
  };
  const alRehacer = (abrir: (x: number, y: number) => void) => {
    const cuadro = wrap.win.requestAnimationFrame(() => {
      const previo = recuperarEstado(ctx.sourcePath, source)?.menu;
      if (previo?.clave === clave && !abierto) volver(previo, abrir);
    });
    limpieza.register(() => wrap.win.cancelAnimationFrame(cuadro));
  };

  return {
    cerrar,
    alRehacer,
    colgarDe: (boton, abrir) => {
      duenno = boton;
      boton.setAttrs({ "aria-haspopup": "menu", "aria-expanded": "false" });
      boton.addEventListener("click", () => { if (abierto) cerrar(); else abrir(); });
      alRehacer(abrir);
    },
    abrir: (x, y, opciones) => {
      const repetida = cerradoEn !== null && Math.hypot(cerradoEn.x - x, cerradoEn.y - y) < 12;
      cerradoEn = null;
      if (repetida) return;
      caja.empty();
      rama = null;
      opciones.forEach((o, i) => {
        const item = caja.createDiv({
          cls: "lmath-menu-item", attr: { role: "menuitemcheckbox", "aria-checked": String(o.marcada), tabindex: "-1" },
        });
        const marca = item.createSpan({ cls: "lmath-menu-marca" });
        if (o.marcada) montarIcono(marca, "check", 13);
        pintarLineaPanel(plugin, item.createSpan(), o.texto, ctx.sourcePath, limpieza);
        item.addEventListener("click", (e) => { e.stopPropagation(); elegir(o, i, e.detail === 0); });
      });
      origen = { x, y };
      abierto = true;
      duenno?.setAttr("aria-expanded", "true");
      caja.addClass("lmath-abierto");
      colocar();
      const { activeElement, body } = caja.doc;
      if (!caja.hasClass("lmath-sin-transicion") || activeElement === body || !activeElement) caja.focus({ preventScroll: true });
    },
  };
}
