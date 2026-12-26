import { MarkdownRenderChild, Notice, type MarkdownPostProcessorContext } from "obsidian";

import { separarParametros, sustituirParametros } from "../../engine/parsing/parametros";
import { Camara } from "../../engine/interaction/Camara";
import { Overlay } from "../../engine/rendering/overlay/Overlay";
import { UNIDADES_EJES_NUMERICAS } from "../../engine/rendering/overlay/graduacionPi";
import { colorCurva } from "../../engine/rendering/paleta";
import { construir } from "../../geometria/construccion";
import type { AnguloFigura, CirculoFigura, Declaracion, ErrorGeo, Figura, PoligonoFigura } from "../../geometria/contratos";
import { nombreAngulo } from "../../geometria/desarrolloAngulo";
import { alternarPiezaAngulo, angulosEditables, piezasDeAngulo, piezasPara } from "../../geometria/edicionAngulo";
import { alternarPieza, circulosEditables, DE_CIRCUNFERENCIA, piezasPuestas, type PiezaCirculo } from "../../geometria/edicionCirculo";
import { alternarNotable, alternarSegunda, notablesDe, notablesPara, type Notable } from "../../geometria/edicion";
import { crearLector, gradosHacia, redondearCoordenada } from "../../geometria/lector";
import { conMovidos, escribirPuntos, leerGeo, leerOpcionesGeo } from "../../geometria/lectura";
import { marcasDe, type Marcas } from "../../geometria/marcas";
import { aPx, coloresDe, dibujarFigura, encuadreDe, etiquetasDe } from "../../geometria/renderGeo";
import { pasosDe, type PasoFigura } from "../../geometria/pasos";
import { asirMedidas, conMedidas, escribirMedidas } from "../../geometria/arrastreMedidas";
import { alternarComparacion, alternarPareja, comparables, comparadas, parejasPara, parejasPuestas } from "../../geometria/edicionRelacion";
import { nombrarFigura } from "../../geometria/desarrolloComparacion";
import { notaComparacion } from "../info/geoRelaciones";
import { alternarTransformacion, TRANSFORMACIONES, transformacionesPuestas } from "../../geometria/edicionTransformacion";
import { ESCRITURA } from "../../geometria/resolverPoligono";
import type { Valor } from "../../geometria/surdo";
import { idiomaActivo, t } from "../../i18n";
import { leerCabeceraGraph, lineaDeValla } from "../cabeceraGraph";
import type { Motor } from "../contexto";
import { guardarEstado, recuperarEstado } from "../estadoBloque";
import { hojaGeo, seccionesGeo } from "../info/geo";
import { montarInfoSecciones, type Seccion } from "../info/secciones";
import { montarAlternadorPizarra, SOLO_PLANO } from "../ui/procedimiento";
import { esMovilVertical, esTactil } from "../plataforma";
import { montarBotonFormula } from "../ui/botonFormula";
import { colocarCambios } from "../ui/cambios";
import { montarEtiquetaMath, montarIcono, ponerTooltip } from "../ui/controles";
import { montarRotulos } from "../ui/rotulos";
import { montarChipExportar, parametrosALatex } from "../ui/exportar";
import { montarChipEditar } from "../ui/edicionBloque";
import { escribirSeccion } from "../ui/escrituraNota";
import { marcarChip } from "../ui/estilos";
import { aplicarFuente } from "../ui/fuenteElegida";
import { describirLinea, pintarFichaGeo, renglonesGeo } from "../ui/fichaGeo";
import type { NombreIcono } from "../ui/iconos";
import { montarMenuCurva } from "../ui/menuCurva";
import { aCadenaRGBA, aplicarPaletaPlano } from "../ui/paletaCSS";
import { montarPanelFormulas } from "../ui/panelVector";
import {
  ALTO_PANEL, ANCHO_MINIMO_COLUMNAS, PROPORCION_PLANO_FLOTANTE, altoColumnas, aplicarCajaPanel, avisarCambioDeReparto,
  ladoChip, ladoIcono, type Reparto,
} from "../ui/reparto";
import { recordarPlegado } from "../plegados";

