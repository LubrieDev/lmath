import { MarkdownRenderChild, Notice, type MarkdownPostProcessorContext } from "obsidian";

import { CacheAcotada } from "../../algebra/cacheAcotada";
import type { VistaEdo } from "../../diferenciales/contratos";
import { type Valores, anadirGrupo, anadirMetodo, moverGrupo, quitarFilas, redondeado, sinParametros } from "../../diferenciales/edicion";
import { type Escena, escenaDe, recuadro } from "../../diferenciales/escena";
import { calcularEdo, datosTex } from "../../diferenciales/hallar";
import { type Edo, type FallaEdo, ErrorEdo, NOMBRES_METODO, leerEdo } from "../../diferenciales/lectura";
import { type Asa, Curvas, asasDe, colorDe, colorMetodo, dibujarEdo, etiquetasEdo } from "../../diferenciales/renderEdo";
import { Camara } from "../../engine/interaction/Camara";
import { separarParametros, sustituirParametros } from "../../engine/parsing/parametros";
import { Overlay } from "../../engine/rendering/overlay/Overlay";
import { UNIDADES_EJES_NUMERICAS } from "../../engine/rendering/overlay/graduacionPi";
import { idiomaActivo, t } from "../../i18n";
import { leerCabeceraGraph, lineaDeValla } from "../cabeceraGraph";
import type { Motor } from "../contexto";
import { guardarEstado, recuperarEstado } from "../estadoBloque";
import { pasosEdo, seccionesEdo } from "../info/edo";
import { panelRemoto, textoPendiente } from "../info/panelRemoto";
import { montarInfoSecciones } from "../info/secciones";
import { esMovilVertical, esTactil } from "../plataforma";
import { montarBotonFormula } from "../ui/botonFormula";
import { colocarCambios } from "../ui/cambios";
import { montarIcono, ponerTooltip } from "../ui/controles";
import { montarChipExportar, parametrosALatex } from "../ui/exportar";
import { montarChipEditar } from "../ui/edicionBloque";
import { escribirSeccion } from "../ui/escrituraNota";
import { marcarChip } from "../ui/estilos";
import { type FichaEdo, montarFichaEdo, renglonesEdo } from "../ui/fichaEdo";
import { aplicarFuente } from "../ui/fuenteElegida";
import type { NombreIcono } from "../ui/iconos";
import { montarMenuCurva } from "../ui/menuCurva";
import { aCadenaRGBA, aplicarPaletaPlano } from "../ui/paletaCSS";
import { montarPanelFormulas } from "../ui/panelVector";
import { type Hoja, montarPizarra, renglonesHoja } from "../ui/pizarra";
import {
  ALTO_PANEL, ANCHO_MINIMO_COLUMNAS, PROPORCION_PLANO_FLOTANTE, altoColumnas, aplicarCajaPanel, avisarCambioDeReparto,
  ladoChip, ladoIcono, type Reparto,
} from "../ui/reparto";
import { montarRotulos } from "../ui/rotulos";
import { recordarPlegado } from "../plegados";

const REPOSO_MS = 120;
const CADENCIA_ZOOM_MS = 100;
const GLIFO = "y'";
/** Las letras de la ecuación: nunca un mando con deslizador. */
const RESERVADOS: ReadonlySet<string> = new Set(["x", "y", "t"]);
interface Cara { readonly pasos: boolean; readonly fase: boolean | null }
const CARAS: Readonly<Record<string, Cara>> = { "": { pasos: false, fase: null }, "()": { pasos: false, fase: null }, "(steps)": { pasos: true, fase: null }, "(phase)": { pasos: false, fase: true }, "(curves)": { pasos: false, fase: false } };
const calculadas = new CacheAcotada<VistaEdo>(60);

