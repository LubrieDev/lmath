// El bloque se adapta a dos cosas independientes: CÓMO SE SEÑALA (este módulo: con el dedo no
// hay hover ni teclado, así que sobran el crosshair y el carril) y CUÁNTO SITIO HAY, que depende
// del ancho del contenedor y no del dispositivo. `app.emulateMobile(true)` en la consola voltea
// `Platform` en caliente para probarlo en el escritorio.

import { Platform } from "obsidian";

/**
 * ¿Se está señalando con el dedo? true en la app móvil.
 *
 * Una tablet con ratón responde true y pierde el crosshair. `(hover: hover)` sería más exacto,
 * pero un solo criterio mantiene coherentes las decisiones que dependen de él; dos que puedan
 * discrepar dejarían el bloque en estados mitad ratón, mitad dedo.
 */
export function esTactil(): boolean {
  return Platform.isMobile;
}

/**
 * ¿Es un móvil en vertical? Entonces el bloque va a dos modos (plano o fórmula) aunque el
 * contenedor sea ancho.
 *
 * Corrige el criterio de solo-ancho: el umbral de columnas se calibró sobre la forma del plano, y
 * hay móviles que en vertical lo superan dejando la fórmula en una tira donde no cabe una
 * integral. En horizontal no se toca: ahí el reparto de escritorio se ve bien.
 *
 * `matchMedia` y no `innerWidth`/`innerHeight`: es la orientación que declara el sistema, no una
 * deducción que el teclado en pantalla puede alterar.
 */
export function esMovilVertical(): boolean {
  return Platform.isMobile && window.matchMedia("(orientation: portrait)").matches;
}
