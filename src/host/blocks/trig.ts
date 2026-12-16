// El bloque _trig: parseo, montaje, interacción (arrastre, teclado, deslizador, animación, imán)
// y el cuadro ⓘ de las seis razones. No usa el motor de curvas (ni `Camara`, ni `Escena`, ni
// proveedores): su geometría es analítica y la pinta su propio renderizador.

import { MarkdownRenderChild, type MarkdownPostProcessorContext } from "obsidian";

import {
  ALTO_CONTROLES_TRIG, ALTO_PANEL, ANCHO_MINIMO_COLUMNAS, ladoChip, ladoIcono, aplicarCajaPanel,
  type Reparto,
} from "../ui/reparto";
import { CICLO_UNIDAD } from "../ui/iconos";
import { estiloChipInfo, marcarChip, estiloPopoverInfo, CLASE_POPOVER_INFO, techoPopover } from "../ui/estilos";
import { montarChipEditar } from "../ui/edicionBloque";
import {
  ponerTooltip, montarIcono, montarGlifoUnidad, montarEtiquetaMath, ponerEtiquetaAccesible,
} from "../ui/controles";
import { montarDeslizador } from "../ui/deslizador";
import { esTactil } from "../plataforma";
import { t, idiomaActivo } from "../../i18n";
import { colorCurva } from "../../engine/rendering/paleta";
import { aplicarPaletaPlano } from "../ui/paletaCSS";
import { aplicarFuente } from "../ui/fuenteElegida";
import {
  parsearBloqueTrig, ETIQUETA_POR_DEFECTO, type AvisoTrig, type UnidadTrig,
} from "../../trig/bloqueTrig";
import { modeloDeAngulo, aGrados, aRadianes } from "../../trig/modeloTrig";
import { razonesExactas, radianesExactoTexto, puntoExactoTexto } from "../../trig/exactosTrig";
import {
  dibujarTrig, encuadreTrig, colorComponente, textoAngulo, textoGradosDe, COMPONENTES,
  type ComponenteTrig,
} from "../../trig/renderTrig";
import {
  anguloDePuntero, deltaAngular, imantar, imanVigente, agarraCircunferencia, indiceMasCercano,
  rangoDeslizador, acotarARecorrido, pasoAnimacion,
  PASO_IMAN, AGARRE_PX, AGARRE_PX_TACTIL,
} from "../../trig/interaccionTrig";

