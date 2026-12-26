import type { MarkdownPostProcessorContext, MarkdownRenderChild } from "obsidian";
import type { PluginConAjustes } from "../ajustes";
import { montarEtiquetaMath } from "./controles";
import type { Renglon } from "./lamina";

/** Un renglón del desarrollo: `notas` es lo que se hizo para llegar a él, en fórmulas; `textos` y `aviso`, frases ya traducidas. */
export interface PasoEscrito { /** Abre un apartado con este nombre. */ readonly apartado?: string; readonly tex: string; readonly textos?: readonly string[]; readonly notas?: readonly string[]; readonly aviso?: string }
/** `clave` identifica la línea del bloque: mientras no cambie, la hoja conserva su desplazamiento. */
export interface Hoja { readonly clave: number; readonly titulo: string; readonly pasos: readonly PasoEscrito[] }

export const renglonesHoja = ({ titulo, pasos }: Pick<Hoja, "titulo" | "pasos">): Renglon[] => [
  ...(titulo ? [{ tex: titulo, aparte: true }] : []),
  ...pasos.flatMap((s) => [...(s.apartado ? [{ tex: null, nombre: s.apartado, aparte: true }] : []), { tex: [s.notas ? `${s.notas.join(",\\;")}\\qquad ` : "", s.tex].join("") || null, nombre: [...(s.textos ?? []), ...(s.aviso ? [s.aviso] : [])].join(" · ") || null, aparte: true }]),
];

export const alPulsar = (el: HTMLElement, hacer: () => void): void => {
  el.setAttrs({ role: "button", tabindex: "0" });
  el.addEventListener("click", hacer);
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hacer(); } });
};
/** Las fórmulas ya compuestas se reutilizan: al arrastrar solo cambian unas pocas. */
export function compositor(plugin: PluginConAjustes, ctx: MarkdownPostProcessorContext): (padre: HTMLElement, clave: string, tex: string, cls: string) => void {
  const hechas = new Map<string, HTMLElement>();
  return (padre, clave, tex, cls) => {
    const k = `${clave}|${cls}|${tex}`;
    let el = hechas.get(k);
    if (!el) {
      if (hechas.size > 200) hechas.clear();
      el = createSpan({ cls });
      hechas.set(k, el);
      montarEtiquetaMath(plugin, el, tex, ctx);
    }
    padre.appendChild(el);
  };
}

export interface Pizarra { readonly pintar: (h: Hoja | null) => void }
const MENGUA_MINIMA = 0.6;

/** El desarrollo en grande, en lugar del plano: a la izquierda, lo que se hizo; a la derecha, lo que queda. */
export function montarPizarra(plugin: PluginConAjustes, wrap: HTMLElement, ctx: MarkdownPostProcessorContext, limpieza: MarkdownRenderChild, nombre: string): Pizarra {
  const caja = wrap.createDiv({ cls: "lmath-pizarra lmath-oculto", attr: { tabindex: "0", role: "region" } }), mate = compositor(plugin, ctx);
  caja.setAttr("aria-label", nombre);
  let pintada: Hoja | null = null;
  // Un renglón largo no debe obligar a desplazarse de lado para leer también qué se hizo.
  const apilar = (): void => {
    const hoja = caja.firstElementChild;
    if (!hoja || caja.clientWidth === 0) return;
    const sobra = (): boolean => caja.scrollWidth > caja.clientWidth;
    hoja.removeClass("lmath-pizarra-apilada");
    (hoja as HTMLElement).setCssStyles({ fontSize: "" });
    caja.removeClass("lmath-pizarra-ajustada");
    hoja.toggleClass("lmath-pizarra-apilada", sobra());
    caja.toggleClass("lmath-pizarra-ajustada", sobra());
    if (!sobra()) return;
    const margen = 92, cabe = (caja.clientWidth - margen) / (caja.scrollWidth - margen);
    (hoja as HTMLElement).setCssStyles({ fontSize: `${Math.max(MENGUA_MINIMA, cabe * 0.97).toFixed(2)}em` });
  };
  const medidor = new ResizeObserver(apilar);
  medidor.observe(caja);
  limpieza.register(() => medidor.disconnect());
  return {
    pintar: (h) => {
      caja.toggleClass("lmath-oculto", h === null);
      if (!h || (h.pasos === pintada?.pasos && h.clave === pintada.clave)) return;
      const mismaLinea = pintada?.clave === h.clave, altura = caja.scrollTop;
      pintada = h;
      caja.empty();
      const hoja = caja.createDiv({ cls: "lmath-pizarra-hoja" });
      hoja.toggleClass("lmath-pizarra-con-notas", h.pasos.some((s) => s.notas || s.textos));
      if (h.titulo) mate(hoja.createDiv({ cls: "lmath-pizarra-titulo" }), "titulo", h.titulo, "");
      h.pasos.forEach((s, i) => {
        if (s.apartado) hoja.createDiv({ cls: "lmath-pizarra-titulo", text: s.apartado, attr: { dir: "auto" } });
        const fila = hoja.createDiv({ cls: "lmath-pizarra-paso" }), nota = fila.createDiv({ cls: "lmath-pizarra-nota" }), tex = fila.createDiv({ cls: "lmath-pizarra-tex" });
        for (const texto of s.textos ?? []) nota.createDiv({ cls: "lmath-pizarra-regla", text: texto, attr: { dir: "auto" } });
        s.notas?.forEach((n, k) => mate(nota, `n${i}.${k}`, n, ""));
        if (s.tex) mate(tex, `s${i}`, s.tex, "");
        if (s.aviso) tex.createDiv({ cls: "lmath-pizarra-aviso", text: s.aviso, attr: { dir: "auto" } });
      });
      medidor.disconnect();
      medidor.observe(caja);
      medidor.observe(hoja);
      caja.scrollTop = mismaLinea ? altura : 0;
    },
  };
}
