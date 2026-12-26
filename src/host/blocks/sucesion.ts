import { MarkdownRenderChild, Notice, type MarkdownPostProcessorContext } from "obsidian";

import { alternarLinea, escribirMovidas, estaPuesta, lineasDe, moverInicial } from "../../sucesiones/edicion";
import { idx } from "../../sucesiones/latex";
import { leerSucesiones, renglones, type BloqueSucesiones, type ErrorBloque, type Escrita, type Pieza } from "../../sucesiones/lectura";
import {
  dibujarTelarana, dibujarTerminos, etiquetasTelarana, etiquetasTerminos, inicioTelarana, limitesTelarana, limitesTerminos, puntoEn, type Punto,
} from "../../sucesiones/renderSucesion";
import { haySolo, sucesionDe, vistaDe, type Vista } from "../../sucesiones/vista";
import { Camara } from "../../engine/interaction/Camara";
import { separarParametros } from "../../engine/parsing/parametros";
import { Overlay } from "../../engine/rendering/overlay/Overlay";
import { UNIDADES_EJES_NUMERICAS } from "../../engine/rendering/overlay/graduacionPi";
import { colorCurva } from "../../engine/rendering/paleta";
import { idiomaActivo, t } from "../../i18n";
import { leerCabeceraGraph, lineaDeValla } from "../cabeceraGraph";
import type { Motor } from "../contexto";
import { guardarEstado, recuperarEstado } from "../estadoBloque";
import { montarInfoSecciones } from "../info/secciones";
import { seccionesSucesion } from "../info/sucesion";
import { esMovilVertical, esTactil } from "../plataforma";
import { montarBotonFormula } from "../ui/botonFormula";
import { colocarCambios } from "../ui/cambios";
import { montarIcono, ponerTooltip } from "../ui/controles";
import { montarChipExportar, parametrosALatex } from "../ui/exportar";
import { montarChipEditar } from "../ui/edicionBloque";
import { escribirSeccion } from "../ui/escrituraNota";
import { marcarChip } from "../ui/estilos";
import { hojaDe, montarFichaSucesion, renglonesSucesion, type FichaSucesion } from "../ui/fichaSucesion";
import { aplicarFuente } from "../ui/fuenteElegida";
import type { NombreIcono } from "../ui/iconos";
import { montarMenuCurva } from "../ui/menuCurva";
import { aCadenaRGBA, aplicarPaletaPlano } from "../ui/paletaCSS";
import { montarPanelFormulas } from "../ui/panelVector";
import { montarPizarra, renglonesHoja, type Hoja } from "../ui/pizarra";
import {
  ALTO_PANEL, ANCHO_MINIMO_COLUMNAS, PROPORCION_PLANO_FLOTANTE, altoColumnas, aplicarCajaPanel, avisarCambioDeReparto,
  ladoChip, ladoIcono, type Reparto,
} from "../ui/reparto";
import { montarRotulos } from "../ui/rotulos";
import { recordarPlegado } from "../plegados";

const REPOSO_MS = 120;
const CADENCIA_ZOOM_MS = 100;
const MS_POR_TERMINO = 260;
const ANIMACION_MAXIMA_MS = 6000;
/** Los pasos de la telaraña que se ven recorrer; los demás aparecen al final. */
const PASOS_ANIMADOS = 14;
const GLIFO = "a_{n}";

/** `n` es el índice: nunca un mando con deslizador. */
const RESERVADOS: ReadonlySet<string> = new Set(["n"]);
type Cara = "plano" | "pasos" | "telarana";
const CARAS: Readonly<Record<string, Cara>> = { "": "plano", "()": "plano", "(steps)": "pasos", "(cobweb)": "telarana" };

function avisoDe({ falla: f, linea }: ErrorBloque): { etiqueta: string; detalle: string } {
  const T = t().sucesion.errores, G = t().geo.errores;
  switch (f.tipo) {
    case "ilegible": return G.ilegible(linea);
    case "repetida": return G.repetido(f.nombre);
    case "sinInicial": case "desconocida": case "simbolo": return T[f.tipo](f.nombre, linea);
    case "sinTermino": return T.sinTermino(`${f.nombre}(${f.n})`, linea);
    default: return T[f.tipo](linea);
  }
}

