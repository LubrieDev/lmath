import { medidaDe } from "../complejos/renderComplejo";
import type { LimitesVista, Viewport } from "../engine/contracts";
import { colorCurva, paletaPlano, type ColorRGBA } from "../engine/rendering/paleta";
import { aPantallaX, aPantallaY } from "../engine/scene/viewport-utils";
import type { Etiqueta, Obstaculos, Px } from "../geometria/etiquetas";
import { idx } from "./latex";
import type { Sucesion } from "./lectura";
import { rotuloDe, type Traza, type Vista } from "./vista";

const LIMITE_PX = 1e6, RADIO = 4.5, RADIO_MINIMO = 1.3;
/** Por debajo de esta separación los puntos se tocan: se encogen y pierden el tallo. */
const HOLGADO_PX = 13;
const PASOS_TELARANA = 80, BORDE_PX = 14, CIFRAS_PX = 16;

const css = ([r, g, b, a]: ColorRGBA, alfa = 1): string => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a * alfa})`;
const acotar = (v: number): number => Math.max(-LIMITE_PX, Math.min(LIMITE_PX, v));
const enPx = (vp: Viewport, x: number, y: number): Px => ({ x: acotar(aPantallaX(vp, x)), y: acotar(aPantallaY(vp, y)) });
const pxPorTermino = (vp: Viewport): number => vp.anchoPx / (vp.domX[1] - vp.domX[0]);

export interface Bordes { readonly izquierdo: number; readonly derecho: number; readonly inferior: number }
const MARGEN = 44;
/** El recuadro `[x0, x1] × [y0, y1]` ampliado hasta dejar libres los botones. */
function conMargenes([x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number], ancho: number, alto: number, b: Bordes): LimitesVista {
  const px = (x1 - x0) / Math.max(60, ancho - b.izquierdo - b.derecho), py = (y1 - y0) / Math.max(60, alto - MARGEN - b.inferior);
  return { domX: [x0 - b.izquierdo * px, x1 + b.derecho * px], domY: [y0 - b.inferior * py, y1 + MARGEN * py] };
}
export function limitesTerminos(v: Vista, ancho: number, alto: number, b: Bordes): LimitesVista {
  const ys = v.limites.map((l) => l.v.n);
  if (v.banda) ys.push(v.banda.l - 1.3 * v.banda.eps, v.banda.l + 1.3 * v.banda.eps);
  for (const t of v.trazas) for (let n = Math.max(v.desde, t.s.desde); n <= Math.min(v.hasta, t.hasta); n++) { const y = t.y(n); if (Number.isFinite(y) && (!t.tenue || Math.abs(y) < 1e6)) ys.push(y); }
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (!Number.isFinite(y0)) { y0 = -1; y1 = 1; }
  // Los tallos salen del eje: se deja a la vista salvo que aplaste lo que hay que ver.
  if (y1 - y0 > 0.12 * Math.max(Math.abs(y0), Math.abs(y1)) || y0 === y1) { y0 = Math.min(0, y0); y1 = Math.max(0, y1); }
  if (y0 === y1) { y0 -= 1; y1 += 1; }
  return conMargenes([v.desde <= 1 ? 0 : v.desde - 0.5, v.hasta], [y0, y1], ancho, alto, b);
}
export function limitesTelarana(s: Sucesion, limite: number | null, ancho: number, alto: number, b: Bordes): LimitesVista {
  const xs = limite === null ? [] : [limite];
  for (let k = 0; k < PASOS_TELARANA; k++) { const x = s.numero(s.desde + k); if (!Number.isFinite(x) || (k > 5 && Math.abs(x) > 20 * Math.max(1, Math.abs(s.numero(s.desde))))) break; xs.push(x); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), aire = 0.18 * (x1 - x0) || Math.max(1, Math.abs(x0) / 2), r: readonly [number, number] = [x0 - aire, x1 + aire];
  return conMargenes(r, r, ancho, alto, b);
}

/** Los índices que caen en la vista; de lejos no hace falta dibujarlos todos. */
function* visibles(vp: Viewport, t: Traza): Generator<number> {
  const paso = Math.max(1, Math.floor(0.6 / pxPorTermino(vp))), n0 = Math.max(t.s.desde, Math.ceil(vp.domX[0])), n1 = Math.min(t.hasta, Math.floor(vp.domX[1]));
  for (let n = n0; n <= n1; n += paso) yield n;
}
export interface Punto { readonly traza: Traza; readonly n: number }
export function puntoEn(vp: Viewport, v: Vista, x: number, y: number, radio: number): Punto | null {
  let mejor: Punto | null = null, menor = radio;
  const cerca = Math.ceil(radio / pxPorTermino(vp)), n0 = Math.round(vp.domX[0] + x / pxPorTermino(vp));
  if (cerca > 200) return null;
  for (const traza of v.trazas) for (let n = Math.max(traza.s.desde, n0 - cerca); n <= Math.min(traza.hasta, n0 + cerca); n++) {
    const q = enPx(vp, n, traza.y(n)), d = Math.hypot(q.x - x, q.y - y) + (traza.tenue ? 2 : 0);
    if (d < menor) { menor = d; mejor = { traza, n }; }
  }
  return mejor;
}
/** El primer término, sobre el eje; si el eje no se ve, junto al borde de abajo o de arriba. */
export const inicioTelarana = (vp: Viewport, s: Sucesion): Px => {
  const q = enPx(vp, s.numero(s.desde), 0);
  return { x: q.x, y: Math.max(BORDE_PX, Math.min(vp.altoPx - BORDE_PX, q.y)) };
};

interface Pincel { readonly linea: (a: Px, b: Px) => void; readonly pluma: (tinta: string, ancho: number, trazo?: readonly number[]) => void; readonly punto: (q: Px, radio: number, tinta: string, hueco?: boolean) => void }
function pincel(ctx: CanvasRenderingContext2D, halo: string, fondo: string): Pincel {
  return {
    linea: (a, b) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); },
    pluma: (tinta, ancho, trazo = []) => { ctx.strokeStyle = tinta; ctx.lineWidth = ancho; ctx.setLineDash([...trazo]); },
    punto: (q, radio, tinta, hueco = false) => {
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(q.x, q.y, radio, 0, 2 * Math.PI);
      ctx.fillStyle = hueco ? fondo : tinta; ctx.fill();
      ctx.strokeStyle = hueco ? tinta : halo; ctx.lineWidth = hueco ? 1.7 : 1.3;
      if (radio > 2) ctx.stroke();
    },
  };
}

/** `avance` es hasta qué índice se han dibujado ya los términos. */
export function dibujarTerminos(ctx: CanvasRenderingContext2D, vp: Viewport, v: Vista, avance: number, activo: Punto | null, asas: ReadonlySet<string>): void {
  const pal = paletaPlano(), p = pincel(ctx, pal.halo, pal.halo), hueco = pxPorTermino(vp), radio = Math.max(RADIO_MINIMO, Math.min(RADIO, hueco * 0.36)), color = css(colorCurva(v.color));
  const eje = enPx(vp, 0, 0).y, y0 = Math.max(0, Math.min(vp.altoPx, eje));
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  if (v.banda) {
    const arriba = enPx(vp, 0, v.banda.l + v.banda.eps).y, abajo = enPx(vp, 0, v.banda.l - v.banda.eps).y;
    ctx.fillStyle = css(colorCurva(v.color), 0.12); ctx.fillRect(0, arriba, vp.anchoPx, abajo - arriba);
    p.pluma(css(colorCurva(v.color), 0.55), 1, [3, 4]);
    for (const y of [arriba, abajo]) p.linea({ x: 0, y }, { x: vp.anchoPx, y });
    if (v.banda.n !== null) { const { x } = enPx(vp, v.banda.n, 0); p.pluma(pal.etiqueta, 1.2, [5, 4]); p.linea({ x, y: 0 }, { x, y: vp.altoPx }); }
  }
  p.pluma(color, 1.6, [8, 6]);
  for (const l of v.limites) { const { y } = enPx(vp, 0, l.v.n); p.linea({ x: 0, y }, { x: vp.anchoPx, y }); }
  for (const t of [...v.trazas].sort((a, b) => Number(b.tenue) - Number(a.tenue))) {
    const alfa = t.tenue ? 0.55 : 1, tinta = css(colorCurva(t.color), alfa), dados = t.s.origen === "lista" && !t.sumas ? t.s.dados.length : Infinity, ns = [...visibles(vp, t)].filter((n) => n <= avance);
    if (t.sumas) {
      p.pluma(css(colorCurva(t.color), 0.45), 1.3);
      ctx.beginPath();
      ns.forEach((n, i) => { const q = enPx(vp, n, t.y(n)); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
      ctx.stroke();
    } else if (hueco >= HOLGADO_PX) {
      p.pluma(css(colorCurva(t.color), 0.3 * alfa), 1.5);
      for (const n of ns) { const q = enPx(vp, n, t.y(n)); if (Number.isFinite(t.y(n))) p.linea({ x: q.x, y: y0 }, q); }
    }
    for (const n of ns) {
      const y = t.y(n);
      if (!Number.isFinite(y)) continue;
      const fuerte = activo?.traza === t && activo.n === n, asa = !t.sumas && asas.has(`${t.s.nombre}${n}`), q = enPx(vp, n, y);
      p.punto(q, radio + (fuerte ? 2 : asa ? 1 : 0), tinta, n - t.s.desde >= dados && radio > 2);
    }
  }
  if (v.destacado && v.destacado.n <= avance) {
    const { traza, n } = v.destacado, q = enPx(vp, n, traza.y(n)), o = enPx(vp, Math.max(vp.domX[0], Math.min(vp.domX[1], 0)), 0);
    p.pluma(pal.etiqueta, 1.2, [4, 4]);
    p.linea(q, { x: q.x, y: y0 }); p.linea(q, { x: o.x, y: q.y });
    p.punto(q, radio + 2, css(colorCurva(v.color)));
    p.pluma(css(colorCurva(v.color)), 1.5);
    ctx.beginPath(); ctx.arc(q.x, q.y, radio + 6, 0, 2 * Math.PI); ctx.stroke();
  }
  ctx.restore();
}

/** `y = f(x)`, `y = x` y la escalera que va de una a otra; `avance` cuenta los términos ya recorridos. */
export function dibujarTelarana(ctx: CanvasRenderingContext2D, vp: Viewport, v: Vista, avance: number, activa: boolean, conAsa: boolean): void {
  const s = v.telarana!, f = s.mapa!, pal = paletaPlano(), p = pincel(ctx, pal.halo, pal.halo), color = colorCurva(v.color), inicio = inicioTelarana(vp, s);
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  p.pluma(pal.etiqueta, 1.3, [6, 5]);
  p.linea(enPx(vp, vp.domX[0], vp.domX[0]), enPx(vp, vp.domX[1], vp.domX[1]));
  p.pluma(css(colorCurva(v.color + 1)), 2.2);
  ctx.beginPath();
  let previo: number | null = null;
  for (let px = 0; px <= vp.anchoPx; px += 1.5) {
    const y = f(vp.domX[0] + px * (vp.domX[1] - vp.domX[0]) / vp.anchoPx), q = Number.isFinite(y) ? enPx(vp, 0, y).y : NaN;
    if (Number.isNaN(q)) { previo = null; continue; }
    if (previo === null || Math.abs(q - previo) > 2 * vp.altoPx) ctx.moveTo(px, q); else ctx.lineTo(px, q);
    previo = q;
  }
  ctx.stroke();
  const pasos = Math.min(PASOS_TELARANA, avance - s.desde);
  let x = s.numero(s.desde), y = vp.domY[1] - inicio.y * (vp.domY[1] - vp.domY[0]) / vp.altoPx;
  p.pluma(css(color, 0.85), 1.5);
  for (let k = 0; k < pasos; k++) {
    const z = s.numero(s.desde + k + 1);
    if (!Number.isFinite(z) || Math.abs(z) > 1e9) break;
    const parte = Math.min(1, pasos - k), sube = Math.min(1, 2 * parte), cruza = Math.max(0, 2 * parte - 1);
    p.linea(enPx(vp, x, y), enPx(vp, x, y + (z - y) * sube));
    if (cruza > 0) p.linea(enPx(vp, x, z), enPx(vp, x + (z - x) * cruza, z));
    x = z; y = z;
  }
  const { limite } = { limite: v.limites.length === 1 ? v.limites[0].v.n : null };
  if (limite !== null) p.punto(enPx(vp, limite, limite), 4.5, pal.etiqueta);
  p.punto(inicio, activa ? 7 : conAsa ? 5.5 : 4.5, css(color));
  ctx.restore();
}

export interface EtiquetaSucesion extends Etiqueta { readonly tex: string; readonly tinta: string }
interface Rotulos { readonly etiquetas: readonly EtiquetaSucesion[]; readonly obstaculos: Obstaculos }
type Poner = (id: string, tex: string, tinta: string, candidatos: (m: { ancho: number; alto: number }) => Px[]) => void;
function mesa(): { etiquetas: EtiquetaSucesion[]; poner: Poner } {
  const etiquetas: EtiquetaSucesion[] = [];
  return { etiquetas, poner: (id, tex, tinta, candidatos) => { const m = medidaDe(tex); etiquetas.push({ id, tex, tinta, ...m, candidatos: candidatos(m) }); } };
}
const alrededor = (q: Px, m: { ancho: number; alto: number }, aire = 10): Px[] => [aire, aire + 8].flatMap((d) => [
  { x: q.x, y: q.y - d - m.alto / 2 }, { x: q.x + d + m.ancho / 2, y: q.y - m.alto / 2 }, { x: q.x - d - m.ancho / 2, y: q.y - m.alto / 2 }, { x: q.x + d + m.ancho / 2, y: q.y + m.alto / 2 }, { x: q.x - d - m.ancho / 2, y: q.y + m.alto / 2 }, { x: q.x, y: q.y + d + m.alto / 2 },
]);

export function etiquetasTerminos(vp: Viewport, v: Vista, avance: number, activo: Punto | null, solo: boolean, bordeDerecho: number): Rotulos {
  const pal = paletaPlano(), { etiquetas, poner } = mesa(), puntos: Px[] = [], tramos: [Px, Px][] = [], hueco = pxPorTermino(vp);
  for (const t of v.trazas) if (hueco > 6) for (const n of visibles(vp, t)) if (n <= avance && Number.isFinite(t.y(n))) puntos.push(enPx(vp, n, t.y(n)));
  const dentro = (q: Px): boolean => q.x > 0 && q.x < vp.anchoPx && q.y > 0 && q.y < vp.altoPx;
  const marca = activo ?? v.destacado;
  if (marca && marca.n <= avance) { const q = enPx(vp, marca.n, marca.traza.y(marca.n)); if (dentro(q)) poner("punto", rotuloDe(marca.traza, marca.n, solo), css(marca === v.destacado ? colorCurva(v.color) : colorCurva(marca.traza.color)), (m) => alrededor(q, m, marca === v.destacado ? 15 : 10)); }
  const derecha = vp.anchoPx - bordeDerecho;
  v.limites.forEach((l, i) => {
    const { y } = enPx(vp, 0, l.v.n);
    if (!dentro({ x: 1, y })) return;
    tramos.push([{ x: 0, y }, { x: vp.anchoPx, y }]);
    poner(`l${i}`, l.tex, css(colorCurva(v.color)), (m) => [0, 0.18, 0.36, 0.54, 0.72].flatMap((k) => [-1, 1].map((w) => ({ x: derecha - 10 - m.ancho / 2 - k * (derecha - m.ancho - 20), y: y + w * (6 + m.alto / 2) }))));
  });
  if (v.banda) {
    const arriba = enPx(vp, 0, v.banda.l + v.banda.eps).y, abajo = enPx(vp, 0, v.banda.l - v.banda.eps).y;
    if (arriba > 12 && abajo - arriba > 40) poner("eps", "L+\\varepsilon", css(colorCurva(v.color)), (m) => [{ x: derecha - 10 - m.ancho / 2, y: arriba - 4 - m.alto / 2 }]);
    if (abajo < vp.altoPx - 12 && abajo - arriba > 40) poner("eps2", "L-\\varepsilon", css(colorCurva(v.color)), (m) => [{ x: derecha - 10 - m.ancho / 2, y: abajo + 4 + m.alto / 2 }]);
    if (v.banda.n !== null) { const { x } = enPx(vp, v.banda.n, 0); if (x > 0 && x < derecha) { tramos.push([{ x, y: 0 }, { x, y: vp.altoPx }]); poner("N", `n=${v.banda.n}`, pal.etiqueta, (m) => [18, vp.altoPx * 0.3, vp.altoPx * 0.6].flatMap((y) => [1, -1].map((w) => ({ x: x + w * (6 + m.ancho / 2), y })))); } }
  }
  if (v.trazas.length > 1) for (const t of v.trazas) {
    const n = Math.min(t.hasta, Math.floor(vp.domX[1] - bordeDerecho / hueco) - 1, avance);
    if (n < t.s.desde || (v.destacado?.traza === t && v.destacado.n === n)) continue;
    const q = enPx(vp, n, t.y(n));
    if (dentro(q)) poner(`t${t.sumas ? "s" : ""}${t.s.nombre}`, t.sumas ? "S_{n}" : idx(t.s.nombre, "n"), css(colorCurva(t.color)), (m) => alrededor(q, m));
  }
  const eje = enPx(vp, 0, 0).y;
  const cifras = enPx(vp, 0, 0).x - CIFRAS_PX;
  tramos.push([{ x: 0, y: eje }, { x: vp.anchoPx, y: eje }], [{ x: cifras, y: 0 }, { x: cifras, y: vp.altoPx }]);
  if (hueco >= HOLGADO_PX) for (const t of v.trazas) if (!t.sumas) for (const n of visibles(vp, t)) if (Number.isFinite(t.y(n))) tramos.push([enPx(vp, n, t.y(n)), { x: enPx(vp, n, 0).x, y: eje }]);
  return { etiquetas, obstaculos: { tramos, circulos: [], puntos } };
}
export function etiquetasTelarana(vp: Viewport, v: Vista, bordeDerecho: number): Rotulos {
  const pal = paletaPlano(), { etiquetas, poner } = mesa(), s = v.telarana!, f = s.mapa!, derecha = vp.anchoPx - bordeDerecho, tramos: [Px, Px][] = [], curva: Px[] = [];
  for (let px = 0; px <= vp.anchoPx; px += 12) { const x = vp.domX[0] + px * (vp.domX[1] - vp.domX[0]) / vp.anchoPx, y = f(x); if (Number.isFinite(y)) curva.push(enPx(vp, x, y)); }
  curva.slice(1).forEach((q, i) => tramos.push([curva[i], q]));
  tramos.push([enPx(vp, vp.domX[0], vp.domX[0]), enPx(vp, vp.domX[1], vp.domX[1])]);
  let x = s.numero(s.desde), y = 0;
  for (let k = 0; k < PASOS_TELARANA; k++) { const z = s.numero(s.desde + k + 1); if (!Number.isFinite(z)) break; tramos.push([enPx(vp, x, y), enPx(vp, x, z)], [enPx(vp, x, z), enPx(vp, z, z)]); x = z; y = z; }
  const enLinea = (ps: readonly Px[]) => (m: { ancho: number; alto: number }): Px[] => {
    const sitios = ps.filter((q) => q.x > m.ancho + 10 + bordeDerecho && q.x < derecha - m.ancho - 14 && q.y > m.alto && q.y < vp.altoPx - m.alto).reverse().flatMap((q) => [1, -1].flatMap((w) => [{ x: q.x + w * (10 + m.ancho / 2), y: q.y + w * 10 }, { x: q.x, y: q.y - w * (12 + m.alto / 2) }]));
    return sitios.length ? sitios.filter((_, i) => i % Math.ceil(sitios.length / 80) === 0) : [{ x: vp.anchoPx / 2, y: 20 }];
  };
  const letra = idx(s.nombre, "n"), recta = Array.from({ length: 40 }, (_, i) => vp.domX[0] + (i + 1) * (vp.domX[1] - vp.domX[0]) / 41).map((t) => enPx(vp, t, t));
  poner("f", `${idx(s.nombre, "n+1")}=f\\left(${letra}\\right)`, css(colorCurva(v.color + 1)), enLinea(curva));
  poner("id", `y=x`, pal.etiqueta, enLinea(recta));
  const q = inicioTelarana(vp, s);
  poner("a", idx(s.nombre, s.desde), css(colorCurva(v.color)), (m) => alrededor(q, m).reverse());
  if (v.limites.length === 1) { const l = v.limites[0], c = enPx(vp, l.v.n, l.v.n); if (c.x > 0 && c.x < vp.anchoPx && c.y > 0 && c.y < vp.altoPx) poner("L", l.tex, pal.etiqueta, (m) => alrededor(c, m).reverse()); }
  return { etiquetas, obstaculos: { tramos, circulos: [], puntos: [q] } };
}
