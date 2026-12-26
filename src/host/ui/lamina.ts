import type { PluginConAjustes } from "../ajustes";
import { dibujarFormula, dibujarRotulos, type Dibujo, type RotuloRetratado } from "./imagenFormula";
import { MARGEN, medirLamina, RELLENO, repartirFilas, type OpcionesLamina } from "./medidasLamina";
import type { Reparto } from "./reparto";

/** Una línea de lo que se escribe sobre el plano: una fórmula, su nombre y el color de su curva. */
export interface Renglon { readonly tex: string | null; readonly nombre?: string | null; readonly color?: string | null; /** Va sola en su fila. */ readonly aparte?: boolean }

/** Lo que un bloque ofrece para salir en una imagen. */
export interface Retratable {
  readonly plugin: PluginConAjustes;
  readonly ruta: string;
  readonly wrap: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly reparto: Reparto;
  /** Vuelve a medir el plano y lo pinta entero, sin esperar a otro fotograma. */
  readonly repintar: () => void;
  /** Se leen con el plano recién pintado, así que sus colores son los del tema de la imagen. */
  readonly renglones: () => readonly Renglon[];
  readonly parametros?: () => readonly string[];
  /** El bloque enseña ahora solo fórmulas: la imagen va sin plano. */
  readonly sinPlano?: () => boolean;
}

const RADIO_TARJETA = 14, RADIO_PLANO = 12, CUERPO = 17, CUERPO_PIE = 14, CUERPO_NOMBRE = 14;
const ALTO_TITULO = 36, HUECO_FILA = 8, HUECO_ENTRE = 26, HUECO_BLOQUE = 14;

interface Colores { readonly texto: string; readonly tenue: string; readonly borde: string; readonly plano: string; readonly tarjeta: string; readonly fondo: string }
interface Retrato {
  readonly lienzo: HTMLCanvasElement; readonly rotulos: readonly RotuloRetratado[]; readonly renglones: readonly Renglon[]; readonly parametros: readonly string[];
  readonly colores: Colores; readonly incompleto: boolean;
}

const raizDe = (r: Retratable): HTMLElement => r.wrap.closest<HTMLElement>(".lmath-container") ?? r.wrap;

/** Los colores que tendría el bloque con el tema pedido, ya calculados. */
function leerColores(r: Retratable, fondo: OpcionesLamina["fondo"]): Colores {
  const vista = r.wrap.win, capa = r.wrap.createDiv();
  const leer = (token: string): string => {
    const s = capa.createSpan();
    s.style.color = `var(${token})`;
    return vista.getComputedStyle(s).color;
  };
  const colores = {
    texto: leer("--lmath-texto"), tenue: leer("--lmath-texto-tenue"), borde: leer("--lmath-borde"), tarjeta: leer("--lmath-lamina-tarjeta"),
    plano: vista.getComputedStyle(r.wrap).backgroundColor, fondo: leer(`--lmath-lamina-${fondo === "transparente" ? "neutro" : fondo}`),
  };
  capa.remove();
  return colores;
}

/**
 * Pinta el plano al tamaño, la densidad y el tema de la imagen, lo copia y lo deja como estaba. No
 * cede el hilo, así que en pantalla no se ve; fuera del flujo, la nota tampoco se desplaza.
 */
function retratar(r: Retratable, o: OpcionesLamina, ancho: number, alto: number, densidad: number): Retrato {
  const { wrap, canvas, reparto } = r, raiz = raizDe(r), estilo = wrap.style.cssText, altoRaiz = raiz.style.minHeight;
  try {
    raiz.style.minHeight = `${raiz.offsetHeight}px`;
    if (o.tema !== "nota") raiz.addClass(`lmath-tema-${o.tema}`);
    wrap.style.cssText = `${estilo}; transition:none; position:fixed; left:0; top:0; margin:0; border:0; flex:none; ` +
      `width:${ancho}px; min-width:0; max-width:none; height:${alto}px; --lmath-trig-pie:0px;`;
    reparto.densidad = densidad;
    r.repintar();
    const lienzo = createEl("canvas");
    lienzo.width = canvas.width;
    lienzo.height = canvas.height;
    lienzo.getContext("2d")!.drawImage(canvas, 0, 0);
    const caja = wrap.getBoundingClientRect(), nodos = Array.from(wrap.querySelectorAll<HTMLElement>(
      ".lmath-rotulos:not(.lmath-oculto) .lmath-rotulo:not(.lmath-oculto), .lmath-solucion-recta > *"));
    const serie = new XMLSerializer();
    const rotulos = nodos.map((nodo): RotuloRetratado => {
      const c = nodo.getBoundingClientRect(), e = wrap.win.getComputedStyle(nodo);
      return {
        nodo, html: Array.from(nodo.childNodes, (h) => serie.serializeToString(h)).join(""),
        x: c.x + c.width / 2 - caja.x, y: c.y + c.height / 2 - caja.y, color: e.color, cuerpo: e.fontSize,
      };
    });
    return {
      lienzo, rotulos: rotulos.filter(({ html }) => html), renglones: r.renglones(), parametros: r.parametros?.() ?? [],
      colores: leerColores(r, o.fondo), incompleto: rotulos.some(({ html }) => !html),
    };
  } finally {
    delete reparto.densidad;
    raiz.removeClass("lmath-tema-claro", "lmath-tema-oscuro");
    wrap.style.cssText = `${estilo}; transition:none;`;
    r.repintar();
    raiz.style.minHeight = altoRaiz;
    void wrap.offsetHeight;
    wrap.style.cssText = estilo;
  }
}

