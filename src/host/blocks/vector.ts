// El bloque _vector: una tarjeta por línea y todas las flechas en el plano. No usa el motor de
// curvas (un vector es un segmento), pero sí `Camara` y `Navegacion`, así que el plano se recorre
// y se acerca como el de _graph. Incluye su cuadro ⓘ (norma, dirección, cuadrante, relaciones).

import { MarkdownRenderChild, type MarkdownPostProcessorContext } from "obsidian";

import { Camara } from "../../engine/interaction/Camara";
import { Navegacion } from "../../engine/interaction/Navegacion";
import { numeroATexto } from "../../engine/analysis/formatoNumero";
import type { Viewport } from "../../engine/contracts";
import {
  SEMI_Y_VECTOR, ANCHO_MINIMO_COLUMNAS, PROPORCION_PLANO_FLOTANTE, ALTO_PANEL,
  ladoChip, ladoIcono, huecoChips, aplicarCajaPanel, avisarCambioDeReparto,
  type Reparto,
} from "../ui/reparto";
import { montarChipEditar } from "../ui/edicionBloque";
import { montarBotonFormula } from "../ui/botonFormula";
import { estiloChipInfo, marcarChip, estiloPopoverInfo, CLASE_POPOVER_INFO } from "../ui/estilos";
import { ponerTooltip, montarIcono, montarEtiquetaMath } from "../ui/controles";

import { esTactil, esMovilVertical } from "../plataforma";
import { t, idiomaActivo } from "../../i18n";
import { Crosshair } from "../../engine/rendering/Crosshair";
import { aplicarPaletaPlano } from "../ui/paletaCSS";
import { modeloDeAngulo } from "../../trig/modeloTrig";
import { textoAngulo } from "../../trig/renderTrig";
import {
  parsearBloqueVector, dibujoDeBloque, hayDibujo, type DibujoVector,
} from "../../vector/bloqueVector";
import { etiquetaEntradaALatex, rotuloALatex } from "../../vector/latexVector";
import { dibujarVectores, encuadreDeDibujo, rotulosDeDibujo } from "../../vector/renderVector";
import { analizarDibujo, type Medida } from "../../vector/analisisVector";

import type { Motor } from "../contexto";
import type { FilaInfo } from "../info/contratos";
import { montarPanelVector } from "../ui/panelVector";
import { aplicarFuente } from "../ui/fuenteElegida";
import { resolverUnidadEje } from "../../engine/rendering/overlay/graduacionPi";

/**
 * Bloque _vector. Una o dos tarjetas visibles conservan el alto habitual de los demás bloques;
 * elegir una fórmula no modifica la geometría. Sin dibujo, el plano conserva su explicación.
 */
