import { medidaDe } from "../complejos/renderComplejo";
import type { Viewport } from "../engine/contracts";
import { type ColorRGBA, colorCurva, paletaPlano } from "../engine/rendering/paleta";
import { aPantallaX, aPantallaY } from "../engine/scene/viewport-utils";
import type { Etiqueta, Obstaculos, Px } from "../geometria/etiquetas";
import { type Escena, curva, muestras, orbita } from "./escena";
import { simboloDe } from "./lectura";
import type { Punto } from "./numerico";

const TOPE = 1e6, REJA = 34, RAYA = 15, RADIO = 5;
export const css = ([r, g, b, a]: ColorRGBA, alfa = 1): string => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a * alfa})`;
const acotar = (v: number): number => Math.max(-TOPE, Math.min(TOPE, v));
export const enPx = (vp: Viewport, x: number, y: number): Px => ({ x: acotar(aPantallaX(vp, x)), y: acotar(aPantallaY(vp, y)) });
export const escalas = (vp: Viewport): [number, number] => [vp.anchoPx / (vp.domX[1] - vp.domX[0]), vp.altoPx / (vp.domY[1] - vp.domY[0])];

/** Lo que se agarra: un valor escrito, y cuál de los datos del grupo cambia. */
export interface Asa { readonly grupo: number; readonly dato: number; readonly x: number; readonly y: number; readonly suelta: boolean }
export function asasDe({ d }: Escena, fase: boolean): Asa[] {
  return d.grupos.flatMap((g, grupo): Asa[] => fase
    ? (g.datos.length > 1 && g.datos.every((k) => k.x === g.datos[0].x) ? [{ grupo, dato: 0, x: g.datos[0].v, y: g.datos[1].v, suelta: g.suelto }] : [])
    : g.datos.flatMap((k, dato) => d.orden === 2 && k.cual ? [] : [{ grupo, dato, x: k.x, y: k.v, suelta: g.suelto }]));
}
/** Cada función de un sistema lleva su color; con una sola, cada solución lleva el suyo. */
export const colorDe = (e: Escena, grupo: number, funcion = 0): ColorRGBA => colorCurva(e.d.funciones.length > 1 ? grupo * 2 + funcion : grupo);
export const colorMetodo = (e: Escena, i: number): ColorRGBA => colorCurva(Math.max(1, e.d.grupos.length) * e.d.funciones.length + i);

type Trazo = { readonly puntos: readonly Punto[]; readonly inicio: number };
/** Las curvas ya calculadas: arrastrar una no obliga a rehacer las demás. */
export class Curvas {
  private readonly guardadas = new Map<string, Trazo>();
  private clave = "";
  de(e: Escena, p: Punto, fase: boolean, vp: Viewport): Trazo {
    const c = `${fase}|${vp.domX}|${vp.domY}`;
    if (c !== this.clave) { this.guardadas.clear(); this.clave = c; }
    const k = `${p.x}|${p.u}`, hecha = this.guardadas.get(k);
    if (hecha) return hecha;
    const t = fase ? orbita(e, p, vp) : { puntos: curva(e, p, vp).puntos, inicio: 0 };
    this.guardadas.set(k, t);
    return t;
  }
  olvidar(): void { this.guardadas.clear(); }
}

/** Entre dos puntos calculados, la cúbica que sale y llega con la velocidad de la curva. */
export function trazarSuave(ctx: CanvasRenderingContext2D, puntos: readonly { readonly t: number; readonly q: Px; readonly vx: number; readonly vy: number }[]): void {
  ctx.beginPath();
  puntos.forEach(({ t, q, vx, vy }, i) => {
    if (!i) { ctx.moveTo(q.x, q.y); return; }
    const a = puntos[i - 1], h = (t - a.t) / 3, c = [a.q.x + h * a.vx, a.q.y + h * a.vy, q.x - h * vx, q.y - h * vy];
    if (c.every((v) => Math.abs(v) < TOPE)) ctx.bezierCurveTo(c[0], c[1], c[2], c[3], q.x, q.y); else ctx.lineTo(q.x, q.y);
  });
  ctx.stroke();
}
export function puntaEn(ctx: CanvasRenderingContext2D, q: Px, vx: number, vy: number, lado: number, tinta: string): void {
  const l = Math.hypot(vx, vy);
  if (!(l > 0)) return;
  const [ux, uy] = [vx / l, vy / l];
  ctx.setLineDash([]); ctx.fillStyle = tinta;
  ctx.beginPath(); ctx.moveTo(q.x + ux * lado, q.y + uy * lado); ctx.lineTo(q.x - ux * lado * 0.7 - uy * lado * 0.75, q.y - uy * lado * 0.7 + ux * lado * 0.75); ctx.lineTo(q.x - ux * lado * 0.7 + uy * lado * 0.75, q.y - uy * lado * 0.7 - ux * lado * 0.75); ctx.closePath(); ctx.fill();
}

export function dibujarEdo(ctx: CanvasRenderingContext2D, vp: Viewport, e: Escena, fase: boolean, curvas: Curvas, activa: Asa | null): void {
  const pal = paletaPlano(), { d, F } = e, [sx, sy] = escalas(vp), n = d.funciones.length;
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  if (fase || (d.orden === 1 && n === 1)) campo();
  const enVista = (p: Punto, i: number): Px => fase ? enPx(vp, p.u[0], p.u[1]) : enPx(vp, p.x, p.u[i]);
  const trazar = (puntos: readonly Punto[], i: number): void => trazarSuave(ctx, puntos.map((p) => { const f = F(p.x, p.u); return { t: p.x, q: enVista(p, i), vx: (fase ? f[0] : 1) * sx, vy: -(fase ? f[1] : f[i]) * sy }; }));
  const punta = (q: Px, vx: number, vy: number, lado: number, tinta: string): void => puntaEn(ctx, q, vx, vy, lado, tinta);
  const unaCurva = (p: Punto, color: (i: number) => string, ancho: number): void => {
    const t = curvas.de(e, p, fase, vp);
    ctx.setLineDash([]);
    for (let i = 0; i < (fase ? 1 : n); i++) { ctx.strokeStyle = color(i); ctx.lineWidth = ancho; trazar(t.puntos, i); }
    if (!fase) return;
    const visibles = t.puntos.filter((q) => { const a = enVista(q, 0); return a.x > 10 && a.x < vp.anchoPx - 10 && a.y > 10 && a.y < vp.altoPx - 10; });
    const q = visibles[Math.floor(visibles.length * 0.62)];
    if (q) { const f = F(q.x, q.u); punta(enVista(q, 0), f[0] * sx, -f[1] * sy, 6, color(0)); }
  };
  if (!fase && d.orden === 1 && n === 1) for (const q of e.equilibrios) {
    const { y } = enPx(vp, 0, q.en[0]);
    ctx.strokeStyle = pal.etiqueta; ctx.lineWidth = 1.4; ctx.setLineDash(q.clase === "estable" ? [] : [7, 5]);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(vp.anchoPx, y); ctx.stroke();
  }
  if (!d.grupos.length) for (const p of muestras(e, fase, vp)) unaCurva(p, (i) => css(colorDe(e, 0, i), 0.5), 1.4);
  e.salidas.forEach((p, i) => { if (p) unaCurva(p, (k) => css(colorDe(e, i, fase ? 0 : k)), 2.4); });
  const punto = (q: Px, r: number, tinta: string, hueco = false): void => {
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 2 * Math.PI);
    ctx.fillStyle = hueco ? pal.halo : tinta; ctx.fill();
    ctx.strokeStyle = hueco ? tinta : pal.halo; ctx.lineWidth = hueco ? 1.8 : 1.3; ctx.stroke();
  };
  e.corridas.forEach((c, i) => {
    const tinta = css(colorMetodo(e, i));
    for (let k = 0; k < (fase ? 1 : n); k++) {
      const qs = c.puntos.map((p) => enVista(p, k));
      ctx.strokeStyle = tinta; ctx.lineWidth = 1.6; ctx.setLineDash([]);
      ctx.beginPath(); qs.forEach((q, j) => { if (j) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); ctx.stroke();
      const juntos = qs.length > 1 && Math.hypot(qs[1].x - qs[0].x, qs[1].y - qs[0].y) < 9;
      if (!juntos) qs.slice(1).forEach((q) => punto(q, 3.4, tinta));
    }
  });
  if (fase) for (const q of e.equilibrios) punto(enPx(vp, q.en[0], q.en[1]), 4.5, pal.etiqueta, q.clase !== "nodoEstable" && q.clase !== "focoEstable");
  for (const a of asasDe(e, fase)) punto(enPx(vp, a.x, a.y), activa?.grupo === a.grupo && activa.dato === a.dato ? 7 : RADIO, css(colorDe(e, a.grupo, fase || n === 1 ? 0 : a.dato)), !a.suelta);
  ctx.restore();

  function campo(): void {
    ctx.strokeStyle = ctx.fillStyle = pal.etiqueta; ctx.globalAlpha = 0.42; ctx.lineWidth = 1.2; ctx.setLineDash([]);
    const x0 = ((aPantallaX(vp, 0) % REJA) + REJA) % REJA, y0 = ((aPantallaY(vp, 0) % REJA) + REJA) % REJA;
    for (let px = x0 - REJA / 2; px < vp.anchoPx + REJA; px += REJA) for (let py = y0 - REJA / 2; py < vp.altoPx + REJA; py += REJA) {
      const x = vp.domX[0] + px / sx, y = vp.domY[1] - py / sy, f = fase ? F(0, [x, y]) : [1, ...F(x, [y])];
      let vx = f[0] * sx, vy = -f[1] * sy;
      if (!fase && !Number.isFinite(f[1])) { if (Number.isNaN(f[1])) continue; vx = 0; vy = 1; }
      const l = Math.hypot(vx, vy);
      if (!(l > 0) || !Number.isFinite(l)) continue;
      vx *= RAYA / 2 / l; vy *= RAYA / 2 / l;
      ctx.beginPath(); ctx.moveTo(px - vx, py - vy); ctx.lineTo(px + vx, py + vy); ctx.stroke();
      if (fase) puntaFina(px + vx, py + vy, vx, vy);
    }
    ctx.globalAlpha = 1;
  }
  function puntaFina(x: number, y: number, vx: number, vy: number): void {
    const k = 0.42;
    ctx.beginPath(); ctx.moveTo(x - k * vx * 1.2 - k * vy, y - k * vy * 1.2 + k * vx); ctx.lineTo(x, y); ctx.lineTo(x - k * vx * 1.2 + k * vy, y - k * vy * 1.2 - k * vx); ctx.stroke();
  }
}

export interface EtiquetaEdo extends Etiqueta { readonly tex: string; readonly tinta: string }
export function etiquetasEdo(vp: Viewport, e: Escena, fase: boolean, curvas: Curvas, activa: Asa | null, bordeDerecho: number): { readonly etiquetas: readonly EtiquetaEdo[]; readonly obstaculos: Obstaculos } {
  const { d } = e, pal = paletaPlano(), etiquetas: EtiquetaEdo[] = [], tramos: [Px, Px][] = [], puntos: Px[] = [], derecha = vp.anchoPx - bordeDerecho, eje = enPx(vp, 0, 0), n = d.funciones.length;
  const poner = (id: string, tex: string, tinta: string, candidatos: (m: { ancho: number; alto: number }) => Px[]): void => { const m = medidaDe(tex); etiquetas.push({ id, tex, tinta, ...m, candidatos: candidatos(m) }); };
  const alrededor = (q: Px) => (m: { ancho: number; alto: number }): Px[] => [10, 18].flatMap((k) => [1, -1].flatMap((w) => [{ x: q.x + k + m.ancho / 2, y: q.y - w * (k / 2 + m.alto / 2) }, { x: q.x - k - m.ancho / 2, y: q.y - w * (k / 2 + m.alto / 2) }, { x: q.x, y: q.y - w * (k + m.alto / 2) }]));
  tramos.push([{ x: 0, y: eje.y }, { x: vp.anchoPx, y: eje.y }], [{ x: eje.x, y: 0 }, { x: eje.x, y: vp.altoPx }]);
  const [h, v] = fase ? [d.funciones[0], d.orden === 2 ? simboloDe(d, 1) : d.funciones[1]] : [d.libre, n > 1 ? null : d.funciones[0]];
  const y = Math.max(20, Math.min(vp.altoPx - 20, eje.y)), x = Math.max(20, Math.min(vp.anchoPx - 20, eje.x));
  poner("ejeH", h, pal.etiqueta, (m) => [-1, 1].map((w) => ({ x: derecha - m.ancho / 2 - 4, y: y + w * (6 + m.alto / 2) })));
  if (v) poner("ejeV", v, pal.etiqueta, (m) => [1, -1].map((w) => ({ x: x + w * (8 + m.ancho / 2), y: 12 + m.alto / 2 })));
  for (const a of asasDe(e, fase)) puntos.push(enPx(vp, a.x, a.y));
  if (activa) {
    const g = d.grupos[activa.grupo], cifra = (k: number): string => String(Number(k.toPrecision(5)));
    poner("asa", fase ? `\\left(${cifra(activa.x)},\\ ${cifra(activa.y)}\\right)` : `${simboloDe(d, g.datos[activa.dato].cual)}\\left(${cifra(activa.x)}\\right)=${cifra(activa.y)}`, css(colorDe(e, activa.grupo, fase || n === 1 ? 0 : activa.dato)), alrededor(enPx(vp, activa.x, activa.y)));
  }
  if (!fase && n === 1 && d.orden === 1) e.equilibrios.forEach((q, i) => {
    const l = enPx(vp, 0, q.en[0]).y;
    if (l < 8 || l > vp.altoPx - 8) return;
    tramos.push([{ x: 0, y: l }, { x: vp.anchoPx, y: l }]);
    poner(`e${i}`, q.tex, pal.etiqueta, (m) => [0, 0.2, 0.4, 0.6].flatMap((k) => [-1, 1].map((w) => ({ x: derecha - 10 - m.ancho / 2 - k * (derecha - m.ancho - 20), y: l + w * (5 + m.alto / 2) }))));
  });
  if (!fase && n > 1) d.funciones.forEach((f, i) => {
    const p = e.salidas[0] ?? muestras(e, fase, vp)[0], qs = p ? curvas.de(e, p, fase, vp).puntos.map((q) => enPx(vp, q.x, q.u[i])).filter((q) => q.x > 60 && q.x < derecha - 40 && q.y > 24 && q.y < vp.altoPx - 24) : [];
    if (qs.length) poner(`f${i}`, `${f}\\left(${d.libre}\\right)`, css(colorDe(e, 0, i)), (m) => [0.8, 0.6, 0.4, 0.2].flatMap((k) => alrededor(qs[Math.floor(k * (qs.length - 1))])(m)));
  });
  return { etiquetas, obstaculos: { tramos, circulos: [], puntos } };
}
