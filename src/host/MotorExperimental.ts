// Adaptador entre el ciclo de vida de Obsidian (`process(source, el, ctx)`) y el motor, que no
// conoce Obsidian: panel LaTeX a la izquierda, plano a la derecha y un velo con la etiqueta
// formal para bloques vacíos o funciones degeneradas (0/0, √−1…).

import {
  MarkdownRenderChild,
  Notice,
  type MarkdownPostProcessorContext,
} from "obsidian";

import { Camara } from "../engine/interaction/Camara";
import { Navegacion } from "../engine/interaction/Navegacion";
import { crearMotor, crearMotorCurvas, crearMotorRecta, crearMotorRegiones, crearMotorSistema } from "../engine/app/composicion";
import { dividirEcuaciones } from "../engine/parsing/dividirEcuaciones";
import { separarLimitesVista, tieneTrigonometria } from "../engine/parsing/limitesVista";
import { separarEstilosLinea } from "../engine/parsing/estiloLinea";
import { leerCabeceraGraph, lineaDeValla, tieneCabecera } from "./cabeceraGraph";
import { resolverUnidadEje, type UnidadesEjes } from "../engine/rendering/overlay/graduacionPi";
import { separarParametros, sustituirParametros } from "../engine/parsing/parametros";
import { pedidoDe, separarDirectivas } from "../engine/parsing/directivas";
import { encuadreDatos, fichaAjuste, incorporarDatos, marcasDatos, modelosPosibles, r2Latex, seccionesDatos, tablaDatos, veloDatos, veloDirectiva } from "./analysis/datosPlano";
import { elementosDe, elementosPedidos, encuadreConica, marcasConica, seccionesConica } from "./analysis/conicaPlano";
import {
  dibujoRecta, encuadreRecta, esDesigualdad, lineasDelPlano, resolverRecta, seccionesRecta, seccionesRegion, solucionLatex, variableDeRecta, veloDesigualdades,
} from "./analysis/desigualdadesPlano";
import { ALTURA_EJE } from "../engine/rendering/overlay/OverlayRecta";
import type { Marca } from "../engine/scene/marcas";
import { tangenteEn } from "../solver/tangente";
import { agruparPorFrame } from "./ui/agruparPorFrame";
import { etiquetaIntegral, evaluarArea } from "./analysis/areaIntegral";
import { describirCalculo, esModoCalculo, parametrosCalculo, reservadosCalculo } from "./analysis/calculo";
import {
  type AdmiteCurva, directivaImposible, lineasRiemann, lineasTangentes, marcasTangentes, resolverRiemann, resolverTangentes, type RiemannResuelta,
} from "./analysis/directivasPlano";
import { aPantallaX, aPantallaY } from "../engine/scene/viewport-utils";
import { FACTOR_SONDEO } from "../engine/scene/autoencuadre";
import { extraerFuncion, derivarEcuacion, normalizarEntrada } from "../CAS/api-legado";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { evaluarLimite } from "../CAS/api-legado";
import { extraerIntegral, nombresReservadosIntegral } from "../CAS/api";
import {
  AJUSTES_POR_DEFECTO, type AjustesTransformaciones, type PluginConAjustes,
} from "./ajustes";
import {
  clasificarBloque, degeneradaDeEcuacion, exprExplicita,
} from "./analysis/clasificacion";
import {
  ALTO_PANEL, ANCHO_MINIMO_COLUMNAS, PROPORCION_PLANO_FLOTANTE, ladoChip,
  ladoIcono, altoColumnas, aplicarCajaPanel, avisarCambioDeReparto, type Reparto,
} from "./ui/reparto";
import { recordarPlegado } from "./plegados";
import { montarAjustesBloque, vistaPreviaDe } from "./ui/ajustesBloque";
import { montarMenuCurva, type OpcionCurva } from "./ui/menuCurva";
import { escribirSeccion, insertarBloque } from "./ui/escrituraNota";
import { bloquesAlgebra } from "./herramientas/catalogo";
import type { SeccionLeida } from "./reescrituraBloque";
import { guardarEstado, recuperarEstado } from "./estadoBloque";
import { alternarMarca, anadirTangente, ecuacionesDe, fijarAjuste, fijarArea, fijarElementosConica, quitarTangente } from "./edicionFuente";
import {
  escribirValor, lineasArea, marcasDeArea, marcasDePuntos, resolverArea, tramoDeArea, xPulsada, type AreaResuelta,
} from "./analysis/preguntasCurva";
import { puntosDeCurva } from "../solver/puntosCurva";
import { seccionesTrozos } from "./analysis/trozosPlano";
import { esPorTrozos } from "../engine/parsing/trozos";
import { exprTangente, leerCurvaPlano, type CurvaPlano } from "./analysis/curvasPlano";
import { lineasHuecos } from "./analysis/lineasAnalisis";
import { reconocerValor, valorLatex } from "../solver/valorExacto";
import { montarChipEditar } from "./ui/edicionBloque";
import { montarProcedimiento, SOLO_PLANO, type Procedimiento } from "./ui/procedimiento";
import { montarBotonFormula } from "./ui/botonFormula";
import { montarChipExportar, parametrosALatex } from "./ui/exportar";
import type { Retratable } from "./ui/lamina";
import { aplicarFuente } from "./ui/fuenteElegida";
import { montarPanelLatex, montarPanelCalculo, montarPanelDerivada, montarPanelIntegral, type RefrescoPanel } from "./ui/paneles";
import { montarBotonInfo, montarBotonInfoDerivada, montarBotonInfoIntegral, montarInfoCalculo } from "./info/botones";
import type { ExclusionPopover } from "./info/contratos";
import { montarInfoSistema, montarInfoGeometrico } from "./info/plano";
import { procesarTrig } from "./blocks/trig";
import { procesarVector } from "./blocks/vector";
import { procesarEspacio } from "./blocks/espacio";
import { procesarGeo } from "./blocks/geo";
import { procesarComplejo } from "./blocks/complejo";
import { procesarMatriz } from "./blocks/matriz";
import { procesarSucesion } from "./blocks/sucesion";
import { procesarAlgebra } from "./blocks/algebra";
import { procesarAlgoritmo } from "./blocks/algoritmo";
import { procesarContorno } from "./blocks/contorno";
import { procesarEdo } from "./blocks/edo";
import { procesarTensor } from "./blocks/tensor";
import type { Motor, ModoBloque } from "./contexto";
export type { ModoBloque } from "./contexto";
import { ponerTooltip, montarIcono, montarEtiquetaMath } from "./ui/controles";
import { marcarChip } from "./ui/estilos";
import { esTactil, esMovilVertical } from "./plataforma";
import { t, localizarVelo, idiomaActivo } from "../i18n";
import { aCadenaRGBA, aplicarPaletaPlano } from "./ui/paletaCSS";

/** A qué distancia de la curva una pulsación cuenta como hecha sobre ella. */
const ALCANCE_RATON_PX = 7;
const ALCANCE_DEDO_PX = 18;

export class MotorExperimental implements Motor {
  // `obtenerAjustes` devuelve las preferencias vivas, no una foto.
  constructor(
    readonly plugin: PluginConAjustes,
    readonly modo: ModoBloque,
    readonly obtenerAjustes: () => AjustesTransformaciones = () => AJUSTES_POR_DEFECTO
  ) {}

  /**
   * Ata un bloque ya montado a los cambios de ajustes: cuando cambia cualquiera, se desmonta y
   * se vuelve a montar desde su fuente.
   *
   * Rehacerlo entero es deliberado: varios ajustes no son presentación sino resultado
   * (`despejarAuto` cambia la fórmula compuesta, `encuadreAuto` la vista inicial), y una ruta
   * «aplicar en vivo» por ajuste serían caminos paralelos que mantener. El precio es el estado
   * interactivo: zoom y encuadre vuelven al inicio, como al reabrir la nota.
   *
   * El orden importa: primero la baja (si no, el bloque nuevo y el viejo quedarían suscritos),
   * después `unload()`, que corre todas las limpiezas registradas, y solo entonces el remontaje.
   */
  registrarRecarga(
    limpieza: MarkdownRenderChild,
    source: string,
    el: HTMLElement,
    ctx: MarkdownPostProcessorContext
  ): void {
    const baja = this.plugin.alCambiarAjustes(() => {
      baja();
      limpieza.unload();
      el.empty();
      void this.process(source, el, ctx);
    });
    limpieza.register(baja);
  }

  get sistema(): boolean { return this.modo === "system"; }
  get derivada(): boolean { return this.modo === "derivate"; }
  get integral(): boolean { return this.modo === "integral"; }

  /**
   * Si `el` cuelga de un editor que no tiene caja, aplaza el montaje hasta que la tenga y devuelve `true`.
   * Un elemento suelto (exportar, vista previa, ventana emergente) no cuelga de ningún editor y se monta ya.
   */
  private montarCuandoSeaVisible(source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext): boolean {
    const vista = el.isConnected ? el.closest(".markdown-source-view") : null;
    if (!vista || vista.getClientRects().length > 0) return false;
    const hijo = new MarkdownRenderChild(el);
    const observador = new ResizeObserver(() => {
      if (vista.getClientRects().length === 0) return;
      observador.disconnect();
      void this.process(source, el, ctx);
    });
    observador.observe(vista);
    hijo.register(() => observador.disconnect());
    ctx.addChild(hijo);
    return true;
  }

