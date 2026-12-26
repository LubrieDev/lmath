import type { MarkdownPostProcessorContext } from "obsidian";
import type { VistaEdo } from "../../diferenciales/contratos";
import { cadaDatoTex, datosTex } from "../../diferenciales/hallar";
import type { Edo } from "../../diferenciales/lectura";
import type { PluginConAjustes } from "../ajustes";
import { t } from "../../i18n";
import type { Renglon } from "./lamina";
import { compositor } from "./pizarra";

type Color = (i: number) => string;
export const renglonesEdo = (d: Edo, v: VistaEdo | null, color: Color): Renglon[] => [
  ...d.tex.map((tex) => ({ tex })), ...(v?.general ?? []).map((tex) => ({ tex })), ...d.grupos.map((g, i) => ({ tex: v?.particulares[i]?.tex ?? datosTex(d, g), color: color(i) })),
];

export interface FichaEdo { readonly pintar: (d: Edo, v: VistaEdo | null, pendiente: string | null, color: Color) => void }
/** La ecuación, lo que la resuelve y una fila por condición. */
export function montarFichaEdo(plugin: PluginConAjustes, hueco: HTMLElement, ctx: MarkdownPostProcessorContext): FichaEdo {
  const cuerpo = hueco.createDiv({ cls: "lmath-ficha lmath-ficha-complejo", attr: { tabindex: "0" } }), mate = compositor(plugin, ctx);
  const prosa = (padre: HTMLElement, texto: string): void => { padre.createDiv({ cls: "lmath-algoritmo-rotulo", text: texto, attr: { dir: "auto" } }); };
  return {
    pintar: (d, v, pendiente, color) => {
      cuerpo.empty();
      const g = cuerpo.createDiv({ cls: "lmath-ficha-grupo" });
      d.tex.forEach((tex, i) => mate(g.createDiv({ cls: "lmath-ficha-figura" }), `e${i}`, tex, "lmath-ficha-dato"));
      v?.general.forEach((tex, i) => mate(g.createDiv({ cls: "lmath-ficha-solucion" }), `g${i}`, tex, "lmath-ficha-dato"));
      if (!v || pendiente) { if (pendiente && !v) prosa(g, pendiente); } else if (!v.general.length) prosa(g, t().edo.sinHallar);
      d.grupos.forEach((q, i) => {
        const p = v?.particulares[i], caja = cuerpo.createDiv({ cls: "lmath-ficha-grupo" });
        cadaDatoTex(d, q).forEach((tex, k) => {
          const fila = caja.createDiv({ cls: "lmath-ficha-figura" });
          fila.createSpan({ cls: "lmath-info-color" }).setCssProps({ "--lmath-color": k ? "transparent" : color(i) });
          mate(fila, `c${i}.${k}`, tex, "lmath-ficha-dato");
        });
        if (p?.tex) mate(caja.createDiv({ cls: "lmath-ficha-solucion" }), `s${i}`, p.tex, "lmath-ficha-dato");
        else if (p?.nota && p.nota !== "soloNumerica") prosa(caja, t().edo.notas[p.nota]);
      });
    },
  };
}
