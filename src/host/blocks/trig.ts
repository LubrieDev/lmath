// El bloque _trig: parseo, montaje, interacción (arrastre, teclado, deslizador, animación, imán)
// y el cuadro ⓘ de las seis razones. No usa el motor de curvas (ni `Camara`, ni `Escena`, ni
// proveedores): su geometría es analítica y la pinta su propio renderizador.

import { MarkdownRenderChild, type MarkdownPostProcessorContext } from "obsidian";

import {
  ALTO_CONTROLES_TRIG, ALTO_PANEL, ANCHO_MINIMO_COLUMNAS, ladoChip, ladoIcono, altoColumnas, pieDelBoton, aplicarCajaPanel,
  type Reparto,
} from "../ui/reparto";
import { CICLO_UNIDAD, ICONO_UNIDAD, type NombreIcono } from "../ui/iconos";
import { marcarChip } from "../ui/estilos";
import { montarChipExportar } from "../ui/exportar";
import { montarChipEditar } from "../ui/edicionBloque";
import { ponerTooltip, montarIcono } from "../ui/controles";
import { montarBotonFormula } from "../ui/botonFormula";
import { anguloLatex, montarPanelTrig, nombreUnidad, razonLatex } from "../ui/panelTrig";
import { montarRotulos } from "../ui/rotulos";
import { montarInfoSecciones } from "../info/secciones";
import { seccionesTrig } from "../info/trig";
import { esTactil } from "../plataforma";
import { t, idiomaActivo } from "../../i18n";
import { colorCurva } from "../../engine/rendering/paleta";
import { aplicarPaletaPlano } from "../ui/paletaCSS";
import { aplicarFuente } from "../ui/fuenteElegida";
import { parsearBloqueTrig, type UnidadTrig } from "../../trig/bloqueTrig";
import { modeloDeAngulo, aGrados, aRadianes } from "../../trig/modeloTrig";
import { razonesExactas } from "../../trig/exactosTrig";
import { COMPONENTES, colorComponente, dibujarTrig, encuadreTrig, etiquetasTrig, type Caja, type ComponenteTrig } from "../../trig/renderTrig";
import {
  anguloDePuntero, deltaAngular, imantar, imanVigente, agarraCircunferencia, indiceMasCercano,
  rangoDeslizador, acotarARecorrido, pasoAnimacion,
  PASO_IMAN, AGARRE_PX, AGARRE_PX_TACTIL,
} from "../../trig/interaccionTrig";

import type { Motor } from "../contexto";
import { recordarPlegado } from "../plegados";

/** El cuadro ⓘ lleva fórmulas: se recompone cuando el ángulo se detiene, no en cada cuadro. */
const REPOSO_INFO_MS = 140;

/**
 * Bloque _trig. Comparte con los demás el marco (contenedor, panel KaTeX, reparto, paleta y
 * ciclo de vida); la figura se redibuja entera en cada cambio de caja.
 */