  async process(
    source: string,
    el: HTMLElement,
    ctx: MarkdownPostProcessorContext
  ): Promise<void> {
    // En Android, la vista de lectura convive con un editor oculto (`display:none`) que monta cada bloque
    // y lo pinta entero aunque nadie lo vea: cada bloque se calculaba dos veces. Ese montaje espera a que el
    // editor se muestre (al pasar a edición); si nunca se muestra, no cuesta nada.
    if (this.montarCuandoSeaVisible(source, el, ctx)) return;
    // _trig y _vector no comparten cámara, escena ni ciclo de dos pasadas con los demás bloques.
    if (this.modo === "trig") return procesarTrig(this, source, el, ctx);
    if (this.modo === "vector") return procesarVector(this, source, el, ctx);
    if (this.modo === "graph3d") return procesarEspacio(this, source, el, ctx);
    if (this.modo === "geo") return procesarGeo(this, source, el, ctx);
    if (this.modo === "complex") return procesarComplejo(this, source, el, ctx);
    if (this.modo === "matrix") return procesarMatriz(this, source, el, ctx);
    if (this.modo === "sequence") return procesarSucesion(this, source, el, ctx);
    if (this.modo === "algorithm") return procesarAlgoritmo(this, source, el, ctx);
    if (this.modo === "ode") return procesarEdo(this, source, el, ctx);
    if (this.modo === "contour") return procesarContorno(this, source, el, ctx);
    if (this.modo === "tensor") return procesarTensor(this, source, el, ctx);
    if (this.modo === "algebra") {
      return procesarAlgebra(this, source, el, ctx, (modo, ...args) => new MotorExperimental(this.plugin, modo, this.obtenerAjustes).process(...args));
    }

    // La copia que enseña el editor de ajustes no monta su propio chip de ajustes ni el ✎,
    // arranca en el encuadre pedido y entrega su cámara al terminar.
    const previa = vistaPreviaDe(ctx);
    const contenedor = el.createDiv({ cls: "lmath-container", attr: { lang: idiomaActivo() } });
    aplicarFuente(contenedor, this.obtenerAjustes());
    if (this.integral) contenedor.style.minHeight = `${contenedor.clientWidth < ANCHO_MINIMO_COLUMNAS || esMovilVertical()
      ? Math.round(contenedor.clientWidth * PROPORCION_PLANO_FLOTANTE) : ALTO_PANEL}px`;
    const limpieza = new MarkdownRenderChild(contenedor);
    let destruido = false;
    limpieza.register(() => { destruido = true; });
    ctx.addChild(limpieza);
    this.registrarRecarga(limpieza, source, el, ctx);
    const modoCabecera = tieneCabecera(this.modo) ? this.modo : null;
    const cabecera = modoCabecera ? leerCabeceraGraph(el, ctx, modoCabecera) : null;
    if (modoCabecera) {
      // Live Preview reutiliza el widget si solo cambia el sufijo del encabezado.
      // Esperamos al siguiente frame para que sus posiciones ya estén actualizadas.
      let frame = 0;
      const ventana = contenedor.win;
      limpieza.registerEvent(this.plugin.app.workspace.on("editor-change", () => {
        ventana.cancelAnimationFrame(frame);
        frame = ventana.requestAnimationFrame(() => {
          if (leerCabeceraGraph(el, ctx, modoCabecera) === cabecera || !el.isConnected) return;
          limpieza.unload();
          el.empty();
          void this.process(source, el, ctx);
        });
      }));
      limpieza.register(() => ventana.cancelAnimationFrame(frame));
    }

    // El bloque se monta oculto y se revela ya pintado: el panel de la fórmula espera a KaTeX
    // antes de construir el plano, y sin esto se vería un instante el bloque sin gráfica.
    // `visibility` y no `display:none`, porque el reparto y el lienzo se miden de la caja real.
    const revelar = () => contenedor.setCssStyles({ visibility: "visible", minHeight: "" });
    contenedor.setCssStyles({ visibility: "hidden" });
    // Red de seguridad: si algo lanza entre medias, el bloque no puede quedarse invisible.
    const redDeSeguridad = window.setTimeout(revelar, 2000);
    limpieza.register(() => window.clearTimeout(redDeSeguridad));

    // Los parámetros declarados (`A = 1`) se apartan antes de repartir ecuaciones: si no, la
    // línea se leería como la implícita `A − 1 = 0`. `escrito` conserva los nombres para el
    // panel; `paraMotor` sustituye los valores para el cálculo.
    //
    // `nombresReservadosIntegral` decide qué nombres no son parámetros: las coordenadas, la
    // variable del diferencial y, solo en la forma por líneas, `a` y `b`. En LaTeX una línea
    // `a = …` sí es una declaración que debe sustituirse en `\int_{a}^{b}`.
    // La vista escrita se aparta primero, incluso si es inválida; su error va al velo.
    const modoCalculo = esModoCalculo(this.modo) ? this.modo : null;
    const conVista = separarLimitesVista(source, cabecera);
    const { source: sinDirectivas, directivas, datos, promovida } = this.modo === "graph"
      ? incorporarDatos(separarDirectivas(conVista.source), (s) => ecuacionesDe(s).length > 0)
      : { ...separarDirectivas(conVista.source), datos: null, promovida: null };
    const vistaDatos = conVista.limites ? null : encuadreDatos(datos);
    /** La curva principal del bloque sale de los datos, no de una ecuación escrita. */
    const ajustada = datos !== null && datos.ajustes.length > 0 && promovida !== null;
    const entradaVista = { ...conVista, source: sinDirectivas };
    // Unidad de ejes y bloqueo: lo que pida el encabezado o, si calla, el ajuste global. `auto`
    // se resuelve mirando lo que el bloque escribe.
    const unidades: UnidadesEjes = {
      unidadEjes: resolverUnidadEje(
        // El eje de _sum cuenta términos y el de una tabla son sus datos: en múltiplos de π no dirían nada.
        entradaVista.opciones.unidad ?? (this.modo === "sum" || datos ? "numbers" : this.obtenerAjustes().unidadEjes),
        tieneTrigonometria(entradaVista.source)),
    };
    const bloquearVista = entradaVista.opciones.bloqueo ?? this.obtenerAjustes().bloquearLimites;
    const separado = separarParametros(entradaVista.source, this.integral
      ? nombresReservadosIntegral(entradaVista.source)
      : this.derivada ? new Set(["x", "y"]) : modoCalculo ? reservadosCalculo(modoCalculo, entradaVista.source) : undefined);
    const franjas = directivas.riemann?.n;
    const heredado = previa ? null : recuperarEstado(ctx.sourcePath, source);
    const parametros = (modoCalculo ? parametrosCalculo(modoCalculo, separado.source, separado.parametros)
      : separado.parametros.map((p) => (franjas && Number.isInteger(p.valor) && sustituirParametros(franjas, [p]) !== franjas
        ? { ...p, entero: true } : p)))
      .map((p) => ({ ...p, valor: heredado?.valores.get(p.nombre) ?? p.valor }));
    // Los sufijos de estilo (`y = \sin x [dashed, red]`) son presentación del PLANO: salen aquí,
    // antes de que nada los lea como matemática, y viajan aparte hasta la escena.
    const { source: escrito, estilos } = separarEstilosLinea(separado.source);
    // Valores vivos de los mandos: `paraMotor` los lee en cada llamada, así que reconstruir la
    // escena con él basta para que el plano siga al deslizador.
    const valores = new Map(parametros.map((p) => [p.nombre, p.valor] as const));
    const paraMotor = (s: string): string => sustituirParametros(s, parametros, valores);

    // Ecuaciones del bloque. _graph solo grafica la PRIMERA y las desigualdades, así que su panel
    // LaTeX y su clasificación también miran solo esas (coherencia panel↔plano).
    const ecuaciones = dividirEcuaciones(escrito);
    const delPlano = this.modo === "graph" ? lineasDelPlano(ecuaciones, estilos) : null;
    const trozosAjenos = this.modo !== "graph" && ecuaciones.some(esPorTrozos);
    const visibles = this.sistema ? ecuaciones : delPlano?.lineas ?? (trozosAjenos ? [] : ecuaciones.slice(0, 1));
    const estilosLinea = promovida ? [promovida.estilo] : delPlano?.estilos ?? estilos;
    const hayZonas = (this.sistema || delPlano !== null) && (visibles.some(esDesigualdad) || directivas.trazos.some(({ ecuacion }) => esDesigualdad(ecuacion)));
    const soloZonas = hayZonas && (this.sistema || esDesigualdad(visibles[0] ?? ""));

    // _derivate grafica la derivada de la primera función. Antes de derivar se clasifica la
    // función extraída (`extraerFuncion` quita el operador `\frac{d}{dx}` si está escrito): si no
    // toma ningún valor real (0/0, √−1), mathjs derivaría la forma indeterminada como álgebra
    // (`d/dx(0/0)` → `0`) y el bloque mostraría una derivada inventada.
    const calcularDerivada = () => {
      const funcionEscrita = this.derivada && visibles.length ? extraerFuncion(paraMotor(visibles[0])) : null;
      const degeneradaOrigen = funcionEscrita ? degeneradaDeEcuacion(funcionEscrita) : null;
      const derivadaExpr = this.derivada && visibles.length && !degeneradaOrigen
        ? derivarEcuacion(paraMotor(visibles[0])) : null;
      return { funcionEscrita, degeneradaOrigen, derivadaExpr };
    };
    let { funcionEscrita, degeneradaOrigen, derivadaExpr } = calcularDerivada();

    const calcular = () => modoCalculo ? describirCalculo(modoCalculo, paraMotor(escrito), estilosLinea, valores) : null;
    let calculo = calcular();

    // _integral grafica el integrando de `\int_a^b f dx`; el valor lo monta `montarPanelIntegral`.
    let integralDatos = this.integral ? extraerIntegral(paraMotor(escrito)) : null;

    // Las fuentes de cálculo ya contienen los valores usados al derivar o extraer
    // el integrando. Se regeneran al mover un mando; las de graph/system conservan
    // los nombres y se sustituyen al construir la escena.
    let fuentesGrafico = this.integral
      ? (integralDatos ? [integralDatos.integrando] : [])
      : this.derivada ? (derivadaExpr ? [derivadaExpr] : []) : modoCalculo ? [] : visibles;
    // Derivada e integrando ya recibieron la sustitución simultánea. Repetirla
    // reinterpretaba sus constantes como parámetros (A=pi, pi=3 acababa en 3).
    const paraGrafico = (s: string): string => this.integral || this.derivada ? s : paraMotor(s);
    let graficadas = fuentesGrafico.map(paraGrafico);
    // La fuente del plano en dos versiones: con los nombres (`fuenteEscrita`, que es la que hay
    // que volver a sustituir cada vez que un mando se mueve) y con los valores puestos.
    let fuenteEscrita = this.integral
      ? (integralDatos?.integrando ?? "")
      : this.derivada ? (derivadaExpr ?? "") : escrito;

    // Táctil decide lo que depende del puntero y el tamaño de los controles, no el reparto,
    // que se mide del ancho (ver host/plataforma.ts).
    const tactil = esTactil();

    // Se crea antes que el panel porque el panel se registra en él; el valor definitivo lo fija
    // `aplicarReparto` en cuanto hay una medida real del contenedor.
    const reparto: Reparto = {
      estrecho: false, abierto: false, panel: null, ladoChip: ladoChip(tactil),
      panelCompleto: true,
      ...(previa ? { plegado: false } : recordarPlegado(this.plugin.app, ctx, el, this.modo, source, heredado?.plegado)),
    };

    // La escena y la cámara se construyen más abajo: la acción del mando se enlaza tarde.
    let aplicarParametro: (nombre: string, valor: number) => void = () => { /* aún no hay plano */ };

    const mandos = { parametros, alCambiar: (nombre: string, v: number) => aplicarParametro(nombre, v) };
    let refrescarPanel: RefrescoPanel | undefined;
    let alCalcularIntegral = () => {};
    let panelPendiente = false;
    if (trozosAjenos && !this.sistema) await montarPanelLatex(this, contenedor, ecuaciones, ctx, limpieza, reparto, mandos, null);
    else if (this.integral) refrescarPanel = await montarPanelIntegral(this, contenedor, () => paraMotor(escrito), ctx, limpieza, reparto, mandos, () => alCalcularIntegral());
    else if (this.derivada) refrescarPanel = await montarPanelDerivada(this, contenedor, () => visibles.map(paraMotor), ctx, limpieza, reparto, mandos);
    else if (modoCalculo) refrescarPanel = await montarPanelCalculo(this, contenedor, modoCalculo, () => calculo!, ctx, limpieza, reparto, mandos);
    else {
      await montarPanelLatex(this, contenedor,
        this.modo === "graph" ? [...visibles, ...directivas.trazos.map(({ ecuacion }) => ecuacion)] : visibles, ctx, limpieza, reparto, {
        parametros,
        alCambiar: (nombre, v) => aplicarParametro(nombre, v),
      }, !datos ? null
        : ajustada && directivas.trazos.length === datos.ajustes.length - 1 ? fichaAjuste(datos) : visibles.length === 0 ? tablaDatos(datos) : null);
    }

    if (destruido) return;
    // El panel LaTeX pide width:50% y la gráfica width:100%: en la fila flex del contenedor eso
    // reparte ⅓ para la fórmula y ⅔ para el plano.
    const H = ALTO_PANEL;
    const wrap = contenedor.createDiv({ cls: "lmath-grafica" });
    aplicarPaletaPlano(wrap);
    wrap.style.cssText = `position:relative; width:100%; height:${H}px;`;
    reparto.plano = wrap;

    // Columnas o panel flotante según el ancho del contenedor. Se aplica antes del primer
    // dimensionado y del autoencuadre para que la vista base se calcule sobre la caja definitiva.
    // En flotante, el alto del plano se deriva de su ancho.
    // La asigna el botón f(x) al montarse, más abajo.
    let sincronizarBotonFormula: () => void = () => { /* aún no hay botón */ };
    // Exclusión mutua entre los cuadros que se abren sobre el plano. `cerrarFormula` lo
    // rellena el botón f(x) al montarse; los ⓘ registran aquí el suyo según se crean.
    let cerrarFormula: () => void = () => { /* aún no hay panel flotante */ };
    const cierresInfo: Array<() => void> = [];
    const exclusion: ExclusionPopover = {
      alAbrir: () => cerrarFormula(),
      registrar: (cerrar) => cierresInfo.push(cerrar),
    };
    let anchoAplicado = -1;
    const aplicarReparto = () => {
      const ancho = contenedor.clientWidth;
      if (ancho <= 0) return;            // aún sin layout: ya llegará el observador
      // Dos disparadores: el ancho y el móvil en vertical (ver `esMovilVertical`).
      const estrecho = ancho < ANCHO_MINIMO_COLUMNAS || esMovilVertical();
      // En flotante el alto depende del ancho: un cambio de ancho sin cruzar el umbral también
      // obliga a recalcular.
      if (estrecho === reparto.estrecho && ancho === anchoAplicado) return;
      anchoAplicado = ancho;
      reparto.estrecho = estrecho;
      // Al ensancharse, `abierto` se reinicia para que volver a estrecho empiece cerrado.
      if (!estrecho) reparto.abierto = false;
      contenedor.toggleClass("lmath-estrecho", estrecho);
      aplicarCajaPanel(reparto);
      // El panel de vistas escucha por aquí: la vista combinada (operador + resultado apilados)
      // no cabe en la tarjeta flotante y se retira mientras el bloque esté estrecho.
      avisarCambioDeReparto(reparto);
      sincronizarBotonFormula();
      wrap.style.height = estrecho
        ? `${Math.round(ancho * PROPORCION_PLANO_FLOTANTE)}px`
        : `${altoColumnas(reparto)}px`;
      // El canvas no se toca aquí: el ResizeObserver de `wrap` ya llama a `redimensionar`,
      // que remide la caja real, rehace el búfer y repinta con el zoom intacto.
    };
    aplicarReparto();

    const canvas = wrap.createEl("canvas");
    canvas.addClass("lmath-lienzo");
    canvas.setCssStyles({
      position: "absolute", top: "0", left: "0", width: "100%", height: "100%",
      // El dedo mueve el plano y dos dedos hacen zoom. Solo en el lienzo: los toques que
      // empiezan fuera (márgenes, panel de la fórmula) siguen desplazando la nota.
      touchAction: "none",
    });

    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) {
      wrap.createEl("p", { text: t().canvasNoDisponible, attr: { dir: "auto" } });
      revelar();   // sin lienzo no habrá primer render que revele el bloque
      return;
    }

