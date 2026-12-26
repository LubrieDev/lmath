import { MarkdownRenderChild, Notice, type MarkdownPostProcessorContext } from "obsidian";

import { alternarLinea, editables, escribirMovidas, estaPuesta, lineaDe, moverNumero, type Anadido } from "../../complejos/edicion";
import { nodoLatex, nombreLatex, type Forma } from "../../complejos/latex";
import { leerComplejos, type BloqueComplejo, type ErrorBloque, type PiezaNumero } from "../../complejos/lectura";
import { leerExpresion } from "../../complejos/expresion";
import { complejoAPx, dibujarComplejos, encuadreComplejo, etiquetasComplejo } from "../../complejos/renderComplejo";
import { puntosDe, type PuntoComplejo } from "../../complejos/vista";
import { Camara } from "../../engine/interaction/Camara";
import { separarParametros, sustituirParametros } from "../../engine/parsing/parametros";
import { Overlay } from "../../engine/rendering/overlay/Overlay";
import { UNIDADES_EJES_NUMERICAS } from "../../engine/rendering/overlay/graduacionPi";
import { colorCurva } from "../../engine/rendering/paleta";
import { idiomaActivo, t } from "../../i18n";
import { leerCabeceraGraph, lineaDeValla } from "../cabeceraGraph";
import type { Motor } from "../contexto";
import { guardarEstado, recuperarEstado } from "../estadoBloque";
import { seccionesComplejo } from "../info/complejo";
import { montarInfoSecciones } from "../info/secciones";
import { esMovilVertical, esTactil } from "../plataforma";
import { montarBotonFormula } from "../ui/botonFormula";
import { colocarCambios } from "../ui/cambios";
import { montarIcono, ponerTooltip } from "../ui/controles";
import { montarChipExportar, parametrosALatex } from "../ui/exportar";
import { montarChipEditar } from "../ui/edicionBloque";
import { escribirSeccion } from "../ui/escrituraNota";
import { marcarChip } from "../ui/estilos";
import { montarFichaComplejo, renglonesComplejo, type FichaComplejo } from "../ui/fichaComplejo";
import { aplicarFuente } from "../ui/fuenteElegida";
import type { NombreIcono } from "../ui/iconos";
import { montarMenuCurva } from "../ui/menuCurva";
import { aCadenaRGBA, aplicarPaletaPlano } from "../ui/paletaCSS";
import { montarPanelFormulas } from "../ui/panelVector";
import {
  ALTO_PANEL, ANCHO_MINIMO_COLUMNAS, PROPORCION_PLANO_FLOTANTE, altoColumnas, aplicarCajaPanel, avisarCambioDeReparto,
  ladoChip, ladoIcono, type Reparto,
} from "../ui/reparto";
import { montarRotulos } from "../ui/rotulos";
import { recordarPlegado } from "../plegados";

const REPOSO_MS = 120;
const CADENCIA_ZOOM_MS = 100;
const GLIFO = "\\mathbb{C}";

/** Las letras con que se escriben los complejos nombran números, no mandos con deslizador. */
class NombresComplejos extends Set<string> {
  has(nombre: string): boolean { return /^(?:[zwuvi]|e$)(?:_?\{?\w{1,2}\}?)?$/.test(nombre); }
}
const RESERVADOS: ReadonlySet<string> = new NombresComplejos();
const FORMA_CABECERA: Readonly<Record<string, Forma>> = { "": "binomica", "()": "binomica", "(rectangular)": "binomica", "(polar)": "polar", "(exponential)": "exponencial" };

function avisoDe(e: ErrorBloque): { etiqueta: string; detalle: string } {
  const T = t().complejo.errores, G = t().geo.errores;
  switch (e.tipo) {
    case "ilegible": return G.ilegible(e.linea);
    case "repetido": return G.repetido(e.nombre);
    case "desconocido": return T.desconocido(e.nombre.replace(/_/g, ""), e.linea);
    default: return T[e.tipo](e.linea);
  }
}

