import { Component, type MarkdownPostProcessorContext } from "obsidian";
import type { ModoBloque } from "../contexto";
import { leerSeccion } from "../reescrituraBloque";

/** Monta un bloque de LMath, como si Obsidian lo hubiera encontrado en una nota. */
export type MontarBloque = (modo: ModoBloque, source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => Promise<void>;
export const modoDe = (texto: string): ModoBloque => /^```_([a-z0-9]+)/.exec(texto)![1] as ModoBloque;

/** Un bloque que no vive en ninguna nota: su texto es una valla entera, y se rehace cada vez que cambia. */
export class BloqueEnMemoria extends Component {
  private actual: { readonly vida: Component; readonly el: HTMLElement } | null = null;
  private turno = 0;

  constructor(private readonly montar: MontarBloque, private readonly ruta: string, private readonly hueco: HTMLElement) { super(); }

  onload(): void { this.register(() => { this.turno++; }); }

  /** El bloque anterior se retira cuando el nuevo ya está pintado, sin hueco en blanco. */
  async pintar(texto: string): Promise<void> {
    const turno = ++this.turno, modo = modoDe(texto), vida = this.addChild(new Component());
    const { cabecera, source } = leerSeccion(texto, 0, modo)!;
    const el = this.hueco.createDiv({ cls: `block-language-_${modo}` });
    el.dataset.lmathGraphHeader = cabecera;
    const seccion = { text: texto, lineStart: 0, lineEnd: texto.split("\n").length - 1 };
    try {
      await this.montar(modo, source, el, {
        docId: "lmath-guide", sourcePath: this.ruta, frontmatter: undefined,
        addChild: (hijo) => { vida.addChild(hijo); }, getSectionInfo: () => seccion,
      });
    } catch (error) {
      console.error("LMath: no se pudo montar el bloque", error);
    }
    if (turno !== this.turno) { this.removeChild(vida); el.remove(); return; }
    if (this.actual) { this.removeChild(this.actual.vida); this.actual.el.remove(); }
    this.actual = { vida, el };
  }
}