/** `x` e `y` nombran lados o rectas, no parámetros con deslizador. */
const RESERVADOS: ReadonlySet<string> = new Set(["x", "y"]);
const BARRA_PASOS_PX = 90;
const REPOSO_MS = 120;
const CADENCIA_ZOOM_MS = 100;

function avisoDe(e: ErrorGeo): { etiqueta: string; detalle: string } {
  const T = t().geo.errores;
  switch (e.tipo) {
    case "ilegible": return T.ilegible(e.linea);
    case "repetido": return T.repetido(e.nombre);
    case "desconocido": return T.desconocido(e.nombre, e.linea);
    case "radio": return T.radio(e.linea);
    case "sinTriangulo": return T.sinTriangulo(e.linea);
    case "cualTriangulo": return T.cualTriangulo(e.linea);
    case "sinPoligono": return T.sinPoligono(e.linea);
    case "cualPoligono": return T.cualPoligono(e.linea);
    case "poligono": {
      const ejemplo = e.clase ? `${ESCRITURA[e.clase].orden} ABCD: ${ESCRITURA[e.clase].datos}` : "";
      return { etiqueta: T.figuraImposible, detalle: e.motivo === "positivo" ? T.motivos.positivo(e.detalle) : T.motivosPoligono[e.motivo](e.motivo === "datos" ? ejemplo : e.detalle) };
    }
    case "triangulo": return { etiqueta: T.imposible, detalle: T.motivos[e.motivo](e.detalle) };
    case "anguloDado": case "sinTotal": case "sinSolucion": return T[e.tipo](e.linea);
    case "sinCirculo": return T.sinCirculo(e.linea);
    case "cualCirculo": return T.cualCirculo(e.linea);
    case "cabecera": return T.cabecera;
  }
}

const glifoDe = (ds: readonly Declaracion[]): string => {
  const d = ds.find((x) => ["poligono", "triangulo", "regular", "cuadrilatero", "circulo", "corona"].includes(x.tipo)) ?? ds.find((x) => x.tipo !== "punto");
  return d?.tipo === "medidos" || d?.tipo === "angulo" ? "\\angle" : d?.tipo === "circulo" || d?.tipo === "corona" ? "\\odot" : d?.tipo === "cuadrilatero" || (d?.tipo === "poligono" && d.vertices.length === 4) ? "\\square" : d?.tipo === "regular" || (d?.tipo === "poligono" && d.vertices.length > 4) ? "\\text{⬡}" : "\\triangle";
};

function nombreNotable(n: Notable): string {
  const T = t().geo;
  switch (n) {
    case "circunscrito": case "inscrito": case "nuevePuntos": return T.circulos[n];
    case "baricentro": case "ortocentro": case "centro": return T.centros[n];
    case "apotema": case "radio": return T.lineas[n][0];
    case "central": return T.clasesAngulo[n][0];
    case "interior": case "exterior": return T.clasesAngulo[n][1];
    default: return T.lineas[n][1];
  }
}

function nombrePieza(p: PiezaCirculo): string {
  const T = t().geo;
  return p === "radio" ? T.lineas.radio[0] : p === "diametro" ? T.diametro : T.circulo[p];
}

