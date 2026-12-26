import type { Parametro } from "../../engine/parsing/parametros";
import { Modal, Notice } from "obsidian";
import { idiomaActivo, t } from "../../i18n";
import { accionable, boton, entrada, interruptor, seccion, segmentado } from "./ajustesPaneles";
import { montarIcono, ponerTooltip } from "./controles";
import { marcarChip } from "./estilos";
import { aplicarFuente } from "./fuenteElegida";
import { Lamina, type Retratable } from "./lamina";
import { ESCALAS, FONDOS, nombreDeImagen, opcionesGuardadas, PROPORCIONES, TEMAS, type OpcionesLamina } from "./medidasLamina";
import { ladoIcono } from "./reparto";

const CLAVE = "lmath-exportar";
const ESPERA_TITULO_MS = 220;

class Exportador extends Modal {
  private o: OpcionesLamina;
  private readonly lamina: Lamina;
  private vista!: HTMLElement;
  private medida!: HTMLElement;
  private controles!: HTMLElement;
  private turno = 0;
  private espera = 0;

  constructor(private readonly r: Retratable) {
    super(r.plugin.app);
    this.o = opcionesGuardadas(this.app.loadLocalStorage(CLAVE));
    this.lamina = new Lamina(r);
  }

  onOpen(): void {
    const T = t().exportar;
    this.modalEl.addClasses(["lmath-editor", "lmath-exportar"]);
    aplicarFuente(this.modalEl, this.r.plugin.ajustes);
    this.modalEl.setAttr("lang", idiomaActivo());
    this.titleEl.setText(T.chip);
    this.titleEl.setAttr("dir", "auto");
    const cuerpo = this.contentEl.createDiv({ cls: "lmath-exportar-cuerpo" });
    this.vista = cuerpo.createDiv({ cls: "lmath-exportar-vista" });
    this.controles = cuerpo.createDiv({ cls: "lmath-exportar-opciones", attr: { dir: "auto" } });
    const campo = seccion(this.controles, T.nombre);
    const titulo = entrada(campo, this.o.titulo, T.nombre, undefined, T.marcador);
    titulo.setAttr("dir", "auto");
    titulo.addEventListener("input", () => {
      this.o = { ...this.o, titulo: titulo.value };
      this.modalEl.win.clearTimeout(this.espera);
      this.espera = this.modalEl.win.setTimeout(() => void this.previsualizar(), ESPERA_TITULO_MS);
    });
    this.controles = this.controles.createDiv({ cls: "lmath-exportar-ajustes" });
    const pie = this.contentEl.createDiv({ cls: "lmath-bienvenida-pie", attr: { dir: "auto" } });
    this.medida = pie.createDiv({ cls: "lmath-exportar-medida", attr: { dir: "ltr" } });
    boton(pie, t().menuBloque.copiarImagen, () => void this.exportar("copiar"));
    boton(pie, t().menuBloque.guardarPng, () => void this.exportar("guardar"), true);
    this.construir();
    void this.previsualizar();
  }

  onClose(): void {
    this.turno++;
    this.modalEl.win.clearTimeout(this.espera);
    this.contentEl.empty();
  }

  private elegir(cambio: Partial<OpcionesLamina>): void {
    this.o = { ...this.o, ...cambio };
    const { formula, tema, fondo, proporcion, escala } = this.o;
    this.app.saveLocalStorage(CLAVE, { formula, tema, fondo, proporcion, escala });
    this.construir();
    void this.previsualizar();
  }

