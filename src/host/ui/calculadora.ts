import { Component, Notice, Scope } from "obsidian";
import type { Cuenta, RespuestaCalculadora } from "../../calculadora/contratos";
import { idiomaActivo, t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";
import type { SesionCASHost } from "../cas/contrato";
import { esTactil } from "../plataforma";
import { accionable, segmentado } from "./ajustesPaneles";
import { montarIcono, pintarMathEnLinea, ponerDelante, ponerTooltip } from "./controles";
import { aplicarFuente } from "./fuenteElegida";
import type { NombreIcono } from "./iconos";

interface Preferencias { x?: number; y?: number; ancho?: number; alto?: number; unidad: "deg" | "rad"; teclado: boolean; calculo?: boolean }
interface Hecha { readonly escrita: string; readonly cuenta: Cuenta }

const CLAVE = "lmath-calculator", ESPERA_MS = 90, HISTORIAL_MAXIMO = 100, PASO_FLECHA = 16, MARGEN = 8;
/** Rótulo, lo que escribe y dónde queda el cursor contando desde el final. */
type Tecla = readonly [rotulo: string, escribe: string, atras?: number];
const TECLAS: readonly (readonly Tecla[])[] = [
  [["sin", "sin()", 1], ["cos", "cos()", 1], ["tan", "tan()", 1], ["(", "("], [")", ")"], ["%", "%"], ["⌫", ""]],
  [["sin⁻¹", "asin()", 1], ["cos⁻¹", "acos()", 1], ["tan⁻¹", "atan()", 1], ["7", "7"], ["8", "8"], ["9", "9"], ["÷", "/"]],
  [["ln", "ln()", 1], ["log", "log()", 1], ["√", "sqrt()", 1], ["4", "4"], ["5", "5"], ["6", "6"], ["×", "*"]],
  [["x²", "^2"], ["xʸ", "^"], ["n!", "!"], ["1", "1"], ["2", "2"], ["3", "3"], ["−", "-"]],
  [["⇆", ""], ["π", "pi"], ["ans", "ans"], ["0", "0"], [".", "."], ["=", "="], ["+", "+"]],
];
const CIENTIFICAS = 3;
/** Lo que ponen las teclas científicas al cambiarlas con `⇆`. */
const DE_CALCULO: readonly (readonly Tecla[])[] = [
  [["d/dx", "diff()", 1], ["∫", "int()", 1], ["lim", "lim(;0)", 3]],
  [["∑", "sum(;n;1;10)", 8], ["x", "x"], ["y", "y"]],
  [["a=b", "="], ["<", "<"], [">", ">"]],
  [["∞", "∞"], ["eˣ", "e^"], [";", ";"]],
  [["⇆", ""], ["factor", "factor()", 1], ["expand", "expand()", 1]],
];
const nexo = ({ tex, deduce }: Cuenta): string => deduce ? "\\;\\Rightarrow\\; " : tex.startsWith("\\approx") ? "" : "=";
const equilibrado = (tex: string): boolean => (tex.match(/\\left(?![a-z])/g) ?? []).length === (tex.match(/\\right(?![a-z])/g) ?? []).length && (tex.match(/\{/g) ?? []).length === (tex.match(/\}/g) ?? []).length;
/** Obsidian parte una fórmula larga por cualquier signo; entre llaves, cada solución baja de línea entera. */
const cortadaEnComas = (tex: string): string => {
  const partes = tex.split(/(,\\;|,\\quad |\\;(?=\\left\())/);
  return partes.length < 2 || tex.includes("\\begin") || !partes.every(equilibrado) ? tex : partes.map((x, i) => (i % 2 ? x : `{${x}}`)).join("");
};
const enUnaLinea = (tex: string): string => tex.startsWith("\\begin{gathered}") ? tex.slice(16, -14).split("\\\\").join("\\;;\\quad ") : tex;
const SIGUE_AL_ANTERIOR = /^[+*/^!%]/;

/** Panel que flota sobre todo Obsidian sin bloquearlo: se sigue leyendo y escribiendo la nota. */
export class CalculadoraFlotante extends Component {
  private raiz: HTMLElement | null = null;
  private cinta!: HTMLElement;
  private previa!: HTMLElement;
  private campo!: HTMLInputElement;
  private vista: Component | null = null;
  private sesion: SesionCASHost | null = null;
  private volverA: HTMLElement | null = null;
  private readonly hechas: Hecha[] = [];
  private readonly nombres = new Map<string, string>();
  private prefs: Preferencias;
  private version = 0;
  private espera = 0;
  private recordando = -1;

  constructor(private readonly plugin: PluginConAjustes, private readonly preparar: () => Promise<unknown>) {
    super();
    const guardadas = plugin.app.loadLocalStorage(CLAVE) as Partial<Preferencias> | null, n = (v: unknown): number | undefined => typeof v === "number" && Number.isFinite(v) ? v : undefined;
    this.prefs = { unidad: guardadas?.unidad === "rad" ? "rad" : "deg", teclado: guardadas?.teclado !== false, calculo: guardadas?.calculo === true, x: n(guardadas?.x), y: n(guardadas?.y), ancho: n(guardadas?.ancho), alto: n(guardadas?.alto) };
  }

  alternar(): void { if (this.raiz?.isConnected) this.cerrar(); else this.abrir(); }
  onunload(): void { this.cerrar(); }

  private guardar(cambios: Partial<Preferencias>): void {
    this.prefs = { ...this.prefs, ...cambios };
    this.plugin.app.saveLocalStorage(CLAVE, this.prefs);
  }

  cerrar(): void {
    if (!this.raiz) return;
    const teniaFoco = this.raiz.contains(this.raiz.doc.activeElement);
    this.raiz.win.clearTimeout(this.espera);
    this.version++;
    this.sesion?.cerrar();
    this.sesion = null;
    if (this.vista) this.removeChild(this.vista);
    this.vista = null;
    this.raiz.remove();
    this.raiz = null;
    if (teniaFoco && this.volverA?.isConnected) this.volverA.focus({ preventScroll: true });
  }

  private abrir(): void {
    this.cerrar();
    const T = t().calculadora, doc = activeDocument, tactil = esTactil();
    this.volverA = doc.activeElement instanceof doc.defaultView!.HTMLElement ? doc.activeElement : null;
    this.vista = this.addChild(new Component());
    const raiz = this.raiz = doc.body.createDiv({ cls: "lmath-calculadora", attr: { role: "dialog", "aria-label": T.nombre, lang: idiomaActivo() } });
    raiz.toggleClass("lmath-calculadora-hoja", tactil);
    // En el móvil la barra de Obsidian es nativa y se dibuja encima de la página: así la aparta él.
    if (tactil) raiz.dataset.coversNativeChrome = "true";
    aplicarFuente(raiz, this.plugin.ajustes);
    this.montarCabecera(raiz, tactil);
    this.cinta = raiz.createDiv({ cls: "lmath-calculadora-cinta", attr: { role: "log" } });
    this.montarCampo(raiz.createDiv({ cls: "lmath-calculadora-entrada" }), tactil);
    this.montarTeclado(raiz);
    this.pintarCinta();
    if (!tactil) this.colocar(raiz);
    this.tomarTeclado(raiz, this.vista);
    this.campo.focus({ preventScroll: true });
    void this.preparar().then(() => { if (this.raiz === raiz) this.anticipar(); });
  }

  /** Con un modal abierto, Obsidian quita el foco a todo lo que quede fuera de él mientras el ámbito
   *  de teclado sea el del modal: la calculadora pone el suyo solo mientras tiene el foco. */
  private tomarTeclado(raiz: HTMLElement, vista: Component): void {
    const { app } = this.plugin, ambito = new Scope(app.scope);
    let puesto = false;
    const poner = (): void => { if (!puesto) { puesto = true; app.keymap.pushScope(ambito); } };
    const quitar = (): void => { if (puesto) { puesto = false; app.keymap.popScope(ambito); } };
    ambito.register([], "Escape", () => { this.cerrar(); return false; });
    vista.registerDomEvent(raiz, "focusin", poner);
    vista.registerDomEvent(raiz, "focusout", (e) => { if (!raiz.contains(e.relatedTarget as Node | null)) quitar(); });
    vista.register(quitar);
  }

  private icono(padre: HTMLElement, nombre: NombreIcono, rotulo: string, accion: () => void): HTMLElement {
    const b = padre.createDiv({ cls: "lmath-calculadora-icono" });
    ponerTooltip(b, rotulo);
    montarIcono(b, nombre, 16);
    accionable(b, accion);
    return b;
  }

  private montarCabecera(raiz: HTMLElement, tactil: boolean): void {
    const T = t().calculadora, cabecera = raiz.createDiv({ cls: "lmath-calculadora-cabecera" });
    const asa = cabecera.createDiv({ cls: "lmath-calculadora-titulo", text: T.nombre, attr: { dir: "auto" } });
    ponerDelante(asa, "calculator");
    if (!tactil) { asa.tabIndex = 0; asa.setAttr("role", "button"); asa.setAttr("aria-label", T.mover); asa.setAttr("data-tooltip-position", "top"); this.arrastrar(raiz, cabecera, asa); }
    const unidad = cabecera.createDiv();
    const pintarUnidad = (): void => {
      const tenia = unidad.contains(unidad.doc.activeElement);
      unidad.empty();
      segmentado(unidad, [{ valor: "deg" as const, texto: "DEG", tip: T.grados }, { valor: "rad" as const, texto: "RAD", tip: T.radianes }], this.prefs.unidad, (v) => { this.guardar({ unidad: v }); pintarUnidad(); this.anticipar(); });
      if (tenia) unidad.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    };
    pintarUnidad();
    const teclado = this.icono(cabecera, "keyboard", T.teclado, () => {
      this.guardar({ teclado: !this.prefs.teclado });
      mostrar();
      this.acotar();
    });
    const mostrar = (): void => {
      raiz.toggleClass("lmath-calculadora-sin-teclado", !this.prefs.teclado);
      teclado.toggleClass("lmath-activo", this.prefs.teclado);
      teclado.setAttr("aria-pressed", String(this.prefs.teclado));
      if (tactil && this.campo) this.campo.inputMode = this.prefs.teclado ? "none" : "text";
    };
    mostrar();
    this.icono(cabecera, "trash", T.limpiar, () => { this.hechas.length = 0; this.nombres.clear(); this.recordando = -1; this.pintarCinta(); this.anticipar(); this.campo.focus(); });
    this.icono(cabecera, "close", T.cerrar, () => this.cerrar());
  }

  private montarCampo(caja: HTMLElement, tactil: boolean): void {
    const T = t().calculadora;
    this.campo = caja.createEl("input", { type: "text", attr: { spellcheck: "false", autocomplete: "off", autocapitalize: "off", "aria-label": T.escribe, dir: "ltr" } });
    if (tactil && this.prefs.teclado) this.campo.inputMode = "none";
    this.previa = caja.createDiv({ cls: "lmath-calculadora-previa", attr: { "aria-live": "polite" } });
    this.vista!.registerDomEvent(this.campo, "beforeinput", (e) => {
      if (this.campo.value === "" && this.hechas.length && e.inputType === "insertText" && SIGUE_AL_ANTERIOR.test(e.data ?? "")) { e.preventDefault(); this.escribir(e.data!); }
    });
    this.vista!.registerDomEvent(this.campo, "input", () => { this.recordando = -1; this.anticipar(); });
    this.vista!.registerDomEvent(this.campo, "keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter") { e.preventDefault(); void this.aceptar(); }
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); this.recordar(e.key === "ArrowUp" ? 1 : -1); }
    });
  }

  private montarTeclado(raiz: HTMLElement): void {
    const T = t().calculadora, teclado = raiz.createDiv({ cls: "lmath-calculadora-teclado", attr: { dir: "ltr" } });
    const cambian: (() => void)[] = [];
    TECLAS.forEach((fila, f) => fila.forEach((normal, i) => {
      const [rotulo] = normal, puesta = (): Tecla => this.prefs.calculo && i < CIENTIFICAS ? DE_CALCULO[f][i] : normal;
      const b = teclado.createDiv({ cls: "lmath-calculadora-tecla", text: puesta()[0] });
      if (i < CIENTIFICAS && rotulo !== "⇆") cambian.push(() => b.setText(puesta()[0]));
      b.toggleClass("lmath-calculadora-cientifica", i < CIENTIFICAS);
      b.toggleClass("lmath-calculadora-cifra", /^[0-9.]$/.test(rotulo));
      b.toggleClass("lmath-calculadora-igual", rotulo === "=");
      if (rotulo === "⌫") b.setAttr("aria-label", T.borrar);
      if (rotulo === "⇆") {
        ponerTooltip(b, T.masTeclas);
        const marcar = (): void => { b.toggleClass("lmath-activo", this.prefs.calculo === true); b.setAttr("aria-pressed", String(this.prefs.calculo === true)); };
        marcar();
        cambian.push(marcar);
      }
      // Con el ratón el foco sigue en lo que se escribe, con su cursor.
      b.addEventListener("pointerdown", (e) => e.preventDefault());
      accionable(b, () => { if (rotulo === "=") void this.aceptar(); else if (rotulo === "⌫") this.borrar(); else if (rotulo === "⇆") { this.guardar({ calculo: !this.prefs.calculo }); cambian.forEach((c) => c()); } else { const [, escribe, atras = 0] = puesta(); this.escribir(escribe, atras); } });
    }));
  }

  private escribir(texto: string, atras = 0): void {
    const c = this.campo, desde = c.selectionStart ?? c.value.length, hasta = c.selectionEnd ?? desde, elegido = c.value.slice(desde, hasta);
    const previo = c.value === "" && this.hechas.length && SIGUE_AL_ANTERIOR.test(texto) ? "ans" : "";
    const nuevo = previo + (atras ? texto.slice(0, -atras) + elegido + texto.slice(-atras) : texto);
    c.setRangeText(nuevo, desde, hasta, "end");
    if (atras && !elegido) c.setSelectionRange(desde + nuevo.length - atras, desde + nuevo.length - atras);
    this.recordando = -1;
    this.anticipar();
  }
  private borrar(): void {
    const c = this.campo, hasta = c.selectionEnd ?? c.value.length, desde = c.selectionStart === hasta ? Math.max(0, hasta - 1) : c.selectionStart ?? 0;
    c.setRangeText("", desde, hasta, "end");
    this.anticipar();
  }
  private poner(texto: string): void {
    this.campo.value = texto;
    this.campo.focus();
    this.campo.setSelectionRange(texto.length, texto.length);
    this.anticipar();
  }
  private recordar(paso: 1 | -1): void {
    const n = Math.min(this.hechas.length - 1, Math.max(-1, this.recordando + paso));
    if (n === this.recordando) return;
    this.recordando = n;
    this.poner(n < 0 ? "" : this.hechas[this.hechas.length - 1 - n].escrita);
  }

  private async calcular(entrada: string): Promise<RespuestaCalculadora | "pendiente" | null> {
    const version = ++this.version;
    await this.preparar();
    if (version !== this.version || !this.raiz) return "pendiente";
    this.sesion ??= this.plugin.crearSesionCAS!();
    const r = await this.sesion.ejecutar({ tipo: "calculadora", source: JSON.stringify({ entrada, unidad: this.prefs.unidad, nombres: [...this.nombres] }) });
    if (version !== this.version || !this.raiz) return "pendiente";
    return r.estado === "terminado" && r.tipo === "calculadora" ? r.vista : null;
  }
  private anticipar(): void {
    const win = this.raiz!.win;
    win.clearTimeout(this.espera);
    if (!this.campo.value.trim()) { this.version++; this.decir(""); return; }
    this.espera = win.setTimeout(() => {
      void this.calcular(this.campo.value).then((r) => {
        if (r === "pendiente") return;
        // A medio escribir casi todo es un error: solo se dice al pulsar Intro.
        if (!r || "falla" in r) this.decir(""); else this.formula(this.previa, `${nexo(r)}${enUnaLinea(r.tex)}${r.aprox && !r.deduce ? r.aprox.tex : ""}`);
      });
    }, ESPERA_MS);
  }
  private decir(texto: string): void {
    this.previa.empty();
    this.previa.toggleClass("lmath-calculadora-falla", texto !== "");
    if (texto) this.previa.createSpan({ text: texto, attr: { dir: "auto" } });
  }
  private formula(el: HTMLElement, tex: string): void {
    el.removeClass("lmath-calculadora-falla");
    pintarMathEnLinea(this.plugin, el, tex, "", this.vista!);
  }

  private async aceptar(): Promise<void> {
    const escrita = this.campo.value.trim();
    if (!escrita) return;
    this.raiz!.win.clearTimeout(this.espera);
    const r = await this.calcular(escrita);
    if (r === "pendiente") return;
    if (!r) { this.decir(t().calculo.limite); return; }
    if ("falla" in r) { this.decir(t().lenguaje.fallas[r.falla](r.dato)); return; }
    this.nombres.set("ans", r.valor);
    if (r.nombre) this.nombres.set(r.nombre, r.valor);
    this.hechas.push({ escrita, cuenta: r });
    if (this.hechas.length > HISTORIAL_MAXIMO) this.hechas.shift();
    this.recordando = -1;
    this.poner("");
    this.pintarCinta();
  }

  private pintarCinta(): void {
    const T = t().calculadora;
    this.cinta.empty();
    if (!this.hechas.length) { this.cinta.createDiv({ cls: "lmath-calculadora-vacia", text: T.ejemplo, attr: { dir: "auto" } }); return; }
    const lista = this.cinta.createDiv();
    for (const { escrita, cuenta } of this.hechas) {
      const fila = lista.createDiv({ cls: "lmath-calculadora-cuenta", attr: { dir: "ltr" } });
      const entrada = fila.createDiv({ cls: "lmath-calculadora-escrita" });
      this.formula(entrada, cuenta.entrada);
      accionable(entrada, () => this.poner(escrita));
      entrada.setAttr("aria-label", escrita);
      const pie = fila.createDiv({ cls: "lmath-calculadora-pie" }), mandos = pie.createDiv({ cls: "lmath-calculadora-mandos" });
      const latex = `${cuenta.entrada}${nexo(cuenta)}${cuenta.tex}`;
      this.icono(mandos, "copy", T.copiar, () => this.copiar(latex));
      this.icono(mandos, "edit", T.insertar, () => this.insertar(latex));
      const resultados = pie.createDiv({ cls: "lmath-calculadora-resultados" });
      const valor = (cls: string, tex: string, texto: string): void => {
        const v = resultados.createDiv({ cls });
        this.formula(v, cortadaEnComas(tex));
        accionable(v, () => this.copiar(texto));
        v.setAttr("aria-label", `${T.copiar} ${texto}`);
      };
      valor("lmath-calculadora-exacto", cuenta.tex, cuenta.texto);
      if (cuenta.aprox) valor("lmath-calculadora-aprox", cuenta.aprox.tex, cuenta.aprox.texto);
    }
  }
  private copiar(texto: string): void {
    void this.raiz!.win.navigator.clipboard.writeText(texto).then(() => new Notice(t().calculadora.copiado));
  }
  private insertar(latex: string): void {
    const editor = this.plugin.app.workspace.activeEditor?.editor;
    if (!editor) { new Notice(t().menuBloque.sinNota); return; }
    editor.replaceSelection(`$${latex}$`);
  }

  private colocar(raiz: HTMLElement): void {
    const { ancho, alto } = this.prefs;
    if (ancho && alto) raiz.setCssStyles({ width: `${ancho}px`, height: `${alto}px` });
    this.acotar();
    this.vista!.registerDomEvent(raiz.win, "resize", () => this.acotar());
    const medidor = new ResizeObserver(() => {
      // Solo el tirador escribe el tamaño en el estilo del elemento.
      if (raiz.isConnected && raiz.style.height && raiz.offsetHeight) this.guardar({ ancho: raiz.offsetWidth, alto: raiz.offsetHeight });
    });
    medidor.observe(raiz);
    this.vista!.register(() => medidor.disconnect());
  }
  private acotar(): void {
    const { raiz } = this;
    if (!raiz || raiz.hasClass("lmath-calculadora-hoja")) return;
    const { innerWidth: w, innerHeight: h } = raiz.win, x = this.prefs.x ?? w - raiz.offsetWidth - 32, y = this.prefs.y ?? 72;
    raiz.setCssStyles({ left: `${Math.max(MARGEN, Math.min(x, w - raiz.offsetWidth - MARGEN))}px`, top: `${Math.max(MARGEN, Math.min(y, h - raiz.offsetHeight - MARGEN))}px` });
  }
  private mover(x: number, y: number): void { this.prefs = { ...this.prefs, x, y }; this.acotar(); }
  private arrastrar(raiz: HTMLElement, cabecera: HTMLElement, asa: HTMLElement): void {
    const vista = this.vista!;
    vista.registerDomEvent(cabecera, "pointerdown", (e) => {
      if (e.button !== 0 || (e.target !== cabecera && e.target !== asa)) return;
      e.preventDefault();
      const dx = e.clientX - raiz.offsetLeft, dy = e.clientY - raiz.offsetTop;
      cabecera.setPointerCapture(e.pointerId);
      const sigue = (m: PointerEvent): void => this.mover(m.clientX - dx, m.clientY - dy);
      const suelta = (): void => {
        cabecera.removeEventListener("pointermove", sigue);
        cabecera.removeEventListener("pointerup", suelta);
        cabecera.removeEventListener("pointercancel", suelta);
        this.guardar({ x: raiz.offsetLeft, y: raiz.offsetTop });
      };
      cabecera.addEventListener("pointermove", sigue);
      cabecera.addEventListener("pointerup", suelta);
      cabecera.addEventListener("pointercancel", suelta);
    });
    vista.registerDomEvent(asa, "keydown", (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      this.mover(raiz.offsetLeft + d[0] * PASO_FLECHA, raiz.offsetTop + d[1] * PASO_FLECHA);
      this.guardar({ x: raiz.offsetLeft, y: raiz.offsetTop });
    });
  }
}
