// La fórmula dentro del PNG exportado: el PNG sale del lienzo y la fórmula es HTML del panel, así
// que se compone una franja encima del plano (encima para no tapar curvas).
//
// MathJax compone en HTML+CSS, que un lienzo no dibuja: se mete en un SVG (`foreignObject`) con
// sus reglas y fuentes DENTRO —un SVG cargado como imagen no ve el documento ni pide ficheros—.

import { finishRenderMath, loadMathJax, renderMath } from "obsidian";

/** Cuerpo de la fórmula y márgenes de la franja, en píxeles de pantalla. */
const CUERPO_PX = 18;
const MARGEN_PX = 12;
const HUECO_PX = 8;
const ESPERA_FUENTES_MS = 60;

interface Dibujo {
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

/** Una fórmula como imagen, nítida a `escala` píxeles por píxel de pantalla. */
async function dibujar(doc: Document, latex: string, color: string, escala: number): Promise<Dibujo> {
  const caja = doc.body.createDiv();
  caja.setCssStyles({
    position: "fixed", left: "-100000px", top: "0", width: "max-content",
    fontSize: `${CUERPO_PX}px`, lineHeight: "normal", color,
  });
  try {
    const nodo = renderMath(latex, true);
    caja.appendChild(nodo);
    await finishRenderMath();
    nodo.setCssStyles({ margin: "0", padding: "4px" });
    // El primer repaso del layout es el que pide las fuentes; después se mide de verdad.
    nodo.getBoundingClientRect();
    await doc.fonts.ready;
    const medida = caja.getBoundingClientRect();
    const ancho = Math.ceil(medida.width);
    const alto = Math.ceil(medida.height);
    const css = await hojaDe(doc, nodo);
    const html = new XMLSerializer().serializeToString(nodo);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho * escala}" height="${alto * escala}" ` +
      `viewBox="0 0 ${ancho} ${alto}"><foreignObject width="${ancho}" height="${alto}">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" style="font-size:${CUERPO_PX}px;line-height:normal;color:${color}">` +
      `<style><![CDATA[${css}]]></style>${html}</div></foreignObject></svg>`;
    const imagen = new Image();
    // `data:` y no `blob:`: con un blob, Chromium da el lienzo por contaminado y no deja leerlo.
    imagen.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await imagen.decode();
    await asentar(imagen, ancho, alto);
    return { imagen, ancho, alto };
  } finally {
    caja.remove();
  }
}

/**
 * Devuelve `plano` con las `formulas` en una franja superior, del mismo fondo. Una fórmula más
 * ancha que el plano se encoge hasta caber.
 */
export async function anteponerFormulas(
  plano: HTMLCanvasElement,
  entrada: readonly string[],
  estilo: { readonly doc: Document; readonly fondo: string; readonly color: string; readonly escala: number },
): Promise<HTMLCanvasElement> {
  const formulas = entrada.filter((f) => f.trim());
  if (!formulas.length) return plano;
  const { doc, fondo, color, escala } = estilo;
  await loadMathJax();
  const dibujos: Dibujo[] = [];
  for (const latex of formulas) dibujos.push(await dibujar(doc, latex, color, escala));

  const sitio = plano.width / escala - 2 * MARGEN_PX;
  const medidas = dibujos.map((d) => {
    const factor = Math.min(1, sitio / d.ancho);
    return { ancho: d.ancho * factor * escala, alto: d.alto * factor * escala };
  });
  const franja = Math.ceil(
    medidas.reduce((suma, m) => suma + m.alto, 0) +
    (2 * MARGEN_PX + HUECO_PX * (medidas.length - 1)) * escala);

  const salida = createEl("canvas");
  salida.width = plano.width;
  salida.height = plano.height + franja;
  const ctx = salida.getContext("2d")!;
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, salida.width, salida.height);
  let y = MARGEN_PX * escala;
  dibujos.forEach((d, i) => {
    const { ancho, alto } = medidas[i];
    ctx.drawImage(d.imagen, (salida.width - ancho) / 2, y, ancho, alto);
    y += alto + HUECO_PX * escala;
  });
  ctx.drawImage(plano, 0, franja);
  // Si el motor diera el lienzo por contaminado, que falle AQUÍ y no al convertirlo en PNG.
  ctx.getImageData(0, 0, 1, 1);
  return salida;
}