    // El velo (bloque vacío o función degenerada) se decide antes de la escena y se reevalúa en
    // cada mando: un deslizador puede meter la fórmula en una forma rota (`Ax^{A-1}` con A=0) o
    // sacarla de ella. El plano sigue interactivo debajo. `localizarVelo` traduce las etiquetas
    // del núcleo, que salen en español canónico.
    // El veto de comandos mira el source con los parámetros ya sustituidos: `\alpha` sin
    // declarar no vale nada, pero declarada es un número.
    const rasgos = { sistema: this.sistema, derivada: this.derivada, integral: this.integral };
    const trazosAhora = (): string[] => this.modo === "graph" ? directivas.trazos.map(({ ecuacion }) => paraMotor(ecuacion)) : [];
    const lineasAhora = (): string[] => [...fuentesGrafico.map(paraGrafico), ...trazosAhora()];
    const estilosAhora = [...fuentesGrafico.map((_, i) => estilosLinea[i] ?? null), ...directivas.trazos.map(({ estilo }) => estilo)];
    /** La curva 1 es la del bloque y las demás, las de `plot:`: el número que lleva `@n`. */
    const curvasAhora = (): readonly CurvaPlano[] => {
      if (this.modo !== "graph") return [];
      const propia = fuentesGrafico[0] && !soloZonas ? leerCurvaPlano(paraGrafico(fuentesGrafico[0])) : { ecuacion: "", expr: null, curva: null, conica: null };
      return [propia, ...trazosAhora().map(leerCurvaPlano)];
    };
    let curvas = curvasAhora();
    const lineasPropias = hayZonas ? fuentesGrafico.length : 1;
    /** El número de curva de un objeto de la escena, o 0 si es la frontera de una zona. */
    const numeroDe = (objeto: number): number => {
      const linea = escena.lineaDe(objeto);
      return linea === 0 ? 1 : linea < lineasPropias ? 0 : linea - lineasPropias + 2;
    };
    const objetoDe = (n: number): number => escena.colores().findIndex((_, i) => numeroDe(i) === n);
    const colorDeCurva = (n: number): number => directivas.trazos[n - 2]?.estilo?.color ?? lineasPropias + n - 2;
    const esAjuste = (n: number): boolean => datos !== null && (n === 1 ? ajustada : n - 2 < datos.ajustes.length - (promovida ? 1 : 0));
    /** Con una sola variable el bloque es una recta numérica, no un plano. */
    const rectaAhora = () => {
      if (!soloZonas || this.sistema || datos || directivas.trazos.length > 0) return null;
      const lineas = fuentesGrafico.map(paraGrafico), variable = variableDeRecta(lineas);
      return variable === null ? null : resolverRecta(lineas, variable);
    };
    let recta = rectaAhora();
    const elementosDeCurva = (n: number) => elementosPedidos(curvas[n - 1]?.conica ?? null, pedidoDe(directivas, n).marcas);
    const admite = ({ expr, curva, conica, trozos }: CurvaPlano, n: number): AdmiteCurva => ({
      tangente: expr !== null || trozos !== undefined, curva: curva !== null,
      conica: conica !== null && (parametros.length > 0 || !("en" in conica) ||
        [...pedidoDe(directivas, n).marcas].every((m) => m === "roots" || m === "extrema" || m === "conic" || elementosDeCurva(n).includes(m))),
    });
    const clasificaAhora = (): ReturnType<typeof clasificarBloque> => {
      if (entradaVista.error)
        return { etiqueta: t().limitesVista.titulo, detalle: t().limitesVista[entradaVista.error] };
      if (trozosAjenos) return { ...t().trozos.soloGraph };
      const imposible = directivaImposible(directivas,
        { ...(curvas[0] ? admite(curvas[0], 1) : { tangente: false }), otras: curvas.slice(1).map((c, i) => admite(c, i + 2)),
          riemann: this.integral, trazos: this.modo === "graph", datos: datos !== null }, paraMotor);
      const sinDatos = veloDatos(datos) ?? (this.modo === "graph" && /^(?:data|fit)\s*:/.test(directivas.ilegible ?? "") ? veloDirectiva(directivas.ilegible!) : null);
      if (sinDatos) return sinDatos;
      if (datos && fuentesGrafico.length === 0) return imposible ? veloDirectiva(imposible) : null;
      if (calculo) return calculo.velo ?? (imposible ? t().velo.directiva(imposible) : null);
      return degeneradaOrigen ?? clasificarBloque(fuentesGrafico.map(paraGrafico), rasgos, paraMotor(escrito))
        ?? (recta ? recta.velo : hayZonas ? veloDesigualdades(lineasAhora()) : null)
        ?? trazosAhora().reduce<ReturnType<typeof clasificarBloque>>((d, ec) => d ?? clasificarBloque([ec], rasgos, ec), null)
        ?? (imposible ? this.modo === "graph" ? veloDirectiva(imposible) : t().velo.directiva(imposible) : null);
    };

