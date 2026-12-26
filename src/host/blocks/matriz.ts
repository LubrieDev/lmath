import { MarkdownRenderChild, Notice, type MarkdownPostProcessorContext } from "obsidian";

import { alternarLinea, editables, escribirMovidas, estaPuesta, lineaDe, moverColumna, posibles, posiblesCon, type Anadido } from "../../matrices/edicion";
import { nombreLatex } from "../../complejos/latex";
import { tituloDe } from "../../matrices/latex";
import { esIncognita, leerMatrices, type BloqueMatrices, type ErrorBloque, type Escrita, type Pieza, type PiezaValor } from "../../matrices/lectura";
import { esSingular } from "../../matrices/matriz";
import { dibujarMatriz, encuadreMatriz, enPx, etiquetasMatriz, puntaDe } from "../../matrices/renderMatriz";
import { vistaDe, type Flecha, type Vista } from "../../matrices/vista";
import { Camara } from "../../engine/interaction/Camara";
import { separarParametros } from "../../engine/parsing/parametros";
import { Overlay } from "../../engine/rendering/overlay/Overlay";
import { UNIDADES_EJES_NUMERICAS } from "../../engine/rendering/overlay/graduacionPi";
import { colorCurva } from "../../engine/rendering/paleta";
import { idiomaActivo, t } from "../../i18n";
import { leerCabeceraGraph, lineaDeValla } from "../cabeceraGraph";
import type { Motor } from "../contexto";
import { guardarEstado, recuperarEstado } from "../estadoBloque";
import { seccionesMatriz } from "../info/matriz";
import { montarInfoSecciones } from "../info/secciones";
import { esMovilVertical, esTactil } from "../plataforma";
import { montarBotonFormula } from "../ui/botonFormula";
import { colocarCambios } from "../ui/cambios";
import { montarIcono, ponerTooltip } from "../ui/controles";
import { montarChipExportar, parametrosALatex } from "../ui/exportar";
import { montarChipEditar } from "../ui/edicionBloque";
import { escribirSeccion } from "../ui/escrituraNota";
import { marcarChip } from "../ui/estilos";
import { hojaDe, montarFichaMatriz, renglonesMatriz, seDesarrolla, type FichaMatriz } from "../ui/fichaMatriz";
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
const ANIMACION_MS = 1200;
const GLIFO = "\\begin{bmatrix}\\cdot\\end{bmatrix}";

/** Las letras con que se escriben las incógnitas no son mandos con deslizador: `x = 3` es una ecuación. */
class NombresIncognitas extends Set<string> {
  has(nombre: string): boolean { return esIncognita(nombre); }
}
const RESERVADOS: ReadonlySet<string> = new NombresIncognitas();
const PASOS_CABECERA: Readonly<Record<string, boolean>> = { "": false, "()": false, "(steps)": true };

function avisoDe({ falla: f, linea }: ErrorBloque): { etiqueta: string; detalle: string } {
  const T = t().matriz.errores, G = t().geo.errores;
  switch (f.tipo) {
    case "ilegible": return G.ilegible(linea);
    case "repetido": return G.repetido(f.nombre);
    case "desconocido": return T.desconocido(f.nombre.replace(/_/g, ""), linea);
    case "suma": case "producto": case "sistema": return T[f.tipo](f.a.replace(/ ?\\times ?/, "×"), f.b.replace(/ ?\\times ?/, "×"), linea);
    default: return T[f.tipo](linea);
  }
}