/** Bloque `_ode`: una ecuación diferencial o un sistema, sus curvas solución y cómo se resuelve. */
export async function procesarEdo(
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

  const cabecera = leerCabeceraGraph(el, ctx, "ode");
  let cuadroCabecera = 0;
  limpieza.registerEvent(motor.plugin.app.workspace.on("editor-change", () => {
    ventana.cancelAnimationFrame(cuadroCabecera);
    cuadroCabecera = ventana.requestAnimationFrame(() => {
      if (cerrado || !el.isConnected || leerCabeceraGraph(el, ctx, "ode") === cabecera) return;
      limpieza.unload();
      el.empty();
      void procesarEdo(motor, source, el, ctx);
    });
  }));
  limpieza.register(() => ventana.cancelAnimationFrame(cuadroCabecera));

  const revelar = () => contenedor.setCssStyles({ visibility: "visible" });
  contenedor.setCssStyles({ visibility: "hidden" });
  const redDeSeguridad = window.setTimeout(revelar, 2000);
  limpieza.register(() => window.clearTimeout(redDeSeguridad));

  const heredado = recuperarEstado(ctx.sourcePath, source);
  const caraPedida = CARAS[(cabecera ?? "").replace(/^_ode/, "").replace(/\s+/g, "").toLowerCase()];
  const { parametros } = separarParametros(source, RESERVADOS);
  const valores = new Map(parametros.map((p) => [p.nombre, heredado?.valores.get(p.nombre) ?? p.valor] as const));
  /** El bloque con lo que se ha movido o añadido y todavía no está en la nota. */
  let texto = source;
  const enLetras = (): string => sinParametros(texto, separarParametros(texto, RESERVADOS).source);
  const enNumeros = (): string => sustituirParametros(enLetras(), parametros, valores);
  let falla: FallaEdo | null = null, vista: VistaEdo | null = null, escena: Escena | null = null, pendiente: string | null = null;
  const leer = (): Edo | null => {
    try { const d = leerEdo(enNumeros(), enLetras()); falla = null; return d; } catch (x) { if (!(x instanceof ErrorEdo)) throw x; falla = x.falla; return null; }
  };
  let d = leer();
  const caraInicial = caraPedida ?? CARAS[""];
  let enPasos = caraInicial.pasos, fasePedida = caraInicial.fase;
  let velo: HTMLElement | null = null, activa: Asa | null = null;
  const enFase = (): boolean => !!escena?.conFase && (fasePedida ?? (d !== null && d.funciones.length > 1));
  const hojaActual = (): Hoja => ({ clave: 0, titulo: "", pasos: escena ? pasosEdo(escena, vista) : [] });
  const seDesarrolla = (): boolean => velo === null && hojaActual().pasos.length > 0;
  const enPizarra = (): boolean => enPasos && seDesarrolla();
  const rehacer = (): void => { escena = d && escenaDe(d, vista); };
  rehacer();

  const tactil = esTactil();
  const reparto: Reparto = {
    estrecho: false, abierto: false, panel: null, ladoChip: ladoChip(tactil), alto: ALTO_PANEL, panelCompleto: true, ficha: d !== null,
    ...recordarPlegado(motor.plugin.app, ctx, el, "ode", source, heredado?.plegado),
  };
  let alCambiar: () => void = () => { /* el plano aún no está montado */ };
  let ficha: FichaEdo | null = null, huecoFicha: HTMLElement | null = null;
  const colores = { grupo: (i: number): string => aCadenaRGBA(colorDe(escena!, i)), metodo: (i: number): string => aCadenaRGBA(colorMetodo(escena!, i)) };
  const pintarFicha = () => { if (d) ficha?.pintar(d, vista, pendiente, colores.grupo); };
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
  canvas.setAttribute("aria-label", t().edo.lienzo);
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) {
    wrap.createEl("p", { text: t().canvasNoDisponible, attr: { dir: "auto" } });
    revelar();
    return;
  }
  const capaRotulos = wrap.createDiv({ cls: "lmath-rotulos" });
  const pizarra = montarPizarra(motor.plugin, wrap, ctx, limpieza, t().geo.desarrollo);
  const queFalla = () => caraPedida === undefined ? t().edo.errores.cabecera : falla ? t().edo.errores[falla.codigo](falla.dato) : null;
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

  let agarrado: { readonly asa: Asa; readonly id: number; readonly de: string; readonly d: Edo; readonly x: number; readonly y: number; movido: boolean } | null = null;
  let camara: Camara;
  const curvas = new Curvas(), colocarRotulos = montarRotulos(motor.plugin, capaRotulos, ctx, "lmath-rotulo-geo");
  const pintar = () => {
    if (cerrado) return;
    aplicarPaletaPlano(wrap);
    const vp = camara.viewport(), oculto = velo !== null || !escena || enPizarra();
    new Overlay(ctx2d, UNIDADES_EJES_NUMERICAS, { ejes: true, rejilla: true }).dibujar(vp);
    capaRotulos.toggleClass("lmath-oculto", oculto);
    if (oculto || !escena) return;
    dibujarEdo(ctx2d, vp, escena, enFase(), curvas, activa);
    const { etiquetas, obstaculos } = etiquetasEdo(vp, escena, enFase(), curvas, activa, 8 + reparto.ladoChip);
    colocarRotulos(etiquetas, obstaculos, { ancho: vp.anchoPx, alto: vp.altoPx });
  };
  let cuadro = 0;
  const programar = () => { if (!cuadro) cuadro = ventana.requestAnimationFrame(() => { cuadro = 0; pintar(); }); };
  limpieza.register(() => ventana.cancelAnimationFrame(cuadro));

  const enPlano = (x: number, y: number) => {
    const vp = camara.viewport(), px = (vp.domX[1] - vp.domX[0]) / vp.anchoPx, py = (vp.domY[1] - vp.domY[0]) / vp.altoPx;
    return { x: vp.domX[0] + x * px, y: vp.domY[1] - y * py, px, py };
  };
  const asaBajo = (x: number, y: number): Asa | null => {
    if (velo || !escena || enPizarra()) return null;
    const { px, py } = enPlano(0, 0), en = enPlano(x, y);
    let mejor: Asa | null = null, menor = tactil ? 26 : 14;
    for (const a of asasDe(escena, enFase())) { const l = Math.hypot((a.x - en.x) / px, (a.y - en.y) / py); if (l < menor) { menor = l; mejor = a; } }
    return mejor;
  };
  const resaltar = (a: Asa | null) => {
    canvas.toggleClass("lmath-sobre-punto", a?.suelta === true);
    if (a?.grupo === activa?.grupo && a?.dato === activa?.dato && a?.x === activa?.x && a?.y === activa?.y) return;
    activa = a;
    programar();
  };
  const cifra = (v: number): string => String(Number(v.toPrecision(12)));
  /** Los valores del grupo con el dato `dato` en `(x, y)`. En una de primer orden también se mueve el punto donde se da. */
  const conPunto = (de: Edo, { grupo, dato }: Asa, p: ReturnType<typeof enPlano>): Valores => {
    const { datos } = de.grupos[grupo], sola = de.orden === 1 && de.funciones.length === 1, fase = enFase();
    return datos.map((k, i) => ({
      x: sola ? redondeado(p.x, p.px) : cifra(k.x),
      v: fase ? (i ? redondeado(p.y, p.py) : redondeado(p.x, p.px)) : i === dato ? redondeado(p.y, p.py) : cifra(k.v),
    }));
  };
  /** Pulsar el plano pide la solución que pasa por ahí. */
  const trazarPor = (x: number, y: number) => {
    if (velo || !d || enPizarra()) return;
    const p = enPlano(x, y), a = redondeado(p.x, p.px), b = redondeado(p.y, p.py), fase = enFase();
    if (!fase && d.funciones.length > 1) return;
    texto = anadirGrupo(texto, d, fase ? [{ x: "0", v: a }, { x: "0", v: b }] : d.orden === 2 ? [{ x: a, v: b }, { x: a, v: "0" }] : [{ x: a, v: b }]);
    alCambiar();
  };
  let chipImagen: HTMLElement | null = null;
  let sincronizarChips: () => void = () => { /* aún no hay botones */ };
  const mostrar = () => {
    pizarra.pintar(enPizarra() ? hojaActual() : null);
    sincronizarChips();
  };
  if (huecoFicha) ficha = montarFichaEdo(motor.plugin, huecoFicha, ctx);

  // Se registran antes que los de la cámara: quien agarra un punto no desplaza el plano.
  canvas.addEventListener("pointerdown", (e) => {
    if (agarrado) { e.stopImmediatePropagation(); return; }
    const asa = e.button === 0 ? asaBajo(e.offsetX, e.offsetY) : null;
    if (!asa || !d) return;
    if (!asa.suelta) { resaltar(asa); return; }
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    agarrado = { asa, id: e.pointerId, de: texto, d, x: e.offsetX, y: e.offsetY, movido: false };
    resaltar(asa);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!agarrado) { if (!tactil && e.buttons === 0) resaltar(asaBajo(e.offsetX, e.offsetY)); return; }
    e.stopImmediatePropagation();
    if (e.pointerId !== agarrado.id || (!agarrado.movido && Math.hypot(e.offsetX - agarrado.x, e.offsetY - agarrado.y) < 4)) return;
    agarrado.movido = true;
    const { asa, de, d: antes } = agarrado, nueva = moverGrupo(de, antes, antes.grupos[asa.grupo], conPunto(antes, asa, enPlano(e.offsetX, e.offsetY)));
    if (nueva === texto) return;
    texto = nueva;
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

  camara = new Camara(canvas, ALTO_PANEL, { onViewport: programar, onCursor: () => { /* sin cruz de lectura */ }, onToque: (x, y) => { if (!asaBajo(x, y)) trazarPor(x, y); } }, { seguirCursor: false });
  limpieza.register(() => camara.destruir());

  let ancho = 0, alto = 0, dprPrevio = 0, base = "";
  const vistaActual = () => { const v = camara.viewport(); return [...v.domX, ...v.domY].map((n) => n.toPrecision(9)).join(); };
  const encuadrar = () => {
    if (!escena) return;
    camara.fijarLimitesBase(recuadro(escena, enFase(), ancho, alto));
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
  const escribir = (nueva: string): void => {
    const linea = lineaDeValla(el, ctx, "ode");
    if (linea === null) { new Notice(t().menuBloque.sinNota); return; }
    guardarEstado(ctx.sourcePath, nueva, { vista: vistaActual() === base ? null : camara.viewport(), plegado: reparto.plegado === true, valores: new Map(valores) });
    const seccion = { cabecera: cabecera ?? "_ode", source };
    void escribirSeccion(motor.plugin.app, ctx.sourcePath, linea, "ode", seccion, { ...seccion, source: nueva });
  };
  boton("undo", t().geo.deshacer, () => { texto = source; alCambiar(); });
  boton("check", t().geo.guardar, () => escribir(texto));

  const info = montarInfoSecciones(motor.plugin, wrap, ctx, lado, t().edo.chip,
    () => escena ? seccionesEdo(escena, vista, pendiente, colores) : [],
    (abierto) => { if (abierto) cerrarFormula(); });

  if (!fallo) {
    const T = t().edo, menu = montarMenuCurva(motor.plugin, wrap, canvas, ctx, limpieza, source, { titulo: T.anadir, clase: "lmath-menu-triangulo", clave: "edo" });
    const anadir = chip(0, "vector_field", T.anadir, true), pasos = chip(0, "steps", t().sucesion.pasos, true), girar = chip(0, "trace", T.fase, true);
    menu.colgarDe(anadir, () => {
      if (!d) return;
      info.cerrar();
      const { grupos, metodos } = d;
      menu.abrir(lado, lado, [
        ...NOMBRES_METODO.map((nombre) => {
          const puestos = metodos.filter((m) => m.nombre === nombre);
          return { texto: T.metodos[nombre], marcada: puestos.length > 0, accion: () => escribir(puestos.length ? quitarFilas(texto, puestos.map((m) => m.fila)) : anadirMetodo(texto, nombre)) };
        }),
        ...grupos.filter((g) => g.suelto).map((g) => ({ texto: `$${datosTex(d!, g)}$`, marcada: true, accion: () => escribir(quitarFilas(texto, g.filas)) })),
      ]);
    });
    pasos.addEventListener("click", () => { enPasos = !enPizarra(); mostrar(); info.refrescar(); programar(); });
    girar.addEventListener("click", () => { fasePedida = !enFase(); resaltar(null); mostrar(); encuadrar(); programar(); });
    const vestir = (b: HTMLElement, puesta: boolean, icono: NombreIcono, titulo: string, volver: string) => {
      b.setAttr("aria-pressed", String(puesta));
      ponerTooltip(b, puesta ? volver : titulo);
      b.empty();
      montarIcono(b, puesta ? "plane" : icono, ladoIcono(lado));
    };
    sincronizarChips = () => {
      const pizarraPuesta = enPizarra(), aviso = velo !== null;
      vestir(pasos, pizarraPuesta, "steps", t().sucesion.pasos, t().sucesion.plano);
      vestir(girar, enFase(), "trace", T.fase, T.curvas);
      let fila = tactil ? 1 : 0;
      for (const [b, puesto] of [[anadir, true], [pasos, seDesarrolla()], [girar, !!escena?.conFase && !pizarraPuesta && !aviso]] as const) {
        b.toggleClass("lmath-oculto", !puesto);
        if (puesto) b.setCssStyles({ top: `${6 + fila++ * (lado + 4)}px` });
      }
      for (const b of [casa, acercar, alejar]) b.toggleClass("lmath-oculto", pizarraPuesta);
      chipImagen?.setCssStyles({ top: `${6 + (pizarraPuesta ? 0 : 3) * (lado + 4)}px` });
    };
    sincronizarChips();
  }

  const remoto = panelRemoto<VistaEdo | null>(motor.plugin, limpieza, "edo", calcularEdo, (r) => (r.estado === "terminado" && r.tipo === "edo" ? r.vista : undefined));
  /** Lo exacto llega después: mientras tanto el plano ya se ve y se puede mover. */
  const pedir = (): void => {
    if (cerrado || !d) return;
    const pedida = enNumeros(), hecha = calculadas.obtener(pedida), sinTocar = vistaActual() === base, e = hecha ? null : remoto.obtener(pedida, pedir);
    if (e && e.estado !== "listo") { pendiente = textoPendiente(e); pintarFicha(); info.refrescar(); return; }
    const primera = vista === null;
    vista = hecha ?? (e as { valor: VistaEdo | null }).valor;
    if (vista && !hecha) calculadas.guardar(pedida, vista);
    pendiente = null;
    curvas.olvidar();
    rehacer();
    pintarFicha();
    mostrar();
    info.refrescar();
    if (primera && sinTocar && !agarrado) encuadrar();
    programar();
  };
  const huella = (): string => JSON.stringify(d?.f, (_, v: unknown) => typeof v === "bigint" ? String(v) : v);
  let reposo = 0, cuadroCambio = 0, deVista = huella();
  alCambiar = () => {
    if (!cuadroCambio) cuadroCambio = ventana.requestAnimationFrame(() => {
      cuadroCambio = 0;
      d = leer();
      const ecuacion = huella();
      // Al mover una condición, lo general y los equilibrios siguen valiendo.
      vista = vista && ecuacion === deVista ? { ...vista, particulares: [], pasos: [] } : null;
      deVista = ecuacion;
      pendiente = t().calculo.calculando;
      curvas.olvidar();
      rehacer();
      cambios.toggleClass("lmath-oculto", texto === source);
      avisar(queFalla());
      if (agarrado && escena) activa = asasDe(escena, enFase()).find((a) => a.grupo === agarrado!.asa.grupo && a.dato === agarrado!.asa.dato) ?? null;
      mostrar();
      pintarFicha();
      pintar();
    });
    window.clearTimeout(reposo);
    reposo = window.setTimeout(pedir, REPOSO_MS);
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
    renglones: () => enPizarra() ? renglonesHoja(hojaActual()) : d ? renglonesEdo(d, vista, colores.grupo) : [],
    parametros: () => parametrosALatex(parametros, valores),
  }, wrap, 3, () => { cerrarFormula(); info.cerrar(); });
  sincronizarChips();
  pedir();
  if (tactil) montarChipEditar(motor.plugin, wrap, contenedor, ctx, lado);
  revelar();
}