/** Bloque `_geo`: figuras planas rotuladas y medidas, con los puntos dados al alcance del dedo. */
export async function procesarGeo(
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

  const cabecera = leerCabeceraGraph(el, ctx, "geo");
  let cuadroCabecera = 0;
  limpieza.registerEvent(motor.plugin.app.workspace.on("editor-change", () => {
    ventana.cancelAnimationFrame(cuadroCabecera);
    cuadroCabecera = ventana.requestAnimationFrame(() => {
      if (cerrado || !el.isConnected || leerCabeceraGraph(el, ctx, "geo") === cabecera) return;
      limpieza.unload();
      el.empty();
      void procesarGeo(motor, source, el, ctx);
    });
  }));
  limpieza.register(() => ventana.cancelAnimationFrame(cuadroCabecera));

  const revelar = () => contenedor.setCssStyles({ visibility: "visible" });
  contenedor.setCssStyles({ visibility: "hidden" });
  const redDeSeguridad = window.setTimeout(revelar, 2000);
  limpieza.register(() => window.clearTimeout(redDeSeguridad));

  const heredado = recuperarEstado(ctx.sourcePath, source);
  const opciones = leerOpcionesGeo(cabecera);
  const { parametros: leidos, source: cuerpo } = separarParametros(source, RESERVADOS);
  const { declaraciones, error: errorLectura } = leerGeo(cuerpo);
  const parametros = leidos.map((p) => declaraciones.some((d) => d.tipo === "regular" && d.lados?.trim() === p.nombre)
    ? { ...p, entero: true, rango: p.rango ?? [3, 12] as const } : p);
  const valores = new Map(parametros.map((p) => [p.nombre, heredado?.valores.get(p.nombre) ?? p.valor] as const));
  const movidos = new Map<string, readonly string[]>(), memoria = new Map<string, Valor | null>();
  const medidas = new Map<number, readonly string[]>();
  let otroTriangulo = false, corrida = { x: 0, y: 0 };
  const escritas = () => conMedidas(declaraciones, medidas);
  const lector = () => ({ ...crearLector((s) => sustituirParametros(s, parametros, valores), movidos, memoria), otroTriangulo });
  const calcular = (): Figura => construir(escritas(), lector());
  let figura = calcular(), vista = figura, marcas: Marcas = marcasDe(vista), pasos: readonly PasoFigura[] = [], paso: number | null = null;

  const tactil = esTactil();
  const reparto: Reparto = {
    estrecho: false, abierto: false, panel: null, ladoChip: ladoChip(tactil), alto: ALTO_PANEL, panelCompleto: true, ficha: declaraciones.length > 0,
    ...recordarPlegado(motor.plugin.app, ctx, el, "geo", source, heredado?.plegado),
  };
  let alMoverParametro: () => void = () => { /* la figura aún no está montada */ };
  let huecoFicha: HTMLElement | null = null;
  let fichaDe = "", actualizarFicha: ReturnType<typeof pintarFichaGeo> = () => { /* aún sin ficha */ };
  const alDia = () => conMovidos(escritas(), movidos);
  const claveFicha = (): string => figura.poligonos.map((p) => p.automatico ? p.nombres.length : 0).join();
  const pintarFicha = () => { fichaDe = claveFicha(); if (huecoFicha) actualizarFicha = pintarFichaGeo(motor.plugin, huecoFicha, ctx, alDia(), figura, coloresDe(figura)); };
  await montarPanelFormulas(motor, contenedor, ctx, limpieza, reparto, {
    formulas: ["\\triangle\\text{[...]}"], ...(reparto.ficha ? { ficha: (hueco) => { huecoFicha = hueco; } } : {}), glifos: [glifoDe(declaraciones)],
    mandos: {
      parametros: parametros.map((p) => ({ ...p, valor: valores.get(p.nombre)! })),
      alCambiar: (nombre, v) => { valores.set(nombre, v); alMoverParametro(); },
    },
  });
  if (cerrado) return;

  const wrap = contenedor.createDiv({ cls: "lmath-grafica" });
  aplicarPaletaPlano(wrap);
  pintarFicha();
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
  canvas.setAttribute("aria-label", t().geo.lienzo);
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) {
    wrap.createEl("p", { text: t().canvasNoDisponible, attr: { dir: "auto" } });
    revelar();
    return;
  }
  const capaRotulos = wrap.createDiv({ cls: "lmath-rotulos" });
  const nota = wrap.createDiv({ cls: "lmath-geo-aviso lmath-oculto", attr: { dir: "auto" } });

  const fallo = opciones === null ? { tipo: "cabecera" } as const : errorLectura ?? figura.error;
  const vacio = declaraciones.length === 0 && !fallo;
  let velo: HTMLElement | null = null;
  const avisar = (aviso: { etiqueta: string; detalle: string } | null) => {
    velo?.remove();
    velo = null;
    if (!aviso) return;
    velo = wrap.createDiv();
    velo.createDiv({ cls: "lmath-velo" });
    const msg = velo.createDiv({ cls: "lmath-velo-mensaje", attr: { dir: "auto" } });
    msg.createDiv({ text: aviso.etiqueta, cls: "lmath-velo-titulo" });
    msg.createDiv({ text: aviso.detalle, cls: "lmath-velo-detalle" });
  };

  let activo: string | null = null, agarrado: { nombre: string; id: number; tirar?: (e: PointerEvent) => void } | null = null;
  let camara: Camara;

  const colocarRotulos = montarRotulos(motor.plugin, capaRotulos, ctx, "lmath-rotulo-geo");
  const rotular = () => {
    const vp = camara.viewport(), { etiquetas, obstaculos } = etiquetasDe(vista, vp, marcas, opciones?.ejes);
    colocarRotulos(etiquetas, obstaculos, { ancho: vp.anchoPx, alto: vp.altoPx });
  };

  const pintar = () => {
    if (cerrado) return;
    aplicarPaletaPlano(wrap);
    const vp = camara.viewport();
    if (opciones?.ejes || opciones?.rejilla) new Overlay(ctx2d, UNIDADES_EJES_NUMERICAS, opciones).dibujar(vp);
    else ctx2d.clearRect(0, 0, vp.anchoPx, vp.altoPx);
    capaRotulos.toggleClass("lmath-oculto", velo !== null);
    if (velo) return;
    dibujarFigura(ctx2d, vp, vista, marcas, activo);
    rotular();
  };
  let cuadro = 0;
  const programar = () => { if (!cuadro) cuadro = ventana.requestAnimationFrame(() => { cuadro = 0; pintar(); }); };
  limpieza.register(() => ventana.cancelAnimationFrame(cuadro));

  const puntoEn = (x: number, y: number): string | null => {
    const vp = camara.viewport();
    let mejor: string | null = null, menor = tactil ? 24 : 12;
    for (const p of vista.puntos.values()) {
      if (!p.movible) continue;
      const o = aPx(vp, p.en), d = Math.hypot(o.x - x, o.y - y);
      if (d < menor) { menor = d; mejor = p.nombre; }
    }
    return mejor;
  };
  const resaltar = (nombre: string | null) => {
    if (nombre === activo) return;
    activo = nombre;
    canvas.toggleClass("lmath-sobre-punto", nombre !== null);
    programar();
  };
  const tirarDeMedidas = (nombre: string, inicio: PointerEvent): ((e: PointerEvent) => void) | undefined => {
    const forma = figura.poligonos.find((q) => !q.imagen && q.nombres.includes(nombre)), d = escritas().find((q) => q.fila === forma?.fila);
    const mover = forma && d && asirMedidas(d, forma.nombres.indexOf(nombre), lector());
    if (!mover) return undefined;
    const { domX, domY, anchoPx } = camara.viewport(), porPixel = (domX[1] - domX[0]) / anchoPx, antes = corrida;
    return (e) => {
      const r = mover((e.offsetX - inicio.offsetX) * porPixel, (inicio.offsetY - e.offsetY) * porPixel, porPixel);
      if (!r) return;
      const [x, y] = r.corrida;
      medidas.set(d.fila, r.textos);
      corrida = { x: antes.x + x, y: antes.y + y };
      camara.fijarVista({ domX: [domX[0] - x, domX[1] - x], domY: [domY[0] - y, domY[1] - y] });
      alMoverParametro();
    };
  };
  // Se registran antes que los de la cámara: quien agarra un punto no desplaza el plano.
  canvas.addEventListener("pointerdown", (e) => {
    if (agarrado) { e.stopImmediatePropagation(); return; }
    const nombre = e.button === 0 ? puntoEn(e.offsetX, e.offsetY) : null;
    if (!nombre) return;
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    agarrado = { nombre, id: e.pointerId, tirar: tirarDeMedidas(nombre, e) };
    resaltar(nombre);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!agarrado) { if (!tactil && e.buttons === 0) resaltar(puntoEn(e.offsetX, e.offsetY)); return; }
    e.stopImmediatePropagation();
    if (e.pointerId !== agarrado.id) return;
    if (agarrado.tirar) { agarrado.tirar(e); return; }
    const vp = camara.viewport(), porPixel = (vp.domX[1] - vp.domX[0]) / vp.anchoPx;
    const p = figura.puntos.get(agarrado.nombre), giraEn = p?.vuelta && p.circulo, plano = [vp.domX[0] + e.offsetX * porPixel, vp.domY[1] - e.offsetY * porPixel];
    const par = giraEn ? [gradosHacia(plano, giraEn, porPixel)] : plano.map((v) => redondearCoordenada(v, porPixel));
    const previo = movidos.get(agarrado.nombre);
    if (previo?.join() === par.join()) return;
    movidos.set(agarrado.nombre, par);
    alMoverParametro();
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

  camara = new Camara(canvas, ALTO_PANEL, { onViewport: programar, onCursor: () => { /* sin cruz de lectura */ } }, { seguirCursor: false });
  limpieza.register(() => camara.destruir());

  let ancho = 0, alto = 0, dprPrevio = 0;
  let base = "";
  const vistaActual = () => { const v = camara.viewport(); return [...v.domX, ...v.domY].map((n) => n.toPrecision(9)).join(); };
  const encuadrar = () => {
    const e = encuadreDe(figura, ancho, alto, { derecho: reparto.densidad ? 34 : reparto.ladoChip + 34, inferior: (reparto.estrecho && !reparto.densidad ? reparto.ladoChip + 40 : 34) + (figura.avisos.size + figura.sinToque.length + figura.fuera.length || figura.comparaciones.some(notaComparacion) ? 30 : 0) + (paso === null ? 0 : BARRA_PASOS_PX) });
    if (!e) return;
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
  redimensionar();
  const observador = new ResizeObserver(() => redimensionar());
  observador.observe(wrap);
  const observadorReparto = new ResizeObserver(() => aplicarReparto());
  observadorReparto.observe(contenedor);
  ventana.addEventListener("resize", redimensionar);
  limpieza.register(() => { observador.disconnect(); observadorReparto.disconnect(); ventana.removeEventListener("resize", redimensionar); });
  limpieza.registerEvent(motor.plugin.app.workspace.on("css-change", () => { aplicarPaletaPlano(wrap); pintarFicha(); programar(); }));

  const lado = reparto.ladoChip;
  const chip = (fila: number, icono: NombreIcono, titulo: string): HTMLElement => {
    const b = wrap.createDiv();
    ponerTooltip(b, titulo);
    b.style.cssText = `position:absolute; right:8px; top:${6 + fila * (lado + 4)}px; width:${lado}px; height:${lado}px; z-index:5;`;
    marcarChip(b);
    montarIcono(b, icono, ladoIcono(lado));
    return b;
  };
  const casa = chip(0, "home", t().botones.vistaInicial), acercar = chip(1, "zoom_in", t().botones.acercar), alejar = chip(2, "zoom_out", t().botones.alejar);
  for (const b of [casa, acercar, alejar]) b.addClass(SOLO_PLANO);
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
  const conCambios = (): string => {
    const dudosos = otroTriangulo ? figura.poligonos.filter((p) => p.resuelto?.dos) : [];
    return dudosos.reduce((s, p) => alternarSegunda(s, p.nombres), escribirPuntos(escribirMedidas(source, declaraciones, medidas), movidos));
  };
  const escribir = (nueva: string): void => {
    const linea = lineaDeValla(el, ctx, "geo");
    if (linea === null) { new Notice(t().menuBloque.sinNota); return; }
    guardarEstado(ctx.sourcePath, nueva, { vista: vistaActual() === base ? null : camara.viewport(), plegado: reparto.plegado === true, valores: new Map(valores) });
    const seccion = { cabecera: cabecera ?? "_geo", source };
    void escribirSeccion(motor.plugin.app, ctx.sourcePath, linea, "geo", seccion, { ...seccion, source: nueva });
  };
  const verOtro = (si: boolean): void => {
    otroTriangulo = si;
    figura = calcular();
    encuadrar();
    alMoverParametro();
  };
  boton("undo", t().geo.deshacer, () => { movidos.clear(); medidas.clear(); camara.panear(corrida.x, corrida.y); corrida = { x: 0, y: 0 }; if (otroTriangulo) verOtro(false); else alMoverParametro(); });
  boton("check", t().geo.guardar, () => escribir(conCambios()));

  const info = montarInfoSecciones(motor.plugin, wrap, ctx, lado, t().geo.chip,
    () => secciones(),
    (abierto) => { if (abierto) cerrarFormula(); });

  const redondas = (): readonly CirculoFigura[] => circulosEditables(figura);
  const propios = (): readonly PoligonoFigura[] => figura.poligonos.filter((p) => !p.imagen);
  let filaIzquierda = tactil ? 1 : 0;
  const chipIzquierdo = (icono: NombreIcono, titulo: string): HTMLElement => {
    const b = chip(filaIzquierda++, icono, titulo);
    b.setCssStyles({ right: "auto", left: "8px" });
    return b;
  };
  if (!fallo && (propios().length || redondas().length)) {
    const tieneTriangulo = figura.poligonos.some((p) => p.vertices.length === 3);
    const menu = montarMenuCurva(motor.plugin, wrap, canvas, ctx, limpieza, source, { titulo: t().geo.anadir, clase: "lmath-menu-triangulo", clave: "anadir" });
    const opcionesDeFigura = (abrir: (p: PoligonoFigura) => void) => propios().map((p) =>
      ({ texto: `$${p.vertices.length === 3 ? "\\triangle " : ""}${p.nombres.join("")}$`, marcada: false, rama: true, accion: () => abrir(p) }));
    const abrirDe = (p: PoligonoFigura): void => {
      const figuras = propios().map((q) => q.nombres), puestos = notablesDe(declaraciones, p, figuras);
      menu.abrir(lado, lado, notablesPara(p).map((n) => ({
        texto: nombreNotable(n), marcada: puestos.has(n), accion: () => escribir(alternarNotable(conCambios(), n, p, figuras)),
      })));
    };
    const abrirDeCirculo = (c: CirculoFigura): void => {
      const puestas = piezasPuestas(declaraciones, c, figura);
      menu.abrir(lado, lado, DE_CIRCUNFERENCIA.map((n) => ({
        texto: nombrePieza(n), marcada: puestas.has(n), accion: () => escribir(alternarPieza(conCambios(), n, declaraciones, c, figura)),
      })));
    };
    const b = chipIzquierdo(tieneTriangulo ? "circumcenter" : figura.poligonos.length ? "apothem" : "circle_tangent", t().geo.anadir);
    menu.colgarDe(b, () => {
      info.cerrar();
      const circulos = redondas();
      if (propios().length + circulos.length === 1) { if (circulos.length) abrirDeCirculo(circulos[0]); else abrirDe(propios()[0]); return; }
      menu.abrir(lado, lado, [
        ...opcionesDeFigura(abrirDe),
        ...circulos.map((c) => ({ texto: `$\\odot ${c.centro}$`, marcada: false, rama: true, accion: () => abrirDeCirculo(c) })),
      ]);
    });
    if (propios().length) {
      const transformar = montarMenuCurva(motor.plugin, wrap, canvas, ctx, limpieza, source, { titulo: t().geo.transformar, clase: "lmath-menu-triangulo", clave: "transformar" });
      const altura = lado * 2, abrirTransformar = (p: PoligonoFigura): void => {
        const puestas = transformacionesPuestas(declaraciones, p);
        const T = t().geo, copias = parejasPuestas(declaraciones, p, figura);
        transformar.abrir(lado, altura, [
          ...comparables(p, figura).map((q) => ({
            texto: T.comparar(`$${nombrarFigura(q.nombres)}$`), marcada: comparadas(declaraciones, p, q),
            accion: () => escribir(alternarComparacion(conCambios(), declaraciones, p, q)),
          })),
          ...TRANSFORMACIONES.map((c) => ({
            texto: T.transformaciones[c], marcada: puestas.has(c), accion: () => escribir(alternarTransformacion(conCambios(), c, declaraciones, p)),
          })),
          ...parejasPara(p).filter(() => !p.automatico).map((c) => ({
            texto: c === "tales" ? T.relaciones.tales : T.copias[c], marcada: copias.has(c), accion: () => escribir(alternarPareja(conCambios(), c, declaraciones, p, figura)),
          })),
        ]);
      };
      transformar.colgarDe(chipIzquierdo("reflect", t().geo.transformar), () => {
        info.cerrar();
        if (propios().length === 1) abrirTransformar(propios()[0]); else transformar.abrir(lado, altura, opcionesDeFigura(abrirTransformar));
      });
    }
  }
  const editables = (): readonly AnguloFigura[] => angulosEditables(figura);
  if (!fallo && editables().length) {
    const T = t().geo, menu = montarMenuCurva(motor.plugin, wrap, canvas, ctx, limpieza, source, { titulo: T.anadirAngulo, clase: "lmath-menu-triangulo", clave: "angulo" });
    const altura = lado * (filaIzquierda + 1), abrirDe = (a: AnguloFigura): void => {
      const puestas = piezasDeAngulo(declaraciones, a);
      menu.abrir(lado, altura, piezasPara(a).map((p) => ({
        texto: T.derivados[p], marcada: puestas.has(p), accion: () => escribir(alternarPiezaAngulo(conCambios(), p, declaraciones, a)),
      })));
    };
    menu.colgarDe(chipIzquierdo("angle", T.anadirAngulo), () => {
      info.cerrar();
      const angulos = editables();
      if (angulos.length === 1) abrirDe(angulos[0]);
      else menu.abrir(lado, altura, angulos.map((a) => ({ texto: `$${nombreAngulo(a)}$`, marcada: false, rama: true, accion: () => abrirDe(a) })));
    });
  }

  const mostrarPaso = (): void => {
    pasos = paso === null ? [] : pasosDe(escritas(), figura, lector());
    paso = paso === null || pasos.length === 0 ? null : Math.min(paso, pasos.length - 1);
    vista = paso === null ? figura : pasos[paso].figura;
    marcas = marcasDe(vista);
  };
  let cerrarPasos = (): void => { /* no hay pasos que cerrar */ };
  if (!fallo && pasosDe(declaraciones, figura, lector()).length > 1) {
    const T = t().geo.pasos, barra = wrap.createDiv({ cls: "lmath-geo-pasos lmath-oculto", attr: { role: "group" } });
    barra.setAttr("aria-label", t().geo.desarrollo);
    const texto = barra.createDiv({ cls: "lmath-geo-paso-texto", attr: { "aria-live": "polite" } });
    const mandos = barra.createDiv({ cls: "lmath-geo-paso-mandos", attr: { dir: "ltr" } });
    const abridor = chipIzquierdo("steps", T.abrir);
    const irA = (nuevo: number | null): void => {
      const reencuadrar = (paso === null) !== (nuevo === null) && vistaActual() === base;
      paso = nuevo;
      mostrarPaso();
      if (reencuadrar) encuadrar();
      const abierto = paso !== null;
      barra.toggleClass("lmath-oculto", !abierto);
      wrap.toggleClass("lmath-por-pasos", abierto);
      marcarChip(abridor, false, abierto);
      if (paso !== null) {
        cuenta.setText(`${paso + 1} / ${pasos.length}`);
        anterior.disabled = paso === 0;
        siguiente.disabled = paso === pasos.length - 1;
        texto.empty();
        for (const d of pasos[paso].nuevas) {
          const { nombre, tex } = describirLinea(d, figura), linea = texto.createSpan({ cls: "lmath-geo-paso-linea" });
          if (nombre) linea.createSpan({ text: nombre, attr: { dir: "auto" } });
          if (tex) montarEtiquetaMath(motor.plugin, linea.createSpan(), tex, ctx);
        }
      }
      programar();
    };
    const mando = (icono: NombreIcono, titulo: string, accion: () => void): HTMLButtonElement => {
      const b = mandos.createEl("button", { attr: { type: "button" } });
      ponerTooltip(b, titulo);
      montarIcono(b, icono, 16);
      b.addEventListener("click", accion);
      return b;
    };
    const anterior = mando("chevron", T.anterior, () => irA(Math.max(0, (paso ?? 0) - 1)));
    anterior.addClass("lmath-geo-paso-atras");
    const cuenta = mandos.createSpan({ cls: "lmath-geo-paso-cuenta" });
    const siguiente = mando("chevron", T.siguiente, () => irA(Math.min(pasos.length - 1, (paso ?? 0) + 1)));
    mando("close", T.cerrar, () => irA(null));
    barra.addEventListener("keydown", (e) => {
      const salto = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (e.key === "Escape") irA(null);
      else if (salto && paso !== null) irA(Math.max(0, Math.min(pasos.length - 1, paso + salto)));
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    cerrarPasos = () => { if (paso !== null) irA(null); };
    abridor.addEventListener("click", () => { info.cerrar(); procedimiento?.cerrar(); irA(paso === null ? 0 : null); });
  }

  const secciones = (completo = false): Seccion[] => seccionesGeo(figura, coloresDe(figura), (i) => aCadenaRGBA(colorCurva(i)), completo);
  let chipImagen: HTMLElement | null = null;
  const procedimiento = fallo || vacio || hojaGeo(secciones(true)).pasos.length === 0 ? null
    : montarAlternadorPizarra(motor.plugin, wrap, ctx, limpieza, {
      chip: chipIzquierdo("equals", ""), icono: "equals", hoja: () => hojaGeo(secciones(true)),
      alCambiar: (abierto) => {
        cerrarPasos();
        cerrarFormula();
        info.cerrar();
        chipImagen?.setCssStyles({ top: `${6 + (abierto ? 0 : 3) * (lado + 4)}px` });
      },
    });

  let notaPuesta = "";
  const mostrarEstado = () => {
    cambios.toggleClass("lmath-oculto", movidos.size === 0 && medidas.size === 0 && !otroTriangulo);
    const T = t().geo, dos = figura.avisos.has("dos");
    const texto = [
      ...figura.sinCorte.map((n) => T.sinCorte(n)), ...figura.sinToque.map((n) => T.sinToque(n)), ...figura.fuera.map((n) => T.fuera(n)), figura.avisos.has("alineados") && T.alineados, figura.avisos.has("euler") && T.sinEuler,
      ...(["sinCircunscrito", "sinInscrito", "sinRegular", "sinAltura", "sinTangente", "sinComplemento", "sinSuplemento"] as const).map((a) => figura.avisos.has(a) && T.notas[a]), dos && T.dosTriangulos,
      ...figura.comparaciones.map((c) => {
        const falla = notaComparacion(c);
        return falla && figura.comparaciones.length > 1 ? `${c.a.join("")}, ${c.b.join("")}: ${falla}` : falla;
      }),
    ].filter(Boolean).join(" · ");
    if (texto !== notaPuesta) {
      notaPuesta = texto;
      nota.setText(texto);
      if (dos) nota.createEl("button", { text: T.verOtro, attr: { type: "button" } }).addEventListener("click", () => verOtro(!otroTriangulo));
    }
    nota.toggleClass("lmath-oculto", texto === "");
    avisar(fallo ? avisoDe(fallo) : vacio ? t().geo.errores.vacio : figura.error ? avisoDe(figura.error) : null);
  };
  mostrarEstado();
  programar();
  let reposo = 0, cuadroCambio = 0;
  alMoverParametro = () => {
    if (!cuadroCambio) cuadroCambio = ventana.requestAnimationFrame(() => {
      cuadroCambio = 0;
      figura = calcular();
      mostrarPaso();
      if (claveFicha() !== fichaDe) { pintarFicha(); encuadrar(); } else actualizarFicha(alDia(), figura);
      mostrarEstado();
      pintar();
      procedimiento?.refrescar();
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
  sincronizarBotonFormula = montarBotonFormula(motor.plugin, wrap, ctx, reparto, () => alternarFormula(!reparto.abierto), glifoDe(declaraciones));
  sincronizarBotonFormula();
  if (!fallo && !vacio) chipImagen = montarChipExportar({
    plugin: motor.plugin, ruta: ctx.sourcePath, wrap, canvas, reparto, repintar: () => { redimensionar(); pintar(); },
    sinPlano: () => procedimiento?.abierto() ?? false,
    renglones: () => procedimiento?.abierto() ? procedimiento.renglones() : renglonesGeo(alDia(), figura, coloresDe(figura)),
    parametros: () => parametrosALatex(parametros, valores),
  }, wrap, 3, () => { cerrarFormula(); info.cerrar(); });
  if (tactil) montarChipEditar(motor.plugin, wrap, contenedor, ctx, lado);
  revelar();
}
