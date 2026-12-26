// Textos de la interfaz (internacionalización)
//
// Módulo AGNÓSTICO del framework (no toca Obsidian ni el DOM): solo tablas de textos y
// un puntero al idioma activo. El host (host/*) fija el idioma al cargar el
// plugin y en cada cambio de la pestaña de ajustes, y consume `t()` para pintar.
//
// El MOTOR (src/engine, algebra/degeneradas.ts, solver/integral.ts…) NO depende de este módulo: sigue
// devolviendo sus etiquetas canónicas en español (las fijan los tests). Esas —y solo
// esas— se traducen en la frontera del host con `localizarVelo`, mediante mapas desde
// el español canónico al idioma activo. El idioma por defecto es inglés, pero el núcleo no cambia.

export type Idioma =
  | "en" | "es" | "pt" | "de" | "zh-CN" | "hi" | "ru" | "id"
  | "ja" | "ko" | "fr" | "ar" | "it" | "tr";

export const IDIOMAS: readonly Idioma[] = [
  "en", "es", "pt", "de", "zh-CN", "hi", "ru", "id", "ja", "ko", "fr", "ar", "it", "tr",
];
export const IDIOMA_POR_DEFECTO: Idioma = "en";

import { EN, VELO_NUCLEO_EN } from "./en";
import { ES } from "./es";
import { PT, VELO_NUCLEO_PT } from "./pt";
import { DE, VELO_NUCLEO_DE } from "./de";
import { ZH_CN, VELO_NUCLEO_ZH_CN } from "./zh-CN";
import { HI, VELO_NUCLEO_HI } from "./hi";
import { RU, VELO_NUCLEO_RU } from "./ru";
import { ID, VELO_NUCLEO_ID } from "./id";
import { JA, VELO_NUCLEO_JA } from "./ja";
import { KO, VELO_NUCLEO_KO } from "./ko";
import { FR, VELO_NUCLEO_FR } from "./fr";
import { AR, VELO_NUCLEO_AR } from "./ar";
import { IT, VELO_NUCLEO_IT } from "./it";
import { TR, VELO_NUCLEO_TR } from "./tr";
import type { EtiquetaVelo, Textos } from "./textos";
import { MOTIVOS_DIVERGENCIA, type MotivoDivergencia } from "../engine/analysis/motivosDivergencia";

// El contrato se reexporta desde aquí: `import { t, type Textos } from "../i18n"` sigue
// siendo la única puerta del módulo, y quien solo consume textos no necesita saber que
// las tablas viven en un archivo por idioma.
export type { EtiquetaVelo, Textos } from "./textos";

// Fábricas y no tablas: las catorce ya construidas costaban unos 20 ms en cada arranque de Obsidian.
const RECURSOS: Record<Idioma, () => Textos> = {
  en: EN, es: ES, pt: PT, de: DE, "zh-CN": ZH_CN, hi: HI, ru: RU, id: ID,
  ja: JA, ko: KO, fr: FR, ar: AR, it: IT, tr: TR,
};
const VELOS: Record<Exclude<Idioma, "es">, Record<string, EtiquetaVelo>> = {
  en: VELO_NUCLEO_EN, pt: VELO_NUCLEO_PT, de: VELO_NUCLEO_DE,
  "zh-CN": VELO_NUCLEO_ZH_CN, hi: VELO_NUCLEO_HI,
  ru: VELO_NUCLEO_RU, id: VELO_NUCLEO_ID,
  ja: VELO_NUCLEO_JA, ko: VELO_NUCLEO_KO, fr: VELO_NUCLEO_FR,
  ar: VELO_NUCLEO_AR, it: VELO_NUCLEO_IT, tr: VELO_NUCLEO_TR,
};

let idiomaActual: Idioma = IDIOMA_POR_DEFECTO;
const construidos = new Map<Idioma, Textos>();
const MOTIVO_POR_TEXTO = new Map(
  Object.entries(MOTIVOS_DIVERGENCIA).map(([clave, texto]) => [texto as string, clave as MotivoDivergencia]));

/**
 * El idioma del plugin que corresponde a unos códigos (`es-MX`, `pt-BR`, `zh`), en orden de
 * preferencia: gana el primero que LMath tenga. El chino tradicional no cuenta como `zh-CN`.
 */
export function idiomaDeCodigos(codigos: readonly string[]): Idioma {
  for (const codigo of codigos) {
    const [base, ...resto] = codigo.toLowerCase().split(/[-_]/);
    if (base === "zh") {
      if (!resto.some((r) => r === "tw" || r === "hk" || r === "mo" || r === "hant")) return "zh-CN";
      continue;
    }
    const idioma = IDIOMAS.find((i) => i === base);
    if (idioma) return idioma;
  }
  return IDIOMA_POR_DEFECTO;
}

/** Fija el idioma activo (validado; un valor desconocido cae al idioma por defecto). */
export function fijarIdioma(id: string | undefined): void {
  idiomaActual = (IDIOMAS as readonly string[]).includes(id ?? "")
    ? (id as Idioma)
    : IDIOMA_POR_DEFECTO;
}

/** Idioma activo. */
export function idiomaActivo(): Idioma {
  return idiomaActual;
}

/** Textos del idioma activo. Uso: `t().botones.acercar`, `t().solucion.yMas(3)`. */
export function t(): Textos {
  let textos = construidos.get(idiomaActual);
  if (!textos) construidos.set(idiomaActual, textos = RECURSOS[idiomaActual]());
  return textos;
}

/**
 * Localiza una etiqueta de velo PRODUCIDA POR EL NÚCLEO (español canónico) al idioma
 * activo. En español se devuelve intacta; en los demás idiomas se busca su traducción por
 * el texto canónico y, si no está mapeada, se conserva el original (nunca rompe el render).
 */
export function localizarVelo(velo: EtiquetaVelo): EtiquetaVelo {
  if (idiomaActual === "es") return velo;
  const traducida = VELOS[idiomaActual][velo.etiqueta] ?? velo;
  // El detalle genérico de la etiqueta no vale cuando el host ha dicho por qué diverge.
  const motivo = MOTIVO_POR_TEXTO.get(velo.detalle);
  return motivo ? { etiqueta: traducida.etiqueta, detalle: t().velo.motivosDivergencia[motivo] } : traducida;
}