import type { Motor } from "../contexto";
import type { FilaInfo } from "../info/contratos";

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
  };

  // _trig no usa `crearScrollerLatex`: su contenido es un ángulo que ya sale en el plano, así que
  // el panel es la superficie de control, en tres franjas: la ecuación de la figura (fija, en
  // KaTeX), la lectura de valores (viva) y el mando del ángulo.
  const panelTrig = contenedor.createDiv({ cls: "lmath-latex" });
  reparto.panel = panelTrig;
  reparto.huecoInferior = ALTO_CONTROLES_TRIG;
  aplicarCajaPanel(reparto);
  const columna = panelTrig.createDiv();
  columna.style.cssText =
    "position:absolute; inset:0; display:flex; flex-direction:column; gap:9px; " +
    "padding:13px 14px; box-sizing:border-box; overflow:hidden; " +
    // La clase `lmath-latex` fija 24px para que KaTeX escale la fórmula; aquí dentro manda
    // el texto de la interfaz y hay que devolverlo a un tamaño normal.
    "font-size:var(--lmath-texto-s); line-height:1.45; color:var(--lmath-texto);";

  // Arriba la ley que define la figura, que no se mueve; debajo el punto que la cumple ahora. El
  // renglón fijo da al ojo la referencia contra la que percibir el cambio.
  const tarjeta = columna.createDiv();
  tarjeta.style.cssText =
    "flex:0 0 auto; border:1px solid var(--lmath-borde-tarjeta); " +
    "border-radius:var(--lmath-formula-tarjeta-radio); " +
    "background:var(--lmath-tarjeta); padding:9px 10px; text-align:center;";
  // La ecuación pasa por KaTeX una sola vez; lo vivo va en texto plano (`actualizarPanel`).
  montarEtiquetaMath(motor.plugin, tarjeta.createDiv(), "x^2 + y^2 = 1", ctx);
  const puntoVivo = tarjeta.createDiv();
  puntoVivo.style.cssText =
    "margin-top:7px; padding-top:7px; border-top:1px solid var(--lmath-borde); " +
    "font-size:var(--lmath-texto-xs); line-height:1.35; color:var(--lmath-texto-tenue);";

  const lectura = columna.createDiv({ cls: "lmath-trig-lectura" });

  // Se rellenan más abajo, cuando ya existe `pintar`. En estrecho se mudan al pie del plano (ver
  // `aplicarReparto`) para que el deslizador no quede escondido tras el botón f(x).
  const controles = columna.createDiv();
  // El lienzo cede exactamente este alto, así que el número viaja a la hoja de estilos como
  // propiedad en vez de copiarse en el CSS.
  controles.setCssProps({ "--lmath-trig-alto-controles": `${ALTO_CONTROLES_TRIG}px` });

  // Los avisos del parser se redactan aquí, en el idioma del host. Van en el flujo del panel,
  // bajo la tarjeta: flotando al pie taparían el deslizador.
  if (bloque.avisos.length > 0) {
    const tira = columna.createDiv();
    tira.setAttribute("role", "alert");
    tira.setAttr("dir", "auto");
    columna.insertBefore(tira, lectura);
    tira.style.cssText =
      "flex:0 0 auto; display:flex; flex-direction:column; gap:2px; " +
      "font-size:var(--lmath-texto-2xs); line-height:1.3; text-align:center; color:var(--lmath-aviso);";
    const redactar = (a: AvisoTrig): string => t().trig.anguloNoValido(a.texto);
    // Una lista que hay que desplazar no se lee de un vistazo: a partir de aquí se resume.
    const MAX = 3;
    for (const a of bloque.avisos.slice(0, MAX)) tira.createDiv({ text: redactar(a) });
    if (bloque.avisos.length > MAX) {
      tira.createDiv({ text: `+${bloque.avisos.length - MAX}` });
    }
  }
  const wrap = contenedor.createDiv({ cls: "lmath-grafica" });
  aplicarPaletaPlano(wrap);
  wrap.style.cssText = `position:relative; width:100%; height:${ALTO_PANEL}px;`;

  // En flotante el plano es cuadrado: la figura es un círculo.
  let anchoAplicado = -1;
  const aplicarReparto = () => {
    const ancho = contenedor.clientWidth;
    if (ancho <= 0) return;
    const estrecho = ancho < ANCHO_MINIMO_COLUMNAS;
    if (estrecho === reparto.estrecho && ancho === anchoAplicado) return;
    anchoAplicado = ancho;
    // Un ángulo inválido no debe parecer el ejemplo válido por defecto. Al
    // entrar en vista estrecha, mostrar el panel que contiene el diagnóstico.
    if (estrecho && !reparto.estrecho && bloque.avisos.length > 0) reparto.abierto = true;
    reparto.estrecho = estrecho;
    if (!estrecho) reparto.abierto = false;
    // Los chips que sobreviven a la vista de fórmula ocupan su borde inferior.
    // Reservar esa franja evita que tapen la última razón o su diagnóstico.
    columna.style.paddingBottom = estrecho ? `${reparto.ladoChip + 16}px` : "13px";
    contenedor.toggleClass("lmath-estrecho", estrecho);
    aplicarCajaPanel(reparto);
    sincronizarBotonFormula();
    wrap.style.height = estrecho ? `${ancho}px` : `${ALTO_PANEL}px`;

    // Los controles cambian de padre al cruzar el umbral: en estrecho el panel está cerrado por
    // defecto, y un deslizador que hay que destapar no sirve donde el arrastre es más impreciso.
    // Los dos estados son clases, para no dejar estilo en línea del estado anterior.
    if (estrecho) wrap.append(controles); else columna.append(controles);
    controles.toggleClass("lmath-trig-controles-pie", estrecho);
    controles.toggleClass("lmath-trig-controles", !estrecho);
    if (lienzoColocado) lienzoColocado(estrecho);
  };
  // La asigna el botón f(x) al montarse, más abajo.
  let sincronizarBotonFormula: () => void = () => { /* aún no hay botón */ };
  // La asignan el lienzo y los chips inferiores en cuanto existen.
  let lienzoColocado: ((estrecho: boolean) => void) | null = null;
  aplicarReparto();

  const canvas = wrap.createEl("canvas");
  canvas.setCssStyles({
    position: "absolute", top: "0", left: "0", width: "100%", height: "100%",
    // El dedo sobre el lienzo mueve el ángulo; lo que empieza fuera sigue desplazando la nota.
    touchAction: "none",
  });
  // Chips pegados al borde inferior del plano: en estrecho suben por encima de la franja de
  // controles. `techo` marca los que además tienen un alto máximo que depende de su posición
  // (un popover no puede medir más que el hueco que le queda encima).
  const anclajesAbajo: Array<{ el: HTMLElement; base: number; techo?: boolean }> = [];
  const chipsAbajo = {
    push: (el: HTMLElement) => anclajesAbajo.push({ el, base: 8 }),
  };
  /** Píxeles desde el borde inferior del plano hasta donde empieza el cromo. */
  const sueloChips = () => 8 + (reparto.estrecho ? ALTO_CONTROLES_TRIG : 0);
  lienzoColocado = (estrecho: boolean) => {
    canvas.style.height = estrecho ? `calc(100% - ${ALTO_CONTROLES_TRIG}px)` : "100%";
    const extra = estrecho ? ALTO_CONTROLES_TRIG : 0;
    for (const { el, base, techo } of anclajesAbajo) {
      const bajo = base + extra;
      el.style.bottom = `${bajo}px`;
      // El techo se recalcula con el `bottom`: subir el cromo encoge el hueco, y con el techo
      // inicial el panel crecía hasta salirse del bloque. Ver `techoPopover`.
      if (techo) el.style.maxHeight = techoPopover(bajo);
    }
  };
  lienzoColocado(reparto.estrecho);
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

  // Componentes dibujadas del ángulo activo. Viven en memoria: encender el seno es mirar, no
  // editar la nota. Es un conjunto porque seno y coseno juntos forman el triángulo inscrito.
  //
  // Abre vacío salvo que el bloque nombre una razón (`sin(30)` abre con el seno trazado). Solo se
  // siembra una vez: cambiar de ángulo activo con `Tab` no deshace la selección del lector.
  const componentes = new Set<ComponenteTrig>();
  const nombrada = bloque.angulos[activo].componente;
  if (nombrada) componentes.add(nombrada);

  let W = 0, Hcss = 0, dprPrev = 0;
  const disposicion = () => encuadreTrig(W, Hcss);
  const pintar = () => {
    aplicarPaletaPlano(wrap);
    dibujarTrig(ctx2d, disposicion(), modelos, W, Hcss, {
      activo, colorDe, puedeExacto: derechoExacto[activo], unidad, componentes,
    });
    refrescarInfo();
    actualizarPanel();
  };
  let actualizarPanel: () => void = () => { /* aún no hay panel que refrescar */ };
  let refrescarInfo: () => void = () => { /* aún no hay panel ⓘ */ };
  // El cuadro ⓘ es lo único que se retira al pasar a la fórmula. Se cierra de verdad, no se
  // esconde, para que al volver al círculo no reaparezca solo.
  let cerrarInfo: () => void = () => { /* aún no hay panel ⓘ */ };
  let animando = false;
  let detenerAnimacion: () => void = () => { /* aún no hay animación */ };
  const redimensionar = () => {
    const caja = canvas.getBoundingClientRect();
    const ancho = Math.max(1, Math.round(caja.width || wrap.clientWidth || 320));
    const alto = Math.max(1, Math.round(caja.height || ALTO_PANEL));
    const dpr = Math.ceil(window.devicePixelRatio || 1);
    if (ancho === W && alto === Hcss && dpr === dprPrev) return;
    W = ancho; Hcss = alto; dprPrev = dpr;
    canvas.width = ancho * dpr;
    canvas.height = alto * dpr;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    pintar();
  };
  redimensionar();

  const observador = new ResizeObserver(() => redimensionar());
  observador.observe(wrap);
  limpieza.register(() => observador.disconnect());
  const observadorReparto = new ResizeObserver(() => aplicarReparto());
  observadorReparto.observe(contenedor);
  limpieza.register(() => observadorReparto.disconnect());
  window.addEventListener("resize", redimensionar);
  limpieza.register(() => window.removeEventListener("resize", redimensionar));

  const refTema = motor.plugin.app.workspace.on("css-change", () => pintar());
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
    canvas.setCssStyles({ cursor: "pointer" });
    canvas.focus();
    repintar();
  });

  canvas.addEventListener("pointermove", (ev) => {
    const e = disposicion();
    if (!arrastrando) {
      canvas.setCssStyles({
        cursor: agarraCircunferencia(e, ev.offsetX, ev.offsetY, agarrePx) ? "pointer" : "default",
      });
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
    canvas.setCssStyles({ cursor: "pointer" });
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

  // Tres casillas independientes, una por trazo. El deslizador no sustituye al arrastre: los dos
  // escriben el mismo número.
  {
    const fila = controles.createDiv({ cls: "lmath-trig-componentes" });
    fila.setAttribute("role", "group");
    ponerEtiquetaAccesible(fila, t().trig.componentes.chip);

    const botones = new Map<ComponenteTrig, HTMLElement>();
    const sincronizarBotones = () => {
      for (const [c, b] of botones) {
        const activo = componentes.has(c);
        b.setAttribute("aria-pressed", String(activo));
        // El borde de la casilla encendida lleva el color de su componente: con tres encendidas,
        // un borde común no diría cuál es cuál.
        const color = colorComponente(c);
        b.style.cssText =
          "flex:1 1 0; display:flex; align-items:center; justify-content:center; gap:5px; " +
          "padding:5px 4px; line-height:1.1; white-space:nowrap; " +
          (activo ? `border-color:${color};` : "");
        b.toggleClass("lmath-casilla", true);
        b.toggleClass("lmath-activo", activo);
        const muestra = b.firstElementChild;
        if (muestra instanceof HTMLElement) {
          muestra.style.cssText =
            "width:11px; height:3px; border-radius:var(--lmath-radio-total); flex:0 0 auto; " +
            `background:${color}; opacity:${activo ? "1" : "0.45"};`;
        }
      }
    };
    for (const c of COMPONENTES) {
      const b = fila.createDiv();
      b.createDiv();
      b.createSpan({ text: t().trig.componentes[c] }).setAttr("dir", "auto");
      botones.set(c, b);
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (!componentes.delete(c)) componentes.add(c);
        sincronizarBotones();
        pintar();
      });
    }

    const filaValor = controles.createDiv({ cls: "lmath-trig-valor" });
    filaValor.createDiv({ text: ETIQUETA_POR_DEFECTO });
    const valorVivo = filaValor.createDiv({ cls: "lmath-trig-valor-vivo" });

    const { fijarValor } = montarDeslizador(controles, {
      min: recorrido.min, max: recorrido.max,
      valor: gradosEscritos[activo],
      etiqueta: ETIQUETA_POR_DEFECTO,
      paso: 1,
      pasoGrande: 15,
      alCambiar: (grados) => {
        detenerAnimacion();
        // Sin imán: la manija y el dibujo dirían cosas distintas.
        fijarAngulo(aRadianes(grados), false);
        pintar();
      },
    });

    // La lectura se construye una vez y luego solo cambian los textos: `actualizarPanel` corre en
    // cada frame del arrastre y de la animación.
    const tabla = lectura.createDiv();
    const celdas: Array<{ exacto: HTMLElement; aprox: HTMLElement }> = [];
    // Los nombres van en el color de su componente: la tabla es la leyenda del plano.
    const nombresRazon: HTMLElement[] = [];
    for (const nombre of ["sin", "cos", "tan"]) {
      const f = tabla.createDiv({ cls: "lmath-trig-razon" });
      nombresRazon.push(f.createDiv({ text: nombre }));
      nombresRazon[nombresRazon.length - 1].setCssStyles({
        width: "26px", flex: "0 0 auto",
      });
      const exacto = f.createDiv();
      exacto.setCssStyles({ flex: "1 1 auto", textAlign: "right" });
      const aprox = f.createDiv();
      aprox.setCssStyles({
        color: "var(--lmath-texto-apagado)", width: "62px", flex: "0 0 auto", textAlign: "right",
      });
      celdas.push({ exacto, aprox });
    }

    const grande = lectura.createDiv();
    const grandeTitulo = grande.createDiv();
    grandeTitulo.setAttr("dir", "auto");
    grandeTitulo.setCssStyles({ color: "var(--lmath-texto-tenue)", fontSize: "11px" });
    const grandeValor = grande.createDiv();
    grandeValor.setAttr("dir", "auto");
    grandeValor.setCssStyles({
      fontSize: "21px", lineHeight: "1.35", color: "var(--lmath-texto)",
    });
    const grandeAprox = grande.createDiv();
    grandeAprox.setCssStyles({ color: "var(--lmath-texto-apagado)", fontSize: "11px" });

    const decimal = (v: number): string =>
      Math.abs(v - Math.round(v)) < 1e-12 ? String(Math.round(v))
        : Math.abs(v) >= 1e4 ? v.toExponential(2) : v.toFixed(4);

    actualizarPanel = () => {
      const m = modelos[activo];
      const ex = derechoExacto[activo] ? razonesExactas(mostrados[activo]) : null;
      const grados = aGrados(mostrados[activo]);
      // El ángulo se escribe en la unidad del chip; el deslizador sigue midiendo en grados.
      const textoAng = textoAngulo(m, unidad);
      const noDefinida = t().trig.info.noDefinida;

      // Sin redondear: el arrastre da ángulos fraccionarios y la manija los acompaña.
      fijarValor(grados);
      valorVivo.setText(textoAng);

      const punto = derechoExacto[activo] ? puntoExactoTexto(mostrados[activo]) : null;
      puntoVivo.setText(
        `P(${textoAng}) = ${punto ?? `(${decimal(m.punto.x)}, ${decimal(m.punto.y)})`}`
      );

      // Con una componente encendida, esa en grande; con ninguna o varias, la tabla de las tres.
      const unica = componentes.size === 1 ? [...componentes][0] : null;
      tabla.setCssStyles({ display: unica === null ? "block" : "none" });
      grande.setCssStyles({ display: unica === null ? "none" : "block" });

      if (unica === null) {
        const valores: Array<[number | null, { txt: string } | null]> = [
          [m.razones.sin, ex?.sin ?? null],
          [m.razones.cos, ex?.cos ?? null],
          [m.razones.tan, ex?.tan ?? null],
        ];
        valores.forEach(([valor, exacto], i) => {
          celdas[i].exacto.setText(
            valor === null ? noDefinida : exacto ? exacto.txt : decimal(valor)
          );
          celdas[i].aprox.setText(valor !== null && exacto ? `≈ ${decimal(valor)}` : "");
        });
      } else {
        const nombre = unica === "seno" ? "sin" : unica === "coseno" ? "cos" : "tan";
        const valor = unica === "seno" ? m.razones.sin
          : unica === "coseno" ? m.razones.cos : m.razones.tan;
        const exacto = ex === null ? null
          : unica === "seno" ? ex.sin : unica === "coseno" ? ex.cos : ex.tan;
        grandeTitulo.setText(`${nombre} ${textoAng}`);
        grandeTitulo.setCssStyles({ color: colorComponente(unica) });
        grandeValor.setText(valor === null ? noDefinida : exacto ? exacto.txt : decimal(valor));
        grandeAprox.setText(valor !== null && exacto ? `≈ ${decimal(valor)}` : "");
      }
    };

    const sincronizarColores = () => {
      sincronizarBotones();
      COMPONENTES.forEach((c, i) => nombresRazon[i].setCssStyles({ color: colorComponente(c) }));
    };
    sincronizarColores();
    const refTemaBotones = motor.plugin.app.workspace.on("css-change", () => sincronizarColores());
    limpieza.register(() => motor.plugin.app.workspace.offref(refTemaBotones));
  }

  // Chip de unidad DEG / RAD / GRAD (glifos dibujados en `GLIFO_UNIDAD`). Cambia cómo se escriben
  // los ángulos y nada más: `θ = 2` sigue siendo 2 radianes con el chip en grados. Si
  // reinterpretara la fuente, pulsarlo movería el punto.
  {
    const altoU = reparto.ladoChip;
    const anchoU = altoU;
    // `lmath-sobre-panel`: la unidad se puede cambiar con la fórmula delante.
    const btnUnidad = wrap.createDiv({ cls: "lmath-sobre-panel" });
    btnUnidad.style.cssText =
      `position:absolute; top:6px; right:8px; width:${anchoU}px; height:${altoU}px; ` +
      // Por encima del panel de la fórmula (z-index 6).
      "z-index:7;";
    marcarChip(btnUnidad, true);
    const sincronizarUnidad = () => {
      btnUnidad.empty();
      // Algo mayor que el resto de iconos: el glifo tiene un subíndice.
      montarGlifoUnidad(btnUnidad, unidad, Math.round(altoU * 0.78));
      const nombre = unidad === "degrees" ? t().ajustes.trig.opcionGrados
        : unidad === "radians" ? t().ajustes.trig.opcionRadianes
          : t().ajustes.trig.opcionGradianes;
      ponerTooltip(btnUnidad, `${t().ajustes.trig.unidad.etiqueta}: ${nombre}`);
    };
    sincronizarUnidad();
    btnUnidad.addEventListener("click", (ev) => {
      ev.stopPropagation();
      unidad = CICLO_UNIDAD[(CICLO_UNIDAD.indexOf(unidad) + 1) % CICLO_UNIDAD.length];
      sincronizarUnidad();
      pintar();
    });
    // El tooltip está traducido: se rehace si cambia el idioma con el bloque montado.
    const refIdioma = motor.plugin.app.workspace.on("css-change", () => sincronizarUnidad());
    limpieza.register(() => motor.plugin.app.workspace.offref(refIdioma));
  }

  // Animación: el imán se ignora mientras dura (pegarse a cada notable sería un tictac).
  {
    const ladoP = reparto.ladoChip;
    // Una vuelta cada seis segundos.
    const velocidad = aRadianes(60);   // rad/s
    const btnPlay = wrap.createDiv({ cls: "lmath-sobre-panel" });
    chipsAbajo.push(btnPlay);
    btnPlay.style.cssText =
      `position:absolute; bottom:8px; left:${8 + ladoP + 6}px; ` +
      `width:${ladoP}px; height:${ladoP}px; ` +
      // Ver el chip de unidad.
      "z-index:7;";
    marcarChip(btnPlay, true);
    const sincronizarPlay = () => {
      btnPlay.empty();
      montarIcono(btnPlay, animando ? "pausar" : "reproducir", ladoIcono(ladoP));
      ponerTooltip(btnPlay, animando ? t().botones.pausar : t().botones.reproducir);
    };
    sincronizarPlay();

    let rafAnim: number | null = null;
    let tPrev = 0;
    // Fuera de vista el bucle se suspende (batería en el móvil) y conserva la intención de animar.
    let enPantalla = true;
    const marco = (t: number) => {
      rafAnim = null;
      if (!animando || !enPantalla) return;
      const dt = tPrev === 0 ? 0 : (t - tPrev) / 1000;
      tPrev = t;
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
    // Agarrar el punto detiene la animación: si no, el gesto pelearía contra ella.
    detenerAnimacion = () => {
      if (!animando) return;
      animando = false;
      pararBucle();
      sincronizarPlay();
    };
    btnPlay.addEventListener("click", (ev) => {
      ev.stopPropagation();
      animando = !animando;
      if (animando) arrancarBucle(); else pararBucle();
      sincronizarPlay();
      pintar();
    });

    const observadorVista = new IntersectionObserver((entradas) => {
      enPantalla = entradas.some((e) => e.isIntersecting);
      if (animando && enPantalla) arrancarBucle(); else if (!enPantalla) pararBucle();
    });
    observadorVista.observe(wrap);
    limpieza.register(() => observadorVista.disconnect());
    limpieza.register(pararBucle);
  }

  // Botón f(x): solo en estrecho, donde es la única puerta al panel.
  {
    const ladoF = reparto.ladoChip;
    const btnFormula = wrap.createDiv({ cls: "lmath-sobre-panel" });

    const enModoFormula = () => reparto.estrecho && reparto.abierto;

    /**
     * El glifo dice a dónde lleva, no qué hay ahora: `f(x)` hacia la fórmula y el círculo
     * unitario de vuelta. Solo se repinta cuando cambia.
     */
    const glifoFormula = () => {
      const nombre = enModoFormula() ? "circulo" : "formula";
      if (btnFormula.dataset.glifo === nombre) return;
      btnFormula.dataset.glifo = nombre;
      btnFormula.empty();
      if (nombre === "formula") btnFormula.setText("f(x)");
      else montarIcono(btnFormula, "unit_circle", ladoIcono(ladoF));
      ponerTooltip(btnFormula, nombre === "formula"
        ? t().botones.verFormula
        : t().botones.verCirculo);
    };

    const estiloFormula = () => {
      btnFormula.style.cssText =
        `position:absolute; bottom:${sueloChips()}px; left:8px; ` +
        `width:${ladoF}px; height:${ladoF}px; ` +
        // Interruptor entre las dos caras: por encima de las dos.
        "font-size:var(--lmath-texto-2xs); z-index:7;" +
        (reparto.estrecho ? "" : "display:none;");
      marcarChip(btnFormula, true, reparto.abierto);
    };
    /**
     * `lmath-modo-formula` apaga todo el contenido del plano salvo lo marcado
     * `lmath-sobre-panel`: es una regla de la hoja de estilos, así que un chip nuevo nace apagado
     * y sobrevivir es una decisión explícita.
     */
    const sincronizarFormula = () => {
      estiloFormula();
      glifoFormula();
      wrap.toggleClass("lmath-modo-formula", enModoFormula());
    };
    sincronizarFormula();
    sincronizarBotonFormula = sincronizarFormula;
    btnFormula.addEventListener("click", (ev) => {
      ev.stopPropagation();
      reparto.abierto = !reparto.abierto;
      // Al volver al círculo el ⓘ no debe reaparecer con valores de otro ángulo.
      if (enModoFormula()) cerrarInfo();
      aplicarCajaPanel(reparto);
      sincronizarFormula();
      // El navegador no repinta el canvas al descubrirlo.
      pintar();
    });
  }

  // Panel ⓘ: secciones plegables con solo la primera abierta (todo no cabe en el panel). Los
  // valores exactos van en texto plano (√3/2): el popover se refresca en cada frame del arrastre
  // y renderizar KaTeX por frame sería insostenible.
  {
    const ladoI = reparto.ladoChip;
    const btnInfo = wrap.createDiv();
    chipsAbajo.push(btnInfo);
    ponerTooltip(btnInfo, t().trig.info.chip);
    btnInfo.style.cssText = estiloChipInfo(ladoI);
    marcarChip(btnInfo, true);
    montarIcono(btnInfo, "info", ladoIcono(ladoI));

    const pop = wrap.createDiv({ cls: CLASE_POPOVER_INFO });
    pop.style.cssText = estiloPopoverInfo(ladoI);
    anclajesAbajo.push({ el: pop, base: 8 + ladoI + 6, techo: true });

    let visible = false;
    // Plegar una sección y seguir arrastrando no debe volver a desplegarla.
    const abiertas = new Set<number>([0]);

    const dec = (v: number, n = 6): string => {
      // Decimales fijos para que la columna no baile mientras se arrastra.
      return Math.abs(v - Math.round(v)) < 1e-12 ? String(Math.round(v)) : v.toFixed(n);
    };
    // La misma función que la lectura del panel, para que el mismo ángulo no se lea distinto.
    const grados = (rad: number): string => textoGradosDe(rad);

    const construir = () => {
      pop.empty();
      const m = modelos[activo];
      const T = t().trig.info;
      const ex = derechoExacto[activo] ? razonesExactas(mostrados[activo]) : null;
      const radExacto = derechoExacto[activo] ? radianesExactoTexto(mostrados[activo]) : null;
      // Forma exacta si la hay, si no el decimal; `null` = no definida.
      const razon = (
        valor: number | null, exacto: { txt: string } | null | undefined
      ): string => {
        if (valor === null) return T.noDefinida;
        return exacto ? `${exacto.txt}  ≈ ${dec(valor)}` : dec(valor);
      };

      // Cada sección responde a una pregunta y ninguna repite una fila de otra: si `sin` saliera
      // bajo dos títulos, el lector tendría que abrirlo todo.
      const secciones: Array<{ titulo: string; filas: FilaInfo[] }> = [
        {
          // Abierta por defecto: csc, sec y cot no aparecen en ningún otro sitio.
          titulo: T.seccionRazones,
          filas: [
            // Empareja recíprocas por posición (1↔4, 2↔5, 3↔6), en el orden de la tarjeta.
            ["sin", razon(m.razones.sin, ex?.sin)],
            ["cos", razon(m.razones.cos, ex?.cos)],
            ["tan", razon(m.razones.tan, ex?.tan)],
            ["csc", razon(m.razones.csc, ex?.csc)],
            ["sec", razon(m.razones.sec, ex?.sec)],
            ["cot", razon(m.razones.cot, ex?.cot)],
            // La invariante que liga las razones. Es una comprobación numérica, y se dice.
            [
              T.pitagorica,
              `${dec(m.razones.sin ** 2 + m.razones.cos ** 2)} (${T.pitagoricaNota})`,
              true,
            ],
          ],
        },
        {
          // Radianes y longitud de arco van seguidos: que coincidan es lo que define el radián
          // (r = 1 ⇒ s = θ).
          titulo: T.seccionMedida,
          filas: [
            [T.grados, grados(m.radianes)],
            [T.radianes, radExacto ? `${radExacto}  ≈ ${dec(m.radianes)}` : dec(m.radianes)],
            [T.arco, dec(m.arco)],
            [T.sector, dec(m.sector)],
          ],
        },
        {
          // Método del ángulo de referencia, en orden: el lado terminal da el signo, coterminal y
          // vueltas reconstruyen θ, y el ángulo de referencia da la magnitud.
          titulo: T.seccionPosicion,
          filas: [
            // Los ocho valores son cuadrantes y semiejes: «cuadrante» mentiría en la mitad.
            [T.ladoTerminal, T.posicion[m.posicion]],
            [T.coterminal, grados(m.coterminal)],
            [T.vueltas, String(m.vueltas)],
            [T.referencia, grados(m.referencia)],
          ],
        },
        {
          // Ordenadas por la constante de la que salen (0−θ, 90−θ, 180−θ, 180+θ).
          titulo: T.seccionRelacionados,
          filas: [
            [T.opuesto, grados(-m.radianes)],
            [T.complementario, grados(Math.PI / 2 - m.radianes)],
            [T.suplementario, grados(Math.PI - m.radianes)],
            [T.antipoda, grados(m.radianes + Math.PI)],
          ],
        },
      ];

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
            // Un cierre dentro de la sección abierta, no el principio de otra.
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

    refrescarInfo = () => { if (visible) construir(); };
    cerrarInfo = () => {
      if (!visible) return;
      visible = false;
      pop.setCssStyles({ display: "none" });
    };

    // Solo el chip abre y cierra este cuadro, sin «clic fuera»: es una lectura que se consulta
    // mientras se arrastra el ángulo, y un oyente en `document` la cerraba justo entonces.
    btnInfo.addEventListener("click", (ev) => {
      ev.stopPropagation();
      visible = !visible;
      if (visible) construir();
      pop.setCssStyles({ display: visible ? "block" : "none" });
    });
  }

  // Chip ✎, solo en táctil: el `</>` de Obsidian no existe en el teléfono y el lienzo se queda los
  // toques (`touch-action:none`), así que sin él no habría forma de llegar a la fuente.
  if (tactil) montarChipEditar(motor.plugin, wrap, contenedor, ctx, reparto.ladoChip);

  // Los chips de abajo se registran después del primer `aplicarReparto`: esta colocación los pone
  // en su sitio si el bloque nació estrecho.
  lienzoColocado(reparto.estrecho);
  // Si el contenedor ya tenía ancho al montarse, la tira de controles se mudó al plano antes de que
  // existieran los chips y quedaría delante de ellos. Al final del plano, el orden del DOM (el de
  // tabulación y lector de pantalla) es el visual: chips del plano, luego razones y deslizador.
  if (reparto.estrecho) wrap.append(controles);
  redimensionar();
  pintar();
  revelar();
}
