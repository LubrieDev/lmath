// Registra las tres familias Fluvent; styles.css decide dónde va cada una. Van incrustadas como
// data URI (loader `dataurl` de esbuild), así que la release es solo main.js, manifest.json y
// styles.css, sin `getResourcePath`.

import sansUri from "../../assets/fonts/Fluvent/FluventSansSerif-Variable.woff2";
import serifUri from "../../assets/fonts/Fluvent/FluventSerif-Variable.woff2";
import monoUri from "../../assets/fonts/Fluvent/FluventMono-Variable.woff2";

const FAMILIAS = [["Fluvent Sans Serif", sansUri], ["Fluvent Serif", serifUri], ["Fluvent Mono", monoUri]] as const;

/** Una imagen SVG no ve las fuentes del documento: lleva la suya dentro. */
export const URI_FLUVENT = sansUri;

export function retirarFuentesFluvent(doc: Document): void {
  const nuestras = [...doc.fonts].filter((f) => FAMILIAS.some(([familia]) => f.family.replace(/["']/g, "") === familia));
  for (const cara of nuestras) doc.fonts.delete(cara);
}

/** Cada ventana de Obsidian es un documento con sus propias fuentes. Las previas se retiran: al
 *  actualizar el plugin sin reiniciar quedarían las de la versión anterior. El navegador carga cada
 *  una cuando un texto la pide; si falla, la interfaz cae al resto de la pila CSS. */
export function registrarFuentesFluvent(doc: Document): void {
  retirarFuentesFluvent(doc);
  const Cara = (doc.defaultView as (Window & typeof globalThis) | null)?.FontFace ?? FontFace;
  for (const [familia, uri] of FAMILIAS) doc.fonts.add(new Cara(familia, `url("${uri}")`, { weight: "400 700" }));
}

/** Para un documento que no avisa al abrirse, como el de la ventana de ajustes. */
export function asegurarFuentesFluvent(doc: Document): void {
  if (![...doc.fonts].some((f) => f.family.replace(/["']/g, "") === FAMILIAS[0][0])) registrarFuentesFluvent(doc);
}

/** El lienzo no se rehace solo cuando llega una letra, así que la suya se espera antes de pintar. */
export async function cargarFuenteDelLienzo(doc: Document): Promise<void> {
  try {
    await doc.fonts.load(`12px "${FAMILIAS[0][0]}"`);
  } catch (e) {
    console.warn("LMath: no se pudo cargar la fuente Fluvent", e);
  }
}