    let capasVelo: HTMLElement[] | null = null;
    const ponerVelo = (d: ReturnType<typeof localizarVelo> | null) => {
      if (capasVelo) { capasVelo.forEach((n) => n.remove()); capasVelo = null; }
      if (!d) return;
      const velo = wrap.createDiv({ cls: "lmath-velo" });
      const msg = wrap.createDiv({ cls: "lmath-velo-mensaje" });
      msg.setAttr("dir", "auto");
      msg.createDiv({ text: d.etiqueta, cls: "lmath-velo-titulo" });
      msg.createDiv({ text: d.detalle, cls: "lmath-velo-detalle" });
      capasVelo = [velo, msg];
    };

    const cruda = clasificaAhora();
    const degenerada = cruda ? localizarVelo(cruda) : null;
    ponerVelo(degenerada);

    // `let` porque mover un parámetro reemplaza la escena entera (la geometría depende de la
    // función); la cámara no se reemplaza, para que la vista no salte en cada tirón del mando.
    // Bajo el velo la escena queda vacía: lo que dibujaría es justo lo que el velo desmiente.
    const crearEscena = (velada: boolean) => {
      if (calculo) {
        const e = crearMotorCurvas(ctx2d, velada ? [] : calculo.curvas, unidades, calculo.estilos);
        if (!velada) e.fijarMarcas(calculo.marcas);
        return e;
      }
      if (recta) return crearMotorRecta(ctx2d, dibujoRecta(velada ? { ...recta, inecuacion: null } : recta), unidades);
      if (hayZonas) return crearMotorRegiones(ctx2d, velada ? [] : lineasAhora(), unidades, estilosAhora);
      if (this.sistema) return crearMotorSistema(ctx2d, velada ? "" : paraMotor(escrito), unidades, estilosLinea);
      const trazos = trazosAhora();
      if (trazos.length > 0)
        return crearMotorCurvas(ctx2d, velada ? [] : [...fuentesGrafico.slice(0, 1).map(paraGrafico), ...trazos], unidades,
          [estilosLinea[0] ?? null, ...directivas.trazos.map(({ estilo }) => estilo)]);
      return crearMotor(ctx2d, velada ? "" : paraGrafico(fuenteEscrita), unidades, estilosLinea);
    };
    let escena = crearEscena(degenerada !== null);
    if (heredado?.seleccion) escena.seleccionar(heredado.seleccion);
    let rotuloRecta: HTMLElement | null = null;
    const rotularRecta = (velada: boolean) => {
      rotuloRecta?.remove();
      rotuloRecta = null;
      if (!recta || velada) return;
      rotuloRecta = wrap.createDiv({ cls: "lmath-solucion-recta" });
      rotuloRecta.style.top = `calc(${ALTURA_EJE * 100}% + 42px)`;
      montarEtiquetaMath(this.plugin, rotuloRecta.createDiv(), solucionLatex(recta), ctx);
    };
    rotularRecta(degenerada !== null);
    let tangentes: ReturnType<typeof resolverTangentes> = [];
    let riemann: RiemannResuelta | null = null;
    /** El área pedida a cada curva, por su número. */
    let areas: ReadonlyMap<number, AreaResuelta> = new Map();
    let marcasFijas: Marca[] = [], domXMarcado = "";
    const fijarRespuestas = (velada: boolean) => {
      tangentes = velada ? [] : resolverTangentes(directivas, (n, a) => exprTangente(curvas[n - 1], a), paraMotor, colorDeCurva);
      areas = new Map(velada ? [] : curvas.flatMap(({ curva }, i): [number, AreaResuelta][] => {
        const area = curva && resolverArea(curva, pedidoDe(directivas, i + 1).area, paraMotor);
        return area ? [[i + 1, area]] : [];
      }));
      for (const [n, { a, b, area }] of areas) if (area !== null) escena.fijarIntegral(a, b, objetoDe(n));
      marcasFijas = [...marcasTangentes(tangentes), ...[...areas].flatMap(([n, area]) => marcasDeArea(curvas[n - 1].curva!, area)),
        ...(velada ? [] : [...curvas.flatMap(({ conica }, i) => marcasConica(conica, elementosDeCurva(i + 1))), ...marcasDatos(datos)])];
      domXMarcado = "";
      if (marcasFijas.length > 0) escena.fijarMarcas(marcasFijas);
    };
    /** Los rótulos de raíces y extremos son los de la ventana que se ve. */
    const rotularVista = (domX: readonly [number, number]) => {
      if (capasVelo || domXMarcado === domX.join() || (directivas.marcas.size === 0 && directivas.otras.size === 0)) return;
      domXMarcado = domX.join();
      escena.fijarMarcas([...marcasFijas, ...curvas.flatMap(({ curva }, i) => curva ? marcasDePuntos(curva, pedidoDe(directivas, i + 1).marcas, domX) : [])]);
    };
    fijarRespuestas(degenerada !== null);

    // _integral: con límites numéricos la escena sombrea ∫ₐᵇ; con límites simbólicos o ∞ no hay
    // franja concreta.
    const fijarSombreado = (velada: boolean) => {
      riemann = null;
      if (this.integral && integralDatos) {
        const a = evaluarLimite(integralDatos.a), b = evaluarLimite(integralDatos.b);
        if (a === null || b === null) return;
        if (!velada && directivas.riemann && Number.isFinite(b - a))
          riemann = resolverRiemann(directivas, insertarProductoImplicito(normalizarEntrada(integralDatos.integrando)), a, b, paraMotor);
        if (riemann) escena.fijarMarcas(riemann.marcas); else escena.fijarIntegral(a, b);
      }
    };
    fijarSombreado(degenerada !== null);