export async function procesarVector(
  motor: Motor,
  source: string,
  el: HTMLElement,
  ctx: MarkdownPostProcessorContext
): Promise<void> {
  const contenedor = el.createDiv({ cls: "lmath-container", attr: { lang: idiomaActivo() } });
  aplicarFuente(contenedor, motor.obtenerAjustes());
  const limpieza = new MarkdownRenderChild(contenedor);
  let cerrado = false;
  limpieza.register(() => { cerrado = true; });
  ctx.addChild(limpieza);
  motor.registrarRecarga(limpieza, source, el, ctx);

  // Mismo montaje oculto que el resto de bloques (ver `process` en MotorExperimental).
  const revelar = () => contenedor.setCssStyles({ visibility: "visible" });
  contenedor.setCssStyles({ visibility: "hidden" });
  const redDeSeguridad = window.setTimeout(revelar, 2000);
  limpieza.register(() => window.clearTimeout(redDeSeguridad));

  const bloque = parsearBloqueVector(source);

  const dibujo = dibujoDeBloque(bloque);
  const conPlano = hayDibujo(dibujo);

  const tactil = esTactil();
  // El número de entradas afecta al menú, nunca al alto del bloque.
  const alto = ALTO_PANEL;
  const reparto: Reparto = {
    estrecho: false, abierto: false, panel: null, ladoChip: ladoChip(tactil),
    alto,
    panelCompleto: true,
  };
  await montarPanelVector(motor, contenedor, ctx, limpieza, reparto, bloque);
  if (cerrado) return;

  const wrap = contenedor.createDiv({ cls: "lmath-grafica" });
  aplicarPaletaPlano(wrap);
  wrap.style.cssText = `position:relative; width:100%; height:${alto}px;`;

  // La asigna el botón f(x) al montarse, más abajo.
  let sincronizarBotonFormula: () => void = () => { /* aún no hay botón */ };
  let anchoAplicado = -1;
  const aplicarReparto = () => {
    const ancho = contenedor.clientWidth;
    if (ancho <= 0) return;
    // Los mismos dos disparadores que en _graph (ver `esMovilVertical`).
    const estrecho = ancho < ANCHO_MINIMO_COLUMNAS || esMovilVertical();
    if (estrecho === reparto.estrecho && ancho === anchoAplicado) return;
    anchoAplicado = ancho;
    reparto.estrecho = estrecho;
    if (!estrecho) reparto.abierto = false;
    contenedor.toggleClass("lmath-estrecho", estrecho);
    aplicarCajaPanel(reparto);
    avisarCambioDeReparto(reparto);   // lo escucha el panel de vistas (ver `ui/reparto`)
    sincronizarBotonFormula();
    wrap.style.height = estrecho
      ? `${Math.round(ancho * PROPORCION_PLANO_FLOTANTE)}px`
      : `${alto}px`;
  };
  aplicarReparto();

  const canvas = wrap.createEl("canvas");
  canvas.setCssStyles({
    position: "absolute", top: "0", left: "0", width: "100%", height: "100%",
    // Con ratón el motor pinta su propio cursor; con el dedo no hay cursor que sustituir.
    cursor: tactil ? "default" : "none",
    // El dedo mueve el plano y dos dedos hacen zoom; sin esto el navegador se quedaría todos los
    // toques para desplazar la nota. Solo en el lienzo: lo que empieza fuera sigue desplazándola.
    touchAction: "none",
  });
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) {
    wrap.createEl("p", { text: t().canvasNoDisponible, attr: { dir: "auto" } });
    revelar();
    return;
  }
  const crosshair = new Crosshair(ctx2d);

  // La misma `Camara` que _graph: paneo, rueda, pellizco y transiciones sin una segunda
  // implementación. Sin modo carril (un vector no es una curva que recorrer). El encuadre del
  // dibujo (`encuadreDeDibujo`) fija la vista base, a la que se vuelve con el botón de inicio.
  let W = 0, Hcss = 0, dprPrev = 0;
  let camara: Camara;
  const vpActual = (): Viewport => camara.viewport();

  // Los nombres (`\vec{v}`) se escriben con KaTeX, que `fillText` no puede pintar, así que los
  // rótulos son DOM en una capa sobre el lienzo. Se crean una vez (KaTeX es asíncrono y
  // rehacerlos en cada redimensionado parpadearía) y después solo se recolocan: el orden de
  // `rotulosDeDibujo` empareja cada elemento con su entrada.
  const capaRotulos = wrap.createDiv({ cls: "lmath-rotulos" });
  const nodosRotulo: HTMLElement[] = [];
  const colocarRotulos = () => {
    rotulosDeDibujo(vpActual(), dibujo).forEach((r, i) => {
      let nodo = nodosRotulo[i];
      if (!nodo) {
        nodo = capaRotulos.createSpan({ cls: "lmath-rotulo" });
        nodosRotulo[i] = nodo;
        const entrada = bloque.entradas[r.rol];
        const tex = entrada ? rotuloALatex(entrada) : null;
        if (tex !== null) montarEtiquetaMath(motor.plugin, nodo, tex, ctx);
      }
      nodo.setCssProps({
        "--lmath-rotulo-x": `${r.x}px`,
        "--lmath-rotulo-y": `${r.y}px`,
        "--lmath-rotulo-color": r.color,
      });
    });
  };

  const pintar = () => {
    aplicarPaletaPlano(wrap);
    // `auto` elige π solo con trigonometría, y aquí no hay curvas: `auto` son números.
    const preferencia = motor.obtenerAjustes().unidadEjes;
    dibujarVectores(ctx2d, vpActual(), dibujo, { unidadEjes: resolverUnidadEje(preferencia, false) });
    // Los rótulos van en el mismo paso: comparten paleta con las flechas.
    colocarRotulos();
    // La cruz del cursor va la última. En táctil `cursorPx` es null y la guarda la apaga.
    const mx = camara.cursorPx(), my = camara.cursorPy();
    if (mx !== null && my !== null) crosshair.dibujarCursorCruz(mx, my);
  };

  // Un solo repintado por frame aunque lleguen varios eventos de cámara seguidos.
  let framePendiente = 0;
  const programarPintado = () => {
    if (framePendiente) return;
    framePendiente = window.requestAnimationFrame(() => { framePendiente = 0; pintar(); });
  };
  limpieza.register(() => { if (framePendiente) window.cancelAnimationFrame(framePendiente); });

  camara = new Camara(canvas, alto, {
    onViewport: () => programarPintado(),
    onCursor: () => programarPintado(),
  }, { seguirCursor: !tactil });
  limpieza.register(() => camara.destruir());

  // Teclado: aquí el carril nunca se enciende, así que el lector de curva va vacío. En táctil no
  // se monta, como en _graph.
  if (!tactil) {
    const nav = new Navegacion(canvas, camara, {
      y: () => null,
      avanzarArco: () => null,
      hayVecina: () => false,
      tieneAsintotasVerticales: () => false,
    }, () => pintar());
    limpieza.register(() => nav.destruir());
  }

  const redimensionar = () => {
    const caja = canvas.getBoundingClientRect();
    const ancho = Math.max(1, Math.round(caja.width || wrap.clientWidth || 320));
    const altoPx = Math.max(1, Math.round(caja.height || alto));
    const dpr = Math.ceil(window.devicePixelRatio || 1);
    if (ancho === W && altoPx === Hcss && dpr === dprPrev) return;
    const primera = W === 0;
    W = ancho; Hcss = altoPx; dprPrev = dpr;
    camara.redimensionar(ancho, altoPx, dpr);
    // `Camara.redimensionar` solo actualiza el estado de la cámara: el respaldo físico y la
    // transformación del contexto los pone el host. Sin ellos el canvas se queda en 300×150.
    canvas.width = ancho * dpr;
    canvas.height = altoPx * dpr;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);

    // El encuadre del dibujo fija la vista base solo en el primer dimensionado:
    // `fijarEncuadreBase` restaura la vista, y llamarlo en cada redimensionado le robaría al
    // usuario el zoom y el paneo.
    if (primera) {
      // El cromo se descuenta solo en táctil, donde los chips crecen y de verdad se comen el plano.
      const semiY = encuadreDeDibujo(dibujo, SEMI_Y_VECTOR, ancho / altoPx,
        tactil ? { margenPx: huecoChips(reparto.ladoChip), altoPx } : undefined)
        ?? SEMI_Y_VECTOR;
      camara.fijarEncuadreBase(semiY);
    }
    pintar();
  };
  redimensionar();

  const observador = new ResizeObserver(() => redimensionar());
  observador.observe(wrap);
  limpieza.register(() => observador.disconnect());
  const observadorReparto = new ResizeObserver(() => aplicarReparto());
  observadorReparto.observe(contenedor);
  limpieza.register(() => observadorReparto.disconnect());
  // El zoom de la app puede cambiar solo el dpr (misma caja CSS): el ResizeObserver no se
  // entera, pero `resize` de la ventana sí llega.
  window.addEventListener("resize", redimensionar);
  limpieza.register(() => window.removeEventListener("resize", redimensionar));

  const refTema = motor.plugin.app.workspace.on("css-change", () => pintar());
  limpieza.register(() => motor.plugin.app.workspace.offref(refTema));

  // Inicio, + y −, como en _graph: sin rueda (trackpad, tableta) el zoom no tendría otra puerta.
  const ladoV = reparto.ladoChip;
  const iconoChipV = ladoIcono(ladoV);
  const escalonV = ladoV + 4;
  const estiloZoomV = (arriba: number) =>
    `position:absolute; right:8px; top:${arriba}px; width:${ladoV}px; height:${ladoV}px; ` +
    "z-index:5;";
  const btnInicioV = wrap.createDiv();
  ponerTooltip(btnInicioV, t().botones.vistaInicial);
  btnInicioV.style.cssText = estiloZoomV(6);
  marcarChip(btnInicioV);
  montarIcono(btnInicioV, "inicio", iconoChipV);
  const btnMasV = wrap.createDiv();
  ponerTooltip(btnMasV, t().botones.acercar);
  btnMasV.style.cssText = estiloZoomV(6 + escalonV);
  marcarChip(btnMasV);
  montarIcono(btnMasV, "acercar", iconoChipV);
  const btnMenosV = wrap.createDiv();
  ponerTooltip(btnMenosV, t().botones.alejar);
  btnMenosV.style.cssText = estiloZoomV(6 + 2 * escalonV);
  marcarChip(btnMenosV);
  montarIcono(btnMenosV, "alejar", iconoChipV);
  btnInicioV.addEventListener("click", () => camara.volverAVistaBase());
  // Pulsar hace una muesca; mantener la repite (mismo esquema que en `process`).
  const CADENCIA_ZOOM_MS_V = 100;
  const zoomMantenidoV = (btn: HTMLElement, acercar: boolean) => {
    let timer: number | null = null;
    const parar = () => { if (timer !== null) { window.clearInterval(timer); timer = null; } };
    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      btn.setPointerCapture(e.pointerId);
      camara.zoomCentrado(acercar);
      parar();
      timer = window.setInterval(() => camara.zoomCentrado(acercar), CADENCIA_ZOOM_MS_V);
    });
    btn.addEventListener("pointerup", parar);
    btn.addEventListener("pointercancel", parar);
    limpieza.register(parar);
  };
  zoomMantenidoV(btnMasV, true);
  zoomMantenidoV(btnMenosV, false);

  // El ⓘ y la fórmula flotante comparten plano y son excluyentes: cada uno cierra al otro.
  let cerrarInfo: () => void = () => { /* aún no hay panel ⓘ */ };
  // La rellena el botón f(x) al montarse.
  let cerrarFormula: () => void = () => { /* aún no hay panel flotante */ };

  // Sin nada que dibujar, el plano se vela y dice por qué: un plano vacío y mudo parece un bloque
  // roto, y esconderlo haría que un _vector se viera de dos formas según lo escrito.
  if (!conPlano) {
    const etiqueta = bloque.entradas.length === 0
      ? t().velo.sinVector          // no hay nada escrito
      : t().velo.nadaQueDibujar;    // hay algo escrito, pero ninguna flecha que colocar
    wrap.createDiv({ cls: "lmath-velo" });
    const msg = wrap.createDiv({ cls: "lmath-velo-mensaje" });
    msg.setAttr("dir", "auto");
    msg.createDiv({ text: etiqueta.etiqueta, cls: "lmath-velo-titulo" });
    msg.createDiv({ text: etiqueta.detalle, cls: "lmath-velo-detalle" });
    // El velo es una capa encima: rejilla y ejes siguen debajo.
  }

  cerrarInfo = montarBotonInfoVector(motor, wrap, dibujo, reparto.ladoChip, () => {
    cerrarFormula();
  });

  // Botón f(x), la misma pieza que en _graph (`ui/botonFormula`). Se monta después del ⓘ porque su
  // posición depende de si hay chip al que apartarse; sin dibujo no hay ⓘ.
  {
    // Única ruta para abrir y cerrar la fórmula (botón, ⓘ y toque sobre el plano).
    const alternarFormula = (abrir: boolean) => {
      if (reparto.abierto === abrir) return;
      reparto.abierto = abrir;
      if (abrir) cerrarInfo();
      aplicarCajaPanel(reparto);
      sincronizarBotonFormula();
      // El navegador no repinta el canvas al descubrirlo.
      pintar();
    };
    // El botón aplica `lmath-modo-formula`: la hoja de estilos apaga los chips.
    sincronizarBotonFormula = montarBotonFormula(
      motor.plugin, wrap, ctx, reparto, () => alternarFormula(!reparto.abierto),
      bloque.entradas[0] ? etiquetaEntradaALatex(bloque.entradas[0]) : "\\vec{v}");
    sincronizarBotonFormula();
    cerrarFormula = () => alternarFormula(false);
  }

  // Chip de editar, solo en táctil (`ui/edicionBloque`).
  if (tactil) montarChipEditar(motor.plugin, wrap, contenedor, ctx, reparto.ladoChip);

  revelar();
}

