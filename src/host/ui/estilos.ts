// Estilos compartidos de los controles del plano, para que el chip ⓘ y su popover se vean igual
// en todos los bloques. Cada función devuelve el `cssText` de un control.

/** Clase de los botones de la barra del panel. El color (reposo, hover, activo) vive en
 *  `styles.css`: un estilo en línea no puede escribir `:hover`. En línea solo queda geometría. */
export const CLASE_BOTON_BARRA = "lmath-boton-barra";
export const CLASE_ACTIVO = "lmath-activo";

function marcarActivo(b: HTMLElement, activo: boolean): void {
  b.toggleClass(CLASE_BOTON_BARRA, true);
  b.toggleClass(CLASE_ACTIVO, activo);
}

/** Botón de texto de la barra: activo = resaltado; inactivo = atenuado. */
export function estiloBotonPanel(b: HTMLElement, activo: boolean): void {
  b.style.cssText =
    "pointer-events:auto; height:24px; padding:0 10px; white-space:nowrap;";
  marcarActivo(b, activo);
}

/** Botón-icono de la barra (☰, mandos), con el mismo resaltado que los de texto. */
export function estiloBotonOpciones(b: HTMLElement, activo: boolean): void {
  b.style.cssText =
    "pointer-events:auto; width:30px; height:24px; " +
    "display:flex; align-items:center; justify-content:center;";
  marcarActivo(b, activo);
}

/** Chip ⓘ de la esquina inferior derecha del plano, común a los ⓘ excluyentes entre sí. */
export function estiloChipInfo(lado: number): string {
  return `position:absolute; bottom:8px; right:8px; width:${lado}px; height:${lado}px; z-index:5;`;
}

/**
 * Pone las clases de chip a un elemento ya creado, sin pisar las que ya tenga. Geometría en línea,
 * color en la hoja: `lmath-chip` es el gris neutro y `lmath-chip-acento` el de identidad; uno
 * encendido lleva además `lmath-activo`.
 */
export function marcarChip(el: HTMLElement, acento = false, activo = false): void {
  el.toggleClass("lmath-chip", true);
  el.toggleClass("lmath-chip-acento", acento);
  el.toggleClass(CLASE_ACTIVO, activo);
}

/** Abre o cierra un cuadro ⓘ y enciende su chip mientras está abierto. */
export function mostrarCuadroInfo(chip: HTMLElement, cuadro: HTMLElement, abierto: boolean): void {
  chip.toggleClass(CLASE_ACTIVO, abierto);
  cuadro.setCssStyles({ display: abierto ? "block" : "none" });
}

/**
 * Clase del popover ⓘ, además del estilo en línea: la regla de sus `<p>` (las líneas pasan por
 * `MarkdownRenderer`) no se puede escribir en línea y tiene que valer desde el primer fotograma.
 */
export const CLASE_POPOVER_INFO = "lmath-info-pop";

/**
 * Tope fijo del popover ⓘ, que manda en escritorio. Se abre hacia arriba desde su chip y sus topes
 * son relativos al plano, que en el móvil es pequeño. Va de `--lmath-tarjeta`, el mismo material
 * que la caja de la fórmula.
 */
export const ALTO_MAX_POPOVER = 200;

/**
 * El alto máximo de un popover cuyo borde inferior está a `bajo` píxeles del suelo del plano: el
 * hueco que le queda por encima. Es una función porque `bajo` cambia después de crear el
 * elemento (en estrecho el cromo sube); con un techo fijo el panel crecía por encima del bloque,
 * `overflow:hidden` le cortaba la primera fila y, sin superar su propio máximo, no llegaba a
 * hacer scroll.
 */
export const techoPopover = (bajo: number): string =>
  `min(${ALTO_MAX_POPOVER}px, calc(100% - ${bajo + 8}px))`;

export function estiloPopoverInfo(lado: number): string {
  const bajo = 8 + lado + 6;
  return `position:absolute; bottom:${bajo}px; right:8px; display:none; ` +
    "max-width:min(260px, calc(100% - 16px)); " +
    `max-height:${techoPopover(bajo)}; ` +
    "overflow-y:auto; box-sizing:border-box; z-index:6;";
}
