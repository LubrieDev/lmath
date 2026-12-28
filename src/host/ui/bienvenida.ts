import { Component, Modal, Notice } from "obsidian";
import { idiomaActivo, t } from "../../i18n";
import type { EtiquetaVelo, PaginaGuia } from "../../i18n/textos";
import type { PluginConAjustes } from "../ajustes";
import type { ModoBloque } from "../contexto";
import { VERSION_NOVEDADES } from "../novedades";
import { leerSeccion } from "../reescrituraBloque";
import { accionable, boton, segmentado } from "./ajustesPaneles";
import { BloqueEnMemoria, modoDe, type MontarBloque } from "./bloqueEnMemoria";
import { montarIcono, ponerTooltip } from "./controles";
import { abrirTextoEnMemoria } from "../textoEnMemoria";
import { aplicarFuente } from "./fuenteElegida";
import type { NombreIcono } from "./iconos";

interface Ejemplo { readonly bloque: ModoBloque; readonly icono: NombreIcono; readonly codigo: string; readonly nombre: () => string }
const nombres = () => t().herramientas.nombres;

export const EJEMPLOS: readonly Ejemplo[] = [
  { bloque: "graph", icono: "plane", codigo: "y = k x^2 - 2\nk = 1 {0.2 \\leq k \\leq 3}", nombre: () => nombres().graph },
  { bloque: "system", icono: "system", codigo: "y = x^2\ny = x + 2", nombre: () => nombres().system },
  { bloque: "derivate", icono: "derivative", codigo: "x^3 - 3x", nombre: () => nombres().derivada },
  { bloque: "integral", icono: "integral", codigo: "\\int_{0}^{2} x^2 \\, dx", nombre: () => nombres().area },
  { bloque: "limit", icono: "limit", codigo: "\\lim_{x \\to 0} \\frac{\\sin x}{x}", nombre: () => nombres().nuevoLimite },
  { bloque: "sum", icono: "sum", codigo: "\\sum_{n=1}^{\\infty} \\frac{1}{n^2}", nombre: () => nombres().sum },
  { bloque: "taylor", icono: "taylor", codigo: "\\sin x\na = 0\nn = 5", nombre: () => nombres().taylor },
  { bloque: "trig", icono: "unit_circle", codigo: "α = 30°", nombre: () => nombres().trig },
  { bloque: "vector", icono: "vector", codigo: "v = (3, 2)\nw = (1, -1)", nombre: () => nombres().vector },
  { bloque: "complex", icono: "complex_plane", codigo: "z = 2 + i\nw = 1 + 2i\nz \\cdot w", nombre: () => nombres().complejo },
  { bloque: "matrix", icono: "matrix", codigo: "A = [2 1; 1 3]\nb = [5; 10]\nA x = b\n\\det A", nombre: () => nombres().matriz },
  { bloque: "sequence", icono: "series", codigo: "a_1 = 1\na_{n+1} = \\frac{a_n}{2} + 1\nS_{10}", nombre: () => nombres().sucesion },
  { bloque: "ode", icono: "vector_field", codigo: "y' = x - y\ny(0) = 1\neuler: h = 0.5, n = 8", nombre: () => nombres().edo },
  { bloque: "algebra", icono: "solve", codigo: "(x^2-9)/(x+3)\nfactor: 6x^2+11x-10\n\\sqrt{x+3} = x-3", nombre: () => nombres().algebra },
  { bloque: "algorithm", icono: "algorithm", codigo: "input a = 1\ninput b = -3\ninput c = 2\nD = b^2 - 4a*c\nx1 = (-b + sqrt(D)) / (2a)\nx2 = (-b - sqrt(D)) / (2a)\ncheck x1 * x2 = c/a\nA1: x\nB1: y\nA2: -2\nA3:A8 = A2 + 1\nB2:B8 = a*A2^2 + b*A2 + c\nplot A2:A8, B2:B8", nombre: () => nombres().algoritmo },
  { bloque: "tensor", icono: "tensor", codigo: "coords: \\theta, \\phi\nds^2 = R^2 d\\theta^2 + R^2 \\sin^2\\theta d\\phi^2\nchristoffel\nricci\nscalar", nombre: () => nombres().tensor },
  { bloque: "contour", icono: "gradient", codigo: "z = x^3 - 3x + y^2\nlevels: n = 12", nombre: () => nombres().contorno },
  { bloque: "graph3d", icono: "axes_3d", codigo: "z = x^2 - y^2", nombre: () => nombres().graph3d },
  { bloque: "geo", icono: "triangle", codigo: "triangle ABC: a = 5, b = 6, C = 60°\ncircumcenter O\ncircumcircle", nombre: () => t().bienvenida.geometria },
];

