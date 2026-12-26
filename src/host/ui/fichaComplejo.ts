import type { MarkdownPostProcessorContext } from "obsidian";
import { FORMAS, formaLatex, igual, nodoLatex, nombreLatex, polarCorta, type Escrito, type Forma } from "../../complejos/latex";
import type { BloqueComplejo, Pieza } from "../../complejos/lectura";
import { letraDe, type PuntoComplejo } from "../../complejos/vista";
import type { Complejo } from "../../complejos/numero";
import { colorCurva } from "../../engine/rendering/paleta";
import { t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";
import { montarEtiquetaMath, ponerEtiquetaAccesible, ponerTooltip } from "./controles";
import type { Renglon } from "./lamina";
import { aCadenaRGBA } from "./paletaCSS";

const SIGLA: Record<Forma, string> = { binomica: "a+bi", polar: "r,\\,\\theta", exponencial: "re^{i\\theta}" };
/** Las raíces que no caben siguen en el plano y en el panel ⓘ. */
const LISTA_MAXIMA = 12;
const enForma = (z: Complejo, forma: Forma): Escrito => forma === "polar" ? polarCorta(z) : formaLatex(z, forma);

export interface FichaComplejo { readonly pintar: (b: BloqueComplejo, puntos: readonly PuntoComplejo[], forma: Forma, elegido: string | null) => void }

const escrita = (b: BloqueComplejo, p: Pieza, forma: Forma): string => {
  switch (p.clase) {
    case "numero": {
      const v = igual(enForma(p.valor, p.medida ? "binomica" : forma)), izq = p.nombre ? nombreLatex(p.nombre) : p.operacion ? nodoLatex(p.nodo) : "";
      return izq ? `${izq}${p.nombre && p.operacion ? `=${nodoLatex(p.nodo)}` : ""} ${v}` : v.replace(/^= /, "");
    }
    case "raices": return `\\sqrt[${p.n}]{${nodoLatex(p.nodo)}}`;
    case "potencias": return p.nodo.t === "nombre" ? `${nombreLatex(p.nodo.n)}^{k}` : `${nombreLatex(letraDe(b, p))}=${nodoLatex(p.nodo)}`;
    case "ecuacion": return `${nodoLatex(p.izq)}=${nodoLatex(p.der)}`;
  }
};

export const renglonesComplejo = (b: BloqueComplejo, forma: Forma): Renglon[] =>
  b.piezas.slice(0, LISTA_MAXIMA).map((p, i) => ({ tex: escrita(b, p, forma), color: aCadenaRGBA(colorCurva(i)) }));

/** Lo escrito y su valor, en la forma elegida arriba; al pulsar una fila se marca en el plano. */
export function montarFichaComplejo(
  plugin: PluginConAjustes, hueco: HTMLElement, ctx: MarkdownPostProcessorContext,
  acciones: { readonly forma: (f: Forma) => void; readonly elegir: (id: string) => void },
): FichaComplejo {
  const ficha = hueco.createDiv({ cls: "lmath-ficha lmath-ficha-complejo", attr: { tabindex: "0" } });
  const barra = ficha.createDiv({ cls: "lmath-trig-nombres", attr: { role: "group" } });
  ponerEtiquetaAccesible(barra, t().complejo.opciones);
  const alPulsar = (el: HTMLElement, hacer: () => void): void => {
    el.setAttrs({ role: "button", tabindex: "0" });
    el.addEventListener("click", hacer);
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hacer(); } });
  };
  const botones = FORMAS.map((f) => {
    const b = barra.createDiv({ cls: "lmath-segmento" });
    montarEtiquetaMath(plugin, b, SIGLA[f], ctx);
    ponerTooltip(b, t().complejo.formas[f]);
    alPulsar(b, () => acciones.forma(f));
    return { f, b };
  });
  const cuerpo = ficha.createDiv();
  const hechas = new Map<string, HTMLElement>();
  /** Las fórmulas ya compuestas se reutilizan: al arrastrar solo cambia una fila. */
  const mate = (padre: HTMLElement, clave: string, tex: string, cls: string): void => {
    const k = `${clave}|${tex}`;
    let el = hechas.get(k);
    if (!el) {
      if (hechas.size > 200) hechas.clear();
      el = createSpan({ cls });
      hechas.set(k, el);
      montarEtiquetaMath(plugin, el, tex, ctx);
    }
    padre.appendChild(el);
  };
  return {
    pintar: (b, puntos, forma, elegido) => {
      for (const { f, b: boton } of botones) { boton.toggleClass("lmath-activo", f === forma); boton.setAttr("aria-pressed", String(f === forma)); }
      cuerpo.empty();
      b.piezas.forEach((p, i) => {
        const suyos = puntos.filter((x) => x.pieza === p), g = cuerpo.createDiv({ cls: "lmath-ficha-grupo" }), fila = g.createDiv({ cls: "lmath-ficha-figura" });
        fila.createSpan({ cls: "lmath-info-color" }).setCssProps({ "--lmath-color": aCadenaRGBA(colorCurva(i)) });
        mate(fila, `p${p.fila}`, escrita(b, p, forma), "lmath-ficha-dato");
        const seleccionable = (el: HTMLElement, id: string): void => {
          el.addClass("lmath-ficha-elegible");
          el.toggleClass("lmath-activo", id === elegido);
          el.setAttr("aria-pressed", String(id === elegido));
          alPulsar(el, () => acciones.elegir(id));
        };
        if (p.clase === "numero") { if (suyos[0]) seleccionable(fila, suyos[0].id); return; }
        for (const x of suyos.slice(0, LISTA_MAXIMA)) {
          const d = g.createDiv({ cls: "lmath-ficha-solucion" });
          mate(d, x.id, `${x.tex} ${igual(enForma(x.z, forma))}${x.multiplicidad > 1 ? `\\ (\\times ${x.multiplicidad})` : ""}`, "lmath-ficha-dato");
          seleccionable(d, x.id);
        }
        if (suyos.length > LISTA_MAXIMA) g.createDiv({ cls: "lmath-ficha-solucion", text: `+${suyos.length - LISTA_MAXIMA}` });
      });
    },
  };
}
