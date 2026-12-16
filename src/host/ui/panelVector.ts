import type { MarkdownRenderChild, MarkdownPostProcessorContext } from "obsidian";
import type { Motor } from "../contexto";
import type { BloqueVector } from "../../vector/bloqueVector";
import { bloqueVectorALatex, etiquetaEntradaALatex } from "../../vector/latexVector";
import { t } from "../../i18n";
import { alCambiarReparto, type Reparto } from "./reparto";
import { crearScrollerLatex } from "./scrollerLatex";
import { crearMenuDesplegable, cerrarMenuAlPulsarFuera } from "./menu";
import { estiloBotonPanel, estiloBotonOpciones } from "./estilos";
import { ponerTooltip, montarEtiquetaMath, crearBotonOpciones, iconoBotonOpciones } from "./controles";

/** Select written entries, without changing the drawing or doing mathematics.
 * Reuse the operator panels' menu, chrome, scroller and responsive "both" rule.
 * Entries have stable indices: equal formulas are still distinct written lines. */
export async function montarPanelVector(
  motor: Motor, contenedor: HTMLElement, ctx: MarkdownPostProcessorContext,
  limpieza: MarkdownRenderChild, reparto: Reparto, bloque: BloqueVector
): Promise<void> {
  const formulas = bloqueVectorALatex(bloque);
  const glifos = bloque.entradas.length
    ? bloque.entradas.map((e, i) => e.tipo === "libre" ? formulas[i] : etiquetaEntradaALatex(e)) : ["\\vec{v}"];
  const { panelLatex, renderLatex } = crearScrollerLatex(motor.plugin, contenedor, ctx, limpieza, reparto);
  const { barra, menu, caja, itemEstilo } = crearMenuDesplegable(panelLatex);
  // A long list scrolls inside the usual dropdown, never stretches the block.
  menu.style.bottom = "8px";
  caja.setCssStyles({ minHeight: "0", maxWidth: "calc(100% - 16px)", overflowY: "auto", overflowX: "hidden" });
  menu.setAttribute("role", "menu");

  let vista: number | "ambas" = 0, abierto = false, cerrado = false;
  limpieza.register(() => { cerrado = true; });
  const pulsable = (el: HTMLElement, accion: () => void) => {
    el.tabIndex = 0;
    el.addEventListener("click", accion);
    el.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); accion(); }
    });
  };
  const principal = barra.createDiv();
  principal.setAttribute("role", "button");
  ponerTooltip(principal, t().botones.original);
  montarEtiquetaMath(motor.plugin, principal, glifos[0], ctx);
  const opciones = formulas.length > 1 ? crearBotonOpciones(barra, t().vector.vistas.opciones) : null;
  opciones?.setAttribute("role", "button");
  opciones?.setAttribute("aria-haspopup", "menu");
  const entradas: Array<{ el: HTMLElement; vista: number | "ambas" }> = [];
  const agregar = (seleccion: number | "ambas", tex: string, etiqueta: string) => {
    const el = caja.createDiv();
    el.setAttribute("role", "menuitemradio");
    ponerTooltip(el, etiqueta);
    montarEtiquetaMath(motor.plugin, el, tex, ctx);
    entradas.push({ el, vista: seleccion });
    pulsable(el, () => {
      if (cerrado || (seleccion === "ambas" && reparto.estrecho)) return;
      void elegir(seleccion);
    });
  };
  for (let i = 1; i < formulas.length; i++) agregar(i, glifos[i], t().botones.verFormula);
  if (formulas.length === 2)
    agregar("ambas", `\\begin{matrix}${glifos[0]}\\\\${glifos[1]}\\end{matrix}`, t().vector.vistas.ambas);

  const sincronizar = () => {
    if (cerrado) return;
    estiloBotonPanel(principal, vista === 0);
    principal.setAttribute("aria-pressed", String(vista === 0));
    principal.setCssStyles({ maxWidth: "calc(100% - 48px)", overflow: "hidden" });
    if (opciones) {
      estiloBotonOpciones(opciones, abierto || vista !== 0);
      iconoBotonOpciones(opciones, abierto, t().vector.vistas.opciones);
      opciones.setAttribute("aria-expanded", String(abierto));
    }
    entradas.forEach(item => {
      itemEstilo(item.el, item.vista !== vista);
      item.el.setAttribute("aria-checked", String(item.vista === vista));
      item.el.style.display = item.vista === "ambas" && reparto.estrecho ? "none" : "";
      item.el.setCssStyles({ flexShrink: "0", maxWidth: "100%", boxSizing: "border-box", overflowX: "auto" });
    });
    menu.style.display = abierto ? "flex" : "none";
  };
  const elegir = async (seleccion: number | "ambas") => {
    if (cerrado) return;
    const cambia = vista !== seleccion;
    vista = seleccion; abierto = false; sincronizar();
    if (cambia) await renderLatex(vista === "ambas" ? formulas : formulas[vista]);
  };
  pulsable(principal, () => { void elegir(0); });
  if (opciones) pulsable(opciones, () => {
    if (cerrado) return;
    abierto = !abierto; sincronizar();
  });
  const cerrar = () => { abierto = false; sincronizar(); };
  panelLatex.addEventListener("keydown", e => {
    if (e.key === "Escape" && abierto) { e.preventDefault(); cerrar(); opciones?.focus(); }
  });
  if (opciones) cerrarMenuAlPulsarFuera(barra, caja, limpieza, cerrar);
  alCambiarReparto(reparto, () => {
    if (cerrado) return;
    if (reparto.estrecho && vista === "ambas") void elegir(0);
    else sincronizar();
  });
  sincronizar();
  await renderLatex(formulas[0]);
}
