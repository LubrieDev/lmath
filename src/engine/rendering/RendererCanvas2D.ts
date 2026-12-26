// RendererCanvas2D (consumidor PURO de Geometria)
//
// Solo conoce `Rama`, `Geometria`, `Estilo` y `Viewport`: no sabe si la geometría vino de una
// explícita, una implícita o lo que sea. Mapea mundo→pantalla con las utilidades compartidas y
// traza cada polilínea. Nada de matemática de curvas aquí.

import type { Geometria, Estilo, Viewport, Punto } from "../contracts";
import { aPantallaX, aPantallaY } from "../scene/viewport-utils";
import type { Marca } from "../scene/marcas";
import { paletaPlano, colorCurva, PLANO_OSCURO, css } from "./paleta";

export interface ItemDibujo {
  readonly geometria: Geometria;
  readonly estilo: Estilo;
}

/**
 * Color con el que se pinta un `Estilo`: si declara `rol` (índice de ecuación) se resuelve
 * contra la paleta ACTIVA, para que un cambio de tema se aplique con un repintado y sin
 * reconstruir la escena; si no lo declara, el color fijo que traiga.
 */
const colorDe = (e: Estilo): readonly [number, number, number, number] =>
  e.rol !== undefined ? colorCurva(e.rol) : e.color;


// Recorte visual en píxeles (mismo criterio que `dibujar`): Canvas2D no maneja
// coordenadas astronómicas (cerca de un polo la Y se dispara). Módulo-nivel para
// compartirlo entre el trazo de ramas y el relleno de la región de integral.
const LIM_PX = 1e6;
const clampPx = (v: number): number => (v < -LIM_PX ? -LIM_PX : v > LIM_PX ? LIM_PX : v);

// Tintes del RELLENO de la integral definida (_integral). Dos colores fijos para que
// el ÁREA CON SIGNO se lea de un vistazo, independientemente del color de la curva: frío
// sobre el eje (f>0), cálido bajo el eje (f<0). Translúcidos para no tapar rejilla ni curva.
export const RELLENO_POSITIVO = PLANO_OSCURO.rellenoPositivo;
export const RELLENO_NEGATIVO = PLANO_OSCURO.rellenoNegativo;

// Tramado DIAGONAL sobre el relleno (estilo libro de cálculo): hace legible la región
// aunque el tinte translúcido se confunda con el fondo, sin taparla (trazo fino, SÓLIDO
// y translúcido, mismo frío/cálido que el relleno para conservar el signo).
export const TRAMA_POSITIVA = PLANO_OSCURO.tramaPositiva;
const TRAMA_PASO_PX = 12;      // separación entre diagonales

// Borde de la región: línea vertical del eje a la curva en cada extremo (x=a y x=b),
// para que los LÍMITES de integración se lean en el plano y no solo en el LaTeX. Azul
// de la familia del relleno pero sólido (el blanco deslumbraba sobre el tema oscuro).
export const BORDE_REGION = PLANO_OSCURO.bordeRegion;
const BORDE_GROSOR_PX = 2;

/** Una región ya troceada: polígonos `x0,y0,x1,y1…` en el mundo, todos con el mismo giro. */
export interface ZonaTrazada {
  readonly trozos: readonly Float64Array[];
  /** Índice de curva que le da color; `null` es la zona común a varias. */
  readonly rol: number | null;
  readonly opacidad: number;
}

export class RendererCanvas2D {
  constructor(private readonly ctx: CanvasRenderingContext2D) {}

