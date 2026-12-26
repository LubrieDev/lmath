// El lienzo descarta en silencio `ctx.strokeStyle = "var(--x)"`, así que el host resuelve los
// tokens de `styles.css` contra el bloque y entrega al motor colores ya calculados.
//
//  • Con elementos sonda: el valor computado de una propiedad personalizada es su TEXTO
//    (`color-mix(…)`), no un color; puesto en `color`, el navegador lo calcula.
//  • En caché por bloque, invalidada con el tema o con `css-change`.
//  • Lo que no se pueda leer cae en `PLANO_OSCURO`/`PLANO_CLARO` campo a campo: un token mal
//    escrito estropea un color, no el plano.

import {
  PLANO_CLARO, PLANO_OSCURO, fijarPaletaPlano, type ColorRGBA, type PaletaPlano,
} from "../../engine/rendering/paleta";
import { esTemaOscuro } from "./reparto";

type CampoColor = Exclude<keyof PaletaPlano, "curvas" | "fuente" | "fuenteTrig">;

/** Los nombres de los tokens son API pública de los fragmentos CSS. */
const TOKENS: ReadonlyArray<readonly [CampoColor, string]> = [
  ["rejilla", "--lmath-plano-rejilla"],
  ["eje", "--lmath-plano-eje"],
  ["marca", "--lmath-plano-marca"],
  ["etiqueta", "--lmath-plano-etiqueta"],
  ["asintota", "--lmath-plano-asintota"],
  ["halo", "--lmath-plano-halo"],
  ["puntoNotable", "--lmath-plano-notable"],
  ["interseccion", "--lmath-plano-interseccion"],
  ["guiaCrosshair", "--lmath-plano-guia"],
  ["textoCrosshair", "--lmath-plano-texto-cursor"],
  ["anilloCarril", "--lmath-plano-carril"],
  ["rellenoPositivo", "--lmath-plano-relleno-positivo"],
  ["rellenoNegativo", "--lmath-plano-relleno-negativo"],
  ["tramaPositiva", "--lmath-plano-trama-positiva"],
  ["tramaNegativa", "--lmath-plano-trama-negativa"],
  ["bordeRegion", "--lmath-plano-borde-region"],
  ["trigCircunferencia", "--lmath-trig-circunferencia"],
  ["trigNotable", "--lmath-trig-notable"],
  ["trigRadio", "--lmath-trig-radio"],
  ["trigSeno", "--lmath-trig-seno"],
  ["trigCoseno", "--lmath-trig-coseno"],
  ["trigTangente", "--lmath-trig-tangente"],
];

/** Las seis curvas, en el orden de los sufijos de línea (blue, orange, green, purple, red, cyan). */
const TOKENS_CURVA = [1, 2, 3, 4, 5, 6].map((i) => `--lmath-curva-${i}`);

/**
 * Lee un color CALCULADO (`getComputedStyle(...).color`) y lo devuelve en [0..1]. Chromium lo
 * entrega como `rgb()`/`rgba()` si el color es sRGB "de toda la vida" y como
 * `color(srgb r g b / a)` cuando sale de un `color-mix` en srgb. Cualquier otra cosa (un
 * espacio de color que no sea srgb, un valor vacío) devuelve null y se usa el respaldo.
 */
export function leerColorCalculado(texto: string): ColorRGBA | null {
  const t = texto.trim();
  let m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(t);
  if (m) {
    return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255, alfa(m[4])];
  }
  m = /^color\(\s*srgb\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i.exec(t);
  if (m) {
    const c = (v: string) => Math.min(1, Math.max(0, Number(v)));
    return [c(m[1]), c(m[2]), c(m[3]), alfa(m[4])];
  }
  return null;
}

function alfa(v: string | undefined): number {
  if (v === undefined) return 1;
  const n = v.endsWith("%") ? Number(v.slice(0, -1)) / 100 : Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
}

export function aCadenaRGBA(c: ColorRGBA): string {
  const b = (v: number) => Math.round(v * 255);
  return `rgba(${b(c[0])}, ${b(c[1])}, ${b(c[2])}, ${Math.round(c[3] * 1000) / 1000})`;
}

/**
 * Limpia una lista de familias tal como sale de un token: `var(--font-monospace)` en Obsidian
 * se sustituye por `var(override), var(theme), var(default)`, y los que están vacíos dejan
 * comas sueltas (`, , "Source Code Pro", monospace`) que invalidan el `ctx.font` ENTERO —y el
 * lienzo lo descarta sin avisar—. Se quitan los huecos y, si no queda nada, el genérico.
 */
export function limpiarFamilias(texto: string, generico: string): string {
  const familias = texto.split(",").map((f) => f.trim()).filter((f) => f.length > 0);
  return familias.length ? familias.join(", ") : generico;
}

