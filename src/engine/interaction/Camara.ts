// Estado mutable de la vista (domX/domY) y del cursor; traduce los gestos en cambios sin saber
// qué se dibuja. Dos notificaciones para que mover el ratón sea barato:
//
//   • onViewport → la vista cambió (pan/zoom): hay que RECOMPUTAR la geometría.
//   • onCursor   → solo se movió el cursor: basta REPINTAR (crosshair).

import type { Viewport, LimitesVista } from "../contracts";
import { crearViewport } from "../scene/viewport-utils";

export interface CallbacksCamara {
  /** La vista cambió (pan/zoom): recomputar geometría + pintar. */
  readonly onViewport: () => void;
  /** Solo el cursor cambió: pintar (crosshair) sin recomputar. */
  readonly onCursor: () => void;
  /** Una pulsación sin arrastre, en píxeles del lienzo. */
  readonly onToque?: (x: number, y: number) => void;
}

/** Cuánto puede temblar el puntero sin que la pulsación pase a ser un arrastre. */
const TEMBLOR_PX = 4;

/** Opciones de interacción y proporción de la vista. */
export interface OpcionesCamara {
  /** Mantiene la misma escala por eje incluso con límites escritos; amplía sin recortarlos. */
  readonly escalaUniforme?: boolean;
  /**
   * ¿Hay un puntero al que seguir cuando NO se está arrastrando? Con el dedo no existe el hover.
   * En false la cámara no registra el cursor, `cursorPx()`/`cursorPy()` devuelven null y quien
   * pinta omite el crosshair por sus propias guardas: se apaga en el origen, sin condicionales
   * repartidos por el pintado. Por defecto true, que es lo que asumen las pruebas del motor.
   */
  readonly seguirCursor?: boolean;
  /**
   * Con límites escritos, ¿la vista queda ENCERRADA en ellos? Pan, zoom, pellizco, teclado y
   * carril se acotan al rectángulo base: se puede acercar y moverse dentro, pero no alejarse
   * más allá ni salir de él. Sin límites escritos no tiene efecto.
   */
  readonly bloquearLimites?: boolean;
}

// Rango vertical por defecto (el horizontal se deriva del aspecto, celdas 1:1).
const DOM_Y_DEFECTO: readonly [number, number] = [-7, 7];

/**
 * Factor de UNA muesca de rueda al ALEJAR (>1 = la vista abarca más mundo). Acercar es su
 * inverso exacto, no otro factor redondo: así ida y vuelta devuelve la vista EXACTA, sin una
 * deriva que los botones ± harían visible a fuerza de clics.
 */
export const FACTOR_ZOOM_MUESCA = 1.05;

/**
 * Constante de tiempo del suavizado del zoom por botón (ms): en cada frame se consume la
 * fracción `1 − e^(−dt/TAU)` de lo que queda; se ve el movimiento sin que el botón se sienta
 * perezoso.
 */
const TAU_ZOOM_MS = 90;

/** Resto de zoom (en logaritmo) por debajo del cual se salda de golpe. */
const LOG_ZOOM_MINIMO = 1e-4;

/**
 * Separación mínima entre dos dedos (px CSS) para que el pellizco cuente como ESCALA. Por
 * debajo, la razón de separaciones se dispara con un movimiento de nada —y en el límite divide
 * por cero—, así que el gesto se queda en desplazamiento.
 */
const SEPARACION_MINIMA_PELLIZCO = 24;

/**
 * Tope de escala por EVENTO de pellizco. Un dedo que reaparece lejos (tras un
 * `pointercancel`, o al apoyar un tercero) daría una razón enorme en un solo frame; con el
 * tope, lo peor que puede pasar es una muesca gorda, no un salto de varios órdenes.
 */
const FACTOR_MAXIMO_PELLIZCO = 4;

/**
 * Centro de encuadre ACOTADO para el seguimiento del carril: [c−semi, c+semi] solo es
 * numéricamente sano mientras el semirrango sea grande frente al ULP del centro. Más allá la
 * rejilla sale a escalones y el span colapsa a 0 (el bucle infinito de ticks siguiendo una
 * derivada explosiva como 2x·e^(x²+1)). La cámara se queda en el borde sano y el punto del carril
 * puede continuar fuera de vista.
 */