const valla = (e: Pick<Ejemplo, "bloque" | "codigo">): string => `\`\`\`_${e.bloque}\n${e.codigo}\n\`\`\``;
export const notaDeEjemplos = (): string =>
  EJEMPLOS.map((e) => `## ${e.nombre()}\n\n${t().bienvenida.descripciones[e.bloque]}\n\n${valla(e)}\n`).join("\n");

/** Con qué se da por hecha la prueba: que el ejemplo cambie, o que se toque un mando suyo. */
type Prueba = "escrito" | { readonly tocar: string };
const mando = (icono: NombreIcono): Prueba => ({ tocar: `:has(> .lmath-icono-${icono})` });

interface Pagina { readonly icono: NombreIcono; readonly prueba: Prueba; readonly ejemplo: Pick<Ejemplo, "bloque" | "codigo">; readonly textos: () => PaginaGuia }

const PRUEBAS = {
  escribir: { icono: "edit", prueba: "escrito", ejemplo: { bloque: "graph", codigo: "y = x^2 - 2" }, textos: () => t().bienvenida.escribir },
  valores: { icono: "sliders", prueba: { tocar: "[role=slider]" }, textos: () => t().bienvenida.valores,
    ejemplo: { bloque: "graph", codigo: "f(x) = A \\sin(B x)\nA = 2 {0 \\leq A \\leq 3}\nB = 1 {0 \\leq B \\leq 4}" } },
  curva: { icono: "curve_add", prueba: "escrito", ejemplo: { bloque: "graph", codigo: "y = x^3 - 3x" }, textos: () => t().bienvenida.curva },
  herramientas: { icono: "settings", prueba: mando("settings"), ejemplo: { bloque: "graph", codigo: "y = \\sin x" }, textos: () => t().bienvenida.herramientas },
  procedimiento: { icono: "steps", prueba: mando("steps"), ejemplo: { bloque: "system", codigo: "y = x^2\ny = x + 2" }, textos: () => t().bienvenida.procedimiento },
  algebra: { icono: "solve", prueba: "escrito", ejemplo: { bloque: "algebra", codigo: "6x^2+11x-10" }, textos: () => t().bienvenida.algebra },
  figuras: { icono: "triangle", prueba: "escrito", ejemplo: { bloque: "geo", codigo: "triangle ABC: a = 5, b = 6, C = 60°\nincircle" }, textos: () => t().bienvenida.figuras },
  tresD: { icono: "axes_3d", prueba: "escrito", ejemplo: { bloque: "graph3d", codigo: "z = 4 - x^2 - y^2" }, textos: () => t().bienvenida.tresD },
} satisfies Record<string, Pagina>;

const ROSA = { bloque: "graph", codigo: "r = 3 \\cos(3\\theta)" } as const;
const RUTA = ":lmath-guide";
const ESPERA_TECLEO_MS = 250;