  // Dibuja SOLO las ramas (capa intermedia). El fondo, la rejilla y los ejes los
  // pinta el Overlay (capa inferior); el crosshair va encima. No limpia el canvas:
  // el Overlay lo hizo al principio del frame.
  dibujar(items: readonly ItemDibujo[], vp: Viewport): void {
    const ctx = this.ctx;

    // La Rama lleva geometría REAL (sin recortar). El recorte visual es cosa del
    // renderer: se acota la coordenada de pantalla a un margen amplio fuera del
    // lienzo para que Canvas2D no maneje coordenadas astronómicas (p.ej. exp(x) o
    // cerca de un polo). El segmento sigue saliendo del lienzo casi vertical/horizontal,
    // como debe. Se acotan AMBOS ejes: una asíntota vertical dispara la Y (tan x), pero
    // una curva x=g(y) con polos (tan y+x=5) dispara la X a ~1e9 cerca del polo → sin
    // acotar la X, Canvas traza esos puntos como líneas que cruzan todo el lienzo.
    const clamp = clampPx;

    // Las ramas de cada geometría, con su estilo. Una sola maquinaria para todo.
    for (const { geometria, estilo } of items) {
      ctx.strokeStyle = css(colorDe(estilo));
      ctx.lineWidth = estilo.grosorPx;
      ctx.lineJoin = "round";
      // Trazo de la curva (`[dashed]`, `[dotted]`): solo se toca el contexto cuando la curva
      // lo pide, y se deshace al terminarla, porque el mismo contexto pinta después asíntotas,
      // regiones y marcadores. Una curva sin estilo se pinta exactamente como siempre.
      const discontinua = (estilo.guiones?.length ?? 0) > 0;
      if (discontinua) {
        ctx.setLineDash([...estilo.guiones!]);
        ctx.lineCap = estilo.redondeado ? "round" : "butt";
      }
      for (const rama of geometria.ramas) {
        const p = rama.puntos;
        if (p.length < 4) continue;
        ctx.beginPath();
        ctx.moveTo(clamp(aPantallaX(vp, p[0])), clamp(aPantallaY(vp, p[1])));
        for (let k = 2; k < p.length; k += 2) {
          ctx.lineTo(clamp(aPantallaX(vp, p[k])), clamp(aPantallaY(vp, p[k + 1])));
        }
        ctx.stroke();
      }
      if (discontinua) {
        ctx.setLineDash([]);
        ctx.lineCap = "butt";
      }
    }
  }

  // Tramado diagonal DENTRO del polígono recién trazado: `clip()` recorta al contorno
  // actual (el path sobrevive al fill) y se barren diagonales a 45° sobre todo el
  // lienzo — el clip descarta el resto y el coste es trivial a este tamaño.
  // La familia de diagonales xPx+yPx = c se ANCLA AL MUNDO (fase referida al origen):
  // así el rayado acompaña al pan de la cámara; anclado a la pantalla se quedaba
  // quieto y parecía deslizarse sobre la región al mover.
  private tramar(color: string, vp: Viewport): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    const fase = (aPantallaX(vp, 0) + aPantallaY(vp, 0)) % TRAMA_PASO_PX;
    const cMax = vp.anchoPx + vp.altoPx;
    ctx.beginPath();
    for (let c = fase - TRAMA_PASO_PX; c < cMax + TRAMA_PASO_PX; c += TRAMA_PASO_PX) {
      ctx.moveTo(c - vp.altoPx, vp.altoPx);
      ctx.lineTo(c, 0);
    }
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Los trozos van en un solo relleno a propósito: rellenados de uno en uno, el suavizado de sus
   * bordes compartidos dejaría costuras visibles.
   */
  dibujarZonas(zonas: readonly ZonaTrazada[], vp: Viewport): void {
    const ctx = this.ctx;
    for (const { trozos, rol, opacidad } of zonas) {
      if (trozos.length === 0) continue;
      ctx.save();
      ctx.beginPath();
      for (const p of trozos) {
        ctx.moveTo(aPantallaX(vp, p[0]), aPantallaY(vp, p[1]));
        for (let k = 2; k < p.length; k += 2) ctx.lineTo(aPantallaX(vp, p[k]), aPantallaY(vp, p[k + 1]));
        ctx.closePath();
      }
      const color = rol === null ? paletaPlano().interseccion : css(colorCurva(rol));
      ctx.globalAlpha = opacidad;
      ctx.fillStyle = color;
      ctx.fill();
      if (rol === null) {
        ctx.globalAlpha = 0.35;
        this.tramar(color, vp);
      }
      ctx.restore();
    }
  }