export function centroCarrilAcotado(centro: number, semirrango: number): number {
  const max = semirrango * 2 ** 46;
  return Math.max(-max, Math.min(max, centro));
}

/**
 * Desplaza el intervalo `[lo, hi]` lo mínimo para que quepa dentro de `base`. Quien llama
 * garantiza que su anchura no supera la de la base; si aun así la supera por un resto de coma
 * flotante, se devuelve la base exacta.
 */
function encerrar(
  [lo, hi]: readonly [number, number], base: readonly [number, number]
): [number, number] {
  if (hi - lo >= base[1] - base[0]) return [base[0], base[1]];
  if (lo < base[0]) return [base[0], base[0] + (hi - lo)];
  if (hi > base[1]) return [base[1] - (hi - lo), base[1]];
  return [lo, hi];
}

export class Camara {
  private domX: [number, number] = [-8.3453, 8.3453];
  private domY: [number, number] = [...DOM_Y_DEFECTO];
  // Semirrango vertical de la vista BASE, a la que vuelve `restaurarVista`. El autoencuadre lo
  // estrecha (`fijarEncuadreBase`): volver al valor por defecto alejaría la curva del bloque.
  private semiYBase = (DOM_Y_DEFECTO[1] - DOM_Y_DEFECTO[0]) / 2;
  private limitesBase: LimitesVista | null = null;
  private centroBase: { readonly x: number; readonly y: number } | null = null;
  private readonly escalaUniforme: boolean;
  private readonly bloquearLimites: boolean;
  private anchoPx = 768;
  private altoPx: number;
  private dpr: number;

  // ── Punteros activos sobre el plano ───────────────────────────────────────────────────
  // Un mapa por `pointerId`: con la última posición de cada dedo el gesto se lee entero (uno =
  // arrastre, dos = pellizco) y ni el segundo dedo ni levantar uno producen salto.
  private readonly punteros = new Map<number, { x: number; y: number }>();
  // Foto del pellizco en el último evento (separación y punto medio en px CSS). null cuando no
  // hay dos dedos: el primer movimiento de cada pellizco solo toma referencia, no mueve nada.
  private pellizco: { separacion: number; cx: number; cy: number } | null = null;
  private toque: { x: number; y: number } | null = null;
  private curX: number | null = null;
  private curY: number | null = null;

  // ── Animación de vista (botones + / − y 🏠) ────────────────────────────────────────────
  // UN solo bucle rAF para las dos, y EXCLUYENTES entre sí: son destinos incompatibles (el
  // zoom escala donde estés; el regreso vuelve a la vista base) y dos bucles pisándose darían
  // un movimiento errático. Cualquier gesto del usuario (arrastre, rueda) las cancela: quien
  // toca la vista manda sobre lo que la animación creía que quería.
  private rafAnim: number | null = null;
  private tAnimPrev = 0;
  // Zoom pendiente por BOTÓN, en el LOGARITMO del factor (no en el factor): el zoom es
  // multiplicativo (dos muescas = factor²), así que en logaritmo es una SUMA → pulsar dos veces
  // seguidas ACUMULA (log f + log f) y la animación en curso solo extiende su recorrido, sin
  // saltos ni reinicios.
  private logZoomPendiente = 0;
  // ¿La animación en curso es el regreso a la vista base (🏠)?
  private volviendoAInicio = false;