/** Bloque `_sequence`: los términos como puntos, las sumas parciales, el límite y la telaraña de una recurrencia. */
export async function procesarSucesion(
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

  const cabecera = leerCabeceraGraph(el, ctx, "sequence");
  let cuadroCabecera = 0;
  limpieza.registerEvent(motor.plugin.app.workspace.on("editor-change", () => {
    ventana.cancelAnimationFrame(cuadroCabecera);
    cuadroCabecera = ventana.requestAnimationFrame(() => {
      if (cerrado || !el.isConnected || leerCabeceraGraph(el, ctx, "sequence") === cabecera) return;
      limpieza.unload();
      el.empty();
      void procesarSucesion(motor, source, el, ctx);
    });
  }));
  limpieza.register(() => ventana.cancelAnimationFrame(cuadroCabecera));

  const revelar = () => contenedor.setCssStyles({ visibility: "visible" });
  contenedor.setCssStyles({ visibility: "hidden" });
  const redDeSeguridad = window.setTimeout(revelar, 2000);
  limpieza.register(() => window.clearTimeout(redDeSeguridad));

  const heredado = recuperarEstado(ctx.sourcePath, source);
  const caraPedida = CARAS[(cabecera ?? "").replace(/^_sequence/, "").replace(/\s+/g, "").toLowerCase()];
  const { parametros, source: cuerpo } = separarParametros(source, RESERVADOS);
  const valores = new Map(parametros.map((p) => [p.nombre, heredado?.valores.get(p.nombre) ?? p.valor] as const));
  const movidas = new Map<string, string>();
  const calcular = (): BloqueSucesiones => leerSucesiones(escribirMovidas(cuerpo, movidas), parametros, valores);
  /** Quien acaba de escribir la banda quiere verla, y una suma no la enseña. */
  const primeraVista = (b: BloqueSucesiones): number => {
    const ultima = b.piezas.length - 1, lineas = renglones(source), escribeBanda = /^\\(?:var)?epsilon\b/.test(lineas[lineas.length - 1]?.texto ?? "");
    return escribeBanda ? Math.max(0, b.piezas.map((p) => p.clase).lastIndexOf("sucesion")) : ultima;
  };
  let velo: HTMLElement | null = null;
  let bloque = calcular(), elegida = primeraVista(bloque), cara: Cara = caraPedida ?? "plano", avance = Infinity, activo: Punto | null = null;
  const mirar = (): Vista | null => bloque.piezas[elegida] ? vistaDe(bloque, bloque.piezas[elegida]) : null;
  let vista = mirar();
  let hoja: { readonly de: Pieza; readonly hoja: Hoja } | null = null;
  const hojaActual = (): Hoja => {
    const de = bloque.piezas[elegida];
    if (hoja?.de !== de) hoja = { de, hoja: hojaDe(de, haySolo(bloque)) };
    return hoja.hoja;
  };
  const seDesarrolla = (): boolean => velo === null && bloque.piezas.length > 0 && hojaActual().pasos.length > 0;
  const enPizarra = (): boolean => cara === "pasos" && seDesarrolla();
  const enTelarana = (): boolean => cara === "telarana" && !!vista?.telarana;

  const tactil = esTactil();
  const reparto: Reparto = {
    estrecho: false, abierto: false, panel: null, ladoChip: ladoChip(tactil), alto: ALTO_PANEL, panelCompleto: true, ficha: bloque.piezas.length > 0,
    ...recordarPlegado(motor.plugin.app, ctx, el, "sequence", source, heredado?.plegado),
  };
  let alCambiar: () => void = () => { /* el plano aún no está montado */ };
  let ficha: FichaSucesion | null = null, huecoFicha: HTMLElement | null = null;
  const pintarFicha = () => ficha?.pintar(bloque, elegida);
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
  canvas.setAttribute("aria-label", t().sucesion.lienzo);
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) {
    wrap.createEl("p", { text: t().canvasNoDisponible, attr: { dir: "auto" } });
    revelar();
    return;
  }
  const capaRotulos = wrap.createDiv({ cls: "lmath-rotulos" });
  const pizarra = montarPizarra(motor.plugin, wrap, ctx, limpieza, t().geo.desarrollo);
  const fallo = caraPedida === undefined ? t().sucesion.errores.cabecera : bloque.error ? avisoDe(bloque.error) : bloque.piezas.length ? null : t().sucesion.errores.vacio;
  let avisado = "";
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

  let agarrado: { readonly n: number; readonly pieza: number; readonly id: number; readonly linea: string; readonly escrita: Escrita; readonly x: number; readonly y: number; movido: boolean } | null = null;
  let camara: Camara;
  const colocarRotulos = montarRotulos(motor.plugin, capaRotulos, ctx, "lmath-rotulo-geo");
  /** Los puntos que se arrastran: los primeros términos escritos con un número suelto. */
  const asas = (): ReadonlySet<string> => new Set(bloque.piezas.flatMap((p) => p.clase === "sucesion" ? p.iniciales.filter((i) => i.escrita).map((i) => `${p.nombre}${i.n}`) : []));
  const pintar = () => {
    if (cerrado) return;
    aplicarPaletaPlano(wrap);
    const vp = camara.viewport();
    new Overlay(ctx2d, UNIDADES_EJES_NUMERICAS, { ejes: true, rejilla: true }).dibujar(vp);
    capaRotulos.toggleClass("lmath-oculto", velo !== null || !vista || enPizarra());
    if (velo || !vista || enPizarra()) return;
    const borde = 8 + reparto.ladoChip, web = enTelarana();
    if (web) dibujarTelarana(ctx2d, vp, vista, avance, activo !== null, asas().size > 0);
    else dibujarTerminos(ctx2d, vp, vista, avance, activo, asas());
    const { etiquetas, obstaculos } = web ? etiquetasTelarana(vp, vista, borde) : etiquetasTerminos(vp, vista, avance, activo, haySolo(bloque), borde);
    colocarRotulos(etiquetas, obstaculos, { ancho: vp.anchoPx, alto: vp.altoPx });
  };
  let cuadro = 0;
  const programar = () => { if (!cuadro) cuadro = ventana.requestAnimationFrame(() => { cuadro = 0; pintar(); }); };
  limpieza.register(() => ventana.cancelAnimationFrame(cuadro));

  const puntoBajo = (x: number, y: number): Punto | null => {
    if (velo || !vista || enPizarra() || avance < Infinity) return null;
    const vp = camara.viewport(), radio = tactil ? 26 : 14;
    if (!enTelarana()) return puntoEn(vp, vista, x, y, radio);
    const s = vista.telarana!, q = inicioTelarana(vp, s);
    return Math.hypot(q.x - x, q.y - y) < radio ? { traza: vista.trazas.find((r) => r.s === s)!, n: s.desde } : null;
  };
  const escritaDe = (p: Punto | null): Escrita | null => p && !p.traza.sumas ? p.traza.s.iniciales.find((i) => i.n === p.n)?.escrita ?? null : null;
  const resaltar = (p: Punto | null) => {
    canvas.toggleClass("lmath-sobre-punto", escritaDe(p) !== null);
    if (p?.n === activo?.n && p?.traza === activo?.traza) return;
    activo = p;
    programar();
  };
  let animacion = 0;
  const detener = () => { ventana.cancelAnimationFrame(animacion); avance = Infinity; };
  limpieza.register(() => ventana.cancelAnimationFrame(animacion));
  const animar = () => {
    if (!vista) return;
    detener();
    resaltar(null);
    if (ventana.matchMedia("(prefers-reduced-motion: reduce)").matches) { programar(); return; }
    const web = enTelarana(), desde = web ? vista.telarana!.desde : vista.desde - 1, hasta = web ? desde + PASOS_ANIMADOS : vista.hasta;
    const dura = Math.min(ANIMACION_MAXIMA_MS, (hasta - desde) * MS_POR_TERMINO * (web ? 2 : 1)), inicio = performance.now();
    const paso = () => {
      const u = (performance.now() - inicio) / dura;
      avance = u < 1 ? desde + u * (hasta - desde) : Infinity;
      pintar();
      if (u < 1) animacion = ventana.requestAnimationFrame(paso);
    };
    paso();
  };
  let chipImagen: HTMLElement | null = null;
  let sincronizarChips: () => void = () => { /* aún no hay botones */ };
  const mostrar = () => {
    vista = mirar();
    activo = null;
    pizarra.pintar(enPizarra() ? hojaActual() : null);
    sincronizarChips();
  };
  const elegir = (i: number) => {
    if (i === elegida) return;
    detener();
    elegida = i;
    mostrar();
    pintarFicha();
    info.refrescar();
    encuadrar();
    programar();
  };
  if (huecoFicha) ficha = montarFichaSucesion(motor.plugin, huecoFicha, ctx, elegir);
  pintarFicha();

  // Se registran antes que los de la cámara: quien agarra un punto no desplaza el plano.
  canvas.addEventListener("pointerdown", (e) => {
    if (agarrado) { e.stopImmediatePropagation(); return; }
    const punto = e.button === 0 ? puntoBajo(e.offsetX, e.offsetY) : null, escrita = escritaDe(punto);
    if (!punto || !escrita) return;
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    const linea = [...movidas].find(([, nueva]) => nueva === escrita.texto)?.[0] ?? escrita.texto;
    agarrado = { n: punto.n, pieza: bloque.piezas.indexOf(punto.traza.s), id: e.pointerId, linea, escrita, x: e.offsetX, y: e.offsetY, movido: false };
    resaltar(punto);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!agarrado) { if (!tactil && e.buttons === 0) resaltar(puntoBajo(e.offsetX, e.offsetY)); return; }
    e.stopImmediatePropagation();
    if (e.pointerId !== agarrado.id || (!agarrado.movido && Math.hypot(e.offsetX - agarrado.x, e.offsetY - agarrado.y) < 4)) return;
    agarrado.movido = true;
    const vp = camara.viewport(), web = enTelarana(), porPixel = web ? (vp.domX[1] - vp.domX[0]) / vp.anchoPx : (vp.domY[1] - vp.domY[0]) / vp.altoPx;
    const nueva = moverInicial(agarrado.escrita, web ? vp.domX[0] + e.offsetX * porPixel : vp.domY[1] - e.offsetY * porPixel, porPixel);
    if (movidas.get(agarrado.linea) === nueva) return;
    movidas.set(agarrado.linea, nueva);
    alCambiar();
  });
  const soltar = (e: PointerEvent) => {
    if (!agarrado || e.pointerId !== agarrado.id) return;
    e.stopImmediatePropagation();
    agarrado = null;
    if (tactil) resaltar(null);
  };
  canvas.addEventListener("pointerup", soltar);
  canvas.addEventListener("pointercancel", soltar);
  canvas.addEventListener("pointerleave", () => { if (!agarrado) resaltar(null); });

  camara = new Camara(canvas, ALTO_PANEL, { onViewport: programar, onCursor: () => { /* sin cruz de lectura */ }, onToque: (x, y) => { if (tactil) resaltar(puntoBajo(x, y)); } }, { seguirCursor: false });
  limpieza.register(() => camara.destruir());

  let ancho = 0, alto = 0, dprPrevio = 0, base = "";
  const vistaActual = () => { const v = camara.viewport(); return [...v.domX, ...v.domY].map((n) => n.toPrecision(9)).join(); };
  const encuadrar = () => {
    if (!vista) return;
    const bordes = { izquierdo: reparto.densidad ? 44 : reparto.ladoChip + 46, derecho: reparto.densidad ? 40 : reparto.ladoChip + 40, inferior: reparto.estrecho && !reparto.densidad ? reparto.ladoChip + 40 : 40 };
    camara.fijarLimitesBase(enTelarana() ? limitesTelarana(vista.telarana!, vista.limites.length === 1 ? vista.limites[0].v.n : null, ancho, alto, bordes) : limitesTerminos(vista, ancho, alto, bordes));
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
  mostrar();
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
  const casa = chip(0, "home", t().botones.vistaInicial), acercar = chip(1, "zoom_in", t().botones.acercar), alejar = chip(2, "zoom_out", t().botones.alejar);
  casa.addEventListener("click", () => { encuadrar(); programar(); });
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
  zoomMantenido(acercar, true);
  zoomMantenido(alejar, false);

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
    const linea = lineaDeValla(el, ctx, "sequence");
    if (linea === null) { new Notice(t().menuBloque.sinNota); return; }
    guardarEstado(ctx.sourcePath, nueva, { vista: vistaActual() === base ? null : camara.viewport(), plegado: reparto.plegado === true, valores: new Map(valores) });
    const seccion = { cabecera: cabecera ?? "_sequence", source };
    void escribirSeccion(motor.plugin.app, ctx.sourcePath, linea, "sequence", seccion, { ...seccion, source: nueva });
  };
  boton("undo", t().geo.deshacer, () => { movidas.clear(); alCambiar(); });
  boton("check", t().geo.guardar, () => escribir(conCambios()));

  const info = montarInfoSecciones(motor.plugin, wrap, ctx, lado, t().sucesion.chip,
    () => seccionesSucesion(bloque, elegida, enPizarra(), (i) => aCadenaRGBA(colorCurva(i))),
    (abierto) => { if (abierto) cerrarFormula(); });

  if (!fallo) {
    const menu = montarMenuCurva(motor.plugin, wrap, canvas, ctx, limpieza, source, { titulo: t().sucesion.anadir, clase: "lmath-menu-triangulo", clave: "sucesion" });
    const anadir = chip(0, "series", t().sucesion.anadir, true), pasos = chip(0, "steps", t().sucesion.pasos, true), web = chip(0, "repeat", t().sucesion.telarana, true), mover = chip(0, "play", t().sucesion.animar, true);
    menu.colgarDe(anadir, () => {
      info.cerrar();
      const s = sucesionDe(bloque.piezas[elegida]);
      menu.abrir(lado, lado, lineasDe(bloque, s).map(({ que, linea }) => ({
        texto: `$${que === "banda" ? `\\left|${idx(s.nombre, "n")}-L\\right|<\\varepsilon` : linea}$`,
        marcada: estaPuesta(conCambios(), linea), accion: () => escribir(alternarLinea(conCambios(), linea)),
      })));
    });
    const girar = (a: Cara) => {
      detener();
      const antes = enTelarana();
      cara = cara === a ? "plano" : a;
      mostrar();
      if (enTelarana() !== antes) encuadrar();
      info.refrescar();
      programar();
    };
    pasos.addEventListener("click", () => girar("pasos"));
    web.addEventListener("click", () => girar("telarana"));
    mover.addEventListener("click", animar);
    const vestir = (b: HTMLElement, puesta: boolean, icono: NombreIcono, titulo: string) => {
      b.setAttr("aria-pressed", String(puesta));
      ponerTooltip(b, puesta ? t().sucesion.plano : titulo);
      b.empty();
      montarIcono(b, puesta ? "plane" : icono, ladoIcono(lado));
    };
    sincronizarChips = () => {
      const pizarraPuesta = enPizarra(), aviso = velo !== null;
      vestir(pasos, pizarraPuesta, "steps", t().sucesion.pasos);
      vestir(web, enTelarana(), "repeat", t().sucesion.telarana);
      let fila = tactil ? 1 : 0;
      for (const [b, puesto] of [[anadir, true], [pasos, seDesarrolla()], [web, !!vista?.telarana && !pizarraPuesta && !aviso], [mover, !pizarraPuesta && !aviso]] as const) {
        b.toggleClass("lmath-oculto", !puesto);
        if (puesto) b.setCssStyles({ top: `${6 + fila++ * (lado + 4)}px` });
      }
      for (const b of [casa, acercar, alejar]) b.toggleClass("lmath-oculto", pizarraPuesta);
      chipImagen?.setCssStyles({ top: `${6 + (pizarraPuesta ? 0 : 3) * (lado + 4)}px` });
    };
    sincronizarChips();
  }

  let reposo = 0, cuadroCambio = 0;
  alCambiar = () => {
    if (!cuadroCambio) cuadroCambio = ventana.requestAnimationFrame(() => {
      cuadroCambio = 0;
      bloque = calcular();
      elegida = Math.min(elegida, Math.max(0, bloque.piezas.length - 1));
      cambios.toggleClass("lmath-oculto", movidas.size === 0);
      avisar(caraPedida === undefined ? t().sucesion.errores.cabecera : bloque.error ? avisoDe(bloque.error) : null);
      detener();
      mostrar();
      const s = agarrado && bloque.piezas[agarrado.pieza], traza = s && vista?.trazas.find((r) => r.s === s);
      if (agarrado && traza) activo = { traza, n: agarrado.n };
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
  if (!fallo) chipImagen = montarChipExportar({
    plugin: motor.plugin, ruta: ctx.sourcePath, wrap, canvas, reparto, repintar: () => { redimensionar(); pintar(); },
    sinPlano: enPizarra,
    renglones: () => enPizarra() ? renglonesHoja(hojaActual()) : renglonesSucesion(bloque),
    parametros: () => parametrosALatex(parametros, valores),
  }, wrap, 3, () => { cerrarFormula(); info.cerrar(); });
  sincronizarChips();
  if (tactil) montarChipEditar(motor.plugin, wrap, contenedor, ctx, lado);
  revelar();
}
