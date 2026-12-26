import { MarkdownRenderChild, Notice, type MarkdownPostProcessorContext } from "obsidian";

import { ASPECTOS_CONTORNO, alternarContorno, anadirPunto, type Contorno, ErrorContorno, type FallaContorno, leerContorno, moverPunto, quitarPunto, RESERVADOS_CONTORNO } from "../../contorno/lectura";
import { colorLigadura, colorPunto, type Cuadro, cuadroDe, dibujarContorno, etiquetasContorno, puntosDe } from "../../contorno/render";
import { sinParametros } from "../../diferenciales/edicion";
import type { LimitesVista } from "../../engine/contracts";
import type { Caja } from "../../espacio/contratos";
import { redondearCoordenada } from "../../geometria/lector";
import { Camara } from "../../engine/interaction/Camara";
import { separarParametros, sustituirParametros } from "../../engine/parsing/parametros";
import { colorCurva } from "../../engine/rendering/paleta";
import { Overlay } from "../../engine/rendering/overlay/Overlay";
import { UNIDADES_EJES_NUMERICAS } from "../../engine/rendering/overlay/graduacionPi";
import { idiomaActivo, t } from "../../i18n";
import { glifoEspacio, lineaEspacioALatex } from "../analysis/latexEspacio";
import { leerCabeceraGraph, lineaDeValla } from "../cabeceraGraph";
import type { Motor } from "../contexto";
import { guardarEstado, recuperarEstado } from "../estadoBloque";
import { montarExamen, montarInfoEspacio } from "../info/espacio";
import { esMovilVertical, esTactil } from "../plataforma";
import { montarBotonFormula } from "../ui/botonFormula";
import { colocarCambios } from "../ui/cambios";
import { montarIcono, ponerTooltip } from "../ui/controles";
import { montarChipExportar, parametrosALatex } from "../ui/exportar";
import { montarChipEditar } from "../ui/edicionBloque";
import { escribirSeccion } from "../ui/escrituraNota";
import { marcarChip } from "../ui/estilos";
import { aplicarFuente } from "../ui/fuenteElegida";
import type { NombreIcono } from "../ui/iconos";
import { montarMenuCurva } from "../ui/menuCurva";
import { aCadenaRGBA, aplicarPaletaPlano } from "../ui/paletaCSS";
import { montarPanelFormulas } from "../ui/panelVector";
import { type Hoja, montarPizarra, renglonesHoja } from "../ui/pizarra";
import { escrito } from "../ui/procedimiento";
import {
  ALTO_PANEL, ANCHO_MINIMO_COLUMNAS, PROPORCION_PLANO_FLOTANTE, altoColumnas, aplicarCajaPanel, avisarCambioDeReparto,
  ladoChip, ladoIcono, type Reparto,
} from "../ui/reparto";
import { montarRotulos } from "../ui/rotulos";
import { recordarPlegado } from "../plegados";

const CADENCIA_ZOOM_MS = 100;
/** Lo que se ve al abrir, y donde se buscan los puntos críticos que no salen de resolver las ecuaciones. */
const SEMI = 5, SIN_TECHO = 1e9, AIRE = 1.15;
const NUMERO = String.raw`\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*`, LIMITES = new RegExp(`^\\(${NUMERO},${NUMERO}:${NUMERO},${NUMERO}\\)$`);
interface Cara { readonly pasos: boolean; readonly limites: LimitesVista | null }
/** `_contour`, `_contour(steps)` o `_contour(x1,x2:y1,y2)`; `null` si la cabecera es otra cosa. */
function leerCara(cabecera: string | null): Cara | null {
  const sufijo = (cabecera ?? "").replace(/^_contour/, "").trim();
  if (sufijo === "" || sufijo === "()") return { pasos: false, limites: null };
  if (/^\(\s*steps\s*\)$/i.test(sufijo)) return { pasos: true, limites: null };
  const m = LIMITES.exec(sufijo)?.slice(1).map(Number);
  return m && m[0] < m[1] && m[2] < m[3] ? { pasos: false, limites: { domX: [m[0], m[1]], domY: [m[2], m[3]] } } : null;
}