/** Compone la lámina: título, fórmulas, plano y parámetros sobre una tarjeta. */
export class Lamina {
  private readonly formulas = new Map<string, Promise<Dibujo>>();

  constructor(private readonly r: Retratable) {}

  private formula(tex: string, color: string, cuerpo: number, escala: number): Promise<Dibujo> {
    const clave = [tex, color, cuerpo, escala].join("|");
    let d = this.formulas.get(clave);
    if (!d) {
      d = dibujarFormula(this.r.wrap.doc, tex, color, cuerpo, escala);
      d.catch(() => this.formulas.delete(clave));
      this.formulas.set(clave, d);
    }
    return d;
  }

  async componer(o: OpcionesLamina, escala = o.escala): Promise<HTMLCanvasElement> {
    const { r } = this, doc = r.wrap.doc, titulo = o.titulo.trim();
    if (!r.wrap.isConnected) throw new Error("El bloque ya no está en la nota");
    await Promise.all(['500 28px "Fluvent Serif"', '400 14px "Fluvent Sans Serif"'].map((f) => doc.fonts.load(f)));
    const planoAhora = { ancho: r.wrap.clientWidth, alto: r.wrap.clientHeight };
    let previo = retratar(r, o, planoAhora.ancho, planoAhora.alto, escala);

    const { colores } = previo, lapiz = createEl("canvas").getContext("2d")!;
    const letraNombre = `400 ${CUERPO_NOMBRE}px "Fluvent Sans Serif", sans-serif`;
    interface Pieza { readonly dibujo: Dibujo | null; readonly nombre: string; readonly anchoNombre: number; readonly color: string | null; readonly ancho: number; readonly alto: number; readonly aparte: boolean }
    const pieza = async ({ tex, nombre, color, aparte = false }: Renglon, tinta: string, cuerpo: number): Promise<Pieza> => {
      const dibujo = tex ? await this.formula(tex, tinta, cuerpo, escala) : null;
      lapiz.font = letraNombre;
      const anchoNombre = nombre ? Math.ceil(lapiz.measureText(nombre).width) : 0;
      return {
        dibujo, nombre: nombre ?? "", anchoNombre, color: color ?? null, aparte, alto: Math.max(dibujo?.alto ?? 0, nombre ? 20 : 0),
        ancho: (color ? 16 : 0) + anchoNombre + (nombre && dibujo ? 8 : 0) + (dibujo?.ancho ?? 0),
      };
    };
    const sinPlano = r.sinPlano?.() ?? false;
    const [arriba, pie] = o.formula || sinPlano ? await Promise.all([
      Promise.all(previo.renglones.filter((x) => x.tex || x.nombre).map((x) => pieza(x, colores.texto, CUERPO))),
      Promise.all(previo.parametros.map((tex) => pieza({ tex }, colores.tenue, CUERPO_PIE))),
    ]) : [[], []];
    const filasDe = (piezas: readonly Pieza[], sitio: number) => repartirFilas(piezas.map((p) => p.aparte ? Infinity : p.ancho), sitio, HUECO_ENTRE)
      .map((ids) => ({ piezas: ids.map((i) => piezas[i]), alto: Math.max(...ids.map((i) => piezas[i].alto * Math.min(1, sitio / piezas[i].ancho))) }));
    const altoFilas = (filas: readonly { alto: number }[]) => filas.length ? filas.reduce((s, f) => s + f.alto, 0) + HUECO_FILA * (filas.length - 1) + HUECO_BLOQUE : 0;
    const resto = (sitio: number) => (titulo ? ALTO_TITULO + (arriba.length ? HUECO_FILA : HUECO_BLOQUE) : 0) + altoFilas(filasDe(arriba, sitio)) + altoFilas(filasDe(pie, sitio));

    const margen = o.fondo === "transparente" ? 0 : MARGEN;
    const m = medirLamina(o.proporcion, margen, planoAhora, resto, sinPlano);
    if (!sinPlano && (m.planoAncho !== planoAhora.ancho || m.planoAlto !== planoAhora.alto)) previo = retratar(r, o, m.planoAncho, m.planoAlto, escala);
    // Un rótulo que nace con este encuadre tarda un momento en componerse.
    for (let i = 0; i < 5 && previo.incompleto && !sinPlano; i++) { await sleep(60); previo = retratar(r, o, m.planoAncho, m.planoAlto, escala); }
    const rotulos = sinPlano ? null : await dibujarRotulos(doc, previo.rotulos, m.planoAncho, m.planoAlto, escala);

    const salida = createEl("canvas");
    salida.width = Math.round(m.ancho * escala);
    salida.height = Math.round(m.alto * escala);
    const c = salida.getContext("2d")!;
    c.scale(escala, escala);
    if (margen) { c.fillStyle = colores.fondo; c.fillRect(0, 0, m.ancho, m.alto); }
    const caja = (x: number, y: number, w: number, h: number, radio: number) => { c.beginPath(); c.roundRect(x, y, w, h, radio); };
    caja(margen, margen, m.ancho - 2 * margen, m.alto - 2 * margen, RADIO_TARJETA);
    c.fillStyle = colores.tarjeta;
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = colores.borde;
    caja(margen + 0.5, margen + 0.5, m.ancho - 2 * margen - 1, m.alto - 2 * margen - 1, RADIO_TARJETA - 0.5);
    c.stroke();

    const x0 = margen + RELLENO, sitio = m.planoAncho;
    let y = margen + RELLENO + (sinPlano ? m.planoAlto / 2 : 0);
    c.textBaseline = "middle";
    if (titulo) {
      c.font = '500 28px "Fluvent Serif", Georgia, serif';
      c.fillStyle = colores.texto;
      const alReves = /^[^\p{L}]*[\u0590-\u08ff]/u.test(titulo);
      c.direction = alReves ? "rtl" : "ltr";
      c.textAlign = alReves ? "right" : "left";
      c.fillText(titulo, alReves ? x0 + sitio : x0, y + ALTO_TITULO / 2, sitio);
      c.direction = "ltr";
      c.textAlign = "left";
      y += ALTO_TITULO + (arriba.length ? HUECO_FILA : HUECO_BLOQUE);
    }
    const pintarFilas = (piezas: readonly Pieza[]) => {
      const filas = filasDe(piezas, sitio);
      filas.forEach((fila, i) => {
        let x = x0;
        for (const p of fila.piezas) {
          const centro = y + fila.alto / 2;
          let dentro = x;
          if (p.color) { c.fillStyle = p.color; c.beginPath(); c.arc(x + 4, centro, 4, 0, 2 * Math.PI); c.fill(); dentro += 16; }
          if (p.nombre) { c.font = letraNombre; c.fillStyle = colores.tenue; c.fillText(p.nombre, dentro, centro); dentro += p.anchoNombre + 8; }
          if (p.dibujo) {
            const factor = Math.min(1, (x0 + sitio - dentro) / p.dibujo.ancho), w = p.dibujo.ancho * factor, h = p.dibujo.alto * factor;
            c.drawImage(p.dibujo.imagen, dentro, centro - h / 2, w, h);
          }
          x += p.ancho + HUECO_ENTRE;
        }
        y += fila.alto + (i < filas.length - 1 ? HUECO_FILA : HUECO_BLOQUE);
      });
    };
    pintarFilas(arriba);
    if (sinPlano) {
      pintarFilas(pie);
      c.getImageData(0, 0, 1, 1);
      return salida;
    }

    c.save();
    caja(x0, y, m.planoAncho, m.planoAlto, RADIO_PLANO);
    c.clip();
    c.fillStyle = colores.plano;
    c.fillRect(x0, y, m.planoAncho, m.planoAlto);
    c.drawImage(previo.lienzo, x0, y, m.planoAncho, m.planoAlto);
    if (rotulos) c.drawImage(rotulos, x0, y, m.planoAncho, m.planoAlto);
    c.restore();
    caja(x0 + 0.5, y + 0.5, m.planoAncho - 1, m.planoAlto - 1, RADIO_PLANO - 0.5);
    c.stroke();
    y += m.planoAlto + HUECO_BLOQUE;
    pintarFilas(pie);
    // Si el motor diera el lienzo por contaminado, que falle AQUÍ y no al convertirlo en PNG.
    c.getImageData(0, 0, 1, 1);
    return salida;
  }
}