  // Relleno de la región bajo la curva de una integral definida (_integral), capa
  // ENTRE la rejilla/asíntotas y las ramas (el trazo de la curva queda encima). Recibe las
  // polilíneas YA recortadas a x∈[a,b] por `recortarRegion` (analysis). Cada polilínea se
  // parte en tramos de signo constante (corte en y=0) y se rellena hasta el eje con su
  // tinte: frío arriba (f>0), cálido abajo (f<0) → el ÁREA CON SIGNO es visible. Si el eje
  // y=0 queda fuera de vista, el relleno llega al borde del lienzo (sigue siendo "al eje").
  dibujarRegion(regiones: readonly Float64Array[], vp: Viewport): void {
    if (regiones.length === 0) return;
    const ctx = this.ctx;
    const ejeY = Math.max(0, Math.min(vp.altoPx, aPantallaY(vp, 0)));

    const tramar = (color: string) => this.tramar(color, vp);
    ctx.save();
    for (const poly of regiones) {
      let run: number[] = []; // [xPx,yPx, …] del tramo de signo constante actual
      let signo = 0;
      const rellenar = () => {
        if (run.length >= 4 && signo !== 0) {
          ctx.beginPath();
          ctx.moveTo(run[0], ejeY);
          for (let i = 0; i < run.length; i += 2) ctx.lineTo(run[i], run[i + 1]);
          ctx.lineTo(run[run.length - 2], ejeY);
          ctx.closePath();
          ctx.fillStyle = signo > 0 ? paletaPlano().rellenoPositivo : paletaPlano().rellenoNegativo;
          ctx.fill();
          tramar(signo > 0 ? paletaPlano().tramaPositiva : paletaPlano().tramaNegativa);
        }
        run = []; signo = 0;
      };
      let px = 0, py = 0, hay = false; // último vértice en MUNDO (para interpolar el cruce)
      for (let k = 0; k < poly.length; k += 2) {
        const x = poly[k], y = poly[k + 1];
        const s = y > 0 ? 1 : y < 0 ? -1 : 0;
        if (hay && s !== 0 && signo !== 0 && s !== signo) {
          // Cruce por y=0 entre (px,py) y (x,y): punto de corte en mundo (x donde y=0).
          const t = py / (py - y);
          const cortePx = clampPx(aPantallaX(vp, px + (x - px) * t));
          run.push(cortePx, ejeY);
          rellenar();
          run.push(cortePx, ejeY);
          signo = s;
        }
        if (s !== 0 && signo === 0) signo = s;
        run.push(clampPx(aPantallaX(vp, x)), clampPx(aPantallaY(vp, y)));
        px = x; py = y; hay = true;
      }
      rellenar();

      // Bordes de la región: en los EXTREMOS de la polilínea recortada (x=a y x=b, ya
      // interpolados por `recortarRegion`) una vertical clara del eje a la curva. Si el
      // extremo cae en y=0 (p.ej. a=0 en x²) el trazo degenera a un punto: invisible, bien.
      if (poly.length >= 4) {
        ctx.strokeStyle = paletaPlano().bordeRegion;
        ctx.lineWidth = BORDE_GROSOR_PX;
        for (const k of [0, poly.length - 2]) {
          const bx = clampPx(aPantallaX(vp, poly[k]));
          const by = clampPx(aPantallaY(vp, poly[k + 1]));
          ctx.beginPath();
          ctx.moveTo(bx, ejeY);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Asíntotas verticales y horizontales como líneas punteadas (estilo overlay).
  // Lee Geometria.asintotas; agnóstico de cómo se detectaron.
  dibujarAsintotas(items: readonly ItemDibujo[], vp: Viewport): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = paletaPlano().asintota;
    ctx.lineWidth = 1;
    for (const { geometria } of items) {
      for (const a of geometria.asintotas) {
        if (typeof a.valor !== "number") continue;
        if (a.tipo === "vertical") {
          const px = aPantallaX(vp, a.valor);
          if (px < 0 || px > vp.anchoPx) continue;
          ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, vp.altoPx); ctx.stroke();
        } else if (a.tipo === "horizontal") {
          const py = aPantallaY(vp, a.valor);
          if (py < 0 || py > vp.altoPx) continue;
          ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(vp.anchoPx, py); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Marcadores de puntos notables (anillo tenue + disco naranja). Radio en
  // píxeles → tamaño constante con el zoom. Lee Geometria.puntosNotables.
  dibujarPuntosNotables(items: readonly ItemDibujo[], vp: Viewport): void {
    const ctx = this.ctx;
    for (const { geometria } of items) {
      for (const pn of geometria.puntosNotables) {
        const px = aPantallaX(vp, pn.punto.x);
        const py = aPantallaY(vp, pn.punto.y);
        if (px < 0 || px > vp.anchoPx || py < 0 || py > vp.altoPx) continue;
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = paletaPlano().halo;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fillStyle = paletaPlano().puntoNotable;
        ctx.fill();
      }
    }
  }

  /** Puntos aislados y huecos: del color de su curva, porque son parte de ella. */
  dibujarPuntosSueltos(items: readonly ItemDibujo[], vp: Viewport): void {
    const ctx = this.ctx;
    for (const { geometria, estilo } of items) {
      for (const { punto, hueco } of geometria.puntosSueltos ?? []) {
        const px = aPantallaX(vp, punto.x), py = aPantallaY(vp, punto.y);
        if (px < 0 || px > vp.anchoPx || py < 0 || py > vp.altoPx) continue;
        const color = css(colorDe(estilo));
        if (hueco) { this.aro(px, py, color); continue; }
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
  }

  // Marcadores de intersección del sistema (anillo tenue + disco morado, el
  // COLOR_PUNTO_SOLUCION del _system original). Solo conoce Punto+Viewport.
  dibujarIntersecciones(puntos: readonly Punto[], vp: Viewport, hueco = false): void {
    const ctx = this.ctx;
    for (const p of puntos) {
      const px = aPantallaX(vp, p.x);
      const py = aPantallaY(vp, p.y);
      if (px < 0 || px > vp.anchoPx || py < 0 || py > vp.altoPx) continue;
      if (hueco) { this.aro(px, py, paletaPlano().interseccion); continue; }
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = paletaPlano().halo;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fillStyle = paletaPlano().interseccion;
      ctx.fill();
    }
  }

  private aro(px: number, py: number, color: string): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    // El fondo del plano es CSS: el hueco se borra del lienzo para dejarlo ver.
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.75;
    ctx.stroke();
  }

  dibujarMarcasFondo(marcas: readonly Marca[], vp: Viewport): void {
    const ctx = this.ctx;
    const X = (x: number) => clampPx(aPantallaX(vp, x)), Y = (y: number) => clampPx(aPantallaY(vp, y));
    const trazar = (x0: number, y0: number, x1: number, y1: number) => {
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    };
    ctx.save();
    for (const m of marcas) {
      if (m.tipo === "punto" || m.tipo === "etiqueta" || m.tipo === "dato") continue;
      if (m.tipo === "poligono") {
        ctx.beginPath();
        for (let i = 0; i < m.puntos.length; i += 2) ctx.lineTo(X(m.puntos[i]), Y(m.puntos[i + 1]));
        ctx.closePath();
        ctx.fillStyle = m.positivo ? paletaPlano().rellenoPositivo : paletaPlano().rellenoNegativo;
        ctx.fill();
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        ctx.strokeStyle = m.positivo ? paletaPlano().tramaPositiva : paletaPlano().tramaNegativa;
        ctx.stroke();
        continue;
      }
      ctx.strokeStyle = css(colorCurva(m.rol));
      ctx.lineCap = "butt";
      if (m.tipo === "recta") {
        ctx.lineWidth = m.grosorPx;
        ctx.setLineDash([...m.guiones]);
        if (m.redondeado) ctx.lineCap = "round";
        const [x0, x1] = vp.domX;
        trazar(X(x0), Y(m.y + m.pendiente * (x0 - m.x)), X(x1), Y(m.y + m.pendiente * (x1 - m.x)));
      } else if (m.tipo === "tallo") {
        ctx.lineWidth = 2;
        ctx.setLineDash([]);
        trazar(X(m.x), Y(0), X(m.x), Y(m.y));
      } else if (m.tipo === "trazo") {
        ctx.lineWidth = 1.25;
        ctx.setLineDash([...m.guiones]);
        ctx.beginPath();
        for (let i = 0; i < m.puntos.length; i += 2) ctx.lineTo(X(m.puntos[i]), Y(m.puntos[i + 1]));
        ctx.stroke();
      } else {
        ctx.lineWidth = 1.25;
        ctx.setLineDash([...(m.tipo === "vertical" && m.guiones || [5, 5])]);
        if (m.tipo === "vertical") trazar(X(m.x), 0, X(m.x), vp.altoPx);
        else trazar(0, Y(m.y), vp.anchoPx, Y(m.y));
      }
    }
    ctx.restore();
  }

  dibujarMarcasPunto(marcas: readonly Marca[], vp: Viewport): void {
    const ctx = this.ctx;
    ctx.save();
    this.dibujarEtiquetas(marcas.filter((m) => m.tipo === "etiqueta"), vp);
    for (const m of marcas) {
      if (m.tipo !== "punto" && m.tipo !== "dato") continue;
      const px = aPantallaX(vp, m.x), py = aPantallaY(vp, m.y);
      if (px < -5 || px > vp.anchoPx + 5 || py < -5 || py > vp.altoPx + 5) continue;
      if (m.tipo === "dato") {
        // El borde se borra del lienzo para que la curva que pasa por debajo no toque el punto.
        ctx.globalCompositeOperation = "destination-out";
        ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.beginPath(); ctx.arc(px, py, 3.75, 0, Math.PI * 2);
        ctx.fillStyle = paletaPlano().textoCrosshair; ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.arc(px, py, m.hueco ? 4 : 3, 0, Math.PI * 2);
      if (m.hueco) {
        // El fondo del plano es CSS: el hueco se borra del lienzo para dejarlo ver.
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "#000";
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = css(colorCurva(m.rol));
        ctx.lineWidth = 1.75;
        ctx.stroke();
      } else {
        ctx.fillStyle = css(colorCurva(m.rol));
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private dibujarEtiquetas(etiquetas: ReadonlyArray<Extract<Marca, { tipo: "etiqueta" }>>, vp: Viewport): void {
    const ctx = this.ctx;
    const ocupados: Array<readonly [number, number, number, number]> = [];
    ctx.font = `11px ${paletaPlano().fuente}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const { x, y, texto, lado, punto } of etiquetas) {
      const px = aPantallaX(vp, x), py = aPantallaY(vp, y);
      if (px < 0 || px > vp.anchoPx || py < 0 || py > vp.altoPx) continue;
      if (punto) {
        ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = paletaPlano().halo; ctx.fill();
        ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fillStyle = paletaPlano().puntoNotable; ctx.fill();
      }
      if (texto === "") continue;
      const w = ctx.measureText(texto).width / 2 + 4, h = 8;
      const cx = Math.max(w, Math.min(vp.anchoPx - w, px + (lado === "derecha" ? w + 5 : 0)));
      const cy = Math.max(h, Math.min(vp.altoPx - h, py + (lado === "arriba" ? -15 : lado === "abajo" ? 15 : 0)));
      if (ocupados.some(([x0, y0, x1, y1]) => cx - w < x1 && cx + w > x0 && cy - h < y1 && cy + h > y0)) continue;
      ocupados.push([cx - w, cy - h, cx + w, cy + h]);
      // El fondo del plano es CSS: el contorno se borra del lienzo para que la curva no cruce el texto.
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = 4;
      ctx.strokeText(texto, cx, cy);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = paletaPlano().textoCrosshair;
      ctx.fillText(texto, cx, cy);
    }
  }
}