/** Bloque `_matrix`: matrices, sistemas y valores propios, con la transformación en el plano y el desarrollo en la pizarra. */
export async function procesarMatriz(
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

  const cabecera = leerCabeceraGraph(el, ctx, "matrix");
  let cuadroCabecera = 0;
  limpieza.registerEvent(motor.plugin.app.workspace.on("editor-change", () => {
    ventana.cancelAnimationFrame(cuadroCabecera);
    cuadroCabecera = ventana.requestAnimationFrame(() => {
      if (cerrado || !el.isConnected || leerCabeceraGraph(el, ctx, "matrix") === cabecera) return;
      limpieza.unload();
      el.empty();
      void procesarMatriz(motor, source, el, ctx);
    });
  }));
  limpieza.register(() => ventana.cancelAnimationFrame(cuadroCabecera));

  const revelar = () => contenedor.setCssStyles({ visibility: "visible" });
  contenedor.setCssStyles({ visibility: "hidden" });
  const redDeSeguridad = window.setTimeout(revelar, 2000);
  limpieza.register(() => window.clearTimeout(redDeSeguridad));

  const heredado = recuperarEstado(ctx.sourcePath, source);
  const pasosPedidos = PASOS_CABECERA[(cabecera ?? "").replace(/^_matrix/, "").replace(/\s+/g, "").toLowerCase()];
  const { parametros, source: cuerpo } = separarParametros(source, RESERVADOS);
  const valores = new Map(parametros.map((p) => [p.nombre, heredado?.valores.get(p.nombre) ?? p.valor] as const));
  const movidas = new Map<string, string>();
  const calcular = (): BloqueMatrices => leerMatrices(escribirMovidas(cuerpo, movidas), valores);
  let velo: HTMLElement | null = null;
  let bloque = calcular(), elegida = bloque.piezas.length - 1, enPasos = pasosPedidos === true, avance = 1, activa: string | null = null;
  const mirar = (): Vista | null => bloque.piezas[elegida] ? vistaDe(bloque, bloque.piezas[elegida]) : null;
  let vista = mirar();
  /** Lo que no cabe en un plano solo tiene pizarra. */
  const enPizarra = (): boolean => velo === null && bloque.piezas.length > 0 && (vista === null || enPasos && seDesarrolla(bloque.piezas[elegida]));

  const tactil = esTactil();
  const reparto: Reparto = {
    estrecho: false, abierto: false, panel: null, ladoChip: ladoChip(tactil), alto: ALTO_PANEL, panelCompleto: true, ficha: bloque.piezas.length > 0,
    ...recordarPlegado(motor.plugin.app, ctx, el, "matrix", source, heredado?.plegado),
  };
  let alCambiar: () => void = () => { /* el plano aún no está montado */ };
  let ficha: FichaMatriz | null = null, huecoFicha: HTMLElement | null = null;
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
  canvas.setAttribute("aria-label", t().matriz.lienzo);
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) {
    wrap.createEl("p", { text: t().canvasNoDisponible, attr: { dir: "auto" } });
    revelar();
    return;
  }
  const capaRotulos = wrap.createDiv({ cls: "lmath-rotulos" });
  const pizarra = montarPizarra(motor.plugin, wrap, ctx, limpieza, t().geo.desarrollo);
  const fallo = pasosPedidos === undefined ? t().matriz.errores.cabecera : bloque.error ? avisoDe(bloque.error) : bloque.piezas.length ? null : t().matriz.errores.vacio;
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

  let agarrado: { readonly flecha: Flecha; readonly id: number; readonly linea: string; readonly escrita: Escrita; movido: boolean } | null = null;
  let camara: Camara;
  const colocarRotulos = montarRotulos(motor.plugin, capaRotulos, ctx, "lmath-rotulo-geo");
  const pintar = () => {
    if (cerrado) return;
    aplicarPaletaPlano(wrap);
    const vp = camara.viewport();
    new Overlay(ctx2d, UNIDADES_EJES_NUMERICAS, { ejes: true, rejilla: true }).dibujar(vp);
    capaRotulos.toggleClass("lmath-oculto", velo !== null || !vista || enPizarra());
    if (velo || !vista || enPizarra()) return;
    dibujarMatriz(ctx2d, vp, vista, avance, activa);
    const { etiquetas, obstaculos } = etiquetasMatriz(vp, vista, avance, 8 + reparto.ladoChip);
    colocarRotulos(etiquetas, obstaculos, { ancho: vp.anchoPx, alto: vp.altoPx });
  };
  let cuadro = 0;
  const programar = () => { if (!cuadro) cuadro = ventana.requestAnimationFrame(() => { cuadro = 0; pintar(); }); };
  limpieza.register(() => ventana.cancelAnimationFrame(cuadro));

  const flechaEn = (x: number, y: number): Flecha | null => {
    if (velo || !vista || avance < 1) return null;
    const vp = camara.viewport();
    let mejor: Flecha | null = null, menor = tactil ? 26 : 13;
    for (const f of vista.flechas) {
      if (!f.asa?.pieza.escrita) continue;
      const q = enPx(vp, puntaDe(vista, f, 1)), d = Math.hypot(q.x - x, q.y - y);
      if (d < menor) { menor = d; mejor = f; }
    }
    return mejor;
  };
  const resaltar = (f: Flecha | null) => {
    canvas.toggleClass("lmath-sobre-punto", f !== null);
    if ((f?.id ?? null) === activa) return;
    activa = f?.id ?? null;
    programar();
  };
  let animacion = 0;
  const detener = () => { ventana.cancelAnimationFrame(animacion); avance = 1; };
  limpieza.register(() => ventana.cancelAnimationFrame(animacion));
  const animar = () => {
    detener();
    const quieto = ventana.matchMedia("(prefers-reduced-motion: reduce)").matches, inicio = performance.now();
    const paso = () => {
      const u = Math.min(1, (performance.now() - inicio) / ANIMACION_MS);
      avance = quieto ? Math.floor(u) : u * u * (3 - 2 * u);
      pintar();
      if (u < 1) animacion = ventana.requestAnimationFrame(paso);
    };
    paso();
  };
  let chipImagen: HTMLElement | null = null;
  let sincronizarChips: () => void = () => { /* aún no hay botones */ };
  let hoja: { readonly de: Pieza; readonly hoja: Hoja } | null = null;
  const hojaActual = (): Hoja => {
    const de = bloque.piezas[elegida];
    if (hoja?.de !== de) hoja = { de, hoja: hojaDe(de) };
    return hoja.hoja;
  };
  const mostrar = () => {
    vista = mirar();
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
  if (huecoFicha) ficha = montarFichaMatriz(motor.plugin, huecoFicha, ctx, elegir);
  pintarFicha();

  // Se registran antes que los de la cámara: quien agarra una columna no desplaza el plano.
  canvas.addEventListener("pointerdown", (e) => {
    if (agarrado) { e.stopImmediatePropagation(); return; }
    const flecha = e.button === 0 ? flechaEn(e.offsetX, e.offsetY) : null, escrita = flecha?.asa?.pieza.escrita;
    if (!flecha || !escrita) return;
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    const linea = [...movidas].find(([, nueva]) => nueva === escrita.texto)?.[0] ?? escrita.texto;
    agarrado = { flecha, id: e.pointerId, linea, escrita, movido: false };
    resaltar(flecha);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!agarrado) { if (!tactil && e.buttons === 0) resaltar(flechaEn(e.offsetX, e.offsetY)); return; }
    e.stopImmediatePropagation();
    if (e.pointerId !== agarrado.id) return;
    const vp = camara.viewport(), porPixel = (vp.domX[1] - vp.domX[0]) / vp.anchoPx, { linea, flecha, escrita } = agarrado;
    if (!agarrado.movido) { const q = enPx(vp, [flecha.v.filas[0][0].n, flecha.v.filas[1][0].n]); if (Math.hypot(q.x - e.offsetX, q.y - e.offsetY) < 4) return; }
    agarrado.movido = true;
    const nueva = moverColumna(escrita, flecha.asa!.columna, [vp.domX[0] + e.offsetX * porPixel, vp.domY[1] - e.offsetY * porPixel], porPixel);
    if (movidas.get(linea) === nueva) return;
    movidas.set(linea, nueva);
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

  camara = new Camara(canvas, ALTO_PANEL, { onViewport: programar, onCursor: () => { /* sin cruz de lectura */ } }, { seguirCursor: false });
  limpieza.register(() => camara.destruir());

  let ancho = 0, alto = 0, dprPrevio = 0, base = "";
  const vistaActual = () => { const v = camara.viewport(); return [...v.domX, ...v.domY].map((n) => n.toPrecision(9)).join(); };
  const encuadrar = () => {
    if (!vista) return;
    const e = encuadreMatriz(vista, ancho, alto, { derecho: reparto.densidad ? 40 : reparto.ladoChip + 40, inferior: reparto.estrecho && !reparto.densidad ? reparto.ladoChip + 40 : 40 });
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
    const linea = lineaDeValla(el, ctx, "matrix");
    if (linea === null) { new Notice(t().menuBloque.sinNota); return; }
    guardarEstado(ctx.sourcePath, nueva, { vista: vistaActual() === base ? null : camara.viewport(), plegado: reparto.plegado === true, valores: new Map(valores) });
    const seccion = { cabecera: cabecera ?? "_matrix", source };
    void escribirSeccion(motor.plugin.app, ctx.sourcePath, linea, "matrix", seccion, { ...seccion, source: nueva });
  };
  boton("undo", t().geo.deshacer, () => { movidas.clear(); alCambiar(); });
  boton("check", t().geo.guardar, () => escribir(conCambios()));

  const info = montarInfoSecciones(motor.plugin, wrap, ctx, lado, t().matriz.chip,
    () => seccionesMatriz(bloque, elegida, enPizarra(), (i) => aCadenaRGBA(colorCurva(i))),
    (abierto) => { if (abierto) cerrarFormula(); });

  const primera = tactil ? 1 : 0, conMenu = !fallo && editables(bloque).length > 0;
  if (conMenu) {
    const menu = montarMenuCurva(motor.plugin, wrap, canvas, ctx, limpieza, source, { titulo: t().matriz.anadir, clase: "lmath-menu-triangulo", clave: "matriz" });
    const opcion = (que: Anadido, a: string, b?: string) => {
      const linea = lineaDe(que, a, b), leida = leerMatrices(`${cuerpo}\n${linea}`, valores).piezas, p = leida[leida.length - 1];
      return { texto: `$${que === "resolver" ? `${nombreLatex(a)}\\vec{x}=${nombreLatex(b!)}` : tituloDe(p)}$`, marcada: estaPuesta(conCambios(), linea), accion: () => escribir(alternarLinea(conCambios(), linea)) };
    };
    const abrirDe = (a: PiezaValor): void => {
      const n = a.nombre!, otras = editables(bloque).filter((p) => p !== a).slice(0, 3);
      menu.abrir(lado, lado, [
        ...posibles(a, esSingular).map((que) => opcion(que, n)),
        ...otras.flatMap((b) => posiblesCon(a, b).map((que) => opcion(que, n, b.nombre!))),
      ]);
    };
    menu.colgarDe(chip(primera, "matrix", t().matriz.anadir, true), () => {
      info.cerrar();
      const lista = editables(bloque);
      if (lista.length === 1) abrirDe(lista[0]);
      else menu.abrir(lado, lado, lista.map((p) => ({ texto: `$${nombreLatex(p.nombre!)}$`, marcada: false, rama: true, accion: () => abrirDe(p) })));
    });
  }
  if (!fallo) {
    const alternar = chip(primera + (conMenu ? 1 : 0), "steps", t().matriz.pasos, true), mover = chip(primera + (conMenu ? 2 : 1), "play", t().matriz.animar, true);
    alternar.addEventListener("click", () => {
      detener();
      enPasos = !enPasos;
      mostrar();
      info.refrescar();
      programar();
    });
    mover.addEventListener("click", animar);
    sincronizarChips = () => {
      const pizarraPuesta = enPizarra();
      alternar.toggleClass("lmath-oculto", !vista || velo !== null || !seDesarrolla(bloque.piezas[elegida]));
      alternar.setAttr("aria-pressed", String(pizarraPuesta));
      ponerTooltip(alternar, pizarraPuesta ? t().matriz.plano : t().matriz.pasos);
      alternar.empty();
      montarIcono(alternar, pizarraPuesta ? "plane" : "steps", ladoIcono(lado));
      const conPasos = !alternar.hasClass("lmath-oculto");
      mover.setCssStyles({ top: `${6 + (primera + (conMenu ? 1 : 0) + (conPasos ? 1 : 0)) * (lado + 4)}px` });
      mover.toggleClass("lmath-oculto", !vista?.transforma || pizarraPuesta || velo !== null);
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
      cambios.toggleClass("lmath-oculto", movidas.size === 0);
      avisar(pasosPedidos === undefined ? t().matriz.errores.cabecera : bloque.error ? avisoDe(bloque.error) : null);
      detener();
      mostrar();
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
    renglones: () => enPizarra() ? renglonesHoja(hojaActual()) : renglonesMatriz(bloque),
    parametros: () => parametrosALatex(parametros, valores),
  }, wrap, 3, () => { cerrarFormula(); info.cerrar(); });
  sincronizarChips();
  if (tactil) montarChipEditar(motor.plugin, wrap, contenedor, ctx, lado);
  revelar();
}
