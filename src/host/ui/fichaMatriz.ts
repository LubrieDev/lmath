import type { MarkdownPostProcessorContext } from "obsidian";
import { igual } from "../../complejos/latex";
import { desarrolloDe } from "../../matrices/desarrollo";
import { cosaLatex, lambda, propioLatex, solucionLatex, tituloDe } from "../../matrices/latex";
import type { BloqueMatrices, Pieza } from "../../matrices/lectura";
import { colorCurva } from "../../engine/rendering/paleta";
import { t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";
import type { Renglon } from "./lamina";
import { aCadenaRGBA } from "./paletaCSS";
import { alPulsar, compositor, type Hoja } from "./pizarra";

/** Lo que se escribe de una pieza, y debajo lo que se halló. */
function escrita(p: Pieza): { readonly tex: string; readonly halladas: readonly string[] } {
  const titulo = tituloDe(p);
  switch (p.clase) {
    case "valor": { const v = igual(cosaLatex(p.cosa)); return { tex: titulo ? `${titulo}${v}` : v.replace(/^= /, ""), halladas: [] }; }
    case "propios": return { tex: titulo, halladas: p.propios.valores.map((v, k) => `${lambda(p, k)}${igual(propioLatex(v))}${v.multiplicidad > 1 ? `\\ (\\times ${v.multiplicidad})` : ""}`) };
    case "estudio": return { tex: titulo, halladas: p.hallazgo.halladas };
    case "sistema": return { tex: titulo, halladas: solucionLatex(p) };
  }
}
export const renglonesMatriz = (b: BloqueMatrices): Renglon[] => b.piezas.flatMap((p, i) => {
  const { tex, halladas } = escrita(p);
  return [{ tex: halladas.length ? `${tex}\\quad ${halladas.join(",\\; ")}` : tex, color: aCadenaRGBA(colorCurva(i)) }];
});

/** El título solo hace falta si el primer renglón no dice ya de qué se trata. */
const encabezado = (p: Pieza): string => p.clase === "valor" ? p.operacion ? tituloDe(p) : "" : p.clase !== "sistema" || p.planteo ? tituloDe(p) : "";
/** Una matriz suelta no tiene nada que desarrollar. */
export const seDesarrolla = (p: Pieza): boolean => p.clase !== "valor" || p.operacion !== null;
export const hojaDe = (p: Pieza): Hoja => ({ clave: p.fila, titulo: encabezado(p), pasos: desarrolloDe(p, t().matriz.fila).map((s) => ({ ...s, aviso: s.aviso && t().matriz.avisos[s.aviso] })) });

export interface FichaMatriz { readonly pintar: (b: BloqueMatrices, elegida: number) => void }
/** Una fila por línea del bloque; la que se pulsa pasa al plano. */
export function montarFichaMatriz(plugin: PluginConAjustes, hueco: HTMLElement, ctx: MarkdownPostProcessorContext, elegir: (i: number) => void): FichaMatriz {
  const cuerpo = hueco.createDiv({ cls: "lmath-ficha lmath-ficha-complejo", attr: { tabindex: "0" } }), mate = compositor(plugin, ctx);
  return {
    pintar: (b, elegida) => {
      cuerpo.empty();
      b.piezas.forEach((p, i) => {
        const { tex, halladas } = escrita(p), g = cuerpo.createDiv({ cls: "lmath-ficha-grupo" }), fila = g.createDiv({ cls: "lmath-ficha-figura" });
        fila.createSpan({ cls: "lmath-info-color" }).setCssProps({ "--lmath-color": aCadenaRGBA(colorCurva(i)) });
        mate(fila, `p${p.fila}`, tex, "lmath-ficha-dato");
        halladas.forEach((h, k) => mate(g.createDiv({ cls: "lmath-ficha-solucion" }), `h${p.fila}.${k}`, h, "lmath-ficha-dato"));
        if (p.clase === "estudio" && p.hallazgo.aviso) g.createDiv({ cls: "lmath-algoritmo-rotulo", text: t().matriz.avisos[p.hallazgo.aviso], attr: { dir: "auto" } });
        if (b.piezas.length < 2) return;
        fila.addClass("lmath-ficha-elegible");
        fila.toggleClass("lmath-activo", i === elegida);
        fila.setAttr("aria-pressed", String(i === elegida));
        alPulsar(fila, () => elegir(i));
      });
    },
  };
}
