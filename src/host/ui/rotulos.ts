import type { MarkdownPostProcessorContext } from "obsidian";

import { colocarEtiquetas, type Etiqueta, type Obstaculos, type Px } from "../../geometria/etiquetas";
import type { PluginConAjustes } from "../ajustes";
import { montarEtiquetaMath } from "./controles";

export interface EtiquetaRotulo extends Etiqueta { readonly tex: string; readonly tinta: string }

/** Fórmulas sobre el lienzo. Cada una se compone una vez: al arrastrar solo cambia de sitio. */
export function montarRotulos(
  plugin: PluginConAjustes, capa: HTMLElement, ctx: MarkdownPostProcessorContext, clase: string,
): (etiquetas: readonly EtiquetaRotulo[], obstaculos: Obstaculos, lienzo: { readonly ancho: number; readonly alto: number }) => ReadonlyMap<string, Px> {
  const nodos = new Map<string, HTMLElement>(), sitios = new Map<string, number>();
  return (etiquetas, obstaculos, lienzo) => {
    const lugares = colocarEtiquetas(etiquetas, obstaculos, lienzo, sitios), vigentes = new Set<HTMLElement>();
    sitios.clear();
    for (const e of etiquetas) {
      const lugar = lugares.get(e.id)!, clave = `${e.id}|${e.tex}`;
      sitios.set(e.id, lugar.elegido);
      let nodo = nodos.get(clave);
      if (!nodo) {
        nodo = capa.createSpan({ cls: `lmath-rotulo ${clase}` });
        nodos.set(clave, nodo);
        montarEtiquetaMath(plugin, nodo, e.tex, ctx);
      }
      vigentes.add(nodo);
      nodo.setCssProps({ "--lmath-rotulo-x": `${lugar.x}px`, "--lmath-rotulo-y": `${lugar.y}px`, "--lmath-rotulo-color": e.tinta });
    }
    for (const nodo of nodos.values()) nodo.toggleClass("lmath-oculto", !vigentes.has(nodo));
    return lugares;
  };
}
