import type { MarkdownPostProcessorContext } from "obsidian";
import type { PluginConAjustes } from "../ajustes";
import { montarEtiquetaMath, montarIcono, ponerTooltip } from "../ui/controles";
import { CLASE_POPOVER_INFO, estiloChipInfo, estiloPopoverInfo, marcarChip, mostrarCuadroInfo } from "../ui/estilos";
import { ladoIcono } from "../ui/reparto";

/** `rotulo` y `prosa` son texto traducido; `tex` y `valor`, LaTeX. */
export interface Fila {
  readonly rotulo?: string; readonly tex?: string; readonly valor?: string; readonly prosa?: string;
  /** El valor va debajo del rótulo, a todo el ancho. */
  readonly apilada?: boolean;
}
export interface Seccion {
  readonly titulo?: string; readonly prosa?: string; readonly color: string | null; readonly filas: readonly Fila[];
  /** Empieza cerrada y se abre al pulsar su título. */
  readonly plegable?: boolean;
}

/** Escribe las secciones en `cuadro`; `desplegadas` recuerda cuáles abrió quien lee. */
export function pintarSecciones(
  plugin: PluginConAjustes, cuadro: HTMLElement, ctx: MarkdownPostProcessorContext, secciones: readonly Seccion[], desplegadas: Set<string>,
): void {
  const escribir = (el: HTMLElement, tex: string | undefined, prosa: string | undefined): void => {
    if (tex !== undefined) { montarEtiquetaMath(plugin, el, tex, ctx); return; }
    el.setAttr("dir", "auto");
    el.setText(prosa ?? "");
  };
  for (const s of secciones) {
    const clave = s.titulo ?? s.prosa ?? "";
    const bloque = s.plegable ? cuadro.createEl("details", { cls: "lmath-info-seccion" }) : cuadro.createDiv({ cls: "lmath-info-seccion" });
    const cab = s.plegable ? bloque.createEl("summary", { cls: "lmath-info-titulo" }) : bloque.createDiv({ cls: "lmath-info-titulo" });
    if (s.plegable) {
      const detalles = bloque as HTMLDetailsElement;
      detalles.open = desplegadas.has(clave);
      detalles.addEventListener("toggle", () => { if (detalles.open) desplegadas.add(clave); else desplegadas.delete(clave); });
    }
    if (s.color) cab.createSpan({ cls: "lmath-info-color" }).setCssProps({ "--lmath-color": s.color });
    escribir(cab.createSpan({ cls: "lmath-info-valor" }), s.titulo, s.prosa);
    for (const f of s.filas) {
      const fila = bloque.createDiv({ cls: `lmath-info-fila${f.apilada ? " lmath-info-apilada" : ""}` });
      escribir(fila.createSpan({ cls: "lmath-info-rotulo" }), f.tex, f.rotulo);
      escribir(fila.createSpan({ cls: "lmath-info-valor" }), f.valor, f.prosa);
    }
  }
}

/** Chip ⓘ con un cuadro de secciones. El contenido se calcula al abrir, y de nuevo al refrescar. */
export function montarInfoSecciones(
  plugin: PluginConAjustes, wrap: HTMLElement, ctx: MarkdownPostProcessorContext, lado: number, nombre: string,
  leer: () => readonly Seccion[], alCambiar: (abierto: boolean) => void,
): { cerrar: () => void; refrescar: () => void } {
  const boton = wrap.createDiv();
  ponerTooltip(boton, nombre);
  boton.style.cssText = estiloChipInfo(lado);
  marcarChip(boton, true);
  montarIcono(boton, "info", ladoIcono(lado));
  const cuadro = wrap.createDiv({ cls: `${CLASE_POPOVER_INFO} lmath-info-espacio` });
  cuadro.style.cssText = estiloPopoverInfo(lado);
  cuadro.setCssStyles({ maxWidth: "min(330px, calc(100% - 16px))" });
  let abierto = false;
  const desplegadas = new Set<string>();
  const construir = (): void => {
    const altura = cuadro.scrollTop;
    cuadro.empty();
    pintarSecciones(plugin, cuadro, ctx, leer(), desplegadas);
    cuadro.scrollTop = altura;
  };
  const poner = (si: boolean): void => {
    if (si === abierto) return;
    abierto = si;
    if (si) construir();
    mostrarCuadroInfo(boton, cuadro, si);
    alCambiar(si);
  };
  boton.addEventListener("click", (e) => { e.stopPropagation(); poner(!abierto); });
  return { cerrar: () => poner(false), refrescar: () => { if (abierto) construir(); } };
}