const TESTIGO = "--lmath-plano-rejilla";
const hayEstilos = (el: HTMLElement): boolean => !!el.doc.defaultView?.getComputedStyle(el).getPropertyValue(TESTIGO).trim();
const ESPERA_ESTILOS_MS = 5000;

/**
 * Obsidian inserta `styles.css` cuando `onload()` ya ha terminado. Un bloque montado antes se
 * mediría sin estilos y su plano tomaría el color del texto, así que los bloques esperan.
 */
export async function esperarEstilos(doc: Document): Promise<void> {
  const sonda = doc.body.createDiv({ cls: "lmath-container" });
  sonda.setCssStyles({ display: "none" });
  try {
    for (let ms = 0; ms < ESPERA_ESTILOS_MS && !hayEstilos(sonda); ms += 15) await sleep(15);
  } finally {
    sonda.remove();
  }
}

let generacion = 0;
export function invalidarPaletaCSS(): void {
  generacion++;
}

interface Entrada { readonly generacion: number; readonly oscuro: boolean; readonly paleta: PaletaPlano }
const cache = new WeakMap<HTMLElement, Entrada>();

/**
 * Instala la paleta del bloque al que pertenece `el` (el `wrap` del plano). Llamarlo en cada
 * pintado es barato: la lectura real solo ocurre la primera vez y tras un cambio de tema.
 */
export function aplicarPaletaPlano(el: HTMLElement): void {
  const oscuro = el.doc?.body ? esTemaOscuro(el) : true;
  // Sin montar en el documento no hay estilos que leer: se pinta con el respaldo y NO se
  // guarda, para que el primer pintado ya montado lea los tokens de verdad.
  if (!el.isConnected) {
    fijarPaletaPlano(oscuro ? PLANO_OSCURO : PLANO_CLARO);
    return;
  }
  const previa = cache.get(el);
  if (previa && previa.generacion === generacion && previa.oscuro === oscuro) {
    fijarPaletaPlano(previa.paleta);
    return;
  }
  if (!hayEstilos(el)) {
    fijarPaletaPlano(oscuro ? PLANO_OSCURO : PLANO_CLARO);
    return;
  }
  const paleta = leerPaleta(el, oscuro);
  cache.set(el, { generacion, oscuro, paleta });
  fijarPaletaPlano(paleta);
}

function leerPaleta(el: HTMLElement, oscuro: boolean): PaletaPlano {
  const base = oscuro ? PLANO_OSCURO : PLANO_CLARO;
  const vista = el.doc?.defaultView;
  if (!vista) return base;

  // Una sonda por token, montadas todas de una vez: así el navegador recalcula estilos UNA
  // vez en vez de una por color. Invisibles y fuera del flujo; se retiran al acabar.
  const capa = el.createDiv();
  capa.setCssStyles({ position: "absolute", width: "0", height: "0", overflow: "hidden", visibility: "hidden" });
  const nombres = [...TOKENS.map(([, token]) => token), ...TOKENS_CURVA];
  const sondas = nombres.map((token) => {
    const s = capa.createSpan();
    s.style.color = `var(${token})`;
    return s;
  });
  const leidos = sondas.map((s) => leerColorCalculado(vista.getComputedStyle(s).color));
  const estilo = vista.getComputedStyle(el);
  const fuente = fuenteValida(el, limpiarFamilias(estilo.getPropertyValue("--lmath-plano-fuente"), base.fuente), base.fuente);
  const fuenteTrig = fuenteValida(el, limpiarFamilias(estilo.getPropertyValue("--lmath-trig-fuente"), base.fuenteTrig), base.fuenteTrig);
  capa.remove();

  const colores: Partial<Record<CampoColor, string>> = {};
  TOKENS.forEach(([campo], i) => {
    const c = leidos[i];
    colores[campo] = c ? aCadenaRGBA(c) : base[campo];
  });
  const curvas = TOKENS_CURVA.map((_, i) => leidos[TOKENS.length + i] ?? base.curvas[i]);
  return { ...base, ...colores, curvas, fuente, fuenteTrig };
}

/** ¿El lienzo acepta `11px <familia>`? Si no, el genérico: un `ctx.font` inválido se ignora. */
function fuenteValida(el: HTMLElement, familias: string, generico: string): string {
  if (familias === generico) return generico;
  const ctx = el.doc.createElement("canvas").getContext("2d");
  if (!ctx) return generico;
  ctx.font = "11px __lmath_centinela__";
  const antes = ctx.font;
  ctx.font = `11px ${familias}`;
  return ctx.font !== antes ? familias : generico;
}
