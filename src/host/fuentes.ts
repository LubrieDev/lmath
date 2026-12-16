// Registra la familia "Lora" para el texto de la interfaz; se aplica en styles.css, acotada a
// `.lmath-grafica`. Los `.ttf` van incrustados como data URI (loader `dataurl` de esbuild), así
// que la release es solo main.js, manifest.json y styles.css, sin `getResourcePath`.

import type { Plugin } from "obsidian";

import loraNormalUri from "../../assets/fonts/Lora/Lora-VariableFont_wght.ttf";
import loraItalicUri from "../../assets/fonts/Lora/Lora-Italic-VariableFont_wght.ttf";

// Un solo archivo variable cubre los pesos 400–700 que usa la UI.
const CARAS: ReadonlyArray<{ uri: string; estilo: "normal" | "italic" }> = [
  { uri: loraNormalUri, estilo: "normal" },
  { uri: loraItalicUri, estilo: "italic" },
];

/**
 * Registra "Lora" una vez por documento: reactivar el plugin no duplica las caras. Falla en
 * silencio por cara y la UI cae al resto del stack CSS. `_plugin` ya no se usa; se conserva por
 * compatibilidad de la API.
 */
export async function registrarFuenteLora(_plugin?: Plugin): Promise<void> {
  let yaEsta = false;
  document.fonts.forEach((f) => { if (f.family === "Lora") yaEsta = true; });
  if (yaEsta) return;

  for (const { uri, estilo } of CARAS) {
    try {
      const cara = new FontFace("Lora", `url("${uri}")`, { weight: "400 700", style: estilo });
      await cara.load();
      document.fonts.add(cara);
    } catch (e) {
      console.warn("LMath: no se pudo cargar la fuente Lora", estilo, e);
    }
  }
}
