import type { Viewport } from "../engine/contracts";
import { generarTicks } from "../engine/rendering/overlay/Overlay";
import type { Altura, Niveles } from "./lectura";

/** Lo que vale la función en los nudos de una rejilla de píxeles. */
export interface Malla { readonly nx: number; readonly ny: number; readonly celda: number; readonly v: Float64Array; readonly x: (px: number) => number; readonly y: (py: number) => number }
export function mallar(f: Altura, vp: Viewport, celda: number): Malla {
  const nx = Math.ceil(vp.anchoPx / celda) + 1, ny = Math.ceil(vp.altoPx / celda) + 1, v = new Float64Array(nx * ny);
  const x = (px: number): number => vp.domX[0] + px * (vp.domX[1] - vp.domX[0]) / vp.anchoPx, y = (py: number): number => vp.domY[1] - py * (vp.domY[1] - vp.domY[0]) / vp.altoPx;
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[k++] = f(x(i * celda), y(j * celda));
  return { nx, ny, celda, v, x, y };
}

const COLA = 0.03, DESPROPORCION = 6, LUPA = 8, CRECE = 0.1;
/** Si el valor extremo es una cima de verdad: de cerca apenas crece, mientras que junto a un polo se dispara. */
function esCima({ nx, ny, celda, v, x, y }: Malla, f: Altura, extremo: number, amplitud: number): boolean {
  const k = v.indexOf(extremo), i = k % nx, j = Math.floor(k / nx), signo = Math.sign(amplitud);
  if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) return false;
  for (let a = -LUPA; a <= LUPA; a++) for (let b = -LUPA; b <= LUPA; b++) {
    const w = f(x((i + a / LUPA) * celda), y((j + b / LUPA) * celda));
    if (signo * (w - extremo) > CRECE * Math.abs(amplitud)) return false;
  }
  return true;
}
/** Entre qué valores se reparten los colores. Cerca de un polo el máximo no dice nada: se dejan fuera las colas. */
export function tramoDe(malla: Malla, f: Altura): readonly [number, number] | null {
  const orden = malla.v.filter(Number.isFinite).sort();
  if (!orden.length) return null;
  const en = (k: number): number => orden[Math.round(k * (orden.length - 1))], [a, b, p, q] = [orden[0], orden[orden.length - 1], en(COLA), en(1 - COLA)];
  if (!(b - a > DESPROPORCION * (q - p) && q > p)) return [a, b];
  return [esCima(malla, f, a, a - b) ? a : p, esCima(malla, f, b, b - a) ? b : q];
}
/** En una función constante solo queda el ruido del redondeo, y ese no tiene curvas. */
export const esLlano = ([a, b]: readonly [number, number]): boolean => !(b - a > 1e-12 * Math.max(1, Math.abs(a), Math.abs(b)));
export const nivelesEn = (n: Niveles, tramo: readonly [number, number] | null): readonly number[] =>
  "fijos" in n ? n.fijos : tramo && !esLlano(tramo) ? generarTicks(tramo[0], tramo[1], n.cuantos) : [];

/** Extremos de cada tramo en píxeles: `x0, y0, x1, y1, …`. */
export type Tramos = readonly number[];
const RECTO = 0.02, MITADES = 40, SALTO = 1e-3;

/** La curva `f = nivel`, celda a celda. */
export function curvaDeNivel({ nx, ny, celda, v, x, y }: Malla, f: Altura, nivel: number): Tramos {
  const tramos: number[] = [], en = (px: number, py: number): number => f(x(px), y(py));
  /** Por dónde corta la curva una arista, o `NaN` si entre sus extremos la función salta sin pasar por el nivel. */
  const corte = (ax: number, ay: number, bx: number, by: number, va: number, vb: number): number => {
    const t = (nivel - va) / (vb - va), a = (k: number): number => en(ax + k * (bx - ax), ay + k * (by - ay)), d = Math.abs(vb - va);
    if (t > RECTO && t < 1 - RECTO && Math.abs(a(t) - nivel) <= RECTO * d) return t;
    let [p, q, vp, vq] = [0, 1, va, vb];
    for (let k = 0; k < MITADES; k++) {
      const m = (p + q) / 2, w = a(m);
      if (!Number.isFinite(w)) return NaN;
      if (w >= nivel === va >= nivel) { p = m; vp = w; } else { q = m; vq = w; }
    }
    return Math.abs(vp - nivel) <= SALTO * d && Math.abs(vq - nivel) <= SALTO * d ? (p + q) / 2 : NaN;
  };
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    const k = j * nx + i, w = [v[k], v[k + 1], v[k + nx + 1], v[k + nx]], altos = w.filter((s) => s >= nivel).length;
    if (altos === 0 || altos === 4 || !w.every(Number.isFinite)) continue;
    const px = [i, i + 1, i + 1, i].map((s) => s * celda), py = [j, j, j + 1, j + 1].map((s) => s * celda), cortes: [number, number][] = [];
    for (let s = 0; s < 4; s++) {
      const r = (s + 1) % 4;
      if (w[s] >= nivel === w[r] >= nivel) continue;
      // Las dos celdas que comparten la arista la recorren en el mismo sentido y obtienen el mismo punto.
      const [a, b] = s < 2 ? [s, r] : [r, s], t = corte(px[a], py[a], px[b], py[b], w[a], w[b]);
      cortes.push([px[a] + t * (px[b] - px[a]), py[a] + t * (py[b] - py[a])]);
    }
    const unir = (p: number, q: number): void => { const t = [...cortes[p], ...cortes[q]]; if (t.every(Number.isFinite)) tramos.push(...t); };
    if (cortes.length === 2) unir(0, 1);
    else if (en((i + 0.5) * celda, (j + 0.5) * celda) >= nivel === w[0] >= nivel) { unir(0, 1); unir(2, 3); } else { unir(3, 0); unir(1, 2); }
  }
  return tramos;
}

