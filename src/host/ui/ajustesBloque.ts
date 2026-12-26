// El editor de ajustes de un bloque: una ventana con pestañas (`ui/ajustesPaneles`: ecuaciones,
// vista, curvas, parámetros) a la izquierda, y a la derecha el bloque en vivo, montado con la
// misma tubería que en la nota, con la exportación a imagen o código.
//
// No hay borrador: cada cambio se escribe en la nota (`reescrituraBloque`) y la ventana relee ese
// texto para rehacer controles y vista previa. Así lo que se ve es lo que dice la nota, y la nota
// funciona sin el editor. Lo que se teclea se escribe al parar un momento, al salir del cuadro o
// al cerrar.
//
// La vista previa tiene su propia cámara (nace en el encuadre del bloque de la nota) y conserva
// el ancho del bloque original, para que el rango escrito se vea igual en la nota.

import { Component, Modal, Notice, type MarkdownPostProcessorContext } from "obsidian";
import { idiomaActivo, t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";
import { lineaDeValla, type ModoConCabecera } from "../cabeceraGraph";
import type { SeccionLeida } from "../reescrituraBloque";
import { escribirSeccion, insertarBloque } from "./escrituraNota";
import type { LimitesVista } from "../../engine/contracts";
import type { Caja } from "../../espacio/contratos";
import type { Mirada } from "../estadoBloque";
import { ladoIcono, MARGEN_FLOTANTE } from "./reparto";
import { EstadoHerramientas } from "./ajustesHerramientas";
import { montarIcono, pintarMathEnLinea, ponerTooltip } from "./controles";
import { marcarChip } from "./estilos";
import { abrirExportador } from "./exportar";
import { aplicarFuente } from "./fuenteElegida";
import type { Retratable } from "./lamina";
import {
  accionable, boton, construirPanel, PESTANAS, segmentado,
  type ApiPaneles, type OpcionesCambio, type Pestana,
} from "./ajustesPaneles";

/** Lo que enseña el bloque; en el espacio también cuentan su caja y desde dónde se mira. */
export interface VistaBloque extends LimitesVista { readonly caja?: Caja; readonly mirada?: Mirada }

/** Lo que el editor le pide al bloque que monta como vista previa, y lo que este le devuelve. */
export interface VistaPrevia {
  /** El encuadre con el que debe nacer, o null para el suyo. */
  readonly vistaInicial: VistaBloque | null;
  /** El bloque ya está pintado: desde ahora se puede leer su cámara y copiar su plano. */
  readonly alMontar: (plano: PlanoMontado) => void;
}

export interface PlanoMontado {
  readonly vista: () => VistaBloque;
  readonly retratable: Retratable;
}

/** El contexto con el que se monta una vista previa: el de Obsidian más esa marca. */
interface ContextoVistaPrevia extends MarkdownPostProcessorContext {
  readonly vistaPrevia: VistaPrevia;
}

export function vistaPreviaDe(ctx: MarkdownPostProcessorContext): VistaPrevia | null {
  return (ctx as Partial<ContextoVistaPrevia>).vistaPrevia ?? null;
}

export interface EntradaAjustesBloque {
  readonly plugin: PluginConAjustes;
  /** El plano, donde vive el chip. */
  readonly wrap: HTMLElement;
  /** El bloque entero: su ancho es el de la vista previa. */
  readonly contenedor: HTMLElement;
  /** El elemento del post-procesador: con él se localiza la valla en el fichero. */
  readonly el: HTMLElement;
  readonly ctx: MarkdownPostProcessorContext;
  readonly modo: ModoConCabecera;
  /** La cabecera tal como se leyó al montar (`_graph(-4,4:-3,2; pi)`), o null. */
  readonly cabecera: string | null;
  /** El cuerpo del bloque, línea a línea igual que en el fichero (sin el prefijo de cita). */
  readonly source: string;
  readonly lado: number;
  readonly tactil: boolean;
  /** Cuántas curvas del cuerpo admiten estilo y dominio; null si este bloque no tiene ninguna. */
  readonly curvasDe: ((source: string) => number) | null;
  /** Los nombres que en este bloque son coordenadas y no parámetros (ver `separarParametros`). */
  readonly reservados: (source: string) => ReadonlySet<string> | undefined;
  /** La ventana que enseña ahora la cámara. */
  readonly vista: () => VistaBloque;
  /** Lo que manda cuando la cabecera calla: los ajustes generales del plugin. */
  readonly globales: () => { bloqueo: boolean };
  /** Monta un bloque de este modo en `el`: la vista previa usa la misma tubería que la nota. */
  readonly montar: (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => Promise<void>;
  /** Se llama al abrir el editor, para cerrar lo que hubiera abierto sobre el plano. */
  readonly alAbrir: () => void;
}

/** Cuánto se espera sin teclear antes de escribir las ecuaciones en la nota. */
const ESPERA_TECLEO_MS = 700;

interface Copia {
  readonly componente: Component;
  readonly el: HTMLElement;
  plano: PlanoMontado | null;
}

class EditorBloque extends Modal {
  private seccion: SeccionLeida;
  private pestana: Pestana = "herramientas";
  private readonly herramientas = new EstadoHerramientas();
  private formulas: Component | null = null;
  /** Se descarga al cerrar la ventana. */
  private readonly vida = new Component();
  private pestanas!: HTMLElement;
  private controles!: HTMLElement;
  private escenario!: HTMLElement;
  private actual: Copia | null = null;
  private turno = 0;
  private abierta = false;
  /** Las escrituras van en fila: cada una parte del texto que dejó la anterior. */
  private cola: Promise<void> = Promise.resolve();
  private tecleado: string | null = null;
  private espera = 0;
  private pulsando = false;
  private rehacerAlSoltar = false;

  constructor(
    private readonly e: EntradaAjustesBloque,
    /** Línea del fichero donde abre la valla: escribir no la mueve. */
    private readonly linea: number,
    private readonly anchoBloque: number,
    private readonly vistaNota: VistaBloque,
  ) {
    super(e.plugin.app);
    this.seccion = { cabecera: e.cabecera ?? `_${e.modo}`, source: e.source };
  }

  onOpen(): void {
    const txt = t().menuBloque;
    this.abierta = true;
    this.vida.load();
    this.modalEl.addClass("lmath-editor");
    aplicarFuente(this.modalEl, this.e.plugin.ajustes);
    this.modalEl.setAttr("lang", idiomaActivo());
    if (this.anchoBloque > 0) this.modalEl.setCssProps({ "--lmath-editor-vista-ancho": `${this.anchoBloque}px` });
    this.titleEl.setText(txt.titulo);
    this.titleEl.setAttr("dir", "auto");
    this.contentEl.addClass("lmath-editor-contenido");
    const columna = this.contentEl.createDiv({ cls: "lmath-editor-columna", attr: { dir: "auto" } });
    this.pestanas = columna.createDiv({ cls: "lmath-editor-pestanas" });
    this.controles = columna.createDiv({ cls: "lmath-ajustes" });

    const lateral = this.contentEl.createDiv({ cls: "lmath-editor-vista" });
    this.escenario = lateral.createDiv({ cls: "lmath-editor-escenario" });
    lateral.createDiv({ cls: "lmath-editor-ayuda", text: this.e.modo === "graph3d" ? txt.ayudaVista3D : txt.ayudaVista, attr: { dir: "auto" } });
    const exportar = lateral.createDiv({ cls: "lmath-editor-exportar", attr: { dir: "auto" } });
    boton(exportar, t().exportar.chip, () => { if (this.actual?.plano) abrirExportador(this.actual.plano.retratable); });
    boton(exportar, txt.copiarCodigo, () => void this.copiarCodigo());

    // Rehacer los controles entre el `mousedown` y el `click` de un botón se comería el clic.
    this.controles.addEventListener("pointerdown", () => { this.pulsando = true; });
    this.vida.registerDomEvent(this.modalEl.win, "pointerup", () => {
      this.pulsando = false;
      if (!this.rehacerAlSoltar) return;
      this.rehacerAlSoltar = false;
      this.modalEl.win.setTimeout(() => this.construir(), 0);
    });

    this.construir();
    void this.pintarVista(this.vistaNota);
  }

  onClose(): void {
    this.volcarTecleo();
    this.herramientas.soltarDibujo();
    this.abierta = false;
    this.turno++;
    this.actual = null;
    this.vida.unload();
    this.contentEl.empty();
  }

  /**
   * Monta el bloque con el texto actual encima del anterior y retira el viejo cuando el nuevo ya
   * está pintado: sin hueco en blanco entre dos cambios.
   */
  private async pintarVista(vistaInicial: VistaBloque | null): Promise<void> {
    const turno = ++this.turno;
    const componente = this.vida.addChild(new Component());
    const el = this.escenario.createDiv({ cls: `block-language-_${this.e.modo}` });
    el.dataset.lmathGraphHeader = this.seccion.cabecera;
    const nueva: Copia = { componente, el, plano: null };
    const ctx: ContextoVistaPrevia = {
      docId: "lmath-editor",
      sourcePath: this.e.ctx.sourcePath,
      frontmatter: undefined,
      addChild: (hijo) => { componente.addChild(hijo); },
      // Sin sección: la cabecera se lee de `data-lmath-graph-header`.
      getSectionInfo: () => null,
      vistaPrevia: { vistaInicial, alMontar: (plano) => { nueva.plano = plano; } },
    };
    try {
      await this.e.montar(this.seccion.source, el, ctx);
    } catch (error) {
      console.error("LMath: no se pudo montar la vista previa", error);
    }
    const retirar = (v: Copia) => { this.vida.removeChild(v.componente); v.el.remove(); };
    // Otro cambio (o el cierre) llegó mientras se montaba: esta copia ya no es la vigente.
    if (turno !== this.turno) { retirar(nueva); return; }
    if (this.actual) retirar(this.actual);
    this.actual = nueva;
    if (this.herramientas.abierta !== "dibujar") return;
    this.herramientas.soltarDibujo();
    this.construir();
  }

  /** El encuadre de la vista previa; hasta que se pinte, el que tenía el bloque de la nota. */
  private vista(): VistaBloque {
    return this.actual?.plano?.vista() ?? this.vistaNota;
  }


  private cambiar(fn: (s: SeccionLeida) => SeccionLeida | null, opciones: OpcionesCambio = {}): void {
    this.volcarTecleo();
    this.encolar(fn, opciones);
  }

  /** Lo que se teclea en Ecuaciones; `null` = ya (se salió del cuadro). */
  private borrador(source: string | null): void {
    this.modalEl.win.clearTimeout(this.espera);
    if (source === null) { this.volcarTecleo(); return; }
    this.tecleado = source;
    this.espera = this.modalEl.win.setTimeout(() => this.volcarTecleo(), ESPERA_TECLEO_MS);
  }

  private volcarTecleo(): void {
    const source = this.tecleado;
    if (source === null) return;
    this.tecleado = null;
    this.modalEl.win.clearTimeout(this.espera);
    this.encolar((s) => ({ cabecera: s.cabecera, source }), { rehacer: false });
  }

  private encolar(fn: (s: SeccionLeida) => SeccionLeida | null, opciones: OpcionesCambio): void {
    this.cola = this.cola.then(() => this.aplicar(fn, opciones))
      .catch((error) => console.error("LMath: no se pudo escribir el cambio", error));
  }

  private async aplicar(fn: (s: SeccionLeida) => SeccionLeida | null, opciones: OpcionesCambio): Promise<void> {
    const txt = t().menuBloque;
    const previa = this.seccion;
    const pedida = fn(previa);
    if (!pedida) { new Notice(opciones.invalido ?? txt.noEscrito); return; }
    if (pedida.cabecera === previa.cabecera && pedida.source === previa.source) return;
    if (/^\s*(`{3,}|~{3,})\s*$/m.test(pedida.source)) { new Notice(txt.cercaEnCodigo); return; }
    const encuadre = opciones.encuadrePropio ? null : this.vista();
    const { seccion, ajena } = await escribirSeccion(
      this.app, this.e.ctx.sourcePath, this.linea, this.e.modo, previa, pedida);
    if (!seccion) { if (ajena && this.abierta) this.close(); return; }
    this.seccion = seccion;
    if (!this.abierta) return;
    if (opciones.rehacer !== false) {
      if (this.pulsando) this.rehacerAlSoltar = true;
      else this.construir();
    }
    await this.pintarVista(encuadre);
  }

  private insertar(nuevo: SeccionLeida): void {
    this.volcarTecleo();
    this.cola = this.cola.then(async () => {
      if (!await insertarBloque(this.app, this.e.ctx.sourcePath, this.linea, this.e.modo, this.seccion, nuevo)) return;
      new Notice(t().herramientas.insertado(nuevo.cabecera));
      this.close();
    }).catch((error) => console.error("LMath: no se pudo insertar el bloque", error));
  }

  /** Rehace pestañas y panel desde el texto, conservando el scroll y el foco del teclado. */
  private construir(): void {
    if (!this.abierta) return;
    const txt = t().menuBloque;
    const panel = this.controles;
    const enfocables = () => Array.from(panel.querySelectorAll<HTMLElement>("[tabindex], input, textarea"));
    const foco = enfocables().indexOf(panel.doc.activeElement as HTMLElement);
    const scroll = panel.scrollTop;

    const nombres: Record<Pestana, string> = {
      herramientas: t().herramientas.pestana, ecuaciones: txt.pestanaEcuaciones, vista: txt.vista, curvas: txt.curvas, parametros: txt.pestanaParametros,
    };
    this.pestanas.empty();
    segmentado<Pestana>(this.pestanas,
      // _derivate e _integral pintan algo derivado de lo escrito: no hay curvas que vestir.
      PESTANAS.filter((p) => p !== "curvas" || this.e.curvasDe).map((p) => ({ valor: p, texto: nombres[p] })),
      this.pestana,
      (p) => {
        this.volcarTecleo();
        this.herramientas.abrir(null);
        this.pestana = p;
        this.controles.scrollTop = 0;
        // Detrás de lo que se esté escribiendo, para pintar ya el texto nuevo.
        this.cola = this.cola.then(() => { this.controles.empty(); this.construir(); });
      });

    panel.empty();
    if (this.formulas) this.vida.removeChild(this.formulas);
    const formulas = this.formulas = this.vida.addChild(new Component());
    const api: ApiPaneles = {
      modo: this.e.modo,
      seccion: () => this.seccion,
      cambiar: (fn, opciones) => this.cambiar(fn, opciones),
      borrador: (source) => this.borrador(source),
      vista: () => this.vista(),
      curvasDe: this.e.curvasDe ?? (() => 0),
      reservados: this.e.reservados,
      globales: this.e.globales,
      herramientas: this.herramientas,
      entorno: {
        insertar: (nuevo) => this.insertar(nuevo),
        plano: () => this.actual?.plano ? this.actual.el.querySelector<HTMLElement>(".lmath-grafica") : null,
        formula: (el, tex) => pintarMathEnLinea(this.e.plugin, el, tex, this.e.ctx.sourcePath, formulas, tex),
        rehacer: () => this.construir(),
      },
    };
    construirPanel(panel, this.pestana, api);
    panel.scrollTop = scroll;
    if (foco >= 0) enfocables()[foco]?.focus({ preventScroll: true });
  }

  private async copiarCodigo(): Promise<void> {
    const txt = t().menuBloque;
    this.volcarTecleo();
    await this.cola;
    const { cabecera, source } = this.seccion;
    try {
      await this.modalEl.win.navigator.clipboard.writeText(`\`\`\`${cabecera}\n${source}\n\`\`\``);
      new Notice(txt.codigoCopiado);
    } catch (error) {
      console.error("LMath: no se pudo copiar el código", error);
      new Notice(txt.noExportado);
    }
  }
}

export function montarAjustesBloque(e: EntradaAjustesBloque): void {
  const txt = t().menuBloque;
  const { wrap, lado } = e;

  // Arriba a la izquierda; en táctil esa esquina es del ✎ y el chip va a su derecha.
  const chip = wrap.createDiv();
  chip.style.cssText =
    `position:absolute; top:6px; left:calc(${MARGEN_FLOTANTE}px + ${e.tactil ? `var(--lmath-hueco-editar, ${lado + 4}px)` : "0px"}); width:${lado}px; height:${lado}px; z-index:5;`;
  marcarChip(chip);
  montarIcono(chip, "settings", ladoIcono(lado));
  ponerTooltip(chip, txt.chip);
  chip.setAttr("aria-label", txt.chip);
  chip.setAttr("aria-haspopup", "dialog");
  accionable(chip, () => {
    const linea = lineaDeValla(e.el, e.ctx, e.modo);
    if (linea === null) { new Notice(txt.sinNota); return; }
    e.alAbrir();
    new EditorBloque(e, linea, e.contenedor.offsetWidth, e.vista()).open();
  });
}
