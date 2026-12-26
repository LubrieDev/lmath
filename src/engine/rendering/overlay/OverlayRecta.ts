// Fondo de una desigualdad de una variable: la recta numérica con su solución. Solo mira `domX`; las
// alturas son píxeles, así que desplazar el plano en vertical no la mueve.

import type { Viewport } from "../../contracts";
import type { FondoPlano } from "../../scene/Escena";
import { aPantallaX } from "../../scene/viewport-utils";
import { colorCurva, css, paletaPlano } from "../paleta";
import { generarMarcasPiCuadradas, UNIDADES_EJES_NUMERICAS, type UnidadesEjes } from "./graduacionPi";
import { etiquetasEje, generarMarcasAmbos, generarTicks } from "./Overlay";

export interface TramoRecta {
  readonly desde: number; readonly hasta: number;
  readonly cierraDesde: boolean; readonly cierraHasta: boolean;
}

export interface DibujoRecta {
  readonly solucion: readonly TramoRecta[];
  /** Cada cuánto se repite la solución. */
  readonly periodo: number | null;
  /** Lo que cumple cada desigualdad por separado. */
  readonly pistas: readonly (readonly TramoRecta[])[];
  readonly signos: { readonly cortes: readonly number[]; readonly entre: readonly (1 | -1 | 0 | null)[]; readonly validos: readonly boolean[] } | null;
}

/** A qué altura va el eje, en fracción del alto; el host escribe la solución debajo. */
export const ALTURA_EJE = 0.54;
const RADIO = 5.5, MARGEN_FLECHA = 8, PASO_PISTA = 15, MAX_VUELTAS = 60;

