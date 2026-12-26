// Una zona del plano dada por un predicado, troceada en polígonos: rectángulos donde una celda entera
// cumple y, donde la frontera la cruza, celdas más finas con el borde hallado por bisección.

import type { Viewport } from "../contracts";

export type Predicado = (x: number, y: number) => boolean;

const PASADAS_BISECCION = 9;

/** Entre un punto que cumple y otro que no, el último que cumple. */
function borde(cumple: Predicado, dx: number, dy: number, fx: number, fy: number): readonly [number, number] {
  for (let i = 0; i < PASADAS_BISECCION; i++) {
    const mx = (dx + fx) / 2, my = (dy + fy) / 2;
    if (cumple(mx, my)) { dx = mx; dy = my; } else { fx = mx; fy = my; }
  }
  return [dx, dy];
}

function trocearCelda(
  cumple: Predicado, x0: number, y0: number, x1: number, y1: number,
  esquinas: readonly [boolean, boolean, boolean, boolean], nivel: number, salida: Float64Array[],
): void {
  const [a, b, c, d] = esquinas;
  const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
  if (nivel > 0) {
    const s = cumple(xm, y0), e = cumple(x1, ym), n = cumple(xm, y1), o = cumple(x0, ym), m = cumple(xm, ym);
    if (a && b && c && d && s && e && n && o && m) { salida.push(Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1)); return; }
    if (!(a || b || c || d || s || e || n || o || m)) return;
    trocearCelda(cumple, x0, y0, xm, ym, [a, s, m, o], nivel - 1, salida);
    trocearCelda(cumple, xm, y0, x1, ym, [s, b, e, m], nivel - 1, salida);
    trocearCelda(cumple, xm, ym, x1, y1, [m, e, c, n], nivel - 1, salida);
    trocearCelda(cumple, x0, ym, xm, y1, [o, m, n, d], nivel - 1, salida);
    return;
  }
  const px = [x0, x1, x1, x0], py = [y0, y0, y1, y1];
  const dentro = [a, b, c, d];
  if (!(a || b || c || d)) return;
  const puntos: number[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    if (dentro[i]) puntos.push(px[i], py[i]);
    if (dentro[i] !== dentro[j]) {
      puntos.push(...(dentro[i] ? borde(cumple, px[i], py[i], px[j], py[j]) : borde(cumple, px[j], py[j], px[i], py[i])));
    }
  }
  salida.push(Float64Array.from(puntos));
}

/** Los trozos de la zona visible, todos con el mismo giro. `celdaPx` es el lado de la celda gruesa. */
export function trocearRegion(cumple: Predicado, vp: Viewport, celdaPx: number, niveles: number): Float64Array[] {
  const nx = Math.max(1, Math.ceil(vp.anchoPx / celdaPx)), ny = Math.max(1, Math.ceil(vp.altoPx / celdaPx));
  const dx = (vp.domX[1] - vp.domX[0]) / nx, dy = (vp.domY[1] - vp.domY[0]) / ny;
  const xs = Array.from({ length: nx + 1 }, (_, i) => vp.domX[0] + i * dx);
  const ys = Array.from({ length: ny + 1 }, (_, j) => vp.domY[0] + j * dy);
  const salida: Float64Array[] = [];
  const evaluar = (y: number): boolean[] => xs.map((x) => cumple(x, y));
  let abajo = evaluar(ys[0]);
  for (let j = 0; j < ny; j++) {
    const arriba = evaluar(ys[j + 1]);
    let desde = -1;
    const cerrar = (i: number): void => {
      if (desde >= 0) salida.push(Float64Array.of(xs[desde], ys[j], xs[i], ys[j], xs[i], ys[j + 1], xs[desde], ys[j + 1]));
      desde = -1;
    };
    for (let i = 0; i < nx; i++) {
      const esquinas = [abajo[i], abajo[i + 1], arriba[i + 1], arriba[i]] as const;
      const centro = cumple((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
      if (centro && esquinas.every(Boolean)) { if (desde < 0) desde = i; continue; }
      cerrar(i);
      if (centro || esquinas.some(Boolean)) trocearCelda(cumple, xs[i], ys[j], xs[i + 1], ys[j + 1], esquinas, niveles, salida);
    }
    cerrar(nx);
    abajo = arriba;
  }
  return salida;
}

const DIRECCIONES = Array.from({ length: 24 }, (_, i) => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)] as const);

/** ¿Hay zona a `radioPx` del punto? Un vértice calculado cae a un lado u otro de su frontera por redondeo. */
export function tocaRegion(cumple: Predicado, x: number, y: number, vp: Viewport, radioPx = 2.5): boolean {
  const rx = (radioPx * (vp.domX[1] - vp.domX[0])) / vp.anchoPx, ry = (radioPx * (vp.domY[1] - vp.domY[0])) / vp.altoPx;
  return cumple(x, y) || DIRECCIONES.some(([c, s]) => cumple(x + c * rx, y + s * ry));
}

/** ¿Pasa por el punto la curva donde `diferencia` cambia de signo? */
export function pasaPor(diferencia: (x: number, y: number) => number, x: number, y: number, vp: Viewport, radioPx = 1): boolean {
  const rx = (radioPx * (vp.domX[1] - vp.domX[0])) / vp.anchoPx, ry = (radioPx * (vp.domY[1] - vp.domY[0])) / vp.altoPx;
  let mas = false, menos = false;
  for (const [c, s] of DIRECCIONES) {
    const v = diferencia(x + c * rx, y + s * ry);
    if (v >= 0) mas = true;
    if (v <= 0) menos = true;
  }
  return mas && menos;
}
