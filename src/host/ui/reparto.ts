// Medidas del bloque y reparto del sitio entre la fórmula y el plano, comunes a todos los bloques.
//
//   • Columnas: la fórmula a la izquierda y el plano a la derecha.
//   • Estrecho: el bloque enseña una sola cosa. Con `panelCompleto` son dos modos (el plano o la
//     fórmula ocupando el bloque) y el botón de la esquina alterna; sin él, la fórmula es una
//     tarjeta posada sobre el plano.
//
// Se entra en estrecho por el ancho del contenedor (`ANCHO_MINIMO_COLUMNAS`) o por ser un móvil
// en vertical (`esMovilVertical`). Lo que depende de cómo se señala va por `plataforma.ts`.
//
// El panel no cambia de padre al cruzar el umbral: solo cambia su caja (de `width:50%` en el
// flujo a `position:absolute`). Así girar el teléfono no vuelve a renderizar KaTeX, y el zoom y
// el desplazamiento de la vista sobreviven.

/**
 * Alto de la franja de controles de _trig (selector de componentes y deslizador). Solo cuenta en
 * estrecho, donde se muda al pie del plano: es lo que el lienzo cede y lo que el panel flotante
 * no puede invadir.
 */
export const ALTO_CONTROLES_TRIG = 86;

/**
 * Semirrango vertical de la vista de `_vector` por defecto. Es el mismo con el que arranca la
 * cámara de los demás bloques: un vector `(3,2)` tiene que verse del mismo tamaño que el punto
 * (3,2) en el _graph de al lado.
 */
export const SEMI_Y_VECTOR = 7;

/** Parte del ancho que se lleva la fórmula en columnas; el resto es del plano. */
const FRACCION_PANEL = 1 / 3;
const ANCHO_PANEL = `${(FRACCION_PANEL * 100).toFixed(4)}%`;

/** Alto del bloque en el reparto por columnas. */
export const ALTO_PANEL = 281;

// Geometría del panel de fórmulas.
/** px reservados arriba (bajo la barra de toggle) cuando las tarjetas llenan la columna. */
export const PAD_SUP_PANEL = 44;
/** px de hueco lateral e inferior del panel. */
export const PAD_LADO_PANEL = 8;
/** px entre tarjetas apiladas. */
export const HUECO_TARJETAS = 10;
/**
 * Alto de una ranura del par «ambas» y alto mínimo de la tarjeta: una fórmula que cabe se ve
 * idéntica en todos los bloques. Solo si el contenido lo supera, la tarjeta crece.
 */
export const ALTO_TARJETA = (ALTO_PANEL - PAD_SUP_PANEL - PAD_LADO_PANEL - HUECO_TARJETAS) / 2;
/**
 * Techo del alto dinámico de la tarjeta única: una fórmula alta crece hasta aquí en vez de
 * quedar cortada; si ni así cabe, el área gana su propio scroll vertical.
 */
export const ALTO_TARJETA_MAX = ALTO_PANEL - PAD_SUP_PANEL - 45;

/** Alto del mando de un parámetro: se apilan varios dentro de un cuadro que no debe comerse el plano. */
export const ALTO_MANDO_PARAMETRO = 18;

/**
 * Ancho de contenedor por debajo del cual se pasa al reparto estrecho.
 *
 * En columnas el plano se lleva ⅔ del bloque, así que este umbral mantiene el plano en al menos
 * 4:3, la forma mínima en la que una gráfica se lee como gráfica. Solo responde a eso: un móvil
 * en vertical puede pasarlo y dejar la fórmula en una tira donde no cabe una integral, y por eso
 * la orientación es un segundo disparador (`esMovilVertical`) en vez de subir este número, que
 * se llevaría por delante paneles laterales del escritorio que se ven bien en columnas.
 */
export const ANCHO_MINIMO_COLUMNAS = 520;

/** Alto del plano en flotante, como fracción de su ancho. */
export const PROPORCION_PLANO_FLOTANTE = 0.82;

/** Alto de la tarjeta flotante de la fórmula. */
export const ALTO_PANEL_FLOTANTE = 180;
/** Margen de la tarjeta flotante contra el borde del plano, y hueco entre chips. */
export const MARGEN_FLOTANTE = 8;

/**
 * Lado de los chips redondos del plano (inicio, +, −, ⌖, ⓘ). Depende de cómo se señala, no del
 * ancho: con ratón el puntero acierta cualquier blanco y unos chips grandes solo taparían
 * gráfica; con el dedo crecen, sin llegar a los 44 px de las guías táctiles, que sobre un plano
 * de teléfono ocuparían un tercio del alto.
 */
