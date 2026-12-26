import type { MarkdownPostProcessorContext } from "obsidian";
import { medidaDe } from "../../complejos/renderComplejo";
import { desarrolloDe } from "../../sucesiones/desarrollo";
import { igualA, texDe } from "../../sucesiones/exacto";
import { enesimo, formulaLatex, idx, inicialesLatex, limiteLatex, planteoLatex, tituloDe, valorLimiteLatex } from "../../sucesiones/latex";
import type { BloqueSucesiones, Pieza } from "../../sucesiones/lectura";
import { propiedadesDe, sumaHasta } from "../../sucesiones/propiedades";
import { haySolo } from "../../sucesiones/vista";
import { colorCurva } from "../../engine/rendering/paleta";
import { t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";
import type { Renglon } from "./lamina";
import { aCadenaRGBA } from "./paletaCSS";
import { alPulsar, compositor, type Hoja } from "./pizarra";

const LARGO_FICHA = 60, ANCHO_RENGLON = 230;
/** Lo que se escribe de una pieza, y debajo lo que se halló. */
function escrita(p: Pieza, solo: boolean): { readonly tex: string; readonly halladas: readonly string[] } {
  const titulo = tituloDe(p, solo);
  if (p.clase === "sucesion") {
    const { limite } = propiedadesDe(p), formula = p.origen === "explicita" ? null : formulaLatex(p, LARGO_FICHA), l = limite && limiteLatex(p, limite);
    const primeros = p.origen === "recurrente" ? inicialesLatex(p) : "", regla = planteoLatex(p), cabe = medidaDe(regla).ancho <= ANCHO_RENGLON;
    return { tex: !primeros ? regla : cabe ? `\\begin{aligned}&${primeros}\\\\[4pt] &${regla}\\end{aligned}` : `${primeros},\\quad ${regla}`, halladas: [...(formula ? [`${enesimo(p)}=${formula}`] : []), ...(l ? [l] : [])] };
  }
  if (p.clase === "termino") return { tex: `${titulo}${igualA(p.de.valor(p.n))}`, halladas: [] };
  if (p.clase === "cual") return { tex: p.n === null ? `${titulo}\\;\\Rightarrow\\; \\nexists\\, n` : `${idx(p.de.nombre, p.n)}=${texDe(p.v)}`, halladas: [] };
  if (p.n < Infinity) return { tex: `${titulo}${igualA(sumaHasta(p.de, p.n))}`, halladas: [] };
  const { serie } = propiedadesDe(p.de);
  const v = serie?.tipo === "finito" ? valorLimiteLatex({ tipo: "finito", v: serie.v, estimado: false }) : serie?.tipo === "infinito" ? valorLimiteLatex({ tipo: "infinito", signo: serie.signo, estimado: false }) : null;
  return { tex: `${titulo}${v ?? (serie?.tipo === "diverge" ? "\\;\\nexists" : "")}`, halladas: [] };
}
export const renglonesSucesion = (b: BloqueSucesiones): Renglon[] => b.piezas.map((p, i) => {
  const { tex, halladas } = escrita(p, haySolo(b));
  return { tex: [tex, ...halladas].join(",\\quad "), color: aCadenaRGBA(colorCurva(i)) };
});
export const hojaDe = (p: Pieza, solo: boolean): Hoja => ({
  clave: p.fila, titulo: p.clase === "suma" || p.clase === "termino" ? tituloDe(p, solo) : "",
  pasos: desarrolloDe(p, solo).map((s) => ({ ...s, aviso: s.aviso && t().sucesion.avisos[s.aviso] })),
});

export interface FichaSucesion { readonly pintar: (b: BloqueSucesiones, elegida: number) => void }
/** Una fila por línea del bloque; la que se pulsa pasa al plano. */
export function montarFichaSucesion(plugin: PluginConAjustes, hueco: HTMLElement, ctx: MarkdownPostProcessorContext, elegir: (i: number) => void): FichaSucesion {
  const cuerpo = hueco.createDiv({ cls: "lmath-ficha lmath-ficha-complejo", attr: { tabindex: "0" } }), mate = compositor(plugin, ctx);
  return {
    pintar: (b, elegida) => {
      cuerpo.empty();
      b.piezas.forEach((p, i) => {
        const { tex, halladas } = escrita(p, haySolo(b)), g = cuerpo.createDiv({ cls: "lmath-ficha-grupo" }), fila = g.createDiv({ cls: "lmath-ficha-figura" });
        fila.createSpan({ cls: "lmath-info-color" }).setCssProps({ "--lmath-color": aCadenaRGBA(colorCurva(i)) });
        mate(fila, `p${i}`, tex, "lmath-ficha-dato");
        halladas.forEach((h, k) => mate(g.createDiv({ cls: "lmath-ficha-solucion" }), `h${i}.${k}`, h, "lmath-ficha-dato"));
        if (b.piezas.length < 2) return;
        fila.addClass("lmath-ficha-elegible");
        fila.toggleClass("lmath-activo", i === elegida);
        fila.setAttr("aria-pressed", String(i === elegida));
        alPulsar(fila, () => elegir(i));
      });
    },
  };
}