/** Un ejemplo que se puede tocar y escribir: lo que haría en la nota lo hace en su propio texto. */
class EjemploVivo extends Component {
  private texto: string;
  private readonly bloque: BloqueEnMemoria;
  private espera = 0;
  private restablecer!: HTMLElement;
  private apertura!: HTMLElement;
  private area!: HTMLTextAreaElement;

  constructor(
    montar: MontarBloque, private readonly inicial: string,
    codigo: HTMLElement, private readonly hueco: HTMLElement, private readonly alCambiar: () => void,
  ) {
    super();
    this.texto = inicial;
    this.bloque = this.addChild(new BloqueEnMemoria(montar, RUTA, hueco));
    this.escribirCodigo(codigo);
  }

  onload(): void {
    this.register(abrirTextoEnMemoria(RUTA, {
      leer: () => this.texto,
      // Una herramienta puede añadir otro bloque debajo: se enseña el último.
      escribir: (texto) => { this.poner(texto.slice(texto.lastIndexOf("```_"))); this.alCambiar(); },
    }));
    this.register(() => this.hueco.win.clearTimeout(this.espera));
    void this.pintar();
  }

  private get modo(): ModoBloque { return modoDe(this.texto); }

  private escribirCodigo(codigo: HTMLElement): void {
    const T = t().bienvenida, lineas = codigo.createDiv({ cls: "lmath-bienvenida-lineas" });
    this.apertura = lineas.createEl("code");
    this.area = lineas.createEl("textarea", { attr: { spellcheck: "false", autocapitalize: "off", wrap: "off", "aria-label": T.escribir.etiqueta } });
    lineas.createEl("code", { text: "```" });
    this.area.addEventListener("input", () => {
      this.ajustarAlto();
      this.hueco.win.clearTimeout(this.espera);
      this.espera = this.hueco.win.setTimeout(() => this.leerTecleo(), ESPERA_TECLEO_MS);
    });
    const botones = codigo.createDiv({ cls: "lmath-bienvenida-codigo-botones" });
    const copiar = boton(botones, T.copiar, () => {
      void navigator.clipboard.writeText(this.texto).then(() => copiar.setText(T.copiado));
    });
    this.restablecer = boton(botones, T.restablecer, () => this.poner(this.inicial));
    this.reflejar();
  }

  private ajustarAlto(): void { this.area.rows = Math.max(1, this.area.value.split("\n").length); }

  private reflejar(): void {
    const { cabecera, source } = leerSeccion(this.texto, 0, this.modo)!;
    this.apertura.setText(`\`\`\`${cabecera}`);
    if (this.area.value !== source) this.area.value = source;
    this.ajustarAlto();
    this.restablecer.toggleClass("lmath-invisible", this.texto === this.inicial);
  }