export function ladoChip(tactil: boolean): number {
  // Impares a propósito: ver `ladoIcono`.
  return tactil ? 35 : 27;
}

/**
 * Lado del icono dentro de un chip: el mismo aire proporcional en ambos tamaños y la misma
 * paridad que el hueco interior del chip.
 *
 * Las astas centradas del + y del − caen en el centro del lienzo. Para que salgan nítidas y
 * centradas:
 *
 *  • el centro del chip tiene que caer en mitad de un píxel → lado impar (`ladoChip`);
 *  • el icono tiene que empezar en un píxel entero → `interior − icono` par, con
 *    `interior = lado − 2` por el borde de 1px.
 *
 * Con un chip de lado par no hay arreglo posible: centrada, el asta se reparte entre dos
 * columnas grises; nítida, se descentra (visible a escala 1:1).
 */
export function ladoIcono(lado: number): number {
  const interior = lado - 2;
  const ideal = Math.round(lado * 0.66);
  return (interior - ideal) % 2 === 0 ? ideal : ideal - 1;
}

/**
 * Hueco que la tarjeta flotante deja libre por debajo: la fila de chips de abajo, donde viven el
 * ⓘ y el botón que cierra la fórmula. Un panel que tapa su botón de cerrar es una trampa.
 */
export function huecoChips(lado: number): number {
  return MARGEN_FLOTANTE + lado + MARGEN_FLOTANTE;
}

/**
 * Estado del reparto, compartido entre el panel (que se crea antes) y el plano: una sola
 * respuesta a «¿estamos estrechos?» en todo el bloque.
 */
export interface Reparto {
  estrecho: boolean;
  /**
   * ¿Está desplegado el panel flotante? Solo significa algo en `estrecho`. Vive aquí porque
   * `aplicarCajaPanel` escribe posición y visibilidad del panel de una sola vez.
   */
  abierto: boolean;
  /** En columnas, ¿se ha apartado la fórmula para que el plano ocupe todo el bloque? */
  plegado?: boolean;
  /** Recuerda la elección para la próxima vez que se abra la nota. */
  alPlegar?: (plegado: boolean) => void;
  /** Lo registra `crearScrollerLatex` al crear el panel. */
  panel: HTMLElement | null;
  /** Píxeles físicos por píxel de pantalla mientras se retrata el plano; sin fijar, los de la pantalla. */
  densidad?: number;
  /** El plano, para que crezca a la vez que se aparta el panel. */
  plano?: HTMLElement;
  /** El LaTeX que enseña ahora el panel; la imagen exportada lleva el mismo. */
  formulas?: readonly string[];
  /**
   * Lado de los chips (`ladoChip`). La caja del panel flotante se apoya justo encima de la fila
   * de chips, así que si los chips crecen, el panel sube con ellos.
   */
  ladoChip: number;
  /** Píxeles al pie del plano que el panel flotante no invade. Solo lo usa `_trig`. */
  huecoInferior?: number;
  /** Alto del panel en columnas; sin fijar, `ALTO_PANEL`. */
  alto?: number;
  /**
   * En estrecho, ¿el panel ocupa el bloque entero en vez de ser una tarjeta flotante? Es un modo,
   * no un ajuste: lo fija el bloque al construirse y no cambia en toda su vida.
   */
  panelCompleto?: boolean;
  /** El panel enseña una ficha de lo escrito, a todo el alto, en vez de una fórmula. */
  ficha?: boolean;
  /** No hay nada que elegir arriba: el hueco de la barra es de la ficha. */
  sinBarra?: boolean;
  /**
   * Quién quiere enterarse de que el reparto ha cambiado. Vive en el propio reparto porque quien
   * se apunta (el panel) se construye antes que quien avisa (el plano).
   */
  oyentes?: Array<() => void>;
}

/**
 * Apunta a alguien a los cambios de reparto: el panel de vistas retira la vista combinada cuando
 * el bloque se estrecha, y el ancho aún no se ha medido al construir el panel.
 *
 * Sin baja: los oyentes viven exactamente lo que el reparto, que se va con el bloque.
 */
export function alCambiarReparto(reparto: Reparto, oyente: () => void): void {
  (reparto.oyentes ??= []).push(oyente);
}

/**
 * Avisa a los oyentes. Se llama después de escribir la caja del panel, para que quien reacciona
 * lea el reparto ya vigente.
 */