/** Bloque `_contour`: una función de dos variables vista desde arriba, con su mapa de color y sus curvas de nivel. */
export async function procesarContorno(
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

  const cabecera = leerCabeceraGraph(el, ctx, "contour");
  let cuadroCabecera = 0;
  limpieza.registerEvent(motor.plugin.app.workspace.on("editor-change", () => {
    ventana.cancelAnimationFrame(cuadroCabecera);
    cuadroCabecera = ventana.requestAnimationFrame(() => {
      if (cerrado || !el.isConnected || leerCabeceraGraph(el, ctx, "contour") === cabecera) return;
      limpieza.unload();
      el.empty();
      void procesarContorno(motor, source, el, ctx);
    });
  }));
  limpieza.register(() => ventana.cancelAnimationFrame(cuadroCabecera));

  const revelar = () => contenedor.setCssStyles({ visibility: "visible" });
  contenedor.setCssStyles({ visibility: "hidden" });
  const redDeSeguridad = window.setTimeout(revelar, 2000);
  limpieza.register(() => window.clearTimeout(redDeSeguridad));

  const heredado = recuperarEstado(ctx.sourcePath, source);
  const cara = leerCara(cabecera);
  const { parametros, source: cuerpo } = separarParametros(source, RESERVADOS_CONTORNO);
  const valores = new Map(parametros.map((p) => [p.nombre, heredado?.valores.get(p.nombre) ?? p.valor] as const));
  /** El bloque con lo que se ha movido o añadido y todavía no está en la nota. */
  let texto = source, falla: FallaContorno | null = null;
  const enNumeros = (): string => sustituirParametros(sinParametros(texto, separarParametros(texto, RESERVADOS_CONTORNO).source), parametros, valores);
  const leer = (): Contorno | null => {
    try { const c = leerContorno(enNumeros()); falla = null; return c; } catch (x) { if (!(x instanceof ErrorContorno)) throw x; falla = x.falla; return null; }
  };
  let d = leer(), cuadroVista: { readonly clave: string; readonly de: Contorno; readonly cuadro: Cuadro } | null = null;
  let enPasos = cara?.pasos ?? false;
  let velo: HTMLElement | null = null, lectura: { x: number; y: number; punto: number | null } | null = null;
  const caja: Caja = [[...(cara?.limites?.domX ?? [-SEMI, SEMI])], [...(cara?.limites?.domY ?? [-SEMI, SEMI])], [-SIN_TECHO, SIN_TECHO]];
  const examen = montarExamen(motor.plugin, limpieza, () => ({ caja, cuerpo: d?.cuerpo ?? "" }), () => { if (!cerrado) alLlegarExamen(); });
  const estadoExamen = () => d ? examen.obtener() : { examen: null, pendiente: null };
  let alLlegarExamen: () => void = () => { /* el plano aún no está montado */ };
  let hoja: Hoja = { clave: 0, titulo: "", pasos: [] }, deExamen: unknown = null;
  const hojaActual = (): Hoja => {
    const { examen: e, pendiente } = estadoExamen();
    if (e && e !== deExamen) { deExamen = e; hoja = { clave: 0, titulo: "", pasos: e.pasos.map(escrito) }; }
    return e ? hoja : { clave: 0, titulo: "", pasos: pendiente ? [{ tex: "", aviso: pendiente }] : [] };
  };
  const enPizarra = (): boolean => enPasos && velo === null && hojaActual().pasos.length > 0;

  const tactil = esTactil();
  const reparto: Reparto = {
    estrecho: false, abierto: false, panel: null, ladoChip: ladoChip(tactil), alto: ALTO_PANEL, panelCompleto: true, ficha: false,
    ...recordarPlegado(motor.plugin.app, ctx, el, "contour", source, heredado?.plegado),
  };
  let alCambiar: () => void = () => { /* el plano aún no está montado */ };
  const lineas = cuerpo.split(/\r?\n/).filter((l) => l.trim() && !/^\s*(?:levels|show|hide)\s*:/i.test(l));
  await montarPanelFormulas(motor, contenedor, ctx, limpieza, reparto, {
    formulas: lineas.length ? lineas.map(lineaEspacioALatex) : ["z=\\text{[...]}"], glifos: lineas.length ? lineas.map(glifoEspacio) : ["z"],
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
  canvas.setAttribute("aria-label", t().contorno.lienzo);
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) {
    wrap.createEl("p", { text: t().canvasNoDisponible, attr: { dir: "auto" } });
    revelar();
    return;
  }
  const capaRotulos = wrap.createDiv({ cls: "lmath-rotulos" });
  const pizarra = montarPizarra(motor.plugin, wrap, ctx, limpieza, t().geo.desarrollo);
  const queFalla = () => cara === null ? t().contorno.errores.cabecera : falla ? t().contorno.errores[falla.codigo](falla.dato) : null;
  const fallo = queFalla();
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

  let agarrado: { readonly punto: number; readonly id: number; readonly de: string; readonly x: number; readonly y: number; movido: boolean } | null = null;
  let camara: Camara;
  const colocarRotulos = montarRotulos(motor.plugin, capaRotulos, ctx, "lmath-rotulo-geo");
  const pintar = () => {
    if (cerrado) return;
    aplicarPaletaPlano(wrap);
    const vp = camara.viewport(), oculto = velo !== null || !d || enPizarra();
    new Overlay(ctx2d, UNIDADES_EJES_NUMERICAS, { ejes: true, rejilla: true }).dibujar(vp);
    capaRotulos.toggleClass("lmath-oculto", oculto);
    if (oculto || !d) return;
    const clave = [...vp.domX, ...vp.domY, vp.anchoPx, vp.altoPx].join();
    if (cuadroVista?.clave !== clave || cuadroVista.de !== d) cuadroVista = { clave, de: d, cuadro: cuadroDe(d, vp) };
    const columna = 8 + reparto.ladoChip;
    dibujarContorno(ctx2d, vp, d, cuadroVista.cuadro, {
      marcas: estadoExamen().examen?.marcas ?? [], activa: lectura?.punto ?? null, escala: columna + 10, crearLienzo: () => createEl("canvas"),
      vedado: [{ x0: vp.anchoPx - columna, y0: 0, x1: vp.anchoPx, y1: 4 * (columna - 4) }, { x0: 0, y0: 0, x1: columna, y1: (tactil ? 4 : 3) * (columna - 4) }],
    });
    const { etiquetas, obstaculos } = etiquetasContorno(vp, d, lectura, columna);
    colocarRotulos(etiquetas, obstaculos, { ancho: vp.anchoPx, alto: vp.altoPx });
  };
  let cuadro = 0;
  const programar = () => { if (!cuadro) cuadro = ventana.requestAnimationFrame(() => { cuadro = 0; pintar(); }); };
  limpieza.register(() => ventana.cancelAnimationFrame(cuadro));

  const enPlano = (x: number, y: number) => {
    const vp = camara.viewport(), px = (vp.domX[1] - vp.domX[0]) / vp.anchoPx, py = (vp.domY[1] - vp.domY[0]) / vp.altoPx;
    return { x: vp.domX[0] + x * px, y: vp.domY[1] - y * py, px, py };
  };
  const puntoBajo = (x: number, y: number): number | null => {
    if (velo || !d || enPizarra()) return null;
    const { px, py } = enPlano(0, 0), en = enPlano(x, y);
    let mejor: number | null = null, menor = tactil ? 26 : 14;
    puntosDe(d).forEach(([a, b], i) => { const l = Math.hypot((a - en.x) / px, (b - en.y) / py); if (l < menor) { menor = l; mejor = i; } });
    return mejor;
  };
  /** Sobre un punto se lee el punto; en cualquier otro sitio, lo que hay bajo el cursor. */
  const leerEn = (x: number, y: number) => {
    const punto = puntoBajo(x, y), p = enPlano(x, y), en = punto === null ? null : puntosDe(d!)[punto];
    canvas.toggleClass("lmath-sobre-punto", punto !== null);
    lectura = en ? { x: en[0], y: en[1], punto } : { x: Number(redondearCoordenada(p.x, p.px)), y: Number(redondearCoordenada(p.y, p.py)), punto: null };
    programar();
  };
  const dejarDeLeer = () => { if (lectura) { lectura = null; canvas.toggleClass("lmath-sobre-punto", false); programar(); } };
  /** Pulsar el plano pide el gradiente y la curva de nivel de ese punto. */
  const marcarEn = (x: number, y: number) => {
    if (velo || !d || enPizarra()) return;
    const p = enPlano(x, y);
    texto = anadirPunto(texto, redondearCoordenada(p.x, p.px), redondearCoordenada(p.y, p.py));
    alCambiar();
  };
  let chipImagen: HTMLElement | null = null;
  let sincronizarChips: () => void = () => { /* aún no hay botones */ };
  const mostrar = () => {
    pizarra.pintar(enPizarra() ? hojaActual() : null);
    sincronizarChips();
  };

  // Se registran antes que los de la cámara: quien agarra un punto no desplaza el plano.
  canvas.addEventListener("pointerdown", (e) => {
    if (agarrado) { e.stopImmediatePropagation(); return; }
    const punto = e.button === 0 ? puntoBajo(e.offsetX, e.offsetY) : null;
    if (punto === null) return;
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    agarrado = { punto, id: e.pointerId, de: texto, x: e.offsetX, y: e.offsetY, movido: false };
    leerEn(e.offsetX, e.offsetY);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!agarrado) { if (!tactil && !velo && d) { if (e.buttons === 0) leerEn(e.offsetX, e.offsetY); else dejarDeLeer(); } return; }
    e.stopImmediatePropagation();
    if (e.pointerId !== agarrado.id || (!agarrado.movido && Math.hypot(e.offsetX - agarrado.x, e.offsetY - agarrado.y) < 4)) return;
    agarrado.movido = true;
    const p = enPlano(e.offsetX, e.offsetY), nueva = moverPunto(agarrado.de, agarrado.punto, redondearCoordenada(p.x, p.px), redondearCoordenada(p.y, p.py));
    if (nueva === texto) return;
    texto = nueva;
    alCambiar();
  });
  const soltar = (e: PointerEvent) => {
    if (!agarrado || e.pointerId !== agarrado.id) return;
    e.stopImmediatePropagation();
    agarrado = null;
    if (tactil) dejarDeLeer();
  };
  canvas.addEventListener("pointerup", soltar);
  canvas.addEventListener("pointercancel", soltar);
  canvas.addEventListener("pointerleave", () => { if (!agarrado) dejarDeLeer(); });

  camara = new Camara(canvas, ALTO_PANEL, { onViewport: programar, onCursor: () => { /* sin cruz de lectura */ }, onToque: (x, y) => { if (puntoBajo(x, y) === null) marcarEn(x, y); } }, { seguirCursor: false });
  limpieza.register(() => camara.destruir());

  let ancho = 0, alto = 0, dprPrevio = 0, base = "";
  const vistaActual = () => { const v = camara.viewport(); return [...v.domX, ...v.domY].map((n) => n.toPrecision(9)).join(); };
  /** El cuadrado de siempre, abierto hasta los puntos críticos que se conozcan. */
  const recuadro = (): LimitesVista => {
    const semi = Math.max(SEMI, ...(estadoExamen().examen?.marcas ?? []).flatMap(([x, y]) => [AIRE * Math.abs(x), AIRE * Math.abs(y)])), k = ancho / alto;
    return k >= 1 ? { domX: [-semi * k, semi * k], domY: [-semi, semi] } : { domX: [-semi, semi], domY: [-semi / k, semi / k] };
  };
  const encuadrar = () => {
    const pedidos = cara?.limites;
    camara.fijarLimitesBase(pedidos ?? recuadro());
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
  limpieza.registerEvent(motor.plugin.app.workspace.on("css-change", () => { aplicarPaletaPlano(wrap); programar(); }));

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
  limpieza.register(colocarCambios(wrap, cambios, lado, "imagen"));
  const boton = (icono: NombreIcono, titulo: string, accion: () => void): void => {
    const b = cambios.createDiv({ attr: { role: "button", tabindex: "0" } });
    ponerTooltip(b, titulo);
    b.setCssStyles({ width: `${lado}px`, height: `${lado}px` });
    marcarChip(b, icono === "check");
    montarIcono(b, icono, ladoIcono(lado));
    b.addEventListener("click", accion);
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); accion(); } });
  };
  const escribir = (nueva: string): void => {
    const linea = lineaDeValla(el, ctx, "contour");
    if (linea === null) { new Notice(t().menuBloque.sinNota); return; }
    guardarEstado(ctx.sourcePath, nueva, { vista: vistaActual() === base ? null : camara.viewport(), plegado: reparto.plegado === true, valores: new Map(valores) });
    const seccion = { cabecera: cabecera ?? "_contour", source };
    void escribirSeccion(motor.plugin.app, ctx.sourcePath, linea, "contour", seccion, { ...seccion, source: nueva });
  };
  boton("undo", t().geo.deshacer, () => { texto = source; alCambiar(); });
  boton("check", t().geo.guardar, () => escribir(texto));

  let ultima = d;
  const info = ultima === null ? { cerrar: () => { /* sin función no hay panel */ }, refrescar: () => { /* ídem */ } } : montarInfoEspacio(motor.plugin, wrap, ctx, lado, () => ({ escena: (ultima = d ?? ultima)!.escena, estado: estadoExamen() }), () => aCadenaRGBA(colorCurva(0)), (abierto) => { if (abierto) cerrarFormula(); });

  if (!fallo) {
    const T = t().contorno, menu = montarMenuCurva(motor.plugin, wrap, canvas, ctx, limpieza, source, { titulo: T.mostrar, clase: "lmath-menu-triangulo", clave: "contorno" });
    const aspecto = chip(0, "palette", T.mostrar, true), pasos = chip(0, "steps", t().sucesion.pasos, true);
    menu.colgarDe(aspecto, () => {
      if (!d) return;
      info.cerrar();
      menu.abrir(lado, lado, [
        ...ASPECTOS_CONTORNO.map((cual) => ({ texto: T.aspectos[cual], marcada: d!.aspecto.has(cual), accion: () => escribir(alternarContorno(texto, cual)) })),
        ...d.escena.gradientes.map((g, i) => ({ texto: `$\\nabla f\\left(${g.escrito.join(",\\ ")}\\right)$`, marcada: true, accion: () => escribir(quitarPunto(texto, i)) })),
      ]);
    });
    pasos.addEventListener("click", () => { enPasos = !enPizarra(); mostrar(); info.refrescar(); programar(); });
    const vestir = (b: HTMLElement, puesta: boolean, icono: NombreIcono, titulo: string, volver: string) => {
      b.setAttr("aria-pressed", String(puesta));
      ponerTooltip(b, puesta ? volver : titulo);
      b.empty();
      montarIcono(b, puesta ? "plane" : icono, ladoIcono(lado));
    };
    sincronizarChips = () => {
      const pizarraPuesta = enPizarra();
      vestir(pasos, pizarraPuesta, "steps", t().sucesion.pasos, t().sucesion.plano);
      let fila = tactil ? 1 : 0;
      for (const [b, puesto] of [[aspecto, !pizarraPuesta], [pasos, velo === null]] as const) {
        b.toggleClass("lmath-oculto", !puesto);
        if (puesto) b.setCssStyles({ top: `${6 + fila++ * (lado + 4)}px` });
      }
      for (const b of [casa, acercar, alejar]) b.toggleClass("lmath-oculto", pizarraPuesta);
      chipImagen?.setCssStyles({ top: `${6 + (pizarraPuesta ? 0 : 3) * (lado + 4)}px` });
    };
    sincronizarChips();
  }

  let primera = true;
  alLlegarExamen = () => {
    const sinTocar = vistaActual() === base;
    mostrar();
    info.refrescar();
    if (primera && estadoExamen().examen) { primera = false; if (sinTocar && !agarrado) encuadrar(); }
    programar();
  };
  let cuadroCambio = 0;
  alCambiar = () => {
    if (cuadroCambio) return;
    cuadroCambio = ventana.requestAnimationFrame(() => {
      cuadroCambio = 0;
      d = leer();
      cambios.toggleClass("lmath-oculto", texto === source);
      avisar(queFalla());
      const en = d && agarrado ? puntosDe(d)[agarrado.punto] : null;
      if (en && agarrado) lectura = { x: en[0], y: en[1], punto: agarrado.punto };
      mostrar();
      info.refrescar();
      pintar();
    });
  };
  limpieza.register(() => ventana.cancelAnimationFrame(cuadroCambio));

  const renglonesPlano = () => {
    let g = 0, l = 0;
    return lineas.map((linea) => {
      const color = !d ? null : /^\s*gradient\s*:/.test(linea) ? colorPunto(d, g++) : /^\s*constraint\s*:/.test(linea) ? colorLigadura(d, l++) : null;
      return { tex: lineaEspacioALatex(linea), color: color && aCadenaRGBA(color) };
    });
  };
  const alternarFormula = (abrir: boolean) => {
    if (reparto.abierto === abrir) return;
    reparto.abierto = abrir;
    if (abrir) info.cerrar();
    aplicarCajaPanel(reparto);
    sincronizarBotonFormula();
    programar();
  };
  function cerrarFormula(): void { alternarFormula(false); }
  sincronizarBotonFormula = montarBotonFormula(motor.plugin, wrap, ctx, reparto, () => alternarFormula(!reparto.abierto), "z");
  sincronizarBotonFormula();
  if (!fallo) chipImagen = montarChipExportar({
    plugin: motor.plugin, ruta: ctx.sourcePath, wrap, canvas, reparto, repintar: () => { redimensionar(); pintar(); },
    sinPlano: enPizarra,
    renglones: () => enPizarra() ? renglonesHoja(hojaActual()) : renglonesPlano(),
    parametros: () => parametrosALatex(parametros, valores),
  }, wrap, 3, () => { cerrarFormula(); info.cerrar(); });
  sincronizarChips();
  if (estadoExamen().examen) alLlegarExamen();
  if (tactil) montarChipEditar(motor.plugin, wrap, contenedor, ctx, lado);
  revelar();
}