/** Bloque `_complex`: números complejos en su plano, con sus operaciones, raíces y ecuaciones. */
export async function procesarComplejo(
  motor: Motor, source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext,
): Promise<void> {
  const contenedor = el.createDiv({ cls: "lmath-container", attr: { lang: idiomaActivo() } });
  aplicarFuente(contenedor, motor.obtenerAjustes());
  const limpieza = new MarkdownRenderChild(contenedor);
  let cerrado = false;
  limpieza.register(() => { cerrado = true; });
  ctx.addChild(limpieza);
  motor.registrarRecarga(limpieza, source, el, ctx);
  const ventana = contenedor.win;

  const cabecera = leerCabeceraGraph(el, ctx, "complex");
  let cuadroCabecera = 0;
  limpieza.registerEvent(motor.plugin.app.workspace.on("editor-change", () => {
    ventana.cancelAnimationFrame(cuadroCabecera);
    cuadroCabecera = ventana.requestAnimationFrame(() => {
      if (cerrado || !el.isConnected || leerCabeceraGraph(el, ctx, "complex") === cabecera) return;
      limpieza.unload();
      el.empty();
      void procesarComplejo(motor, source, el, ctx);
    });
  }));
  limpieza.register(() => ventana.cancelAnimationFrame(cuadroCabecera));

  const revelar = () => contenedor.setCssStyles({ visibility: "visible" });
  contenedor.setCssStyles({ visibility: "hidden" });
  const redDeSeguridad = window.setTimeout(revelar, 2000);
  limpieza.register(() => window.clearTimeout(redDeSeguridad));

  const heredado = recuperarEstado(ctx.sourcePath, source);
  const formaEscrita = FORMA_CABECERA[(cabecera ?? "").replace(/^_complex/, "").replace(/\s+/g, "").toLowerCase()];
  let forma: Forma = formaEscrita ?? "binomica";
  const { parametros, source: cuerpo } = separarParametros(source, RESERVADOS);
  const valores = new Map(parametros.map((p) => [p.nombre, heredado?.valores.get(p.nombre) ?? p.valor] as const));
  const movidas = new Map<string, string>();
  const calcular = (): BloqueComplejo => leerComplejos(escribirMovidas(cuerpo, movidas), (s) => sustituirParametros(s, parametros, valores));
  let bloque = calcular(), puntos: readonly PuntoComplejo[] = puntosDe(bloque);
  let elegido: string | null = puntos.length === 1 ? puntos[0].id : null, activo: string | null = null;

  const tactil = esTactil();
  const reparto: Reparto = {
    estrecho: false, abierto: false, panel: null, ladoChip: ladoChip(tactil), alto: ALTO_PANEL, panelCompleto: true, ficha: bloque.piezas.length > 0,
    ...recordarPlegado(motor.plugin.app, ctx, el, "complex", source, heredado?.plegado),
  };
  let alCambiar: () => void = () => { /* el plano aún no está montado */ };
  let ficha: FichaComplejo | null = null, huecoFicha: HTMLElement | null = null;
  const pintarFicha = () => ficha?.pintar(bloque, puntos, forma, elegido);
  await montarPanelFormulas(motor, contenedor, ctx, limpieza, reparto, {
    formulas: [`${GLIFO}\\text{[...]}`], ...(reparto.ficha ? { ficha: (hueco) => { huecoFicha = hueco; } } : {}), glifos: [GLIFO],
    mandos: {
      parametros: parametros.map((p) => ({ ...p, valor: valores.get(p.nombre)! })),
      alCambiar: (nombre, v) => { valores.set(nombre, v); alCambiar(); },
    },
  });
  if (cerrado) return;

  const wrap = contenedor.createDiv({ cls: "lmath-grafica" });
  aplicarPaletaPlano(wrap);
  wrap.style.cssText = `position:relative; width:100%; height:${ALTO_PANEL}px;`;
  reparto.plano = wrap;
  let sincronizarBotonFormula: () => void = () => { /* aún no hay botón */ };
  let anchoAplicado = -1;
  const aplicarReparto = () => {
    const ancho = contenedor.clientWidth;
    if (ancho <= 0) return;
    const estrecho = ancho < ANCHO_MINIMO_COLUMNAS || esMovilVertical();
    if (estrecho === reparto.estrecho && ancho === anchoAplicado) return;
    anchoAplicado = ancho;
    reparto.estrecho = estrecho;
    if (!estrecho) reparto.abierto = false;
    contenedor.toggleClass("lmath-estrecho", estrecho);
    aplicarCajaPanel(reparto);
    avisarCambioDeReparto(reparto);
    sincronizarBotonFormula();
    wrap.style.height = estrecho ? `${Math.round(ancho * PROPORCION_PLANO_FLOTANTE)}px` : `${altoColumnas(reparto)}px`;
  };
  aplicarReparto();

  const canvas = wrap.createEl("canvas", { cls: "lmath-lienzo-geo" });
  canvas.setAttribute("aria-label", t().complejo.lienzo);
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) {
    wrap.createEl("p", { text: t().canvasNoDisponible, attr: { dir: "auto" } });
    revelar();
    return;
  }
  const capaRotulos = wrap.createDiv({ cls: "lmath-rotulos" });
  const fallo = formaEscrita === undefined ? t().complejo.errores.cabecera : bloque.error ? avisoDe(bloque.error) : bloque.piezas.length ? null : t().complejo.errores.vacio;
  let velo: HTMLElement | null = null, avisado = "";
  const avisar = (aviso: { etiqueta: string; detalle: string } | null) => {
    const clave = aviso ? aviso.etiqueta + aviso.detalle : "";
    if (clave === avisado) return;
    avisado = clave;
    velo?.remove();
    velo = null;
    if (!aviso) return;
    velo = wrap.createDiv();
    velo.createDiv({ cls: "lmath-velo" });
    const msg = velo.createDiv({ cls: "lmath-velo-mensaje", attr: { dir: "auto" } });
    msg.createDiv({ text: aviso.etiqueta, cls: "lmath-velo-titulo" });
    msg.createDiv({ text: aviso.detalle, cls: "lmath-velo-detalle" });
  };

  let agarrado: { readonly punto: PuntoComplejo; readonly id: number; readonly linea: string; movido: boolean } | null = null;
  let camara: Camara;
  const colocarRotulos = montarRotulos(motor.plugin, capaRotulos, ctx, "lmath-rotulo-geo");
  const pintar = () => {
    if (cerrado) return;
    aplicarPaletaPlano(wrap);
    const vp = camara.viewport();
    new Overlay(ctx2d, UNIDADES_EJES_NUMERICAS, { ejes: true, rejilla: true }).dibujar(vp);
    capaRotulos.toggleClass("lmath-oculto", velo !== null);
    if (velo) return;
    dibujarComplejos(ctx2d, vp, bloque, puntos, elegido, activo);
    const { etiquetas, obstaculos } = etiquetasComplejo(vp, bloque, puntos, elegido, 8 + reparto.ladoChip);
    colocarRotulos(etiquetas, obstaculos, { ancho: vp.anchoPx, alto: vp.altoPx });
  };
  let cuadro = 0;
  const programar = () => { if (!cuadro) cuadro = ventana.requestAnimationFrame(() => { cuadro = 0; pintar(); }); };
  limpieza.register(() => ventana.cancelAnimationFrame(cuadro));

  const puntoEn = (x: number, y: number): PuntoComplejo | null => {
    const vp = camara.viewport();
    let mejor: PuntoComplejo | null = null, menor = tactil ? 26 : 13;
    for (const p of puntos) {
      const q = complejoAPx(vp, p.z), d = Math.hypot(q.x - x, q.y - y) - (p.movible ? 1 : 0);
      if (d < menor) { menor = d; mejor = p; }
    }
    return velo ? null : mejor;
  };
  const resaltar = (p: PuntoComplejo | null) => {
    canvas.toggleClass("lmath-sobre-punto", p?.movible === true);
    canvas.toggleClass("lmath-sobre-elegible", p !== null && !p.movible);
    if ((p?.id ?? null) === activo) return;
    activo = p?.id ?? null;
    programar();
  };
  const elegir = (id: string) => {
    elegido = elegido === id && puntos.length > 1 ? null : id;
    pintarFicha();
    info.refrescar();
    programar();
  };
  if (huecoFicha) ficha = montarFichaComplejo(motor.plugin, huecoFicha, ctx, { elegir, forma: (f) => { forma = f; pintarFicha(); } });
  pintarFicha();

  // Se registran antes que los de la cámara: quien agarra un número no desplaza el plano.
  canvas.addEventListener("pointerdown", (e) => {
    if (agarrado) { e.stopImmediatePropagation(); return; }
    const punto = e.button === 0 ? puntoEn(e.offsetX, e.offsetY) : null;
    if (!punto) return;
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    agarrado = { punto, id: e.pointerId, linea: cuerpo.split(/\r?\n/)[punto.pieza.fila].trim(), movido: false };
    resaltar(punto);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!agarrado) { if (!tactil && e.buttons === 0) resaltar(puntoEn(e.offsetX, e.offsetY)); return; }
    e.stopImmediatePropagation();
    if (e.pointerId !== agarrado.id || !agarrado.punto.movible) return;
    const vp = camara.viewport(), porPixel = (vp.domX[1] - vp.domX[0]) / vp.anchoPx, { linea, punto } = agarrado, q = complejoAPx(vp, punto.z);
    if (!agarrado.movido && Math.hypot(q.x - e.offsetX, q.y - e.offsetY) < 4) return;
    agarrado.movido = true;
    const nueva = moverNumero(linea, (punto.pieza as PiezaNumero).movible!, [vp.domX[0] + e.offsetX * porPixel, vp.domY[1] - e.offsetY * porPixel], porPixel);
    if (movidas.get(linea) === nueva) return;
    movidas.set(linea, nueva);
    alCambiar();
  });
  const soltar = (e: PointerEvent) => {
    if (!agarrado || e.pointerId !== agarrado.id) return;
    e.stopImmediatePropagation();
    const { punto, movido } = agarrado;
    agarrado = null;
    if (!movido && e.type === "pointerup") elegir(punto.id);
    if (tactil) resaltar(null);
  };
  canvas.addEventListener("pointerup", soltar);
  canvas.addEventListener("pointercancel", soltar);
  canvas.addEventListener("pointerleave", () => { if (!agarrado) resaltar(null); });

  camara = new Camara(canvas, ALTO_PANEL, { onViewport: programar, onCursor: () => { /* sin cruz de lectura */ } }, { seguirCursor: false });
  limpieza.register(() => camara.destruir());

  let ancho = 0, alto = 0, dprPrevio = 0, base = "";
  const vistaActual = () => { const v = camara.viewport(); return [...v.domX, ...v.domY].map((n) => n.toPrecision(9)).join(); };
  const encuadrar = () => {
    const e = encuadreComplejo(bloque, puntos, ancho, alto, { derecho: reparto.densidad ? 40 : reparto.ladoChip + 40, inferior: reparto.estrecho && !reparto.densidad ? reparto.ladoChip + 40 : 40 });
    camara.fijarEncuadreBase(e.semiY);
    camara.fijarCentroBase(e.x, e.y);
    base = vistaActual();
  };
  const redimensionar = () => {
    const w = Math.max(1, wrap.clientWidth), h = Math.max(1, wrap.clientHeight), dpr = reparto.densidad ?? Math.ceil(ventana.devicePixelRatio || 1);
    if (w === ancho && h === alto && dpr === dprPrevio) return;
    const primera = ancho === 0, sinTocar = !primera && vistaActual() === base;
    ancho = w; alto = h; dprPrevio = dpr;
    camara.redimensionar(w, h, dpr);
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (primera) {
      encuadrar();
      if (heredado?.vista) camara.fijarVista(heredado.vista);
    } else if (sinTocar) encuadrar();
    pintar();
  };
  avisar(fallo);
  redimensionar();
  const observador = new ResizeObserver(() => redimensionar());
  observador.observe(wrap);
  const observadorReparto = new ResizeObserver(() => aplicarReparto());
  observadorReparto.observe(contenedor);
  ventana.addEventListener("resize", redimensionar);
  limpieza.register(() => { observador.disconnect(); observadorReparto.disconnect(); ventana.removeEventListener("resize", redimensionar); });
  limpieza.registerEvent(motor.plugin.app.workspace.on("css-change", () => { aplicarPaletaPlano(wrap); pintarFicha(); programar(); }));

  const lado = reparto.ladoChip;
  const chip = (fila: number, icono: NombreIcono, titulo: string, izquierda = false): HTMLElement => {
    const b = wrap.createDiv();
    ponerTooltip(b, titulo);
    b.style.cssText = `position:absolute; ${izquierda ? "left" : "right"}:8px; top:${6 + fila * (lado + 4)}px; width:${lado}px; height:${lado}px; z-index:5;`;
    marcarChip(b);
    montarIcono(b, icono, ladoIcono(lado));
    return b;
  };
  chip(0, "home", t().botones.vistaInicial).addEventListener("click", () => { encuadrar(); programar(); });
  const zoomMantenido = (b: HTMLElement, acercar: boolean) => {
    let reloj: number | null = null;
    const fin = () => { if (reloj !== null) window.clearInterval(reloj); reloj = null; };
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      b.setPointerCapture(e.pointerId);
      camara.zoomCentrado(acercar);
      fin();
      reloj = window.setInterval(() => camara.zoomCentrado(acercar), CADENCIA_ZOOM_MS);
    });
    b.addEventListener("pointerup", fin);
    b.addEventListener("pointercancel", fin);
    limpieza.register(fin);
  };
  zoomMantenido(chip(1, "zoom_in", t().botones.acercar), true);
  zoomMantenido(chip(2, "zoom_out", t().botones.alejar), false);

  const cambios = wrap.createDiv({ cls: "lmath-geo-cambios lmath-oculto" });
  limpieza.register(colocarCambios(wrap, cambios, lado));
  const boton = (icono: NombreIcono, titulo: string, accion: () => void): void => {
    const b = cambios.createDiv({ attr: { role: "button", tabindex: "0" } });
    ponerTooltip(b, titulo);
    b.setCssStyles({ width: `${lado}px`, height: `${lado}px` });
    marcarChip(b, icono === "check");
    montarIcono(b, icono, ladoIcono(lado));
    b.addEventListener("click", accion);
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); accion(); } });
  };
  const conCambios = (): string => escribirMovidas(source, movidas);
  const escribir = (nueva: string): void => {
    const linea = lineaDeValla(el, ctx, "complex");
    if (linea === null) { new Notice(t().menuBloque.sinNota); return; }
    guardarEstado(ctx.sourcePath, nueva, { vista: vistaActual() === base ? null : camara.viewport(), plegado: reparto.plegado === true, valores: new Map(valores) });
    const seccion = { cabecera: cabecera ?? "_complex", source };
    void escribirSeccion(motor.plugin.app, ctx.sourcePath, linea, "complex", seccion, { ...seccion, source: nueva });
  };
  boton("undo", t().geo.deshacer, () => { movidas.clear(); alCambiar(); });
  boton("check", t().geo.guardar, () => escribir(conCambios()));

  const info = montarInfoSecciones(motor.plugin, wrap, ctx, lado, t().complejo.chip,
    () => seccionesComplejo(bloque, puntos, elegido, (i) => aCadenaRGBA(colorCurva(i))),
    (abierto) => { if (abierto) cerrarFormula(); });

  if (!fallo && editables(bloque).length) {
    const menu = montarMenuCurva(motor.plugin, wrap, canvas, ctx, limpieza, source, { titulo: t().complejo.anadir, clase: "lmath-menu-triangulo", clave: "complejo" });
    const opcion = (que: Anadido, a: string, b?: string) => {
      const linea = lineaDe(que, a, b), n = leerExpresion(linea);
      return {
        texto: `$${n ? nodoLatex(n) : `\\sqrt[3]{${nombreLatex(a)}}`}$`, marcada: estaPuesta(conCambios(), linea),
        accion: () => escribir(alternarLinea(conCambios(), linea)),
      };
    };
    const abrirDe = (a: PiezaNumero): void => {
      const n = a.nombre!, otros = editables(bloque).filter((p) => p !== a).slice(0, 3).map((p) => p.nombre!);
      menu.abrir(lado, lado, [
        opcion("conj", n), opcion("cuadrado", n), opcion("raices", n),
        ...otros.flatMap((b) => (["+", "-", "*", "/"] as const).map((que) => opcion(que, n, b))),
      ]);
    };
    menu.colgarDe(chip(tactil ? 1 : 0, "complex_plane", t().complejo.anadir, true), () => {
      info.cerrar();
      const lista = editables(bloque);
      if (lista.length === 1) abrirDe(lista[0]);
      else menu.abrir(lado, lado, lista.map((p) => ({ texto: `$${nombreLatex(p.nombre!)}$`, marcada: false, rama: true, accion: () => abrirDe(p) })));
    });
  }

  let reposo = 0, cuadroCambio = 0;
  alCambiar = () => {
    if (!cuadroCambio) cuadroCambio = ventana.requestAnimationFrame(() => {
      cuadroCambio = 0;
      bloque = calcular();
      puntos = puntosDe(bloque);
      cambios.toggleClass("lmath-oculto", movidas.size === 0);
      avisar(formaEscrita === undefined ? t().complejo.errores.cabecera : bloque.error ? avisoDe(bloque.error) : null);
      pintarFicha();
      pintar();
    });
    window.clearTimeout(reposo);
    reposo = window.setTimeout(() => info.refrescar(), REPOSO_MS);
  };
  limpieza.register(() => { window.clearTimeout(reposo); ventana.cancelAnimationFrame(cuadroCambio); });

  const alternarFormula = (abrir: boolean) => {
    if (reparto.abierto === abrir) return;
    reparto.abierto = abrir;
    if (abrir) info.cerrar();
    aplicarCajaPanel(reparto);
    sincronizarBotonFormula();
    programar();
  };
  function cerrarFormula(): void { alternarFormula(false); }
  sincronizarBotonFormula = montarBotonFormula(motor.plugin, wrap, ctx, reparto, () => alternarFormula(!reparto.abierto), GLIFO);
  sincronizarBotonFormula();
  if (!fallo) montarChipExportar({
    plugin: motor.plugin, ruta: ctx.sourcePath, wrap, canvas, reparto, repintar: () => { redimensionar(); pintar(); },
    renglones: () => renglonesComplejo(bloque, forma),
    parametros: () => parametrosALatex(parametros, valores),
  }, wrap, 3, () => { cerrarFormula(); info.cerrar(); });
  if (tactil) montarChipEditar(motor.plugin, wrap, contenedor, ctx, lado);
  revelar();
}
