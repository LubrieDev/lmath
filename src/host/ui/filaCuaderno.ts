import { Notice, type MarkdownPostProcessorContext, type MarkdownRenderChild } from "obsidian";
import type { Calculada, Tarjeta } from "../../cuaderno/contratos";
import { type Accion, conAccion } from "../../cuaderno/lineas";
import { calcularLinea, esImplicita } from "../../cuaderno/tarjeta";
import { CacheAcotada } from "../../algebra/cacheAcotada";
import { t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";
import { guardarEstado } from "../estadoBloque";
import { condicionesEn, nombreAccion, pasosEscritos, renglonesTarjeta, seccionesTarjeta, textoFalla, textoNota } from "../info/cuaderno";
import { panelRemoto, textoPendiente } from "../info/panelRemoto";
import { pintarSecciones } from "../info/secciones";
import { abrirTextoEnMemoria } from "../textoEnMemoria";
import { accionable } from "./ajustesPaneles";
import { BloqueEnMemoria, type MontarBloque } from "./bloqueEnMemoria";
import { montarEtiquetaMath, montarIcono, pintarLineaPanel, ponerTooltip } from "./controles";
import { abrirExportador } from "./exportar";
import type { NombreIcono } from "./iconos";
import { montarPizarra } from "./pizarra";
import { ladoIcono } from "./reparto";

export const PANELES = ["pasos", "grafica", "detalles", "acciones"] as const;
export type PanelFila = typeof PANELES[number];
export const ICONO_ACCION: Readonly<Record<Accion, NombreIcono>> = {
  simplificar: "simplify", factorizar: "factorize", factorizarReales: "factorize_real", factorizarComplejos: "factorize_complex", desarrollar: "expand_terms", juntar: "common_denominator", separar: "partial_fractions",
  cuadrado: "complete_square", senosYCosenos: "to_sine_cosine", abrirAngulos: "expand_angle", aSuma: "product_to_sum", aProducto: "sum_to_product", separarLogaritmos: "split_logarithm", juntarLogaritmos: "join_logarithms", resolver: "solve", demostrar: "verify",
};
/** Al escribir en la nota el bloque se rehace entero: lo ya calculado se pinta sin volver a esperar. */
const calculadas = new CacheAcotada<Calculada>(200), alturas = new CacheAcotada<number>(200);
const SOLUCIONES_A_LA_VISTA = 12, COMPLEJAS_A_LA_VISTA = 4;
let cuenta = 0;

export interface OpcionesFila {
  readonly plugin: PluginConAjustes; readonly ctx: MarkdownPostProcessorContext; readonly limpieza: MarkdownRenderChild; readonly montar: MontarBloque;
  readonly texto: string; readonly lado: number; readonly abierta: PanelFila | null; readonly foco: string | null;
  readonly editar: (() => void) | null;
  readonly escribir: (linea: string, foco: string) => void;
  readonly alAbrir: (panel: PanelFila | null) => void;
}

/** Una línea del bloque: lo escrito, lo que sale, y debajo lo que se puede hacer con ello. */
export function montarFila(padre: HTMLElement, o: OpcionesFila): void {
  const { plugin, ctx, limpieza, texto, lado } = o, T = t().algebra;
  const fila = padre.createDiv({ cls: "lmath-cuaderno-fila" });
  const math = (el: HTMLElement, tex: string): HTMLElement => { montarEtiquetaMath(plugin, el, tex, ctx); return el; };
  const remoto = panelRemoto<Calculada>(plugin, limpieza, "cuaderno-panel", calcularLinea, (r) => r.estado === "terminado" && r.tipo === "cuaderno-panel" ? r.vista : undefined);

  const pintarEspera = (mensaje: string, reintentar: boolean): void => {
    fila.empty();
    fila.setCssStyles({ minHeight: `${alturas.obtener(texto) ?? 84}px` });
    const aviso = fila.createDiv({ cls: "lmath-cuaderno-espera", text: mensaje, attr: { dir: "auto" } });
    if (reintentar) accionable(aviso, () => { remoto.olvidarFallo(); actualizar(); });
  };
  const pintar = (r: Calculada): void => {
    fila.empty();
    fila.setCssStyles({ minHeight: "" });
    if ("falla" in r) {
      const caja = fila.createDiv({ cls: "lmath-cuaderno-falla" });
      montarIcono(caja.createSpan(), "info", 15);
      const cuerpo = caja.createDiv();
      cuerpo.createDiv({ text: textoFalla(r.falla), attr: { dir: "auto" } });
      cuerpo.createEl("code", { text: texto, attr: { dir: "ltr" } });
      if (o.editar) boton(fila, "edit", t().botones.editarBloque, o.editar);
      return;
    }
    pintarTarjeta(r.tarjeta);
  };
  const actualizar = (): void => {
    const hecha = calculadas.obtener(texto);
    if (hecha) { pintar(hecha); return; }
    const e = remoto.obtener(texto, actualizar);
    if (e.estado !== "listo") { pintarEspera(textoPendiente(e), e.estado === "fallo"); return; }
    calculadas.guardar(texto, e.valor);
    pintar(e.valor);
  };

  const boton = (donde: HTMLElement, icono: NombreIcono, nombre: string, accion: () => void, clave = ""): HTMLElement => {
    const b = donde.createDiv({ cls: "lmath-cuaderno-boton" });
    b.setCssStyles({ width: `${lado}px`, height: `${lado}px` });
    ponerTooltip(b, nombre);
    montarIcono(b, icono, ladoIcono(lado));
    accionable(b, accion);
    if (clave && clave === o.foco) enfocar(b);
    return b;
  };
  const enfocar = (b: HTMLElement): void => { b.win.requestAnimationFrame(() => { 
    if (!b.isConnected || !b.doc.activeElement?.contains(b)) return;
    const visible = b.offsetParent ? b : fila.querySelector<HTMLElement>(".lmath-cuaderno-mando-acciones");
    visible?.focus({ preventScroll: true });
  }); };

  const pintarTarjeta = (c: Tarjeta): void => {
    pintarCuentas(fila.createDiv({ cls: "lmath-cuaderno-cuentas" }), c);
    const barra = fila.createDiv({ cls: "lmath-cuaderno-barra" }), panel = fila.createDiv({ cls: "lmath-cuaderno-panel lmath-oculto" });
    const base: Accion = c.clase === "expresion" ? "simplificar" : "resolver";
    const cambiar = (accion: Accion, letra: { nombre: string; tex: string } | null, foco: string): void => {
      o.escribir(conAccion(texto, accion, letra?.tex ?? null, esImplicita(c, accion, letra?.nombre ?? null)), foco);
    };

    const focoTras = (a: Accion): string => a === base ? c.accion : "actual";
    const actual = barra.createDiv({ cls: "lmath-cuaderno-actual" });
    actual.setCssStyles({ height: `${lado}px` });
    montarIcono(actual, ICONO_ACCION[c.accion], ladoIcono(lado));
    actual.createSpan({ text: nombreAccion(c.accion), attr: { dir: "auto" } });
    const ofrecidas = [...new Set([...(c.accion === base ? [] : [base]), ...c.otras])];
    const ponerAcciones = (donde: HTMLElement): void => { for (const a of ofrecidas) boton(donde, ICONO_ACCION[a], nombreAccion(a), () => cambiar(a, null, focoTras(a)), a); };
    if (c.accion !== base) {
      actual.addClass("lmath-cuaderno-elegida");
      montarIcono(actual, "close", 11);
      accionable(actual, () => cambiar(base, null, focoTras(base)));
      if (o.foco === "actual") enfocar(actual);
    }
    ponerAcciones(barra.createDiv({ cls: "lmath-cuaderno-otras" }));
    if (c.letras.length > 1) {
      const letras = barra.createDiv({ cls: "lmath-cuaderno-letras", attr: { role: "radiogroup" } });
      ponerTooltip(letras, T.letra);
      for (const l of c.letras) {
        const b = letras.createDiv({ cls: "lmath-cuaderno-letra", attr: { role: "radio", "aria-checked": String(l.nombre === c.letra) } });
        b.setCssStyles({ minWidth: `${lado}px`, height: `${lado}px` });
        math(b.createSpan(), l.tex);
        accionable(b, () => { if (l.nombre !== c.letra) cambiar("resolver", l, `letra ${l.nombre}`); });
        if (o.foco === `letra ${l.nombre}`) enfocar(b);
      }
    }

    const util = barra.createDiv({ cls: "lmath-cuaderno-utiles" });
    const secciones = seccionesTarjeta(c), mandos = new Map<PanelFila, HTMLElement>(), hechos = new Map<PanelFila, HTMLElement>();
    let abierto: PanelFila | null = null;
    const construir: Readonly<Record<PanelFila, (hueco: HTMLElement) => void>> = {
      pasos: (hueco) => montarPizarra(plugin, hueco, ctx, limpieza, t().procedimiento.nombre).pintar({ clave: 0, titulo: c.escrita, pasos: pasosEscritos(c) }),
      detalles: (hueco) => pintarSecciones(plugin, hueco.createDiv({ cls: "lmath-cuaderno-detalles" }), ctx, secciones, new Set()),
      grafica: (hueco) => montarGrafica(hueco, c),
      acciones: (hueco) => {
        const lista = hueco.createDiv({ cls: "lmath-cuaderno-lista" });
        const opcion = (icono: NombreIcono, nombre: string, accion: () => void): void => {
          const b = lista.createDiv({ cls: "lmath-cuaderno-opcion" });
          montarIcono(b, icono, ladoIcono(lado));
          b.createSpan({ text: nombre, attr: { dir: "auto" } });
          accionable(b, accion);
        };
        for (const a of ofrecidas) opcion(ICONO_ACCION[a], nombreAccion(a), () => { poner(null); cambiar(a, null, focoTras(a)); });
        if (secciones.length) opcion("info", T.chip, () => poner("detalles"));
        opcion("copy", T.copiar, copiar);
        opcion("image", t().exportar.chip, exportar);
        if (o.editar) opcion("edit", t().botones.editarBloque, o.editar);
      },
    };
    const poner = (nuevo: PanelFila | null): void => {
      abierto = nuevo;
      if (nuevo && !hechos.has(nuevo)) {
        const hueco = panel.createDiv({ cls: `lmath-cuaderno-${nuevo}` });
        hechos.set(nuevo, hueco);
        construir[nuevo](hueco);
      }
      for (const [k, hueco] of hechos) hueco.toggleClass("lmath-oculto", k !== nuevo);
      for (const [k, b] of mandos) { b.toggleClass("lmath-activo", k === nuevo); b.setAttr("aria-expanded", String(k === nuevo)); }
      panel.toggleClass("lmath-oculto", nuevo === null);
      o.alAbrir(nuevo);
    };
    const mando = (cual: PanelFila, icono: NombreIcono, nombre: string): void => {
      const b = boton(util, icono, nombre, () => poner(abierto === cual ? null : cual));
      b.addClass(`lmath-cuaderno-mando-${cual}`);
      b.setAttr("aria-expanded", "false");
      mandos.set(cual, b);
    };
    const copiar = (): void => {
      void fila.win.navigator.clipboard.writeText(c.copia).then(() => new Notice(T.copiado));
    };
    const exportar = (): void => abrirExportador({
      plugin, ruta: ctx.sourcePath, wrap: fila, canvas: fila.doc.createElement("canvas"), repintar: () => { /* no hay plano */ }, sinPlano: () => true,
      reparto: { estrecho: false, abierto: false, panel: null, ladoChip: lado }, renglones: () => renglonesTarjeta(c, abierto === "pasos"),
    });
    if (c.pasos.length) mando("pasos", "steps", t().procedimiento.ver);
    if (c.dibujo) mando("grafica", "graph", T.grafica);
    if (secciones.length) mando("detalles", "info", T.chip);
    boton(util, "copy", T.copiar, copiar).addClass("lmath-cuaderno-sobra");
    boton(util, "image", t().exportar.chip, exportar).addClass("lmath-cuaderno-sobra");
    if (o.editar) boton(util, "edit", t().botones.editarBloque, o.editar).addClass("lmath-cuaderno-sobra");
    mando("acciones", "more", T.mas);
    if (o.abierta && (o.abierta === "acciones" || mandos.has(o.abierta))) poner(o.abierta);
  };

  const pintarCuentas = (cuentas: HTMLElement, c: Tarjeta): void => {
    const principal = cuentas.createDiv({ cls: "lmath-cuaderno-principal" });
    const escrita = math(principal.createDiv({ cls: "lmath-cuaderno-escrita" }), c.escrita);
    const condiciones = (donde: HTMLElement, cs: readonly string[]): void => { if (cs.length) math(donde.createDiv({ cls: "lmath-cuaderno-condicion" }), condicionesEn(cs)); };
    if (c.clase === "expresion") {
      escrita.toggleClass("lmath-cuaderno-sola", c.resultado === null);
      if (c.resultado !== null) math(principal.createDiv({ cls: "lmath-cuaderno-resultado" }), `=${c.resultado}`);
      condiciones(principal, c.condiciones);
    } else {
      escrita.toggleClass("lmath-cuaderno-sola", c.accion === "demostrar");
      condiciones(principal, c.condiciones);
      const lista = c.soluciones.length + c.descartadas.length ? cuentas.createDiv({ cls: "lmath-cuaderno-soluciones" }) : null;
      for (const s of c.soluciones.slice(0, SOLUCIONES_A_LA_VISTA)) {
        const caja = lista!.createDiv({ cls: "lmath-cuaderno-solucion" });
        math(caja.createDiv({ cls: "lmath-cuaderno-resultado" }), s.tex);
        condiciones(caja, s.condiciones);
      }
      if (c.soluciones.length > SOLUCIONES_A_LA_VISTA) lista!.createDiv({ cls: "lmath-cuaderno-condicion", text: `+${c.soluciones.length - SOLUCIONES_A_LA_VISTA}` });
      for (const d of c.descartadas) {
        const caja = lista!.createDiv({ cls: "lmath-cuaderno-solucion lmath-cuaderno-descartada" });
        math(caja.createDiv({ cls: "lmath-cuaderno-tachada" }), d.tex);
        if (d.prueba) condiciones(caja, [d.prueba]); else caja.createDiv({ cls: "lmath-cuaderno-condicion", text: T.motivos[d.motivo], attr: { dir: "auto" } });
      }
    }
    for (const n of c.notas) pintarLineaPanel(plugin, cuentas.createDiv({ cls: "lmath-cuaderno-nota" }), textoNota(n, c), ctx.sourcePath, limpieza);
    if (c.complejas.length) {
      const linea = cuentas.createDiv({ cls: "lmath-cuaderno-nota", attr: { dir: "auto" } });
      linea.createSpan({ text: `${T.complejas}: ` });
      math(linea.createSpan(), c.complejas.slice(0, COMPLEJAS_A_LA_VISTA).join(",\\;\\;") + (c.complejas.length > COMPLEJAS_A_LA_VISTA ? ",\\;\\ldots" : ""));
    }
    if (c.ejemplo) math(cuentas.createDiv({ cls: "lmath-cuaderno-condicion" }), `${c.ejemplo.valores}:\\quad ${c.ejemplo.prueba}`);
  };

  const montarGrafica = (hueco: HTMLElement, c: Tarjeta): void => {
    const { modo, source } = c.dibujo!, ruta = `:lmath-algebra-${++cuenta}`;
    let valla = `\`\`\`_${modo}\n${source}\n\`\`\``;
    const bloque = limpieza.addChild(new BloqueEnMemoria(o.montar, ruta, hueco));
    limpieza.register(abrirTextoEnMemoria(ruta, { leer: () => valla, escribir: (nueva) => { valla = nueva; void bloque.pintar(valla); } }));
    guardarEstado(ruta, source, { vista: null, plegado: true, valores: new Map() });
    void bloque.pintar(valla);
  };

  const medidor = new ResizeObserver(() => { if (fila.querySelector(".lmath-cuaderno-cuentas") && fila.offsetHeight) alturas.guardar(texto, fila.offsetHeight); });
  medidor.observe(fila);
  limpieza.register(() => medidor.disconnect());
  actualizar();
}