/**
 * Botón ⓘ y popover de `_vector`. Devuelve la función que lo cierra, para el botón f(x).
 *
 * El contenido es estático: se calcula al abrir por primera vez y solo se reconstruye al plegar o
 * desplegar una sección. Los valores van en texto plano con unicode (`√13`, `π/4`), como en el ⓘ
 * del círculo, sin depender de un render asíncrono. Las secciones de pareja solo aparecen cuando
 * la pregunta tiene una única respuesta (ver `analizarDibujo`).
 */
export function montarBotonInfoVector(
  motor: Motor,
  wrap: HTMLElement,
  dibujo: DibujoVector,
  lado: number,
  alAbrir: () => void
): () => void {
  const A = analizarDibujo(dibujo);
  // Sin dibujo no hay nada que deducir (y no se debería llegar hasta aquí).
  if (!A) return () => { /* no hay panel que cerrar */ };

  const btnInfo = wrap.createDiv();
  ponerTooltip(btnInfo, t().vector.info.chip);
  btnInfo.style.cssText = estiloChipInfo(lado);
  marcarChip(btnInfo, true);
  montarIcono(btnInfo, "info", ladoIcono(lado));

  const pop = wrap.createDiv({ cls: CLASE_POPOVER_INFO });
  pop.style.cssText = estiloPopoverInfo(lado);

  let visible = false;
  const abiertas = new Set<number>([0]);

  const T = t().vector.info;
  // La misma función que rotula los ángulos de _trig: misma unidad y forma exacta.
  const unidad = motor.obtenerAjustes().unidadAngulo;
  const angulo = (rad: number): string => textoAngulo(modeloDeAngulo(rad), unidad);
  // `√13 ≈ 3.606`: el decimal dice de un vistazo cuánto mide; el exacto es el valor.
  const medida = (m: Medida): string =>
    m.exacto !== null && m.exacto !== numeroATexto(m.valor)
      ? `${m.exacto}  ≈ ${numeroATexto(m.valor)}`
      : m.exacto ?? numeroATexto(m.valor);
  const par = (x: number, y: number): string => `(${numeroATexto(x)}, ${numeroATexto(y)})`;

  const construir = () => {
    pop.empty();
    const secciones: Array<{ titulo: string; filas: FilaInfo[] }> = [];

    A.vectores.forEach((v, i) => {
      // El título es el nombre que escribió el autor, lo que empareja la sección con su flecha y
      // su tarjeta. Las componentes abren la sección: en una flecha entre dos puntos no son el par
      // de ninguna tarjeta, son la resta.
      const filas: FilaInfo[] = [
        ["x", numeroATexto(v.componentes[0])],
        ["y", numeroATexto(v.componentes[1])],
        [T.modulo, medida(v.modulo)],
      ];
      if (v.direccion !== null) filas.push([T.direccion, angulo(v.direccion)]);
      if (v.posicion !== null) filas.push([T.posicion, t().trig.info.posicion[v.posicion]]);
      if (v.unitario) filas.push([T.unitario, par(v.unitario[0], v.unitario[1])]);
      secciones.push({ titulo: dibujo.flechas[i]?.etiqueta ?? "", filas });
    });

    if (A.par) {
      const a = dibujo.flechas.find((f) => f.rol === A.par?.rolA)?.etiqueta ?? "";
      const b = dibujo.flechas.find((f) => f.rol === A.par?.rolB)?.etiqueta ?? "";
      const filas: FilaInfo[] = [[T.escalar, medida(A.par.escalar)]];
      if (A.par.angulo !== null) filas.push([T.angulo, angulo(A.par.angulo)]);
      filas.push([T.determinante, medida(A.par.determinante)]);
      filas.push([T.areaParalelogramo, medida(A.par.areaParalelogramo)]);
      filas.push([T.areaTriangulo, medida(A.par.areaTriangulo)]);
      // La relación cierra la sección y va despegada: es lo que los datos de arriba querían decir.
      if (A.par.relacion !== null) {
        filas.push([
          "", A.par.relacion === "perpendicular" ? T.perpendiculares : T.paralelos, true,
        ]);
      }
      secciones.push({ titulo: T.entre(a, b), filas });
    }

    if (A.puntos) {
      const a = dibujo.marcas.find((m) => m.rol === A.puntos?.rolA)?.etiqueta ?? "";
      const b = dibujo.marcas.find((m) => m.rol === A.puntos?.rolB)?.etiqueta ?? "";
      secciones.push({
        titulo: T.entre(a, b),
        filas: [
          [T.distancia, medida(A.puntos.distancia)],
          [
            T.puntoMedio,
            A.puntos.medioExacto
              ? `(${A.puntos.medioExacto[0]}, ${A.puntos.medioExacto[1]})`
              : par(A.puntos.medio[0], A.puntos.medio[1]),
          ],
        ],
      });
    }

    secciones.forEach((s, i) => {
      const cab = pop.createDiv({ text: `${abiertas.has(i) ? "▾" : "▸"} ${s.titulo}` });
      cab.setAttr("dir", "auto");
      cab.style.cssText =
        "cursor:pointer; user-select:none; font-weight:600; padding:3px 0; " +
        (i > 0 ? "border-top:1px solid var(--lmath-borde); margin-top:3px;" : "");
      cab.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (abiertas.has(i)) abiertas.delete(i); else abiertas.add(i);
        construir();
      });
      if (!abiertas.has(i)) return;
      for (const [etiqueta, valor, separada] of s.filas) {
        const fila = pop.createDiv();
        fila.style.cssText =
          "display:flex; justify-content:space-between; gap:10px; padding:1px 0;" +
          (separada
            ? " border-top:1px solid var(--lmath-borde); margin-top:5px; padding-top:5px;"
            : "");
        const celdaEtiqueta = fila.createDiv({ text: etiqueta });
        celdaEtiqueta.setCssStyles({ color: "var(--lmath-texto-tenue)" });
        celdaEtiqueta.setAttr("dir", "auto");
        const celdaValor = fila.createDiv({ text: valor });
        celdaValor.setCssStyles({ textAlign: "right" });
        celdaValor.setAttr("dir", "auto");
      }
    });
  };

  const cerrar = () => {
    visible = false;
    pop.setCssStyles({ display: "none" });
  };
  // Solo el chip abre y cierra este cuadro; el `cerrar` devuelto es para el botón f(x). Sin
  // «clic fuera»: un oyente en `document` lo cerraba al pulsar en cualquier sitio de la nota.
  btnInfo.addEventListener("click", (ev) => {
    ev.stopPropagation();
    visible = !visible;
    if (visible) { alAbrir(); construir(); }
    pop.setCssStyles({ display: visible ? "block" : "none" });
  });

  return cerrar;
}