    // ⓘ de _graph: puntos notables (intersección Y, raíces, vértices) de una explícita
    // graficable. Con parámetros se rehace en cada pasada final con la expresión viva.
    const exprGraph = modoCalculo ? null : exprExplicita(graficadas, this.sistema);
    /** La expresión con los parámetros sustituidos por sus valores actuales. */
    const exprGraphViva = (): string =>
      exprExplicita([paraGrafico(fuentesGrafico[0] ?? "")], this.sistema) ?? "";
    // Los tres ⓘ posibles (resumen de una explícita, resumen geométrico y soluciones del
    // sistema) se excluyen entre sí y ocupan el mismo sitio, la esquina inferior derecha.
    const infoAnalitico = (exprGraph !== null && !degenerada) || ((this.integral || this.derivada) && parametros.length > 0);
    // Aviso de pasada final nueva para el ⓘ montado; lo asigna cualquiera de los tres.
    let alRecalcularFinal: (() => void) | null = null;
    if (modoCalculo && (!degenerada || parametros.length > 0)) {
      alRecalcularFinal = montarInfoCalculo(this, wrap, ctx, reparto.ladoChip, exclusion, t().botones.resumenCalculo,
        () => paraMotor(escrito) + JSON.stringify([...valores]), () => calculo!.lineas().map((texto) => ({ texto })));
    }
    /** Con varias curvas, cada una tiene su ⓘ y se ve el de la elegida. */
    const cajaInfo = (): HTMLElement => directivas.trazos.length > 0 ? wrap.createDiv({ cls: "lmath-info-curva" }) : wrap;
    const cajasInfo = new Map([[1, cajaInfo()]]), refrescosInfo: Array<() => void> = [];
    const respuestasDe = (n: number): string[] => {
      const { curva } = curvas[n - 1], area = areas.get(n);
      return [...lineasTangentes(tangentes.filter((g) => g.curva === n)), ...(curva && area ? lineasArea(curva, area) : [])];
    };
    const zonasInfo = () => hayZonas ? seccionesRegion(lineasAhora(), estilosAhora) : [];
    if (soloZonas && (!degenerada || parametros.length > 0))
      alRecalcularFinal = montarInfoCalculo(this, cajasInfo.get(1)!, ctx, reparto.ladoChip, exclusion, t().botones.resumenCalculo, () => paraMotor(escrito), () => [],
        () => capasVelo ? [] : recta ? seccionesRecta(recta, fuentesGrafico.map(paraGrafico)) : zonasInfo());
    if (infoAnalitico) {
      // _integral y _derivate grafican el integrando y f′; sus ⓘ hablan de la operación y de f.
      if (this.integral)
        alRecalcularFinal = montarBotonInfoIntegral(this, wrap, () => paraMotor(escrito), ctx, reparto.ladoChip, exclusion, () => {
          const area = riemann ? evaluarArea(paraMotor(escrito)) : null;
          return lineasRiemann(riemann, area?.tipo === "valor" ? area.valor : null);
        });
      else if (this.derivada)
        alRecalcularFinal = montarBotonInfoDerivada(
          this, wrap, () => funcionEscrita ?? "", exprGraphViva, ctx, reparto.ladoChip, exclusion);
      else alRecalcularFinal = montarBotonInfo(
        this, cajasInfo.get(1)!, exprGraphViva, ctx, reparto.ladoChip, exclusion, () => [...lineasHuecos(exprGraphViva()), ...respuestasDe(1)],
        () => [...seccionesDatos(datos), ...(ajustada ? [] : seccionesConica(curvas[0].conica)), ...zonasInfo()], ajustada);
    }
    if (datos && fuentesGrafico.length === 0 && !degenerada)
      alRecalcularFinal = montarInfoCalculo(this, wrap, ctx, reparto.ladoChip, exclusion, t().botones.resumenCalculo, () => "", () => [], () => seccionesDatos(datos));


    // La cámara emite dos eventos: onViewport (recomputar geometría + pintar) y
    // onCursor (solo pintar el crosshair). `pintar` reusa la geometría cacheada.
    // En modo carril, el crosshair se ancla en railX (no en el ratón).
    let camara!: Camara;
    const pulsable = curvas.some(({ curva, conica }) => curva !== null || conica !== null) && !previa;
    let elegirCurva: (objeto: number) => void = (objeto) => escena.seleccionar(objeto);
    let preguntar: (x: number, y: number) => void = () => { /* esta curva no admite preguntas */ };
    let cerrarPreguntas: () => void = () => { /* aún no hay menú */ };
    // null en táctil: sin teclado no hay ni carril ni paneo con WASD (ver más abajo).
    let navegacion: Navegacion | null = null;
    const pintar = () => {
      const vp = camara.viewport();
      // Tema y preferencia de marcadores se leen vivos en cada pintado: el cambio se ve sin
      // rehacer geometría ni perder el zoom.
      aplicarPaletaPlano(wrap);
      escena.mostrarNotables(this.obtenerAjustes().puntosNotables);
      // En táctil la cámara no sigue el cursor (null) y `Escena.pintar` omite las cruces.
      const mx = camara.cursorPx();
      const my = camara.cursorPy();
      rotularVista(vp.domX);
      const sobreCurva = pulsable && mx !== null && my !== null && escena.curvaEn(mx, my, vp, ALCANCE_RATON_PX) !== null;
      canvas.toggleClass("lmath-sobre-elegible", sobreCurva);
      if (navegacion?.railOn) {
        escena.pintar(vp, aPantallaX(vp, navegacion.railX), true, navegacion.railY);
      } else {
        escena.pintar(vp, mx);
      }
    };
    // Dos pasadas: la interactiva (rAF, muestreo ligero, sin notables ni asíntotas) durante
    // pan/zoom/carril, y la final, de máxima calidad, 150 ms después de que la cámara se detiene.