  private readonly limpiezas: Array<() => void> = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    altoPx: number,
    private readonly cb: CallbacksCamara,
    opciones: OpcionesCamara = {}
  ) {
    this.altoPx = altoPx;
    this.escalaUniforme = opciones.escalaUniforme ?? false;
    this.bloquearLimites = opciones.bloquearLimites ?? false;
    this.dpr = Math.ceil(window.devicePixelRatio || 1);
    const seguirCursor = opciones.seguirCursor ?? true;

    const onDown = (e: PointerEvent) => {
      this.cancelarAnimacion(); // arrastrar mientras la vista se mueve sola sería un tira y afloja
      this.punteros.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      this.toque = this.punteros.size === 1 && e.button === 0 ? { x: e.offsetX, y: e.offsetY } : null;
      this.pellizco = null;     // cambió el nº de dedos: el pellizco se re-siembra
      this.curX = null; this.curY = null; // ocultar cruz/crosshair durante el arrastre
      this.canvas.setPointerCapture(e.pointerId);
      this.cb.onCursor();
    };
    const onMove = (e: PointerEvent) => {
      const previo = this.punteros.get(e.pointerId);
      if (previo) {
        const x = e.offsetX, y = e.offsetY;
        this.punteros.set(e.pointerId, { x, y });
        if (this.toque && Math.hypot(x - this.toque.x, y - this.toque.y) > TEMBLOR_PX) this.toque = null;
        // Dos dedos o más → pellizco (escala + desplazamiento del punto medio). Uno → arrastre.
        if (this.punteros.size >= 2) this.pellizcar();
        else this.arrastrar(x - previo.x, y - previo.y);
        this.acotarALimites();
        this.cb.onViewport();
      } else if (seguirCursor) {
        // Sin hover (táctil) esta rama no llega a ejecutarse nunca —moverse tocando ES
        // arrastrar—, pero se apaga explícitamente: así el contrato "no hay cursor" lo
        // fija quien construye la cámara y no depende de qué eventos emita el sistema.
        this.curX = e.offsetX;
        this.curY = e.offsetY;
        this.cb.onCursor();
      }
    };
    // Fin de un puntero. `pointercancel` entra por aquí igual que `pointerup`: el sistema
    // puede quitarnos un dedo a media faena (un gesto del sistema operativo, una llamada
    // entrante, el navegador reclamando el gesto para desplazar la página). Sin tratarlo, ese
    // dedo se quedaba para siempre "apoyado" y el estado del gesto no volvía a ser correcto.
    const onSoltar = (e: PointerEvent) => {
      if (!this.punteros.delete(e.pointerId)) return;
      // Tras un `pointercancel` la captura ya no es nuestra: soltarla lanzaría.
      if (this.canvas.hasPointerCapture?.(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
      // Cambió el nº de dedos: el pellizco se re-siembra en el próximo movimiento. Pasar de
      // dos a uno NO da salto —del dedo que queda ya se conoce su última posición—.
      this.pellizco = null;
      const toque = this.toque;
      this.toque = null;
      if (toque && e.type === "pointerup") this.cb.onToque?.(toque.x, toque.y);
    };
    const onLeave = () => {
      // Sin cursor que seguir no hay nada que borrar, y sí un repintado que ahorrarse:
      // en táctil `pointerleave` llega tras CADA toque (el dedo se va del canvas al
      // levantarse), así que repintar aquí sería una pasada por toque, para nada.
      if (!seguirCursor) return;
      this.curX = null; this.curY = null;
      this.cb.onCursor();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.cancelarAnimacion(); // la rueda toma el mando: la animación en curso ya no vale
      const factor = e.deltaY > 0 ? FACTOR_ZOOM_MUESCA : 1 / FACTOR_ZOOM_MUESCA;
      this.escalarEn(e.offsetX, e.offsetY, factor);
      this.acotarALimites();
      this.cb.onViewport();
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onSoltar);
    canvas.addEventListener("pointercancel", onSoltar);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    this.limpiezas.push(
      () => canvas.removeEventListener("pointerdown", onDown),
      () => canvas.removeEventListener("pointermove", onMove),
      () => canvas.removeEventListener("pointerup", onSoltar),
      () => canvas.removeEventListener("pointercancel", onSoltar),
      () => canvas.removeEventListener("pointerleave", onLeave),
      () => canvas.removeEventListener("wheel", onWheel)
    );
  }

  /**
   * Desplaza la vista el equivalente en mundo a `dxPx`, `dyPx` píxeles de pantalla. Lo comparten
   * el dedo solo y el punto medio del pellizco: con uno o con dos se mueve exactamente lo mismo.
   */
  private arrastrar(dxPx: number, dyPx: number): void {
    const rx = (this.domX[1] - this.domX[0]) / this.anchoPx;
    const ry = (this.domY[1] - this.domY[0]) / this.altoPx;
    this.domX = [this.domX[0] - dxPx * rx, this.domX[1] - dxPx * rx];
    this.domY = [this.domY[0] + dyPx * ry, this.domY[1] + dyPx * ry];
  }

  /**
   * Escala la vista por `factor` ANCLADA en el punto de pantalla (px, py): el punto del mundo
   * que hay justo ahí no se mueve. `factor > 1` aleja. Compartido por la rueda y el pellizco.
   */
  private escalarEn(px: number, py: number, factor: number): void {
    const mx = this.domX[0] + (px / this.anchoPx) * (this.domX[1] - this.domX[0]);
    const my = this.domY[1] - (py / this.altoPx) * (this.domY[1] - this.domY[0]);
    this.domX = [mx + (this.domX[0] - mx) * factor, mx + (this.domX[1] - mx) * factor];
    this.domY = [my + (this.domY[0] - my) * factor, my + (this.domY[1] - my) * factor];
  }

  /**
   * Un paso del PELLIZCO, con los dos primeros dedos apoyados. Hace las dos cosas que el gesto
   * dice a la vez, en el orden en que se perciben:
   *
   *   1. El PUNTO MEDIO arrastra la vista, igual que haría un dedo solo (dos dedos que se
   *      mueven juntos, sin separarse, desplazan; es lo que espera la mano).
   *   2. La SEPARACIÓN escala, anclada en ese punto medio: separar los dedos ACERCA la vista
   *      —más separación ⇒ menos mundo en pantalla ⇒ factor < 1—, que es lo que hace cualquier
   *      mapa o galería de fotos. El mundo bajo los dedos se queda donde está.
   *
   * El primer evento de cada pellizco solo toma referencia (no mueve nada): sin una foto
   * anterior no hay ni desplazamiento ni razón de escala que aplicar. Por eso `pellizco` se
   * pone a null cada vez que cambia el número de dedos.
   */
  private pellizcar(): void {
    const dedos = [...this.punteros.values()];
    const a = dedos[0], b = dedos[1];
    const separacion = Math.hypot(a.x - b.x, a.y - b.y);
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    const previo = this.pellizco;
    this.pellizco = { separacion, cx, cy };
    if (!previo) return;                       // primer evento del gesto: solo referencia

    this.arrastrar(cx - previo.cx, cy - previo.cy);

    // Con los dedos casi juntos la razón se dispara (y en el límite divide por cero): por
    // debajo de esta separación el gesto ya no distingue escala, solo desplazamiento.
    if (separacion < SEPARACION_MINIMA_PELLIZCO || previo.separacion < SEPARACION_MINIMA_PELLIZCO) return;
    // Tope por evento: un salto de posiciones (un dedo que reaparece lejos tras un
    // `pointercancel`) no puede convertirse en un zoom de varios órdenes en un frame.
    const factor = Math.max(1 / FACTOR_MAXIMO_PELLIZCO, Math.min(FACTOR_MAXIMO_PELLIZCO,
      previo.separacion / separacion));
    this.escalarEn(cx, cy, factor);
  }

  viewport(): Viewport {
    return crearViewport(this.domX, this.domY, this.anchoPx, this.altoPx, this.dpr);
  }

  /** Posición X del cursor en px CSS, o null si está fuera / arrastrando. */
  cursorPx(): number | null {
    return this.curX;
  }

  /** Posición Y del cursor en px CSS, o null si está fuera / arrastrando. */
  cursorPy(): number | null {
    return this.curY;
  }

  /**
   * Restaura los límites escritos, o la vista automática centrada en el origen
   * con celdas 1:1 (mismo cálculo que `redimensionar`). Deshace
   * cualquier pan/zoom acumulado. Mutador pasivo: no emite onViewport.
   */
  restaurarVista(): void {
    const base = this.limitesBaseEfectivos();
    if (base) {
      this.domX = [...base.domX];
      this.domY = [...base.domY];
      return;
    }
    this.domY = [-this.semiYBase, this.semiYBase];
    const semiX = this.semiYBase * (this.anchoPx / this.altoPx);
    this.domX = [-semiX, semiX];
  }

  /** Conserva el rectángulo solicitado dentro del encuadre con escala uniforme. */
  private limitesBaseEfectivos(): LimitesVista | null {
    const base = this.limitesBase;
    if (!base && this.centroBase) {
      const { x, y } = this.centroBase;
      const semiX = this.semiYBase * (this.anchoPx / this.altoPx);
      return { domX: [x - semiX, x + semiX], domY: [y - this.semiYBase, y + this.semiYBase] };
    }
    if (!base || !this.escalaUniforme) return base;
    const sx = (base.domX[1] - base.domX[0]) / 2;
    const sy = (base.domY[1] - base.domY[0]) / 2;
    const aspecto = this.anchoPx / this.altoPx;
    const cx = (base.domX[0] + base.domX[1]) / 2;
    const cy = (base.domY[0] + base.domY[1]) / 2;
    // Solo se amplía uno de los rangos; el centro y el otro rango se conservan.
    if (sx / sy < aspecto) {
      const semiX = sy * aspecto;
      return { domX: [cx - semiX, cx + semiX], domY: base.domY };
    }
    const semiY = sx / aspecto;
    return { domX: base.domX, domY: [cy - semiY, cy + semiY] };
  }

  /** ¿La vista está encerrada en los límites escritos? (bloqueo activo Y límites escritos). */
  vistaBloqueada(): boolean {
    return this.bloquearLimites && this.limitesBase !== null;
  }

  /**
   * Encierra la vista actual en el rectángulo base cuando el bloqueo está activo. Primero la
   * ESCALA: si la vista abarca más que la base en algún eje, se encoge alrededor de su centro
   * con el MISMO factor en ambos ejes (la proporción de la vista no cambia, igual que con un
   * zoom). Después la POSICIÓN: con la escala ya dentro, basta un desplazamiento por eje para
   * meter cada borde. Acercar y moverse dentro de la base sigue libre.
   */
  private acotarALimites(): void {
    if (!this.vistaBloqueada()) return;
    const base = this.limitesBaseEfectivos();
    if (!base) return;
    const anchoBaseX = base.domX[1] - base.domX[0];
    const anchoBaseY = base.domY[1] - base.domY[0];
    const anchoX = this.domX[1] - this.domX[0];
    const anchoY = this.domY[1] - this.domY[0];
    const f = Math.min(1, anchoBaseX / anchoX, anchoBaseY / anchoY);
    if (f < 1) {
      const cx = (this.domX[0] + this.domX[1]) / 2;
      const cy = (this.domY[0] + this.domY[1]) / 2;
      // La base exacta, no la reconstruida desde el centro: un resto de coma flotante dejaría
      // la vista un ULP fuera y el desplazamiento de abajo la movería por nada.
      this.domX = f === anchoBaseX / anchoX ? [...base.domX] : [cx - anchoX * f / 2, cx + anchoX * f / 2];
      this.domY = f === anchoBaseY / anchoY ? [...base.domY] : [cy - anchoY * f / 2, cy + anchoY * f / 2];
    }
    this.domX = encerrar(this.domX, base.domX);
    this.domY = encerrar(this.domY, base.domY);
  }

  /**
   * Fija la vista BASE del bloque a [−semiY, semiY] (centrada en el ORIGEN, celdas 1:1) y
   * la aplica. Solo el AUTOENCUADRE la llama, una vez, en el primer render: escalar sin
   * trasladar mantiene los ejes en cuadro. Mutador pasivo (no emite onViewport): quien la
   * llama recomputa y pinta.
   */
  fijarEncuadreBase(semiY: number): void {
    this.limitesBase = null;
    this.semiYBase = semiY;
    this.restaurarVista();
  }

  /** La vista base con la escala de siempre, pero centrada en (x, y) en vez de en el origen. */
  fijarCentroBase(x: number, y: number): void {
    this.cancelarAnimacion();
    this.limitesBase = null;
    this.centroBase = { x, y };
    this.restaurarVista();
  }

  /** Fija los cuatro límites elegidos por el autor; inicio y resize los respetan. */
  fijarLimitesBase(limites: LimitesVista): void {
    this.cancelarAnimacion();
    this.limitesBase = { domX: [...limites.domX], domY: [...limites.domY] };
    this.restaurarVista();
  }

  /**
   * Mueve la vista ACTUAL sin tocar la base (🏠 sigue llevando donde llevaba): con ella el editor
   * de ajustes abre su vista previa en el encuadre que se estaba mirando. En escala uniforme, o
   * sin límites escritos, X se rehace desde Y para esta caja. Mutador pasivo, como los de arriba.
   */
  fijarVista(vista: LimitesVista): void {
    this.cancelarAnimacion();
    this.domY = [...vista.domY];
    this.domX = [...vista.domX];
    if (this.escalaUniforme || !this.limitesBase) {
      const centroX = (vista.domX[0] + vista.domX[1]) / 2;
      const semiX = ((this.domY[1] - this.domY[0]) / 2) * (this.anchoPx / this.altoPx);
      this.domX = [centroX - semiX, centroX + semiX];
    }
    this.acotarALimites();
  }

  /**
   * Zoom de UNA muesca de rueda anclado al CENTRO de la vista, no al cursor (botones ± del
   * plano, al estilo de GeoGebra/Desmos): el punto que hay bajo el centro se queda donde está
   * y el mundo se acerca o se aleja a su alrededor. `acercar=true` → misma escala que una
   * muesca de rueda hacia arriba; ambos sentidos son inversos EXACTOS (ver FACTOR_ZOOM_MUESCA),
   * así que + y − seguidos devuelven la vista de partida.
   *
   * SUAVE, no instantáneo: el salto de una muesca aplicado de golpe se lee como un parpadeo
   * (nada guía al ojo entre la vista vieja y la nueva; con la rueda no pasa porque la sucesión
   * de muescas ya es continua). Se reparte en varios frames con un suavizado EXPONENCIAL
   * (avanza una fracción fija de lo que queda por frame → arranque rápido, frenada progresiva,
   * y aterriza sin rebote sea cual sea el número de clics acumulados).
   *
   * Mutador ACTIVO (a diferencia de `panear`/`enfocarCarril`): emite onViewport en cada frame,
   * porque el clic de un botón no es parte de un gesto con su propio bucle de repintado. El host
   * lo trata como cualquier pan/zoom: pasada interactiva por frame + final al detenerse.
   */
  zoomCentrado(acercar: boolean): void {
    const factor = acercar ? 1 / FACTOR_ZOOM_MUESCA : FACTOR_ZOOM_MUESCA;
    this.volviendoAInicio = false; // el zoom manda sobre un regreso en curso
    this.logZoomPendiente += Math.log(factor);
    this.arrancarAnimacion();
  }

  /**
   * Regreso SUAVE a la vista base del bloque (botón 🏠): deshace el zoom Y el pan acumulados
   * hasta los límites escritos o el encuadre automático, con el mismo perfil
   * exponencial que los botones ± : rápido al principio, frenando cada vez más, hasta clavar
   * la posición EXACTA (la última fracción se salda de golpe; ver `pasoAnimacion`).
   *
   * Las dos magnitudes se interpolan como cada una manda: el CENTRO, linealmente (es una
   * traslación); el SEMIRRANGO, geométricamente (el zoom es multiplicativo: ir de 0.5 a 8 debe
   * "sentirse" igual de largo que de 8 a 128). Interpolar la escala en lineal daría un final
   * arrastrado y un principio de golpe.
   */
  volverAVistaBase(): void {
    this.logZoomPendiente = 0; // el regreso manda sobre un zoom por botón en curso
    this.volviendoAInicio = true;
    this.arrancarAnimacion();
  }

  /** Corta cualquier animación de vista en curso: un gesto del usuario manda sobre ella. */
  private cancelarAnimacion(): void {
    if (this.rafAnim !== null) window.cancelAnimationFrame(this.rafAnim);
    this.rafAnim = null;
    this.logZoomPendiente = 0;
    this.volviendoAInicio = false;
  }

  private arrancarAnimacion(): void {
    if (this.rafAnim !== null) return; // el bucle ya corre: absorbe el destino nuevo
    this.tAnimPrev = performance.now();
    const paso = (t: number) => {
      // dt REAL (no un paso fijo por frame): a 30 fps la animación debe durar lo mismo que a
      // 144, o el movimiento sería el doble de lento en la mitad de las máquinas. Se acota por
      // si la pestaña estuvo dormida entre frames (un dt enorme la resuelve de golpe, que es lo
      // correcto: nadie estaba mirando).
      const dt = Math.min(100, t - this.tAnimPrev);
      this.tAnimPrev = t;
      // Fracción de lo que QUEDA que se consume en este frame (suavizado exponencial de
      // constante TAU_ZOOM_MS): esto es lo que da el perfil rápido-al-principio y cada vez más
      // lento, sin rebote, sea cual sea la distancia que quede por recorrer.
      const avance = 1 - Math.exp(-dt / TAU_ZOOM_MS);
      const sigue = this.pasoAnimacion(avance);
      this.cb.onViewport();
      this.rafAnim = sigue ? window.requestAnimationFrame(paso) : null;
      if (!sigue) this.volviendoAInicio = false;
    };
    this.rafAnim = window.requestAnimationFrame(paso);
  }

  /** Un frame de la animación activa. Devuelve `true` si aún queda camino. */
  private pasoAnimacion(avance: number): boolean {
    if (this.volviendoAInicio) {
      // Una vista escrita puede estar descentrada y tener escalas distintas por eje.
      // Ambos rangos convergen a su destino; restaurarVista clava los extremos al final.
      const base = this.limitesBaseEfectivos();
      const semiYObj = base ? (base.domY[1] - base.domY[0]) / 2 : this.semiYBase;
      const semiXObj = base ? (base.domX[1] - base.domX[0]) / 2 : semiYObj * this.anchoPx / this.altoPx;
      const cxObj = base ? (base.domX[0] + base.domX[1]) / 2 : 0;
      const cyObj = base ? (base.domY[0] + base.domY[1]) / 2 : 0;
      const cx = (this.domX[0] + this.domX[1]) / 2;
      const cy = (this.domY[0] + this.domY[1]) / 2;
      const semiX = (this.domX[1] - this.domX[0]) / 2;
      const semiY = (this.domY[1] - this.domY[0]) / 2;
      // Escala: interpolación GEOMÉTRICA (en logaritmo). Centro: LINEAL hacia el destino.
      const logRestante = Math.log(semiYObj / semiY);
      const logRestanteX = Math.log(semiXObj / semiX);
      const centroLejos = Math.abs(cx - cxObj) > semiXObj * 1e-4 || Math.abs(cy - cyObj) > semiYObj * 1e-4;
      if (Math.max(Math.abs(logRestante), Math.abs(logRestanteX)) < LOG_ZOOM_MINIMO && !centroLejos) {
        this.restaurarVista(); // la cola se salda de golpe: se clava la vista EXACTA
        return false;
      }
      const f = Math.exp(logRestante * avance);
      const ncx = cx + (cxObj - cx) * avance, ncy = cy + (cyObj - cy) * avance;
      const nsemiX = semiX * Math.exp(logRestanteX * avance), nsemiY = semiY * f;
      this.domX = [ncx - nsemiX, ncx + nsemiX];
      this.domY = [ncy - nsemiY, ncy + nsemiY];
      this.acotarALimites();
      return true;
    }
    let log = this.logZoomPendiente * avance;
    // Cola: por debajo de este resto el factor que queda es <0,01% (imperceptible) y la
    // exponencial nunca llegaría a cero. Se salda de una vez → la animación TERMINA.
    if (Math.abs(this.logZoomPendiente - log) < LOG_ZOOM_MINIMO) log = this.logZoomPendiente;
    this.logZoomPendiente -= log;
    this.aplicarZoomCentrado(Math.exp(log));
    this.acotarALimites();
    return this.logZoomPendiente !== 0;
  }

  /** Escala la vista por `factor` dejando fijo su CENTRO (el zoom no traslada). */
  private aplicarZoomCentrado(factor: number): void {
    const cx = (this.domX[0] + this.domX[1]) / 2;
    const cy = (this.domY[0] + this.domY[1]) / 2;
    const semiX = ((this.domX[1] - this.domX[0]) / 2) * factor;
    const semiY = ((this.domY[1] - this.domY[0]) / 2) * factor;
    this.domX = [cx - semiX, cx + semiX];
    this.domY = [cy - semiY, cy + semiY];
  }

  /**
   * Desplaza la vista en unidades de MUNDO (paneo por teclado). Mutador pasivo,
   * como `enfocarCarril`: NO emite onViewport; quien lo llama decide cuándo
   * recomputar/pintar (Navegacion usa su propio bucle rAF + onCambio).
   */
  panear(dxMundo: number, dyMundo: number): void {
    this.domX = [this.domX[0] + dxMundo, this.domX[1] + dxMundo];
    this.domY = [this.domY[0] + dyMundo, this.domY[1] + dyMundo];
    this.acotarALimites();
  }

  /**
   * Reencuadra para seguir un punto de carril (railX, railY) con zoom opcional. Recibe railX/railY
   * ya calculados (la cámara no conoce la curva): X siempre sigue a railX; Y se recentra solo si
   * railY es finito.
   */
  enfocarCarril(railX: number, railY: number | null, factor: number): void {
    const RANGO_SEMI_MIN = 1e-4;
    const RANGO_SEMI_MAX = 1e9;
    const semiYAnt = (this.domY[1] - this.domY[0]) / 2;
    const semiYNueva = Math.max(RANGO_SEMI_MIN, Math.min(RANGO_SEMI_MAX, semiYAnt * factor));
    const f = semiYNueva / semiYAnt;
    const semiX = ((this.domX[1] - this.domX[0]) / 2) * f;
    // Centros acotados: ver `centroCarrilAcotado`.
    const cx = centroCarrilAcotado(railX, semiX);
    this.domX = [cx - semiX, cx + semiX];
    if (railY !== null && Number.isFinite(railY)) {
      const cy = centroCarrilAcotado(railY, semiYNueva);
      this.domY = [cy - semiYNueva, cy + semiYNueva];
    } else if (f !== 1) {
      const cy = (this.domY[0] + this.domY[1]) / 2;
      this.domY = [cy - semiYNueva, cy + semiYNueva];
    }
    // Con la vista bloqueada el carril sigue el punto solo mientras quede dentro de los límites;
    // más allá la cámara se queda en el borde y el punto continúa fuera de vista.
    this.acotarALimites();
  }

  /**
   * Ajusta la MÉTRICA del lienzo (ancho/alto en px CSS y dpr). Con límites escritos
   * conserva ambos rangos salvo en escala uniforme; sin ellos reencuadra X para celdas 1:1 con Y. El zoom de la app
   * (Ctrl+rueda) cambia el devicePixelRatio, y un tema que ligue el ancho de nota a
   * la fuente (--file-line-width en rem/em) cambia la caja CSS al vuelo. Si la cámara
   * se quedara con los valores del primer render, la relación mundo→píxel dejaría de
   * coincidir con la caja real y la gráfica saldría deformada (celdas no cuadradas).
   */
  redimensionar(anchoPx: number, altoPx: number = this.altoPx, dpr: number = this.dpr): void {
    const baseAnterior = this.escalaUniforme ? this.limitesBaseEfectivos() : null;
    const enBase = baseAnterior !== null && this.domX.every((n, i) => n === baseAnterior.domX[i])
      && this.domY.every((n, i) => n === baseAnterior.domY[i]);
    this.anchoPx = anchoPx;
    this.altoPx = altoPx;
    this.dpr = dpr;
    if (this.limitesBase && !this.escalaUniforme) return;
    if (enBase) { this.restaurarVista(); return; }
    const centroX = (this.domX[0] + this.domX[1]) / 2;
    const semiX = ((this.domY[1] - this.domY[0]) / 2) * (anchoPx / altoPx);
    this.domX = [centroX - semiX, centroX + semiX];
    this.acotarALimites();
  }

  dprActual(): number {
    return this.dpr;
  }

  destruir(): void {
    // El rAF de la animación de vista sobrevive al bloque si no se cancela: seguiría llamando a
    // onViewport (recomputar + pintar) sobre una escena y un canvas ya desmontados.
    this.cancelarAnimacion();
    for (const f of this.limpiezas) f();
  }
}
