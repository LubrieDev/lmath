// Las fórmulas y los rótulos dentro del PNG exportado: el plano sale del lienzo, pero lo escrito con
// MathJax es HTML.
//
// MathJax compone en HTML+CSS, que un lienzo no dibuja: se mete en un SVG (`foreignObject`) con
// sus reglas y fuentes DENTRO —un SVG cargado como imagen no ve el documento ni pide ficheros—.

import { finishRenderMath, loadMathJax, renderMath } from "obsidian";
import { URI_FLUVENT } from "../fuentes";
import { conLimitesDebajo } from "./limitesDebajo";

const ESPERA_FUENTES_MS = 60;

export interface Dibujo {
  readonly imagen: HTMLImageElement;
  readonly ancho: number;
  readonly alto: number;
}

const fuentes = new Map<string, Promise<string>>();

function comoDataUrl(url: string): Promise<string> {
  let pedida = fuentes.get(url);
  if (!pedida) {
    pedida = fetch(url).then(async (respuesta) => {
      if (!respuesta.ok) throw new Error(`No se pudo leer la fuente ${url}`);
      const datos = await respuesta.blob();
      return new Promise<string>((listo, fallo) => {
        const lector = new FileReader();
        lector.onload = () => listo(lector.result as string);
        lector.onerror = () => fallo(new Error(`No se pudo leer la fuente ${url}`));
        lector.readAsDataURL(datos);
      });
    });
    pedida.catch(() => fuentes.delete(url));
    fuentes.set(url, pedida);
  }
  return pedida;
}

const sinComillas = (familia: string): string => familia.trim().replace(/^["']|["']$/g, "");

/** Las reglas de MathJax, con las fuentes que usa `nodo` incrustadas y las demás fuera. */
async function hojaDe(doc: Document, nodo: HTMLElement): Promise<string> {
  const hoja = (doc.getElementById("MJX-CHTML-styles") as HTMLStyleElement | null)?.sheet;
  if (!hoja) throw new Error("No está la hoja de estilos de MathJax");
  const usadas = new Set<string>();
  for (const el of [nodo, ...Array.from(nodo.querySelectorAll("*"))]) {
    for (const antes of [undefined, "::before"]) {
      doc.defaultView!.getComputedStyle(el, antes).fontFamily.split(",")
        .forEach((f) => usadas.add(sinComillas(f)));
    }
  }
  const reglas = await Promise.all(Array.from(hoja.cssRules).map(async (regla) => {
    // 5 = CSSRule.FONT_FACE_RULE
    if (regla.type !== 5) return regla.cssText;
    const estilo = (regla as CSSFontFaceRule).style;
    const familia = sinComillas(estilo.getPropertyValue("font-family"));
    const url = /url\(["']?([^"')]+)["']?\)/.exec(estilo.getPropertyValue("src"))?.[1];
    if (!url || !usadas.has(familia)) return "";
    const datos = await comoDataUrl(new URL(url, doc.baseURI).href);
    return `@font-face{font-family:"${familia}";src:url("${datos}")}`;
  }));
  return reglas.join("\n");
}

/**
 * `decode()` no espera a las fuentes de dentro del SVG: se cargan al pintarlo por primera vez y,
 * mientras tanto, sus glifos salen INVISIBLES (una llave, unos corchetes o la fórmula entera).
 * Se pinta en un lienzo de prueba hasta que el resultado lleva dos esperas sin cambiar.
 */
async function asentar(imagen: HTMLImageElement, ancho: number, alto: number): Promise<void> {
  const prueba = createEl("canvas");
  prueba.width = ancho;
  prueba.height = alto;
  const ctx = prueba.getContext("2d")!;
  const pintado = (): string => {
    ctx.clearRect(0, 0, ancho, alto);
    ctx.drawImage(imagen, 0, 0, ancho, alto);
    return prueba.toDataURL();
  };
  let anterior = pintado();
  for (let intento = 0, iguales = 0; intento < 20 && iguales < 2; intento++) {
    await new Promise((listo) => window.setTimeout(listo, ESPERA_FUENTES_MS));
    const ahora = pintado();
    iguales = ahora === anterior ? iguales + 1 : 0;
    anterior = ahora;
  }
}

async function comoImagen(html: string, css: string, ancho: number, alto: number, escala: number): Promise<HTMLImageElement> {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho * escala}" height="${alto * escala}" ` +
    `viewBox="0 0 ${ancho} ${alto}"><foreignObject width="${ancho}" height="${alto}">` +
    `<div xmlns="http://www.w3.org/1999/xhtml"><style><![CDATA[${css}]]></style>${html}</div></foreignObject></svg>`;
  const imagen = new Image();
  // `data:` y no `blob:`: con un blob, Chromium da el lienzo por contaminado y no deja leerlo.
  imagen.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await imagen.decode();
  await asentar(imagen, ancho, alto);
  return imagen;
}

/** Una fórmula como imagen, nítida a `escala` píxeles por píxel de pantalla. */
export async function dibujarFormula(doc: Document, latex: string, color: string, cuerpo: number, escala: number): Promise<Dibujo> {
  await loadMathJax();
  const caja = doc.body.createDiv();
  caja.setCssStyles({
    position: "fixed", left: "-100000px", top: "0", width: "max-content",
    fontSize: `${cuerpo}px`, lineHeight: "normal", color,
  });
  try {
    const nodo = renderMath(conLimitesDebajo(latex), true);
    caja.appendChild(nodo);
    await finishRenderMath();
    nodo.setCssStyles({ margin: "0", padding: "2px 0" });
    // El primer repaso del layout es el que pide las fuentes; después se mide de verdad.
    nodo.getBoundingClientRect();
    await doc.fonts.ready;
    const medida = caja.getBoundingClientRect(), ancho = Math.ceil(medida.width), alto = Math.ceil(medida.height);
    const html = `<div style="font-size:${cuerpo}px;line-height:normal;color:${color}">${new XMLSerializer().serializeToString(nodo)}</div>`;
    return { imagen: await comoImagen(html, await hojaDe(doc, nodo), ancho, alto, escala), ancho, alto };
  } finally {
    caja.remove();
  }
}

/** Un rótulo del plano tal como estaba al retratarlo: su HTML y dónde tenía el centro. */
export interface RotuloRetratado { readonly html: string; readonly nodo: HTMLElement; readonly x: number; readonly y: number; readonly color: string; readonly cuerpo: string }

/** Todos los rótulos en una sola imagen del tamaño del plano. */
export async function dibujarRotulos(doc: Document, rotulos: readonly RotuloRetratado[], ancho: number, alto: number, escala: number): Promise<HTMLImageElement | null> {
  if (!rotulos.length) return null;
  const hojas = await Promise.all(rotulos.map(({ nodo }) => hojaDe(doc, nodo)));
  const css = [...new Set(hojas.flatMap((h) => h.split("\n")))].join("\n") +
    `\n@font-face{font-family:"Fluvent Sans Serif";font-weight:400 700;src:url("${URI_FLUVENT}")}`;
  const html = rotulos.map((r) =>
    `<div style="position:absolute;left:${r.x}px;top:${r.y}px;transform:translate(-50%,-50%);white-space:nowrap;line-height:1;` +
    `font-family:'Fluvent Sans Serif',sans-serif;font-size:${r.cuerpo};color:${r.color}">${r.html}</div>`).join("");
  return comoImagen(`<div style="position:relative;width:${ancho}px;height:${alto}px">${html}</div>`, css, ancho, alto, escala);
}