    let rafId: number | null = null;
    let pendienteRecomputar = false;
    const ejecutarFrame = () => {
      rafId = null;
      if (pendienteRecomputar) {
        escena.actualizar(camara.viewport(), "interactiva");
        pendienteRecomputar = false;
      }
      pintar();
    };
    const programarRedibujo = () => {   // pan/zoom/carril → recomputar (ligero) + pintar
      pendienteRecomputar = true;
      if (rafId === null) rafId = window.requestAnimationFrame(ejecutarFrame);
    };
    const programarPintado = () => {    // solo cursor → repintar, sin recomputar
      if (rafId === null) rafId = window.requestAnimationFrame(ejecutarFrame);
    };
    let timerFinal: number | null = null;
    let clasificacionPendiente = false;
    let actualizarParametros: (final: boolean) => void = () => {};
    const programarFinal = () => {      // al detenerse la cámara → pasada de máxima calidad
      if (timerFinal !== null) window.clearTimeout(timerFinal);
      timerFinal = window.setTimeout(() => {
        timerFinal = null;
        if (clasificacionPendiente) { clasificacionPendiente = false; actualizarParametros(true); }
        escena.actualizar(camara.viewport(), "final");
        pintar();
        alRecalcularFinal?.();
        for (const refrescar of refrescosInfo) refrescar();
        if (panelPendiente) { panelPendiente = false; void refrescarPanel?.(); }
      }, 150);
    };
    limpieza.register(() => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (timerFinal !== null) window.clearTimeout(timerFinal);
    });

    // Cambio de tema: el lienzo hay que repintarlo para releer la paleta; la geometría cacheada
    // sirve igual.
    const refTema = this.plugin.app.workspace.on("css-change", () => programarPintado());
    limpieza.register(() => this.plugin.app.workspace.offref(refTema));

    camara = new Camara(canvas, H, {
      onToque: (x, y) => {
        const objeto = pulsable ? escena.curvaEn(x, y, camara.viewport(), tactil ? ALCANCE_DEDO_PX : ALCANCE_RATON_PX) : null;
        if (objeto === null) return;
        elegirCurva(objeto);
        preguntar(x, y);
      },
      onViewport: () => { cerrarPreguntas(); programarRedibujo(); programarFinal(); },
      onCursor: () => programarPintado(),
    }, {
      // Sin hover en táctil: apaga el crosshair.
      seguirCursor: !tactil,
      escalaUniforme: unidades.unidadEjes !== "numbers",
      bloquearLimites: bloquearVista && entradaVista.limites !== null,
    });
    if (entradaVista.limites) camara.fijarLimitesBase(entradaVista.limites);
    else if (vistaDatos) camara.fijarLimitesBase(vistaDatos);
    else if (calculo?.vista) {
      if ("domX" in calculo.vista) camara.fijarLimitesBase(calculo.vista);
      else camara.fijarCentroBase(calculo.vista.x, calculo.vista.y);
    }

    // Carril de teclado: cada frame de movimiento hace una pasada interactiva y reinicia el plazo
    // de la final. En táctil no se monta: `Navegacion` es todo teclado y haría el lienzo
    // enfocable; una tablet con teclado físico pierde esa navegación.
    if (!tactil) {
      navegacion = new Navegacion(canvas, camara, {
        y: (x) => escena.yEnCurva(x),
        avanzarArco: (x, y, deltaPx, vp, recortar) => escena.avanzarArcoEnCurva(x, y, deltaPx, vp, recortar),
        hayVecina: (x, y, dir, vp) => escena.hayRamaVecinaCarril(x, y, dir, vp),
        tieneAsintotasVerticales: () => escena.tieneAsintotasVerticales(),
      }, () => {
        escena.actualizar(camara.viewport(), "interactiva");
        pintar();
        programarFinal();
      });
      const nav = navegacion;
      limpieza.register(() => nav.destruir());
    }

    // El búfer del lienzo se dimensiona con la caja CSS medida y el dpr actual: Ctrl+rueda cambia
    // el dpr y un tema con ancho de nota en rem reflowa el bloque. Con una métrica vieja el
    // navegador estiraría el mapa de bits y la gráfica saldría deformada.
    let W = 0, Hcss = 0, dprPrev = 0;
    const redimensionar = () => {
      const caja = canvas.getBoundingClientRect();
      const ancho = Math.max(1, Math.round(caja.width || wrap.clientWidth || 768));
      const alto = Math.max(1, Math.round(caja.height || H));
      const dpr = reparto.densidad ?? Math.ceil(window.devicePixelRatio || 1);
      if (ancho === W && alto === Hcss && dpr === dprPrev) return;
      W = ancho; Hcss = alto; dprPrev = dpr;
      camara.redimensionar(ancho, alto, dpr);
      canvas.width = ancho * dpr;
      canvas.height = alto * dpr;
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Mientras el panel se aparta hay una medida nueva por fotograma.
      const deslizandose = (reparto.panel?.getAnimations().length ?? 0) > 0;
      escena.actualizar(camara.viewport(), deslizandose ? "interactiva" : "final");
      pintar();
      if (deslizandose) programarFinal();
    };
    redimensionar();

    // Autoencuadre (`encuadreAuto`): se decide una sola vez, sobre la geometría trazada con la
    // vista por defecto. Solo acerca, y solo escala alrededor del origen; acercar nunca empeora
    // el descubrimiento. No puede vivir en el callback de la cámara: impediría alejarse.
    const pedidas = curvas.map((_, i) => pedidoDe(directivas, i + 1).marcas);
    const pidePuntos = pedidas.some((m) => m.has("roots") || m.has("extrema"));
    const conElementos = curvas.flatMap((_, i) => elementosDeCurva(i + 1).length > 0 ? [i + 1] : []);
    const cajaConica = entradaVista.limites || vistaDatos || pidePuntos || !this.obtenerAjustes().encuadreAuto || conElementos.length !== 1 ? null
      : encuadreConica(curvas[conElementos[0] - 1].conica, elementosDeCurva(conElementos[0]), W / Hcss);
    const cajaRecta = !recta || entradaVista.limites ? null : encuadreRecta(recta, W / Hcss);
    if (cajaRecta) {
      camara.fijarEncuadreBase(cajaRecta.semiY);
      camara.fijarCentroBase(cajaRecta.x, 0);
      escena.actualizar(camara.viewport());
      pintar();
    } else if (cajaConica) {
      camara.fijarEncuadreBase(cajaConica.semiY);
      camara.fijarCentroBase(cajaConica.x, cajaConica.y);
      escena.actualizar(camara.viewport());
      pintar();
    } else if (!modoCalculo && !recta && !entradaVista.limites && !vistaDatos && !entradaVista.error && this.obtenerAjustes().encuadreAuto) {
      const semiY = escena.encuadreAutomatico(camara.viewport());
      if (semiY !== null) {
        camara.fijarEncuadreBase(semiY);
        escena.actualizar(camara.viewport());
        pintar();
      } else {
        // La curva toca un borde: puede ser ilimitada o acotada pero mayor que la vista. Un sondeo
        // FACTOR_SONDEO× mayor (pasada interactiva) lo distingue: si ahí queda contenida se
        // encuadra a su extensión, aunque eso aleje.
        const vp = camara.viewport();
        const semiYDefecto = (vp.domY[1] - vp.domY[0]) / 2;
        const sondeo = {
          ...vp,
          domX: [vp.domX[0] * FACTOR_SONDEO, vp.domX[1] * FACTOR_SONDEO] as [number, number],
          domY: [vp.domY[0] * FACTOR_SONDEO, vp.domY[1] * FACTOR_SONDEO] as [number, number],
        };
        escena.actualizar(sondeo, "interactiva");
        const semiAcotado = escena.encuadreAcotado(sondeo, semiYDefecto);
        if (semiAcotado !== null) camara.fijarEncuadreBase(semiAcotado);
        escena.actualizar(camara.viewport());
        pintar();
      }
    }

    const vistaInicial = previa?.vistaInicial ?? heredado?.vista;
    if (vistaInicial) {
      camara.fijarVista(vistaInicial);
      escena.actualizar(camara.viewport());
      pintar();
    }

    // Se enlaza después del autoencuadre a propósito: mover un mando no reencuadra, para que la
    // curva se vea moverse.
    actualizarParametros = (final) => {
      if (this.derivada || this.integral) {
        ({ funcionEscrita, degeneradaOrigen, derivadaExpr } = calcularDerivada());
        integralDatos = this.integral ? extraerIntegral(paraMotor(escrito)) : null;
        fuentesGrafico = this.integral ? (integralDatos ? [integralDatos.integrando] : [])
          : (derivadaExpr ? [derivadaExpr] : []);
        graficadas = fuentesGrafico;
        fuenteEscrita = fuentesGrafico[0] ?? "";
      }
      if (modoCalculo) calculo = calcular();
      curvas = curvasAhora();
      recta = rectaAhora();
      // Con el valor nuevo se reclasifica el velo. Durante el arrastre, en _integral, solo
      // dominio y casos analíticos: la cuadratura general queda para la pasada final.
      const cruda = this.integral && !final
        ? etiquetaIntegral(paraMotor(escrito), true) : clasificaAhora();
      const velada = cruda ? localizarVelo(cruda) : null;
      ponerVelo(velada);
      // Se reemplaza la escena y el ciclo de dos pasadas hace el resto.
      const elegida = escena.seleccionActual();
      escena = crearEscena(velada !== null);
      escena.seleccionar(elegida);
      rotularRecta(velada !== null);
      fijarRespuestas(velada !== null);
      fijarSombreado(velada !== null);
      panelPendiente = true;
      if (!final) {
        clasificacionPendiente = this.integral;
        programarRedibujo();
        programarFinal();
      }
    };
    const cambiosParametros = agruparPorFrame(() => actualizarParametros(false),
      callback => window.requestAnimationFrame(callback), id => window.cancelAnimationFrame(id));
    limpieza.register(() => cambiosParametros.destruir());
    alCalcularIntegral = () => {
      if (destruido) return;
      actualizarParametros(true);
      panelPendiente = false; clasificacionPendiente = false;
      escena.actualizar(camara.viewport(), "final"); pintar(); alRecalcularFinal?.();
    };
    aplicarParametro = (nombre, v) => {
      if (valores.get(nombre) === v) return;
      valores.set(nombre, v);
      refrescarPanel?.invalidar?.();
      // Reiniciar ya el plazo evita que una final antigua corra entre el evento
      // nuevo y su frame. No hay análisis ni reconstrucción en este callback.
      if (timerFinal !== null) { window.clearTimeout(timerFinal); timerFinal = null; }
      cambiosParametros.solicitar();
    };

    const observador = new ResizeObserver(() => redimensionar());
    observador.observe(wrap);
    limpieza.register(() => observador.disconnect());

    // El reparto se revisa con el ancho del contenedor, no de la ventana: un bloque puede
    // estrecharse sin que la ventana cambie. No se realimenta: solo cambia el alto.
    const observadorReparto = new ResizeObserver(() => aplicarReparto());
    observadorReparto.observe(contenedor);
    limpieza.register(() => observadorReparto.disconnect());
    // El zoom de la app puede cambiar SOLO el dpr (misma caja CSS): el ResizeObserver
    // no se entera, pero `resize` de la ventana sí llega. Sin esto, el búfer se queda a
    // la resolución vieja (gráfica borrosa) tras un Ctrl+rueda que no reflowe el bloque.
    window.addEventListener("resize", redimensionar);
    limpieza.register(() => window.removeEventListener("resize", redimensionar));
    limpieza.register(() => camara.destruir());

    // Inicio, + y −: zoom anclado al centro de la vista (una muesca de rueda por clic) para
    // trackpad y táctil; inicio deshace zoom y pan hasta la vista base.
    const lado = reparto.ladoChip;
    const iconoChip = ladoIcono(lado);
    const escalonZoom = lado + 4;
    const estiloZoom = (arriba: number) =>
      `position:absolute; right:8px; top:${arriba}px; width:${lado}px; height:${lado}px; ` +
      "z-index:5;";
    const btnInicio = wrap.createDiv();
    ponerTooltip(btnInicio, t().botones.vistaInicial);
    btnInicio.style.cssText = estiloZoom(6);
    marcarChip(btnInicio);
    montarIcono(btnInicio, "home", iconoChip);
    const btnMas = wrap.createDiv();
    ponerTooltip(btnMas, t().botones.acercar);
    btnMas.style.cssText = estiloZoom(6 + escalonZoom);
    marcarChip(btnMas);
    montarIcono(btnMas, "zoom_in", iconoChip);
    const btnMenos = wrap.createDiv();
    ponerTooltip(btnMenos, t().botones.alejar);
    btnMenos.style.cssText = estiloZoom(6 + 2 * escalonZoom);
    marcarChip(btnMenos);
    montarIcono(btnMenos, "zoom_out", iconoChip);
    for (const b of [btnInicio, btnMas, btnMenos]) b.addClass(SOLO_PLANO);
    btnInicio.addEventListener("click", () => camara.volverAVistaBase());
    // Mantener pulsado repite la muesca. `pointerdown` ya hace la primera, así que no hay
    // oyente de `click` (sería una muesca doble); la captura garantiza recibir `pointerup`.
    const CADENCIA_ZOOM_MS = 100;
    const zoomMantenido = (btn: HTMLElement, acercar: boolean) => {
      let timer: number | null = null;
      const parar = () => { if (timer !== null) { window.clearInterval(timer); timer = null; } };
      btn.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return; // solo el botón primario / toque
        btn.setPointerCapture(e.pointerId);
        camara.zoomCentrado(acercar);
        parar();
        timer = window.setInterval(() => camara.zoomCentrado(acercar), CADENCIA_ZOOM_MS);
      });
      btn.addEventListener("pointerup", parar);
      btn.addEventListener("pointercancel", parar);
      limpieza.register(parar);
    };
    zoomMantenido(btnMas, true);
    zoomMantenido(btnMenos, false);

    // Carril (⌖) y selección de línea: crosshair y carril siguen la curva seleccionada. El ⌖ solo
    // aparece si esa curva es recorrible como y=f(x). En táctil no se monta: el carril se conduce
    // con teclado.
    let sincronizarCarril: () => void = () => { /* sin carril en táctil */ };
    if (!tactil) {
      const btnCarril = wrap.createDiv({ cls: SOLO_PLANO });
      ponerTooltip(btnCarril, t().botones.carril);
      const estiloBtn = (activo: boolean) => {
        btnCarril.style.cssText =
          `position:absolute; bottom:8px; left:calc(8px + var(--lmath-hueco-formula, 0px)); ` +
          `width:${lado}px; height:${lado}px; z-index:5;`;
        marcarChip(btnCarril, true, activo);
      };
      estiloBtn(false);
      // El icono persiste como hijo <svg> aunque estiloBtn reescriba el cssText del div en
      // cada toggle; hereda el color vía currentColor, así sigue el resaltado activo/inactivo.
      montarIcono(btnCarril, "trace", iconoChip);
      btnCarril.addEventListener("click", () => {
        if (!navegacion) return;
        navegacion.alternarCarril();
        estiloBtn(navegacion.railOn);
      });

      sincronizarCarril = () => {
        const recorrible = escena.curvaRecorrible();
        if (!recorrible && navegacion?.railOn) { navegacion.alternarCarril(); estiloBtn(false); }
        btnCarril.style.display = recorrible ? "flex" : "none";
      };
    }

    // Un botón de color por ecuación (con dos o más) para elegir la curva seleccionada.
    const colores = escena.colores();
    const estilosSel: Array<(sel: boolean) => void> = [];
    if (new Set(colores.map(String)).size >= 2) {
      // Marcas algo menores que un chip, centradas con el ⌖ y a continuación de él (o pegadas al
      // borde en táctil, donde no hay ⌖).
      const ladoSel = tactil ? 25 : 17;   // impares, como el chip: centrado al píxel
      const bajoSel = 8 + Math.round((lado - ladoSel) / 2);
      const inicioSel = tactil ? 8 : 8 + lado + 8;
      colores.forEach((c, i) => {
        const b = wrap.createDiv({ cls: SOLO_PLANO });
        ponerTooltip(b, t().botones.seleccionarEcuacion(i + 1));
        const rgb = `rgb(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)})`;
        const estilo = (sel: boolean) => {
          b.style.cssText =
            `position:absolute; bottom:${bajoSel}px; ` +
            `left:calc(${inicioSel + i * (ladoSel + 6)}px + var(--lmath-hueco-formula, 0px)); ` +
            `width:${ladoSel}px; height:${ladoSel}px; ` +
            "z-index:5; box-sizing:border-box; " +
            `background:${rgb};`;
          b.toggleClass("lmath-muestra-curva", true);
          b.toggleClass("lmath-activo", sel);
        };
        estilo(i === escena.seleccionActual());
        b.addEventListener("click", () => elegirCurva(i));
        estilosSel.push(estilo);
      });
    }

    const mostrarInfo = (n: number) => {
      if (directivas.trazos.length === 0 || degenerada) return;
      if (!cajasInfo.has(n)) {
        const caja = cajaInfo(), viva = () => curvas[n - 1].ecuacion, conicas = () => esAjuste(n) ? [] : seccionesConica(curvas[n - 1].conica);
        const f = () => exprExplicita([viva()], false) ?? "";
        cajasInfo.set(n, caja);
        refrescosInfo.push(esDesigualdad(viva())
          ? montarInfoCalculo(this, caja, ctx, lado, exclusion, t().botones.resumenCalculo, () => paraMotor(escrito), () => [], () => capasVelo ? [] : zonasInfo())
          : curvas[n - 1].trozos
          ? montarInfoCalculo(this, caja, ctx, lado, exclusion, t().botones.resumenNotables, () => viva() + respuestasDe(n).join(), () => respuestasDe(n).map((texto) => ({ texto })),
            () => capasVelo || !curvas[n - 1].trozos ? [] : seccionesTrozos(curvas[n - 1].trozos!))
          : f() !== ""
          ? montarBotonInfo(this, caja, f, ctx, lado, exclusion, () => [...lineasHuecos(f()), ...respuestasDe(n)], conicas)
          : montarInfoGeometrico(this.plugin, caja, lado, iconoChip, exclusion, [viva()], parametros, viva, ctx, limpieza, conicas));
      }
      for (const [otra, caja] of cajasInfo) caja.toggleClass("lmath-oculto", otra !== n);
    };
    const sincronizarControles = () => {
      const sel = escena.seleccionActual();
      estilosSel.forEach((estilo, i) => estilo(i === sel));
      sincronizarCarril();
      mostrarInfo(numeroDe(sel) || 1);
    };
    elegirCurva = (objeto) => {
      if (objeto === escena.seleccionActual()) return;
      for (const cerrar of cierresInfo) cerrar();
      escena.seleccionar(objeto);
      sincronizarControles();
      pintar();
    };
    sincronizarControles();

    // ⓘ del sistema: las soluciones salen de las ecuaciones escritas, no de las ramas trazadas
    // (ver `refrescarSolucion` en `info/plano.ts`).
    if (this.sistema && !hayZonas && !trozosAjenos) {
      // Las soluciones se pintan en KaTeX y el cuadro se repinta: el componente del bloque
      // sostiene esos renders.
      alRecalcularFinal = montarInfoSistema(
        this.plugin, wrap, lado, iconoChip, exclusion, visibles, paraMotor, ctx, limpieza);
    }

    // ⓘ geométrico para las curvas no explícitas de _graph (implícitas, polares, paramétricas…).
    if (curvas[0]?.trozos)
      alRecalcularFinal = montarInfoCalculo(this, cajasInfo.get(1)!, ctx, lado, exclusion, t().botones.resumenNotables, () => paraMotor(escrito), () => respuestasDe(1).map((texto) => ({ texto })),
        () => capasVelo || !curvas[0].trozos ? [] : [...seccionesTrozos(curvas[0].trozos), ...zonasInfo()]);
    else if (!this.sistema && !modoCalculo && !degenerada && graficadas.length > 0 && !infoAnalitico && !soloZonas) {
      alRecalcularFinal = montarInfoGeometrico(
        this.plugin, cajasInfo.get(1)!, lado, iconoChip, exclusion, graficadas, parametros,
        // Accesor: la ecuación se sustituye en cada refresco para seguir a los deslizadores.
        () => paraGrafico(fuentesGrafico[0] ?? ""), ctx, limpieza, () => [...seccionesConica(curvas[0]?.conica ?? null), ...zonasInfo()]);
    }

    // Botón f(x): en bloque estrecho despliega la fórmula sobre el plano (`ui/botonFormula`).
    const alternarFormula = (abrir: boolean) => {
      if (reparto.abierto === abrir) return;
      reparto.abierto = abrir;
      // La fórmula y el popover del ⓘ se solapan casi por completo sobre un plano de móvil:
      // abrir uno cierra el otro, en vez de dejar uno tapado detrás.
      if (abrir) for (const cerrar of cierresInfo) cerrar();
      aplicarCajaPanel(reparto);   // una sola función escribe caja Y visibilidad del panel
      sincronizarBotonFormula();
    };
    sincronizarBotonFormula = montarBotonFormula(
      this.plugin, wrap, ctx, reparto, () => alternarFormula(!reparto.abierto));
    sincronizarBotonFormula();
    cerrarFormula = () => alternarFormula(false);

    const modoProcedimiento = previa || trozosAjenos ? null : this.integral ? "integral" : this.derivada ? "derivate" : this.sistema && !hayZonas && visibles.length > 1 ? "system" : null;
    let chipImagen: HTMLElement | null = null;
    const procedimiento: Procedimiento | null = modoProcedimiento && montarProcedimiento(this.plugin, wrap, ctx, limpieza, {
      modo: modoProcedimiento, lado, fila: 1,
      lineas: () => modoProcedimiento === "integral" ? [paraMotor(escrito)] : visibles.map(paraMotor),
      alCambiar: (abierto) => {
        cerrarFormula();
        cerrarPreguntas();
        for (const cerrar of cierresInfo) cerrar();
        chipImagen?.setCssStyles({ top: `${6 + (abierto ? 0 : 3) * (lado + 4)}px` });
      },
    });
    if (procedimiento) {
      const previo = alRecalcularFinal;
      alRecalcularFinal = () => { previo?.(); procedimiento.refrescar(); };
    }

    // Chip de editar, solo en táctil (`ui/edicionBloque`).
    if (tactil && !previa) montarChipEditar(this.plugin, wrap, contenedor, ctx, lado);

    // Editor de ajustes del bloque: escribe la cabecera y los sufijos de estilo. Las curvas
    // editables son las que el plano pinta con estilo propio; _derivate e _integral pintan algo
    // derivado de lo escrito, así que ahí el menú se queda en ejes y vista.
    if (modoCabecera && !previa) {
      const conCurvas = !this.derivada && !this.integral && this.modo !== "sum";
      const sistema = this.sistema;
      montarAjustesBloque({
        plugin: this.plugin, wrap, contenedor, el, ctx, modo: modoCabecera, cabecera, source, lado, tactil,
        montar: (fuente, destino, contexto) => this.process(fuente, destino, contexto),
        curvasDe: !conCurvas ? null : (fuente) => sistema || ecuacionesDe(fuente).some(esDesigualdad)
          ? ecuacionesDe(fuente).length : Math.min(ecuacionesDe(fuente).length, 1),
        // Los mismos nombres reservados que `separarParametros` recibe más arriba.
        reservados: (fuente) => this.integral ? nombresReservadosIntegral(fuente)
          : this.derivada ? new Set(["x", "y"]) : modoCalculo ? reservadosCalculo(modoCalculo, fuente) : undefined,
        vista: () => camara.viewport(),
        globales: () => ({ bloqueo: this.obtenerAjustes().bloquearLimites }),
        alAbrir: () => { cerrarFormula(); for (const cerrar of cierresInfo) cerrar(); },
      });
    }

    const escribir = async (nueva: string) => {
      const linea = modoCabecera && lineaDeValla(el, ctx, modoCabecera);
      if (!modoCabecera || linea === null) { new Notice(t().menuBloque.sinNota); return; }
      guardarEstado(ctx.sourcePath, nueva, { vista: camara.viewport(), plegado: reparto.plegado === true, valores: new Map(valores), seleccion: escena.seleccionActual() });
      const seccion = { cabecera: cabecera ?? `_${modoCabecera}`, source };
      await escribirSeccion(this.plugin.app, ctx.sourcePath, linea, modoCabecera, seccion, { ...seccion, source: nueva });
    };
    const insertar = async (nuevo: SeccionLeida) => {
      const linea = modoCabecera && lineaDeValla(el, ctx, modoCabecera);
      if (!modoCabecera || linea === null) { new Notice(t().menuBloque.sinNota); return; }
      const escrito = await insertarBloque(this.plugin.app, ctx.sourcePath, linea, modoCabecera, { cabecera: cabecera ?? `_${modoCabecera}`, source }, nuevo);
      if (escrito) new Notice(t().herramientas.insertado(nuevo.cabecera));
    };

    if (datos && datos.puntos.length > 0 && !previa) {
      const T = t().datos, menu = montarMenuCurva(this.plugin, wrap, canvas, ctx, limpieza, source, { titulo: T.titulo, clase: "lmath-menu-triangulo", clave: "ajuste" });
      const btnAjuste = wrap.createDiv();
      ponerTooltip(btnAjuste, T.titulo);
      btnAjuste.style.cssText = `${estiloZoom(6 + escalonZoom)} right:auto; left:8px;`;
      marcarChip(btnAjuste);
      montarIcono(btnAjuste, "regression", iconoChip);
      const pedidos = directivas.datos?.modelos ?? [], elegir = (modelos: typeof pedidos, residuos = datos.residuos) => () => void escribir(fijarAjuste(source, modelos, residuos));
      menu.colgarDe(btnAjuste, () => {
        cerrarFormula();
        for (const cerrar of cierresInfo) cerrar();
        menu.abrir(lado, lado * 2, [
          { texto: T.auto, marcada: pedidos.includes("auto"), accion: elegir(pedidos.includes("auto") ? [] : ["auto"]) },
          ...modelosPosibles(datos).map(({ modelo, r2 }) => ({
            texto: r2 === null ? T.modelos[modelo] : `${T.modelos[modelo]} · ${r2Latex(r2)}`, marcada: pedidos.includes(modelo),
            accion: elegir(pedidos.includes(modelo) ? pedidos.filter((m) => m !== modelo) : [modelo]),
          })),
          ...(datos.ajustes.length > 0 ? [{ texto: T.residuos, marcada: datos.residuos, accion: elegir(pedidos, !datos.residuos) }] : []),
        ]);
      });
    }

    if (pulsable && modoCabecera) {
      const menu = montarMenuCurva(this.plugin, wrap, canvas, ctx, limpieza, source);
      cerrarPreguntas = menu.cerrar;
      preguntar = (px, py) => {
        const n = numeroDe(escena.seleccionActual()), elegida = curvas[n - 1];
        if (capasVelo || !elegida) return;
        const { curva, conica } = elegida, { marcas } = pedidoDe(directivas, n), area = areas.get(n) ?? null;
        const T = t().menuCurva;
        const opcion = (texto: string, marcada: boolean, nueva: () => string): OpcionCurva =>
          ({ texto, marcada, accion: () => void escribir(nueva()) });
        const abrir = (opciones: readonly OpcionCurva[]) => {
          if (opciones.length === 0) return;
          cerrarFormula();
          for (const cerrar of cierresInfo) cerrar();
          menu.abrir(px, py, opciones);
        };
        const entera = conica && "en" in conica ? conica : null, puestos = elementosDeCurva(n);
        const algebra = bloquesAlgebra(modoCabecera, source, n).map(({ id, bloque }): OpcionCurva =>
          ({ texto: t().procedimiento.reglas[id], marcada: false, accion: () => { menu.cerrar(); void insertar(bloque); } }));
        if (!curva) {
          abrir([...(entera ? elementosDe(entera).map((e) => opcion(t().conica.elementos[e], puestos.includes(e),
            () => fijarElementosConica(source, puestos.includes(e) ? puestos.filter((p) => p !== e) : [...puestos, e], n))) : []), ...algebra]);
          return;
        }
        const vp = camara.viewport(), porPixel = (vp.domX[1] - vp.domX[0]) / vp.anchoPx;
        const puntos = puntosDeCurva(curva, vp.domX);
        const puestas = tangentes.flatMap((g) => g.curva === n ? [g.a] : []);
        const x = xPulsada(vp.domX[0] + px * porPixel, (tactil ? 12 : 6) * porPixel,
          [...puestas, ...puntos.raices, ...puntos.extremos.map((v) => v.x)]);
        const igualX = (v: number) => `$x = ${valorLatex(reconocerValor(v))}$`;
        const puesta = tangentes.findIndex((g) => g.curva === n && g.a === x);
        const opciones: OpcionCurva[] = [];
        if (puesta >= 0 || tangenteEn(exprTangente(elegida, x), x))
          opciones.push(opcion(T.tangente(igualX(x)), puesta >= 0,
            () => puesta >= 0 ? quitarTangente(source, puesta) : anadirTangente(source, escribirValor(x), n)));
        if (marcas.has("roots") || puntos.raices.length > 0)
          opciones.push(opcion(T.raices, marcas.has("roots"), () => alternarMarca(source, "roots", n)));
        if (marcas.has("extrema") || puntos.extremos.length > 0)
          opciones.push(opcion(T.extremos, marcas.has("extrema"), () => alternarMarca(source, "extrema", n)));
        const tramo = area ?? tramoDeArea(curva, puntos, x);
        if (tramo) opciones.push(opcion(T.area(igualX(tramo.a), igualX(tramo.b)), area !== null,
          () => fijarArea(source, area ? null : { a: escribirValor(tramo.a), b: escribirValor(tramo.b) }, n)));
        if (entera) opciones.push(opcion(t().herramientas.nombres.marcarConica, puestos.length > 0, () => fijarElementosConica(source, puestos.length ? [] : "todos", n)));
        abrir([...opciones, ...algebra]);
      };
      menu.alRehacer((x, y) => preguntar(x, y));
      canvas.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" || !navegacion?.railOn || navegacion.railY === null) return;
        const vp = camara.viewport();
        e.preventDefault();
        preguntar(aPantallaX(vp, navegacion.railX), aPantallaY(vp, navegacion.railY));
      });
    }

    // Desde la última espera no se ha cedido el hilo: el primer fotograma visible ya es el
    // definitivo.
    revelar();
    const retratable: Retratable = {
      plugin: this.plugin, ruta: ctx.sourcePath, wrap, canvas, reparto,
      repintar: () => { redimensionar(); pintar(); },
      sinPlano: () => procedimiento?.abierto() ?? false,
      renglones: () => {
        if (procedimiento?.abierto()) return procedimiento.renglones();
        const formulas = reparto.formulas ?? [], colores = escena.colores();
        const leyenda = formulas.length > 1 && colores.length === formulas.length;
        return formulas.map((tex, i) => ({ tex, color: leyenda ? aCadenaRGBA(colores[i]) : null }));
      },
      parametros: () => parametrosALatex(parametros, valores),
    };
    if (!previa) chipImagen = montarChipExportar(retratable, wrap, 3, () => { cerrarFormula(); for (const cerrar of cierresInfo) cerrar(); });
    previa?.alMontar({
      vista: () => camara.viewport(),
      retratable,
    });
  }

}