export interface Numero { readonly x: number; readonly y: number; readonly giro: number; readonly nivel: number }
export interface Zona { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
const MUESTRAS = 50, POR_NIVEL = 2, ENTRE = 46, ENTRE_IGUALES = 190, BORDE = 16, MEDIA_LETRA = 8;

/** Dónde se escribe el valor de cada curva: lejos de los demás números y donde las curvas vecinas dejan sitio. */
export function situarNumeros(
  curvas: readonly { readonly nivel: number; readonly tramos: Tramos; readonly ancho: number }[], { x, y }: Malla, f: Altura, lienzo: { readonly ancho: number; readonly alto: number }, vedado: readonly Zona[],
): Numero[] {
  const puestos: Numero[] = [], niveles = curvas.map((c) => c.nivel);
  const cabe = (px: number, py: number, dx: number, dy: number, i: number): boolean => {
    const v = f(x(px + dx), y(py + dy)), abajo = niveles[i - 1] ?? -Infinity, arriba = niveles[i + 1] ?? Infinity;
    return v > abajo && v < arriba;
  };
  for (let vuelta = 0; vuelta < POR_NIVEL; vuelta++) curvas.forEach(({ nivel, tramos, ancho }, i) => {
    const n = tramos.length / 4, salto = Math.max(1, Math.floor(n / MUESTRAS));
    let mejor: Numero | null = null, lejos = 0;
    for (let k = Math.floor(salto / 2); k < n; k += salto) {
      const [ax, ay, bx, by] = tramos.slice(4 * k, 4 * k + 4), px = (ax + bx) / 2, py = (ay + by) / 2, l = Math.hypot(bx - ax, by - ay);
      if (!(l > 0) || px < ancho / 2 + BORDE || px > lienzo.ancho - ancho / 2 - BORDE || py < BORDE || py > lienzo.alto - BORDE) continue;
      if (vedado.some((z) => px + ancho / 2 > z.x0 && px - ancho / 2 < z.x1 && py + MEDIA_LETRA > z.y0 && py - MEDIA_LETRA < z.y1)) continue;
      const ux = (bx - ax) / l, uy = (by - ay) / l, a = ancho / 2;
      if (![[ux * a, uy * a], [-ux * a, -uy * a], [-uy * MEDIA_LETRA, ux * MEDIA_LETRA], [uy * MEDIA_LETRA, -ux * MEDIA_LETRA]].every(([dx, dy]) => cabe(px, py, dx, dy, i))) continue;
      const cerca = Math.min(Infinity, ...puestos.map((p) => { const d = Math.hypot(p.x - px, p.y - py); return p.nivel === nivel ? d - ENTRE_IGUALES + ENTRE : d; }));
      const hueco = Number.isFinite(cerca) ? cerca : 1e4 - Math.hypot(px - lienzo.ancho * 0.62, py - lienzo.alto * 0.4);
      if (hueco > Math.max(ENTRE, lejos)) { lejos = hueco; const giro = Math.atan2(uy, ux); mejor = { x: px, y: py, nivel, giro: giro > Math.PI / 2 ? giro - Math.PI : giro <= -Math.PI / 2 ? giro + Math.PI : giro }; }
    }
    if (mejor) puestos.push(mejor);
  });
  return puestos;
}

/** El gradiente en `(x, y)` por diferencias; `paso` es lo que mide un píxel. */
export function gradienteEn(f: Altura, x: number, y: number, paso: number): readonly [number, number] {
  const h = 0.05 * paso;
  return [(f(x + h, y) - f(x - h, y)) / (2 * h), (f(x, y + h) - f(x, y - h)) / (2 * h)];
}