  private construir(): void {
    const T = t().exportar, { controles, o } = this;
    const enfocables = () => Array.from(controles.querySelectorAll<HTMLElement>("[tabindex='0']"));
    const foco = enfocables().indexOf(controles.doc.activeElement as HTMLElement);
    controles.empty();
    controles.toggleClass("lmath-exportar-claro", o.tema === "claro");
    controles.toggleClass("lmath-exportar-oscuro", o.tema === "oscuro");
    interruptor(controles, T.formula, null, o.formula, () => this.elegir({ formula: !o.formula }));
    segmentado(seccion(controles, T.tema), TEMAS.map((v) => ({ valor: v, texto: T.temas[v] })), o.tema, (tema) => this.elegir({ tema }));
    const muestras = seccion(controles, T.fondo).createDiv({ cls: "lmath-exportar-fondos", attr: { role: "radiogroup" } });
    for (const f of FONDOS) {
      const m = muestras.createDiv({ cls: `lmath-exportar-fondo lmath-exportar-fondo-${f}`, attr: { role: "radio", "aria-checked": String(f === o.fondo) } });
      m.toggleClass("lmath-activo", f === o.fondo);
      ponerTooltip(m, T.fondos[f]);
      accionable(m, () => { if (f !== this.o.fondo) this.elegir({ fondo: f }); });
    }
    segmentado(seccion(controles, T.proporcion), PROPORCIONES.map((v) => ({ valor: v, texto: v === "auto" ? T.auto : v })), o.proporcion, (proporcion) => this.elegir({ proporcion }));
    segmentado(seccion(controles, T.tamano), ESCALAS.map((v) => ({ valor: v as number, texto: `${v}×` })), o.escala, (escala) => this.elegir({ escala }));
    if (foco >= 0) enfocables()[foco]?.focus({ preventScroll: true });
  }

  private async previsualizar(): Promise<void> {
    const turno = ++this.turno, densidad = Math.min(2, Math.ceil(this.modalEl.win.devicePixelRatio || 1));
    try {
      const lienzo = await this.lamina.componer(this.o, densidad);
      if (turno !== this.turno) return;
      const ancho = lienzo.width / densidad, alto = lienzo.height / densidad;
      lienzo.setCssProps({ "--lmath-lamina-ancho": `${ancho}px`, "--lmath-lamina-razon": String(ancho / alto) });
      this.vista.toggleClass("lmath-exportar-transparente", this.o.fondo === "transparente");
      this.vista.empty();
      this.vista.appendChild(lienzo);
      this.medida.setText(`${Math.round(ancho * this.o.escala)} × ${Math.round(alto * this.o.escala)} px`);
    } catch (error) {
      if (turno !== this.turno) return;
      console.error("LMath: no se pudo componer la imagen", error);
      this.vista.empty();
      this.vista.createDiv({ cls: "lmath-ajustes-aviso", text: t().menuBloque.noExportado, attr: { dir: "auto" } });
    }
  }

  private async exportar(destino: "copiar" | "guardar"): Promise<void> {
    const txt = t().menuBloque;
    try {
      const lienzo = await this.lamina.componer(this.o);
      const imagen = await new Promise<Blob | null>((listo) => lienzo.toBlob(listo, "image/png"));
      if (!imagen) { new Notice(txt.noExportado); return; }
      if (destino === "copiar") {
        await this.modalEl.win.navigator.clipboard.write([new ClipboardItem({ "image/png": imagen })]);
        new Notice(txt.imagenCopiada);
        return;
      }
      const ruta = await this.app.fileManager.getAvailablePathForAttachment(nombreDeImagen(this.o.titulo), this.r.ruta);
      await this.app.vault.createBinary(ruta, await imagen.arrayBuffer());
      new Notice(txt.imagenGuardada(ruta));
      this.close();
    } catch (error) {
      console.error("LMath: no se pudo exportar la imagen", error);
      new Notice(txt.noExportado);
    }
  }
}

export function abrirExportador(r: Retratable): void { new Exportador(r).open(); }

/** El chip que abre la exportación, bajo los del zoom. */
export function montarChipExportar(r: Retratable, donde: HTMLElement, fila: number, alAbrir: () => void): HTMLElement {
  const lado = r.reparto.ladoChip, chip = donde.createDiv();
  chip.style.cssText = `position:absolute; right:8px; top:${6 + fila * (lado + 4)}px; width:${lado}px; height:${lado}px; z-index:5;`;
  marcarChip(chip);
  montarIcono(chip, "image", ladoIcono(lado));
  ponerTooltip(chip, t().exportar.chip);
  chip.addEventListener("click", (e) => { e.stopPropagation(); alAbrir(); abrirExportador(r); });
  return chip;
}

/** Los parámetros con el valor que tienen ahora, como se escriben en una fórmula. */
export const parametrosALatex = (parametros: readonly Pick<Parametro, "nombre" | "escrito" | "depende">[], valores: ReadonlyMap<string, number>): string[] =>
  parametros.filter((p) => !p.depende).map(({ nombre, escrito }) => `${escrito} = ${Number((valores.get(nombre) ?? 0).toPrecision(4))}`);
