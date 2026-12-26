import type { MarkdownRenderChild, MarkdownPostProcessorContext } from "obsidian";
import type { Motor } from "../contexto";
import type { BloqueVector } from "../../vector/bloqueVector";
import { bloqueVectorALatex, etiquetaEntradaALatex } from "../../vector/latexVector";
import type { Parametro } from "../../engine/parsing/parametros";
import { montarCajaMandos } from "./deslizador";
import { t } from "../../i18n";
import { alCambiarReparto, type Reparto } from "./reparto";
import { crearScrollerLatex } from "./scrollerLatex";
import { crearMenuDesplegable, cerrarMenuAlPulsarFuera } from "./menu";
import { estiloBotonPanel, estiloBotonOpciones } from "./estilos";
import { ponerTooltip, montarIcono, montarEtiquetaMath, crearBotonOpciones, iconoBotonOpciones } from "./controles";

export function montarPanelVector(
  motor: Motor, contenedor: HTMLElement, ctx: MarkdownPostProcessorContext,
  limpieza: MarkdownRenderChild, reparto: Reparto, bloque: BloqueVector
): Promise<void> {
  const formulas = bloqueVectorALatex(bloque);
  const glifos = bloque.entradas.length
    ? bloque.entradas.map((e, i) => e.tipo === "libre" ? formulas[i] : etiquetaEntradaALatex(e)) : ["\\vec{v}"];
  return montarPanelFormulas(motor, contenedor, ctx, limpieza, reparto, { formulas, glifos });
}

/** Select written entries, without changing the drawing or doing mathematics.
 * Reuse the operator panels' menu, chrome, scroller and responsive "both" rule.
 * Entries have stable indices: equal formulas are still distinct written lines. */
export async function montarPanelFormulas(
  motor: Motor, contenedor: HTMLElement, ctx: MarkdownPostProcessorContext,
  limpieza: MarkdownRenderChild, reparto: Reparto,
  { formulas, glifos, mandos, ficha }: {
    readonly formulas: readonly string[]; readonly glifos: readonly string[];
    readonly mandos?: { parametros: readonly Parametro[]; alCambiar: (nombre: string, valor: number) => void };
    /** Recibe el hueco del panel para llenarlo por su cuenta, en lugar de componer `formulas`. */
    readonly ficha?: (hueco: HTMLElement) => void;
  },
): Promise<void> {
  reparto.sinBarra = ficha !== undefined && !mandos?.parametros.length;
  const { panelLatex, zona, renderLatex } = crearScrollerLatex(motor.plugin, contenedor, ctx, limpieza, reparto);
  const cajaMandos = mandos?.parametros.length
    ? montarCajaMandos(motor.plugin, panelLatex, mandos.parametros, ctx, mandos.alCambiar) : null;
  const { barra, menu, caja, itemEstilo } = crearMenuDesplegable(panelLatex);
  // A long list scrolls inside the usual dropdown, never stretches the block.
  menu.style.bottom = "8px";
  caja.setCssStyles({ minHeight: "0", maxWidth: "calc(100% - 16px)", overflowY: "auto", overflowX: "hidden" });
  menu.setAttribute("role", "menu");
  if (reparto.sinBarra) barra.setCssStyles({ display: "none" });

  let vista: number | "ambas" = 0, abierto = false, cerrado = false, enMandos = false;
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
  const btnMandos = cajaMandos ? barra.createDiv() : null;
  if (btnMandos) {
    btnMandos.setAttribute("role", "button");
    ponerTooltip(btnMandos, t().botones.parametros);
    montarIcono(btnMandos, "sliders", 16);
  }
  const verMandos = (si: boolean) => {
    enMandos = si;
    zona.setCssStyles({ display: si ? "none" : "flex" });
    cajaMandos?.setCssStyles({ display: si ? "flex" : "none" });
  };
  const opciones = formulas.length > 1 ? crearBotonOpciones(barra, t().vector.vistas.opciones) : null;
  opciones?.setAttribute("role", "button");
  opciones?.setAttribute("aria-haspopup", "menu");
  const vecinos = [btnMandos, opciones].filter(Boolean).length;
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
    estiloBotonPanel(principal, !enMandos && vista === 0);
    if (btnMandos) estiloBotonOpciones(btnMandos, enMandos);
    principal.setAttribute("aria-pressed", String(!enMandos && vista === 0));
    principal.setCssStyles({ maxWidth: vecinos ? `calc(100% - ${12 + 36 * vecinos}px)` : "100%", overflow: "hidden" });
    if (opciones) {
      estiloBotonOpciones(opciones, abierto || (!enMandos && vista !== 0));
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
    vista = seleccion; abierto = false; verMandos(false); sincronizar();
    if (cambia) await renderLatex(vista === "ambas" ? formulas : formulas[vista]);
  };
  pulsable(principal, () => { void elegir(0); });
  if (btnMandos) pulsable(btnMandos, () => { abierto = false; verMandos(!enMandos); sincronizar(); });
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
  if (ficha) ficha(zona);
  else await renderLatex(formulas[0]);
}