  private leerTecleo(): void {
    const { cabecera } = leerSeccion(this.texto, 0, this.modo)!;
    const source = this.area.value.split("\n").filter((l) => !/^\s*(?:`{3,}|~{3,})/.test(l)).join("\n");
    const texto = `\`\`\`${cabecera}\n${source}\n\`\`\``;
    if (texto === this.texto) return;
    this.texto = texto;
    this.restablecer.toggleClass("lmath-invisible", texto === this.inicial);
    this.alCambiar();
    void this.pintar();
  }

  private poner(texto: string): void {
    this.hueco.win.clearTimeout(this.espera);
    this.texto = texto;
    this.reflejar();
    void this.pintar();
  }

  private pintar(): Promise<void> { return this.bloque.pintar(this.texto); }
}

interface PaginaRecorrido { readonly titulo: () => string; readonly pintar: () => void }

/** Un recorrido por páginas con ejemplos vivos: se puede cerrar en cualquier momento o saltar a cualquier página. */
abstract class Recorrido extends Modal {
  private paso = 0;
  private elegido = 0;
  private muestra: Component | null = null;
  protected cuerpo!: HTMLElement;
  private pie!: HTMLElement;
  private avance!: HTMLElement;
  private botones!: HTMLElement;
  private readonly hechas = new Set<Pagina>();
  protected abstract readonly paginas: readonly PaginaRecorrido[];

  constructor(private readonly plugin: PluginConAjustes, private readonly montar: MontarBloque) { super(plugin.app); }

  protected abstract titulo(): string;
  protected abstract alTerminar(): string;

  onOpen(): void {
    this.modalEl.addClasses(["lmath-editor", "lmath-bienvenida"]);
    aplicarFuente(this.modalEl, this.plugin.ajustes);
    this.modalEl.setAttr("lang", idiomaActivo());
    this.titleEl.setText(this.titulo());
    // `auto` no cuenta los textos que ya declaran su sentido, y cada página acababa con el suyo.
    const dir = idiomaActivo() === "ar" ? "rtl" : "ltr";
    this.modalEl.setAttr("dir", dir);
    this.cuerpo = this.contentEl.createDiv({ cls: "lmath-bienvenida-cuerpo", attr: { tabindex: "-1" } });
    this.pie = this.contentEl.createDiv({ cls: "lmath-bienvenida-pie" });
    this.avance = this.pie.createDiv({ cls: "lmath-bienvenida-avance", attr: { role: "group" } });
    if (this.paginas.length > 1) this.paginas.forEach((pagina, i) => {
      const punto = this.avance.createDiv({ cls: "lmath-bienvenida-punto" });
      ponerTooltip(punto, pagina.titulo());
      accionable(punto, () => { if (i !== this.paso) this.ir(i); });
    });
    this.botones = this.pie.createDiv({ cls: "lmath-bienvenida-botones" });
    this.pintar();
  }

  onClose(): void {
    this.soltarMuestra();
    this.contentEl.empty();
  }

  private soltarMuestra(): void {
    this.muestra?.unload();
    this.muestra = null;
  }

  private ir(paso: number): void {
    if (paso >= this.paginas.length) { this.close(); return; }
    this.paso = paso;
    this.pintar();
  }

  private pintar(): void {
    const T = t().bienvenida, total = this.paginas.length, ultimo = this.paso === total - 1;
    this.soltarMuestra();
    this.cuerpo.empty();
    this.cuerpo.scrollTop = 0;
    this.cuerpo.removeClass("lmath-bienvenida-centrada");
    this.paginas[this.paso].pintar();

    this.avance.setAttr("aria-label", T.paso(this.paso + 1, total));
    Array.from(this.avance.children).forEach((punto, i) => {
      punto.toggleClass("lmath-activo", i === this.paso);
      punto.setAttr("aria-current", i === this.paso ? "step" : null);
    });
    this.botones.empty();
    if (this.paso > 0) boton(this.botones, T.atras, () => this.ir(this.paso - 1));
    else if (total > 1) boton(this.botones, T.saltar, () => this.close());
    boton(this.botones, ultimo ? this.alTerminar() : T.siguiente, () => this.ir(this.paso + 1), true);
    // Obsidian enfoca el primer botón al abrir y su anillo parecería una elección ya hecha.
    this.modalEl.win.setTimeout(() => this.cuerpo.focus({ preventScroll: true }));
  }

  protected encabezar(titulo: string, detalle?: string, padre = this.cuerpo): void {
    padre.createEl("h3", { text: titulo, attr: { dir: "auto" } });
    if (detalle) padre.createEl("p", { text: detalle, attr: { dir: "auto" } });
  }

  protected mostrar(texto: HTMLElement, e: Pick<Ejemplo, "bloque" | "codigo">, alCambiar: () => void = () => {}): HTMLElement {
    this.soltarMuestra();
    const codigo = texto.createDiv({ cls: "lmath-bienvenida-codigo", attr: { dir: "ltr" } });
    const hueco = this.cuerpo.createDiv({ cls: "lmath-bienvenida-muestra", attr: { dir: "ltr" } });
    this.muestra = new EjemploVivo(this.montar, valla(e), codigo, hueco, alCambiar);
    this.muestra.load();
    return hueco;
  }

  protected probar(p: Pagina): void {
    const { etiqueta, detalle, prueba } = p.textos();
    const texto = this.cuerpo.createDiv({ cls: "lmath-bienvenida-texto" });
    this.encabezar(etiqueta, detalle, texto);
    const fila = texto.createDiv({ cls: "lmath-bienvenida-prueba" });
    const icono = fila.createSpan({ cls: "lmath-bienvenida-icono" });
    const rotulo = fila.createDiv({ attr: { dir: "auto" } });
    rotulo.createDiv({ cls: "lmath-bienvenida-probar", text: t().bienvenida.probar });
    rotulo.createDiv({ text: prueba });
    const marcar = () => {
      const hecha = this.hechas.has(p);
      fila.toggleClass("lmath-hecha", hecha);
      icono.empty();
      montarIcono(icono, hecha ? "check" : p.icono, 20);
    };
    const hacer = () => { if (!this.hechas.has(p)) { this.hechas.add(p); marcar(); } };
    marcar();
    const escrito = p.prueba === "escrito", hueco = this.mostrar(texto, p.ejemplo, escrito ? hacer : undefined);
    if (p.prueba === "escrito") return;
    const { tocar } = p.prueba;
    for (const evento of ["pointerdown", "keydown"] as const) {
      hueco.addEventListener(evento, (e) => {
        if ("key" in e && e.key === "Tab") return;
        if ((e.target as Element).closest(tocar)) hacer();
      }, true);
    }
  }

  protected enumerar(texto: HTMLElement, filas: readonly (readonly [NombreIcono, string])[]): void {
    const lista = texto.createEl("ul", { cls: "lmath-bienvenida-lista" });
    for (const [icono, frase] of filas) {
      const fila = lista.createEl("li");
      montarIcono(fila.createSpan({ cls: "lmath-bienvenida-icono" }), icono, 20);
      fila.createSpan({ text: frase, attr: { dir: "auto" } });
    }
  }

  protected bloques({ etiqueta, detalle }: EtiquetaVelo, ejemplos: readonly Ejemplo[]): void {
    const T = t().bienvenida;
    const texto = this.cuerpo.createDiv({ cls: "lmath-bienvenida-texto" });
    this.encabezar(etiqueta, detalle, texto);
    const e = ejemplos[this.elegido];
    segmentado(texto, ejemplos.map((x, i) => ({ valor: i, texto: x.nombre(), pintar: (el: HTMLElement) => montarIcono(el, x.icono, 16) })),
      this.elegido, (i) => { this.elegido = i; this.pintar(); }).addClass("lmath-bienvenida-bloques");
    texto.createEl("p", { cls: "lmath-bienvenida-descripcion", text: T.descripciones[e.bloque], attr: { dir: "auto" } });
    this.mostrar(texto, e);
  }
}

/** La guía de inicio. */
export class Bienvenida extends Recorrido {
  protected readonly paginas = ((): PaginaRecorrido[] => {
    const T = () => t().bienvenida, prueba = (p: Pagina) => ({ titulo: () => p.textos().etiqueta, pintar: () => this.probar(p) });
    return [
      prueba(PRUEBAS.escribir),
      { titulo: () => T().explorar.titulo, pintar: () => this.explorar() },
      prueba(PRUEBAS.valores), prueba(PRUEBAS.curva), prueba(PRUEBAS.herramientas), prueba(PRUEBAS.procedimiento), prueba(PRUEBAS.algebra), prueba(PRUEBAS.figuras), prueba(PRUEBAS.tresD),
      { titulo: () => T().bloques.etiqueta, pintar: () => this.bloques(T().bloques, EJEMPLOS) },
      { titulo: () => T().listo.etiqueta, pintar: () => this.listo() },
    ];
  })();

  protected titulo(): string { return t().bienvenida.titulo; }
  protected alTerminar(): string { return t().bienvenida.terminar; }

  private explorar(): void {
    const T = t().bienvenida.explorar;
    const texto = this.cuerpo.createDiv({ cls: "lmath-bienvenida-texto" });
    this.encabezar(T.titulo, undefined, texto);
    this.enumerar(texto, [["plane", T.mover], ["home", T.inicio], ["info", T.info], ["panel_left", T.plegar], ["image", T.imagen]]);
    this.mostrar(texto, ROSA);
  }

  private listo(): void {
    const T = t().bienvenida;
    this.cuerpo.addClass("lmath-bienvenida-centrada");
    this.encabezar(T.listo.etiqueta, T.listo.detalle);
    boton(this.cuerpo, T.crearNota, () => { void this.crearNota(); }).addClass("lmath-bienvenida-crear");
  }

  private async crearNota(): Promise<void> {
    const { vault, workspace, fileManager } = this.app;
    try {
      const carpeta = fileManager.getNewFileParent("").path, raiz = carpeta === "/" ? "" : `${carpeta}/`;
      let ruta = `${raiz}LMath.md`;
      for (let i = 2; vault.getAbstractFileByPath(ruta); i++) ruta = `${raiz}LMath ${i}.md`;
      const nota = await vault.create(ruta, notaDeEjemplos());
      this.close();
      await workspace.getLeaf("tab").openFile(nota);
    } catch (e) {
      new Notice(e instanceof Error ? e.message : String(e));
    }
  }
}

const NUEVOS: ReadonlySet<ModoBloque> = new Set(["algebra", "graph3d", "contour", "geo", "complex", "matrix", "sequence", "ode", "algorithm", "tensor", "limit", "sum", "taylor"]);

/** Lo que trae la versión, para quien ya usaba LMath. */
export class Novedades extends Recorrido {
  protected readonly paginas: readonly PaginaRecorrido[] = ((): PaginaRecorrido[] => {
    const T = () => t().novedades;
    return [
      this.deArreglos(),
      { titulo: () => T().bloques.etiqueta, pintar: () => this.bloques(T().bloques, EJEMPLOS.filter((e) => NUEVOS.has(e.bloque))) },
      { titulo: () => T().mejoras, pintar: () => this.mejoras() },
    ];
  })();

  protected titulo(): string { return t().novedades.titulo(VERSION_NOVEDADES); }
  protected alTerminar(): string { return t().novedades.cerrar; }

  protected deArreglos(): PaginaRecorrido {
    return { titulo: () => t().novedades.arreglos.etiqueta, pintar: () => this.arreglos() };
  }

  private arreglos(): void {
    const T = t().novedades.arreglos, texto = this.cuerpo.createDiv({ cls: "lmath-bienvenida-texto" });
    this.encabezar(T.etiqueta, undefined, texto);
    this.enumerar(texto, [["smartphone", T.ios], ["cloud_download", T.tamano], ["solve", T.familias], ["calculator", T.calculadora], ["globe", T.terminos]]);
    this.mostrar(texto, { bloque: "algebra", codigo: "\\frac{\\sin{8x}}{e^{x}} = 0" });
  }

  private mejoras(): void {
    const T = t().novedades, texto = this.cuerpo.createDiv({ cls: "lmath-bienvenida-texto" });
    this.encabezar(T.mejoras, undefined, texto);
    this.enumerar(texto, [
      ["calculator", T.calculadora], ["settings", T.herramientas], ["curve_add", T.curva], ["steps", T.procedimiento], ["image", T.imagen], ["text", T.tipografia], ["info", T.licencia],
    ]);
    this.mostrar(texto, PRUEBAS.curva.ejemplo);
  }
}

/** Solo los arreglos, para quien ya vio lo demás. */
export class Arreglos extends Novedades {
  protected readonly paginas = [this.deArreglos()];
}