export async function procesarTrig(
  motor: Motor,
  source: string,
  el: HTMLElement,
  ctx: MarkdownPostProcessorContext
): Promise<void> {
  const contenedor = el.createDiv({ cls: "lmath-container", attr: { lang: idiomaActivo() } });
  aplicarFuente(contenedor, motor.obtenerAjustes());
  const limpieza = new MarkdownRenderChild(contenedor);
  ctx.addChild(limpieza);
  motor.registrarRecarga(limpieza, source, el, ctx);

  // Mismo montaje oculto que el resto de bloques (ver `process` en MotorExperimental).
  const revelar = () => contenedor.setCssStyles({ visibility: "visible" });
  contenedor.setCssStyles({ visibility: "hidden" });
  const redDeSeguridad = window.setTimeout(revelar, 2000);
  limpieza.register(() => window.clearTimeout(redDeSeguridad));

  const bloque = parsearBloqueTrig(source);
  // El arrastre acumula sobre el ángulo crudo y el imán se aplica al mostrarlo. Si el imán
  // escribiera sobre el número que acumula, el punto quedaría pegado al notable: cada movimiento
  // partiría del valor imantado y el pequeño avance volvería a caer dentro de la tolerancia.
  const crudos = bloque.angulos.map((a) => a.radianes);
  const mostrados = [...crudos];
  const modelos = mostrados.map((r) => modeloDeAngulo(r));
  let activo = 0;
  // El bloque solo lleva ángulos: lo elegible sale de los ajustes del plugin y de los controles.
  const ajustesTrig = motor.obtenerAjustes();
  const imanActivo = ajustesTrig.imanTrig;
  // Mutable porque el chip DEG/RAD/GRAD la recorre en vivo; la fuente ya está leída en `crudos`.
  let unidad: UnidadTrig = ajustesTrig.unidadAngulo;
  // Derecho a valores exactos, por ángulo: al leer lo da la forma escrita; después, los controles
  // del bloque (el imán o un paso de teclado saben de dónde sale su número). Un decimal tecleado
  // nunca lo gana: `0.5236` no puede presumir de seno 1/2.
  const derechoExacto = bloque.angulos.map((a) => a.simbolico);

  // Arrastre, teclado y deslizador escriben el mismo número, así que comparten dominio: una
  // vuelta a cada lado, ensanchada si el bloque escribe algo mayor (`θ = 750°` sigue siendo
  // alcanzable). La regla vive en `interaccionTrig.acotarARecorrido`.
  const gradosEscritos = bloque.angulos.map((a) => aGrados(a.radianes));
  const recorrido = rangoDeslizador(gradosEscritos);

  /** Fija el ángulo del activo: acumula en el crudo, acotado, y deriva el mostrado. */
  const fijarAngulo = (crudo: number, conIman: boolean): void => {
    const acotado = acotarARecorrido(crudo, recorrido);
    crudos[activo] = acotado;
    mostrados[activo] = conIman ? imantar(acotado) : acotado;
    modelos[activo] = modeloDeAngulo(mostrados[activo]);
    derechoExacto[activo] = true;
  };
  const tactil = esTactil();
  const reparto: Reparto = {
    estrecho: false, abierto: false, panel: null, ladoChip: ladoChip(tactil),
    // Dos caras en estrecho: el plano o la fórmula. El panel respeta `huecoInferior`, así que
    // ocupa el rectángulo del plano y deja al pie la franja de controles.
    panelCompleto: true,
    ...recordarPlegado(motor.plugin.app, ctx, el, "trig", source),
  };

  // _trig no usa `crearScrollerLatex`: el panel es la superficie de control del ángulo.
  const panelTrig = contenedor.createDiv({ cls: "lmath-latex" });
  reparto.panel = panelTrig;
  reparto.huecoInferior = ALTO_CONTROLES_TRIG;
  aplicarCajaPanel(reparto);
  const wrap = contenedor.createDiv({ cls: "lmath-grafica" });
  aplicarPaletaPlano(wrap);
  wrap.style.cssText = `position:relative; width:100%; height:${ALTO_PANEL}px;`;
  reparto.plano = wrap;
  contenedor.setCssProps({ "--lmath-lado-chip": `${reparto.ladoChip}px` });

  // El lienzo y lo que flota sobre él: con la franja de mandos al pie, la zona encoge y todo lo
  // que se ancla a sus bordes sube solo.
  const zona = wrap.createDiv({ cls: "lmath-trig-zona" });

  // Componentes dibujadas del ángulo activo. Viven en memoria: encender el seno es mirar, no
  // editar la nota. Es un conjunto porque seno y coseno juntos forman el triángulo inscrito.
  //
  // Abre vacío salvo que el bloque nombre una razón (`sin(30)` abre con el seno trazado). Solo se
  // siembra una vez: cambiar de ángulo activo con `Tab` no deshace la selección del lector.
  const componentes = new Set<ComponenteTrig>();
  const nombrada = bloque.angulos[activo].componente;
  if (nombrada) componentes.add(nombrada);

  const panel = montarPanelTrig(motor.plugin, panelTrig, wrap, ctx, {
    angulos: bloque.angulos, avisos: bloque.avisos.map((a) => t().trig.anguloNoValido(a.texto)), recorrido, componentes,
    acciones: {
      elegirAngulo: (i) => { activo = i; pintar(); },
      alternarComponente: (c) => { if (!componentes.delete(c)) componentes.add(c); pintar(); },
      ponerUnidad: (u) => { unidad = u; sincronizarUnidad(); pintar(); },
      // Sin imán: la manija y el dibujo dirían cosas distintas.
      mover: (grados) => { detenerAnimacion(); fijarAngulo(aRadianes(grados), false); pintar(); },
      animar: () => alternarAnimacion(),
    },
  });

  // En flotante el plano es cuadrado: la figura es un círculo.
  let anchoAplicado = -1, plegadoAplicado = false;
  const aplicarReparto = () => {
    const ancho = contenedor.clientWidth;
    if (ancho <= 0) return;
    const estrecho = ancho < ANCHO_MINIMO_COLUMNAS, plegado = !!reparto.plegado;
    if (estrecho === reparto.estrecho && ancho === anchoAplicado && plegado === plegadoAplicado) return;
    anchoAplicado = ancho;
    plegadoAplicado = plegado;
    // Un ángulo inválido no debe parecer el ejemplo válido por defecto. Al
    // entrar en vista estrecha, mostrar el panel que contiene el diagnóstico.
    if (estrecho && !reparto.estrecho && bloque.avisos.length > 0) reparto.abierto = true;
    reparto.estrecho = estrecho;
    if (!estrecho) reparto.abierto = false;
    contenedor.toggleClass("lmath-estrecho", estrecho);
    aplicarCajaPanel(reparto);
    sincronizarFormula();
    wrap.style.height = estrecho ? `${ancho}px` : `${altoColumnas(reparto)}px`;
    // Sin la ficha a la vista, el mando y las razones bajan al pie del plano: un deslizador que
    // hay que destapar no sirve donde el arrastre es más impreciso.
    const alPie = estrecho || plegado;
    wrap.setCssProps({ "--lmath-trig-pie": estrecho ? `${ALTO_CONTROLES_TRIG}px` : plegado ? `${pieDelBoton(reparto.ladoChip)}px` : "0px" });
    panel.colocarMando(alPie);
    chipUnidad.toggleClass("lmath-oculto", !alPie);
  };

  const canvas = zona.createEl("canvas", { cls: "lmath-lienzo-trig" });
  canvas.setCssStyles({
    position: "absolute", top: "0", left: "0", width: "100%", height: "100%",
    // El dedo sobre el lienzo mueve el ángulo; lo que empieza fuera sigue desplazando la nota.
    touchAction: "none",
  });
  // Enfocable para conducir el ángulo con las flechas (`Navegacion` no se monta en este bloque).
  canvas.tabIndex = 0;
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) {
    wrap.createEl("p", { text: t().canvasNoDisponible, attr: { dir: "auto" } });
    revelar();
    return;
  }

  const colorDe = (i: number): string => {
    const c = colorCurva(i);
    return `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, ${c[3]})`;
  };

  let W = 0, Hcss = 0, dprPrev = 0;
  const disposicion = () => encuadreTrig(W, Hcss);
  const rotular = montarRotulos(motor.plugin, zona.createDiv({ cls: "lmath-rotulos" }), ctx, "lmath-rotulo-trig");
  const nombres = bloque.angulos.map((a) => a.etiqueta);
  const exactas = () => derechoExacto[activo] ? razonesExactas(mostrados[activo]) : null;
  let animando = false;
  const pintar = () => {
    aplicarPaletaPlano(wrap);
    const e = disposicion();
    const { etiquetas, obstaculos } = etiquetasTrig(e, modelos, { activo, nombres, exactas: exactas(), componentes, colorDe, altoPx: Hcss });
    const lugares = rotular(etiquetas, obstaculos, { ancho: W, alto: Hcss });
    const ocupado: Caja[] = etiquetas.map((q) => ({ ...lugares.get(q.id)!, ancho: q.ancho, alto: q.alto }));
    dibujarTrig(ctx2d, e, modelos, W, Hcss, { activo, colorDe, unidad, componentes, ocupado });
    panel.refrescar({ activo, modelo: modelos[activo], exactas: exactas(), unidad, animando });
    window.clearTimeout(relojInfo);
    relojInfo = window.setTimeout(() => info.refrescar(), REPOSO_INFO_MS);
  };
  let relojInfo = 0;
  limpieza.register(() => window.clearTimeout(relojInfo));
  const redimensionar = () => {
    const caja = canvas.getBoundingClientRect();
    const ancho = Math.max(1, Math.round(caja.width || wrap.clientWidth || 320));
    const alto = Math.max(1, Math.round(caja.height || ALTO_PANEL));
    const dpr = reparto.densidad ?? Math.ceil(window.devicePixelRatio || 1);
    if (ancho === W && alto === Hcss && dpr === dprPrev) return;
    W = ancho; Hcss = alto; dprPrev = dpr;
    canvas.width = ancho * dpr;
    canvas.height = alto * dpr;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    pintar();
  };

  const lado = reparto.ladoChip;
  const chip = (fila: number, icono: NombreIcono, titulo: string, hacer: () => void): HTMLElement => {
    const b = zona.createDiv();
    b.style.cssText = `position:absolute; right:8px; top:${6 + fila * (lado + 4)}px; width:${lado}px; height:${lado}px; z-index:5;`;
    marcarChip(b);
    montarIcono(b, icono, ladoIcono(lado));
    ponerTooltip(b, titulo);
    b.addEventListener("click", (ev) => { ev.stopPropagation(); hacer(); });
    return b;
  };
  chip(0, "home", t().botones.vistaInicial, () => {
    detenerAnimacion();
    bloque.angulos.forEach((a, i) => {
      crudos[i] = mostrados[i] = a.radianes;
      modelos[i] = modeloDeAngulo(a.radianes);
      derechoExacto[i] = a.simbolico;
    });
    pintar();
  });
  // Cambia cómo se escriben los ángulos y nada más: `θ = 2` sigue siendo 2 radianes en grados. Si
  // reinterpretara la fuente, pulsarlo movería el punto.
  const chipUnidad = chip(1, ICONO_UNIDAD[unidad], "", () => {
    unidad = CICLO_UNIDAD[(CICLO_UNIDAD.indexOf(unidad) + 1) % CICLO_UNIDAD.length];
    sincronizarUnidad();
    pintar();
  });
  const sincronizarUnidad = () => {
    chipUnidad.empty();
    montarIcono(chipUnidad, ICONO_UNIDAD[unidad], ladoIcono(lado));
    ponerTooltip(chipUnidad, `${t().ajustes.trig.unidad.etiqueta}: ${nombreUnidad(unidad)}`);
  };
  sincronizarUnidad();
  const info = montarInfoSecciones(motor.plugin, zona, ctx, lado, t().trig.info.chip,
    () => seccionesTrig(modelos[activo], exactas(), nombres[activo]), () => { /* el plano no cambia */ });
  const sincronizarFormula = montarBotonFormula(motor.plugin, wrap, ctx, reparto, () => {
    reparto.abierto = !reparto.abierto;
    // Al volver al círculo el ⓘ no debe reaparecer con valores de otro ángulo.
    if (reparto.abierto) info.cerrar();
    aplicarCajaPanel(reparto);
    sincronizarFormula();
    // El navegador no repinta el canvas al descubrirlo.
    pintar();
  }, "f(x)", { icono: "unit_circle", titulo: () => t().botones.verCirculo });

  const observador = new ResizeObserver(() => redimensionar());
  observador.observe(canvas);
  limpieza.register(() => observador.disconnect());
  const observadorReparto = new ResizeObserver(() => aplicarReparto());
  observadorReparto.observe(contenedor);
  // Plegar el panel cambia el alto del plano, no el ancho del bloque.
  observadorReparto.observe(wrap);
  limpieza.register(() => observadorReparto.disconnect());
  window.addEventListener("resize", redimensionar);
  limpieza.register(() => window.removeEventListener("resize", redimensionar));

  const refTema = motor.plugin.app.workspace.on("css-change", () => { sincronizarUnidad(); pintar(); });
  limpieza.register(() => motor.plugin.app.workspace.offref(refTema));

  // El giro se acumula (`deltaAngular`) en vez de asignarse: cruzar el 0 sigue sumando (de 350° a
  // 370°, no a 10°) y se pueden dar vueltas completas.
  const agarrePx = tactil ? AGARRE_PX_TACTIL : AGARRE_PX;
  let arrastrando = false;
  let anguloPrevio = 0;
  const repintar = () => window.requestAnimationFrame(pintar);

  canvas.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    const e = disposicion();
    if (!agarraCircunferencia(e, ev.offsetX, ev.offsetY, agarrePx)) return;
    detenerAnimacion();
    const ap = anguloDePuntero(e, ev.offsetX, ev.offsetY);
    // Con varios ángulos se agarra el más cercano, que pasa a ser el activo.
    activo = indiceMasCercano(mostrados, ap);
    arrastrando = true;
    anguloPrevio = ap;
    canvas.setPointerCapture(ev.pointerId);
    canvas.addClass("lmath-sobre-elegible");
    canvas.focus();
    repintar();
  });

  canvas.addEventListener("pointermove", (ev) => {
    const e = disposicion();
    if (!arrastrando) {
      canvas.toggleClass("lmath-sobre-elegible", agarraCircunferencia(e, ev.offsetX, ev.offsetY, agarrePx));
      return;
    }
    const ap = anguloDePuntero(e, ev.offsetX, ev.offsetY);
    // El imán se consulta en cada evento: `Alt` lo suspende mientras se mantiene (ver
    // `imanVigente`), sin levantar el dedo.
    fijarAngulo(
      crudos[activo] + deltaAngular(anguloPrevio, ap), imanVigente(imanActivo, ev.altKey)
    );
    anguloPrevio = ap;
    repintar();
  });

  const soltar = (ev: PointerEvent) => {
    if (!arrastrando) return;
    arrastrando = false;
    if (canvas.hasPointerCapture?.(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
    canvas.addClass("lmath-sobre-elegible");
  };
  canvas.addEventListener("pointerup", soltar);
  // El sistema puede quitarnos el dedo a media faena; sin `pointercancel` el bloque se quedaría
  // arrastrando.
  canvas.addEventListener("pointercancel", soltar);

  // Los pasos de teclado no pasan por el imán: un paso de 1° volvería al notable de partida.
  canvas.addEventListener("keydown", (ev) => {
    const paso = ev.shiftKey ? PASO_IMAN : PASO_IMAN / 15;   // con Shift, de imán en imán; sin él, un grado
    let nuevo: number | null = null;
    if (ev.key === "ArrowRight") nuevo = crudos[activo] + paso;
    else if (ev.key === "ArrowLeft") nuevo = crudos[activo] - paso;
    else if (ev.key === "PageUp") nuevo = (Math.floor(crudos[activo] / PASO_IMAN) + 1) * PASO_IMAN;
    else if (ev.key === "PageDown") nuevo = (Math.ceil(crudos[activo] / PASO_IMAN) - 1) * PASO_IMAN;
    else if (ev.key === "Home") nuevo = 0;
    else if (ev.key === "Tab" && mostrados.length > 1) {
      activo = (activo + 1) % mostrados.length;
      ev.preventDefault();
      repintar();
      return;
    }
    if (nuevo === null) return;
    ev.preventDefault();
    fijarAngulo(nuevo, false);
    repintar();
  });

  // Animación: el imán se ignora mientras dura (pegarse a cada notable sería un tictac).
  // Una vuelta cada seis segundos.
  const velocidad = aRadianes(60);   // rad/s
  let rafAnim: number | null = null;
  let tPrev = 0;
  // Fuera de vista el bucle se suspende (batería en el móvil) y conserva la intención de animar.
  let enPantalla = true;
  const marco = (ahora: number) => {
    rafAnim = null;
    if (!animando || !enPantalla) return;
    const dt = tPrev === 0 ? 0 : (ahora - tPrev) / 1000;
    tPrev = ahora;
    fijarAngulo(pasoAnimacion(crudos[activo], velocidad, dt), false);
    pintar();
    rafAnim = window.requestAnimationFrame(marco);
  };
  const arrancarBucle = () => {
    if (rafAnim !== null) return;
    tPrev = 0;   // el primer marco no consume tiempo: evita el salto tras una pausa larga
    rafAnim = window.requestAnimationFrame(marco);
  };
  const pararBucle = () => {
    if (rafAnim !== null) window.cancelAnimationFrame(rafAnim);
    rafAnim = null;
  };
  const alternarAnimacion = () => {
    animando = !animando;
    if (animando) arrancarBucle(); else pararBucle();
    pintar();
  };
  // Agarrar el punto detiene la animación: si no, el gesto pelearía contra ella.
  const detenerAnimacion = () => {
    if (!animando) return;
    animando = false;
    pararBucle();
  };
  const observadorVista = new IntersectionObserver((entradas) => {
    enPantalla = entradas.some((e) => e.isIntersecting);
    if (animando && enPantalla) arrancarBucle(); else if (!enPantalla) pararBucle();
  });
  observadorVista.observe(wrap);
  limpieza.register(() => observadorVista.disconnect());
  limpieza.register(pararBucle);

  // Chip ✎, solo en táctil: el `</>` de Obsidian no existe en el teléfono y el lienzo se queda los
  // toques (`touch-action:none`), así que sin él no habría forma de llegar a la fuente.
  montarChipExportar({
    plugin: motor.plugin, ruta: ctx.sourcePath, wrap, canvas, reparto, repintar: () => { redimensionar(); pintar(); },
    renglones: () => [
      ...modelos.map((m, i) => ({ tex: `${nombres[i]} = ${anguloLatex(m, unidad)}`, color: modelos.length > 1 ? colorDe(i) : null })),
      ...COMPONENTES.map((c) => ({ tex: razonLatex(c, nombres[activo], modelos[activo], exactas()), color: colorComponente(c) })),
    ],
  }, zona, 2, () => {
    info.cerrar();
    if (reparto.abierto) { reparto.abierto = false; aplicarCajaPanel(reparto); sincronizarFormula(); }
  });
  if (tactil) montarChipEditar(motor.plugin, wrap, contenedor, ctx, reparto.ladoChip);

  aplicarReparto();
  redimensionar();
  pintar();
  revelar();
}