export function avisarCambioDeReparto(reparto: Reparto): void {
  for (const oyente of reparto.oyentes ?? []) oyente();
}

/** Alto del bloque en columnas: sin la fórmula, el plano crece a lo alto lo mismo que a lo ancho. */
export function altoColumnas(reparto: Reparto): number {
  const alto = reparto.alto ?? ALTO_PANEL;
  return reparto.plegado ? Math.round(alto / (1 - FRACCION_PANEL)) : alto;
}

/** Franja al pie del panel, en columnas, que ocupa el botón fijo de la esquina. */
export const pieDelBoton = (lado: number): number => 2 * MARGEN_FLOTANTE + lado;

/**
 * Escribe la caja del panel según el reparto vigente: el panel no se mueve en el árbol ni se
 * reconstruye. En flotante se apoya en `huecoChips(...)` para que la fila de chips de abajo,
 * incluido el botón que lo cierra, siga alcanzable.
 */
export function aplicarCajaPanel(reparto: Reparto): void {
  const panel = reparto.panel;
  if (!panel) return;
  panel.parentElement?.toggleClass("lmath-plegado", !reparto.estrecho && !!reparto.plegado);

  // El panel lleva `.lmath-latex`, que en la hoja fija `width:50%`. Un estilo en línea solo pisa
  // lo que escribe, así que cada rama declara su ancho y su alto aunque «no los necesite»: callarlos
  // los deja en el 50% de la hoja.
  if (!reparto.estrecho) {
    // Plegado conserva su ancho y sale por la izquierda: la fórmula no se recompone al moverse.
    panel.style.cssText =
      `position:relative; flex:0 0 ${ANCHO_PANEL}; width:${ANCHO_PANEL}; ` +
      `height:${altoColumnas(reparto)}px; padding:0; overflow:hidden; ` +
      (reparto.plegado ? `margin-left:-${ANCHO_PANEL}; visibility:hidden;` : "margin-left:0; visibility:inherit;");
    if (reparto.plano) reparto.plano.style.height = `${altoColumnas(reparto)}px`;
    return;
  }

  const visible = reparto.abierto ? "flex" : "none";

  // Modo fórmula: el panel es el bloque, sin margen, borde ni sombra; el marco es el de
  // `.lmath-container`, que además lo recorta.
  if (reparto.panelCompleto) {
    // En _trig el plano cede su pie a los controles, que siguen a la vista en los dos modos: el
    // panel ocupa el rectángulo del plano, no el del bloque.
    const suelo = reparto.huecoInferior ?? 0;
    panel.style.cssText =
      `position:absolute; top:0; left:0; right:0; bottom:${suelo}px; ` +
      "width:auto; height:auto; z-index:6; box-sizing:border-box; " +
      `display:${visible}; padding:0; overflow:hidden; background:var(--lmath-panel);`;
    return;
  }

  // Tarjeta flotante. `huecoInferior` (solo _trig) evita caer encima del deslizador.
  const suelo = huecoChips(reparto.ladoChip) + (reparto.huecoInferior ?? 0);
  panel.style.cssText =
    "position:absolute; z-index:6; box-sizing:border-box; " +
    `display:${visible}; ` +
    `left:${MARGEN_FLOTANTE}px; right:${MARGEN_FLOTANTE}px; ` +
    `bottom:${suelo}px; width:auto; height:${ALTO_PANEL_FLOTANTE}px; ` +
    "padding:0; overflow:hidden; background:var(--lmath-panel); " +
    "border:1px solid var(--lmath-borde); border-radius:var(--lmath-radio-m); " +
    "box-shadow:var(--lmath-sombra-flotante);";
}

/** Aparta la fórmula hacia la izquierda, o la devuelve a su sitio. */
export function alternarPlegado(reparto: Reparto): void {
  reparto.plegado = !reparto.plegado;
  reparto.alPlegar?.(reparto.plegado);
  aplicarCajaPanel(reparto);
}

/**
 * ¿El tema activo es oscuro? Obsidian marca el documento con `theme-dark`/`theme-light` sea cual
 * sea el tema instalado. Se pregunta al documento del elemento, no al global: un bloque puede
 * estar en una ventana desprendida, con su propio `body`.
 */
export function esTemaOscuro(el: HTMLElement): boolean {
  const forzado = el.closest(".lmath-tema-claro, .lmath-tema-oscuro");
  if (forzado) return forzado.hasClass("lmath-tema-oscuro");
  return el.doc.body.classList.contains("theme-dark");
}