export class OverlayRecta implements FondoPlano {
  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly dibujo: DibujoRecta | null,
    private readonly unidades: UnidadesEjes = UNIDADES_EJES_NUMERICAS,
  ) {}

  dibujar(vp: Viewport): void {
    const { ctx, dibujo } = this, W = vp.anchoPx, y = Math.round(vp.altoPx * ALTURA_EJE), pal = paletaPlano();
    ctx.clearRect(0, 0, W, vp.altoPx);
    if (!dibujo) return;
    const solucion = this.repetir(dibujo.solucion, dibujo.periodo, vp);
    this.guias(dibujo, solucion, vp, y);
    this.eje(vp, y);
    dibujo.pistas.forEach((tramos, i) => {
      const alto = y - 26 - (dibujo.pistas.length - 1 - i) * PASO_PISTA;
      for (const t of this.repetir(tramos, dibujo.periodo, vp)) this.tramo(t, vp, alto, css(colorCurva(i)), 2.5, 3.5);
    });
    if (dibujo.signos) this.signos(dibujo.signos, vp, y - 24);
    const color = dibujo.pistas.length > 0 ? pal.interseccion : css(colorCurva(0));
    for (const t of solucion) this.tramo(t, vp, y, color, 5, RADIO);
  }

  private repetir(tramos: readonly TramoRecta[], p: number | null, vp: Viewport): readonly TramoRecta[] {
    if (p === null || tramos.length === 0) return tramos;
    const desde = Math.floor(vp.domX[0] / p) - 1, hasta = Math.ceil(vp.domX[1] / p) + 1;
    if (hasta - desde > MAX_VUELTAS) return [];
    return Array.from({ length: hasta - desde + 1 }, (_, i) => (desde + i) * p)
      .flatMap((d) => tramos.map((t) => ({ ...t, desde: t.desde + d, hasta: t.hasta + d })));
  }

  private eje(vp: Viewport, y: number): void {
    const { ctx } = this, W = vp.anchoPx, pal = paletaPlano(), { unidadEjes } = this.unidades;
    ctx.strokeStyle = pal.eje;
    ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    const numeros = unidadEjes === "numbers" ? generarTicks(vp.domX[0], vp.domX[1], Math.max(3, Math.min(14, Math.floor(W / 48)))) : [];
    const marcas = unidadEjes === "pi" ? generarMarcasPiCuadradas(vp).x : unidadEjes === "both" ? generarMarcasAmbos(vp).x
      : etiquetasEje(numeros).map((etiqueta, i) => ({ valor: numeros[i], etiqueta }));
    ctx.font = `12px ${pal.fuente}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    let fin = -Infinity;
    for (const { valor, etiqueta } of marcas) {
      const x = aPantallaX(vp, valor), mitad = ctx.measureText(etiqueta).width / 2;
      ctx.strokeStyle = pal.marca;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); ctx.stroke();
      if (x - mitad < Math.max(3, fin + 8) || x + mitad > W - 3) continue;
      fin = x + mitad;
      ctx.fillStyle = pal.etiqueta;
      ctx.fillText(etiqueta, x, y + 12);
    }
  }

  private guias(dibujo: DibujoRecta, solucion: readonly TramoRecta[], vp: Viewport, y: number): void {
    const { ctx } = this;
    const extremos = dibujo.signos?.cortes ?? (dibujo.pistas.length > 0 ? solucion.flatMap((t) => [t.desde, t.hasta]) : []);
    const alto = dibujo.signos ? 40 : 26 + dibujo.pistas.length * PASO_PISTA;
    ctx.save();
    ctx.strokeStyle = paletaPlano().marca;
    ctx.lineWidth = 0.75;
    ctx.setLineDash([3, 3]);
    for (const v of extremos) {
      const x = aPantallaX(vp, v);
      if (!Number.isFinite(x) || x < 0 || x > vp.anchoPx) continue;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - alto); ctx.stroke();
    }
    ctx.restore();
  }

  private signos({ cortes, entre, validos }: NonNullable<DibujoRecta["signos"]>, vp: Viewport, y: number): void {
    const { ctx } = this, W = vp.anchoPx, bordes = [0, ...cortes.map((c) => aPantallaX(vp, c)), W];
    ctx.font = `600 17px ${paletaPlano().fuente}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    entre.forEach((s, i) => {
      const a = Math.max(0, bordes[i]), b = Math.min(W, bordes[i + 1]);
      if (s === null || s === 0 || b - a < 14) return;
      ctx.fillStyle = validos[i] ? css(colorCurva(0)) : paletaPlano().etiqueta;
      ctx.fillText(s > 0 ? "+" : "−", (a + b) / 2, y);
    });
  }

  private tramo(t: TramoRecta, vp: Viewport, y: number, color: string, grosor: number, radio: number): void {
    const { ctx } = this, W = vp.anchoPx, a = aPantallaX(vp, t.desde), b = aPantallaX(vp, t.hasta);
    if (b < 0 || a > W) return;
    const x0 = Math.max(a, 0), x1 = Math.min(b, W);
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = grosor;
    ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    const flecha = (x: number, d: 1 | -1) => {
      const ala = grosor + 3;
      ctx.beginPath(); ctx.moveTo(x + d * ala, y); ctx.lineTo(x - d * ala * 0.6, y - ala); ctx.lineTo(x - d * ala * 0.6, y + ala); ctx.closePath(); ctx.fill();
    };
    if (t.desde === -Infinity) flecha(MARGEN_FLECHA, -1);
    if (t.hasta === Infinity) flecha(W - MARGEN_FLECHA, 1);
    const extremo = (x: number, cerrado: boolean) => {
      if (x < -radio || x > W + radio) return;
      ctx.beginPath();
      ctx.arc(x, y, radio, 0, Math.PI * 2);
      if (cerrado) { ctx.fill(); return; }
      // El fondo del plano es CSS: el hueco se borra del lienzo para dejarlo ver.
      ctx.globalCompositeOperation = "destination-out";
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
      ctx.lineWidth = Math.min(grosor, 2.25);
      ctx.stroke();
    };
    if (Number.isFinite(a)) extremo(a, t.cierraDesde);
    if (Number.isFinite(b)) extremo(b, t.cierraHasta);
    ctx.restore();
  }
}
