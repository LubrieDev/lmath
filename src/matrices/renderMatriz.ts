import { corto, igual, numero } from "../complejos/latex";
import { medidaDe } from "../complejos/renderComplejo";
import type { Viewport } from "../engine/contracts";
import { colorCurva, paletaPlano, type ColorRGBA } from "../engine/rendering/paleta";
import { aPantallaX, aPantallaY } from "../engine/scene/viewport-utils";
import type { Etiqueta, Obstaculos, Px } from "../geometria/etiquetas";
import { lambda, propioLatex } from "./latex";
import type { PiezaSistema } from "./lectura";
import type { Matriz } from "./matriz";
import type { Flecha, Vista } from "./vista";

const LIMITE_PX = 1e6, PUNTA_PX = 10;
const LINEAS_MAXIMAS = 40;
type Par = readonly [number, number];
type Lineal2 = readonly [number, number, number, number];

const css = ([r, g, b, a]: ColorRGBA, alfa = 1): string => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a * alfa})`;
const acotar = (v: number): number => Math.max(-LIMITE_PX, Math.min(LIMITE_PX, v));
export const enPx = (vp: Viewport, [x, y]: Par): Px => ({ x: acotar(aPantallaX(vp, x)), y: acotar(aPantallaY(vp, y)) });
export const parDe = (m: Matriz, j = 0): Par => [m.filas[0][j].n, m.filas[1][j].n];

/** De la identidad a `m`: con `avance` 0 la cuadrícula está quieta y con 1, transformada. */
const intermedia = (m: Matriz | null, avance: number): Lineal2 => {
  const [a, b, c, d] = m ? [...m.filas[0], ...m.filas[1]].map((v) => v.n) : [1, 0, 0, 1];
  return [1 + (a - 1) * avance, b * avance, c * avance, 1 + (d - 1) * avance];
};
const aplicar = ([a, b, c, d]: Lineal2, [x, y]: Par): Par => [a * x + b * y, c * x + d * y];

/** Cada recta como `a·x + b·y = c`. */
const rectasDe = (p: PiezaSistema): { readonly n: Par; readonly c: number }[] => p.a.filas.map((f, i) => ({ n: [f[0].n, f[1].n], c: p.b.filas[i][0].n }));
const solucionUnica = (p: PiezaSistema): Par | null => p.solucion.particular && !p.solucion.libres.length ? parDe(p.solucion.particular) : null;

/** Dónde está la punta de una flecha a mitad de la transformación. */
export function puntaDe(v: Vista, f: Flecha, avance: number): Par {
  const fin = parDe(f.v);
  if (avance >= 1 || !v.transforma || f.id === "v") return fin;
  if (f.id === "c0" || f.id === "c1") return aplicar(intermedia(v.transforma, avance), f.id === "c0" ? [1, 0] : [0, 1]);
  const antes = v.flechas.find((x) => x.id === "v");
  return antes ? aplicar(intermedia(v.transforma, avance), parDe(antes.v)) : fin;
}

export interface Encuadre { readonly x: number; readonly y: number; readonly semiY: number }
export function encuadreMatriz(v: Vista, ancho: number, alto: number, bordes: { readonly derecho: number; readonly inferior: number }): Encuadre {
  const ps: Par[] = [[0, 0]];
  if (v.transforma && !v.propios) ps.push([1, 1], [1, 0], [0, 1]);
  if (v.transforma) ps.push(...([[1, 0], [0, 1], [1, 1]] as const).map((p) => aplicar(intermedia(v.transforma, 1), p)));
  for (const f of v.flechas) ps.push(parDe(f.v));
  if (v.figura) for (const m of [v.figura.antes, v.figura.despues]) m.filas[0].forEach((_, j) => ps.push(parDe(m, j)));
  if (v.sistema) {
    const s = solucionUnica(v.sistema);
    if (s) ps.push(s, [s[0] - 2, s[1] - 2], [s[0] + 2, s[1] + 2]);
    else for (const { n, c } of rectasDe(v.sistema)) { const d = n[0] ** 2 + n[1] ** 2; if (d) ps.push([n[0] * c / d, n[1] * c / d]); }
  }
  const buenos = ps.filter((p) => p.every(Number.isFinite)), xs = buenos.map((p) => p[0]), ys = buenos.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], margen = 48;
  const utilX = Math.max(60, ancho - margen - bordes.derecho), utilY = Math.max(60, alto - margen - bordes.inferior);
  const porPixel = Math.max((x1 - x0) / utilX, (y1 - y0) / utilY, 2 / Math.min(utilX, utilY));
  return { x: (x0 + x1) / 2 + porPixel * (bordes.derecho - margen) / 2, y: (y0 + y1) / 2 - porPixel * (bordes.inferior - margen) / 2, semiY: porPixel * alto / 2 };
}

/** El paso de la cuadrícula del plano, para deformar la misma que se ve. */
function pasoRejilla(vp: Viewport): number {
  const crudo = 60 * (vp.domX[1] - vp.domX[0]) / vp.anchoPx, base = 10 ** Math.floor(Math.log10(crudo));
  return base * ([1, 2, 5, 10].find((k) => k * base >= crudo) ?? 10);
}

export function dibujarMatriz(ctx: CanvasRenderingContext2D, vp: Viewport, v: Vista, avance: number, activa: string | null): void {
  const pal = paletaPlano(), o = enPx(vp, [0, 0]), color = colorCurva(v.color), t = intermedia(v.transforma, avance);
  const lejos = 2 * Math.max(...[...vp.domX, ...vp.domY].map(Math.abs));
  const trazar = (ps: readonly Par[], cerrar = false): void => {
    ctx.beginPath();
    ps.forEach((p, i) => { const q = enPx(vp, p); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
    if (cerrar) ctx.closePath();
  };
  const pluma = (tinta: string, ancho: number, trazo: readonly number[] = []): void => { ctx.strokeStyle = tinta; ctx.lineWidth = ancho; ctx.setLineDash([...trazo]); };
  const recta = (p: Par, d: Par): void => {
    const l = Math.hypot(...d), s = (lejos + Math.hypot(...p)) * 1.5 / l;
    trazar([[p[0] - d[0] * s, p[1] - d[1] * s], [p[0] + d[0] * s, p[1] + d[1] * s]]);
  };
  const punto = (p: Par, radio: number, tinta: string): void => {
    const q = enPx(vp, p);
    ctx.beginPath(); ctx.arc(q.x, q.y, radio, 0, 2 * Math.PI); ctx.fillStyle = tinta; ctx.fill();
    ctx.setLineDash([]); ctx.strokeStyle = pal.halo; ctx.lineWidth = 1.5; ctx.stroke();
  };
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";

  if (v.transforma) {
    const paso = pasoRejilla(vp), det = t[0] * t[3] - t[1] * t[2], sing = Math.abs(det) < 1e-9 * Math.max(1, ...t.map((x) => x * x));
    if (!sing) {
      pluma(css(color, 0.3), 1);
      // Las rectas x = k y y = k que, ya transformadas, pasan por la vista.
      const esquinas = vp.domX.flatMap((x) => vp.domY.map((y): Par => [(t[3] * x - t[1] * y) / det, (-t[2] * x + t[0] * y) / det]));
      for (const eje of [0, 1] as const) {
        const ks = esquinas.map((p) => p[eje]), k0 = Math.ceil(Math.min(...ks) / paso), k1 = Math.floor(Math.max(...ks) / paso);
        if (k1 - k0 > 6 * LINEAS_MAXIMAS) continue;
        for (let k = k0; k <= k1; k++) { const p: Par = eje ? [0, k * paso] : [k * paso, 0]; recta(aplicar(t, p), aplicar(t, eje ? [1, 0] : [0, 1])); ctx.stroke(); }
      }
    } else {
      const d = aplicar(t, [1, 0]), dir = Math.hypot(...d) > 1e-12 ? d : aplicar(t, [0, 1]);
      if (Math.hypot(...dir) > 1e-12) { recta([0, 0], dir); pluma(css(color, 0.55), 1.6); ctx.stroke(); }
    }
    const cuadrado: readonly Par[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    if (!v.figura) {
      trazar(cuadrado, true); pluma(pal.etiqueta, 1.1, [4, 4]); ctx.stroke();
      trazar(cuadrado.map((p) => aplicar(t, p)), true);
      ctx.fillStyle = css(color, 0.16); ctx.fill();
      pluma(css(color, 0.6), 1.2); ctx.stroke();
    }
  }
  if (v.figura) {
    const antes = v.figura.antes.filas[0].map((_, j) => parDe(v.figura!.antes, j)), ahora = antes.map((p) => aplicar(t, p));
    trazar(antes, true); pluma(pal.etiqueta, 1.4, [5, 4]); ctx.stroke();
    trazar(ahora, true); ctx.fillStyle = css(color, 0.18); ctx.fill(); pluma(css(color), 2.2); ctx.stroke();
    antes.forEach((p) => punto(p, 3, pal.etiqueta));
    ahora.forEach((p) => punto(p, 4, css(color)));
  }
  v.propios?.propios.valores.forEach((x) => {
    if (x.vectores.length !== 1) return;
    recta([0, 0], parDe(x.vectores[0]));
    pluma(pal.etiqueta, 1.4, [7, 5]); ctx.stroke();
  });
  if (v.sistema) {
    rectasDe(v.sistema).forEach(({ n: [a, b], c }, i) => {
      const d = a * a + b * b;
      if (!d) return;
      recta([a * c / d, b * c / d], [-b, a]);
      pluma(css(colorCurva(v.color + i)), 2); ctx.stroke();
    });
    const s = solucionUnica(v.sistema);
    if (s) punto(s, 5, pal.etiqueta);
  }
  for (const f of v.flechas) {
    const fin = puntaDe(v, f, avance), q = enPx(vp, fin), d = Math.hypot(q.x - o.x, q.y - o.y), tinta = css(colorCurva(f.color), f.tenue ? 0.6 : 1), fuerte = activa === f.id;
    if (d > 2) {
      const l = Math.min(PUNTA_PX + (fuerte ? 2 : 0), d * 0.6), u = { x: (q.x - o.x) / d, y: (q.y - o.y) / d };
      ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(q.x - u.x * l * 0.7, q.y - u.y * l * 0.7);
      pluma(tinta, fuerte ? 3 : f.tenue ? 1.6 : 2.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(q.x, q.y);
      ctx.lineTo(q.x - u.x * l - u.y * l * 0.42, q.y - u.y * l + u.x * l * 0.42);
      ctx.lineTo(q.x - u.x * l + u.y * l * 0.42, q.y - u.y * l - u.x * l * 0.42);
      ctx.closePath(); ctx.fillStyle = tinta; ctx.fill();
    }
    if (f.asa || d <= 2) punto(fin, fuerte ? 6.5 : 4.5, tinta);
  }
  ctx.restore();
}

export interface EtiquetaMatriz extends Etiqueta { readonly tex: string; readonly tinta: string }
export function etiquetasMatriz(vp: Viewport, v: Vista, avance: number, bordeDerecho: number): { readonly etiquetas: readonly EtiquetaMatriz[]; readonly obstaculos: Obstaculos } {
  const pal = paletaPlano(), o = enPx(vp, [0, 0]), etiquetas: EtiquetaMatriz[] = [], tramos: [Px, Px][] = [];
  const color = colorCurva(v.color), t = intermedia(v.transforma, avance);
  const poner = (id: string, tex: string, tinta: string, candidatos: (m: { ancho: number; alto: number }) => Px[]): void => { const m = medidaDe(tex); etiquetas.push({ id, tex, tinta, ...m, candidatos: candidatos(m) }); };
  const dentro = (p: Px): boolean => p.x > 0 && p.x < vp.anchoPx - bordeDerecho && p.y > 0 && p.y < vp.altoPx;
  const alrededor = (p: Px, m: { ancho: number; alto: number }, hacia = Math.atan2(p.y - o.y, p.x - o.x)): Px[] => [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, Math.PI].flatMap((g) => [8, 16].map((d) =>
    ({ x: p.x + Math.cos(hacia + g) * (d + m.ancho / 2), y: p.y + Math.sin(hacia + g) * (d + m.alto / 2) })));
  for (const f of v.flechas) {
    const q = enPx(vp, puntaDe(v, f, avance));
    if (dentro(q)) poner(`f:${f.id}`, f.tex, css(colorCurva(f.color)), (m) => alrededor(q, m));
    tramos.push([o, q]);
  }
  if (v.transforma && !v.figura && !v.propios && avance >= 1 && v.flechas.some((f) => f.id === "c0")) {
    const det = t[0] * t[3] - t[1] * t[2], c = enPx(vp, aplicar(t, [0.5, 0.5]));
    const lado = Math.abs(det) / ((vp.domX[1] - vp.domX[0]) / vp.anchoPx) ** 2;
    if (lado > 2200 && dentro(c)) poner("det", `\\det=${corto(Number(det.toPrecision(10)))}`, css(color), () => [c, { x: c.x, y: c.y + 18 }, { x: c.x, y: c.y - 18 }, { x: c.x + 24, y: c.y }, { x: c.x - 24, y: c.y }]);
  }
  /** Rótulo sobre una recta: donde quepa a lo largo de ella, a un lado u otro. */
  const sobreRecta = (id: string, tex: string, tinta: string, p: Par, d: Par): void => {
    const l = Math.hypot(...d), porPixel = (vp.domX[1] - vp.domX[0]) / vp.anchoPx, u: Par = [d[0] / l, d[1] / l];
    poner(id, tex, tinta, (m) => { const sitios = [0.36, 0.3, 0.22, 0.42].flatMap((s) => [1, -1].flatMap((lado) => {
      const largo = lado * s * Math.min(vp.anchoPx, vp.altoPx) * porPixel * 1.05, q = enPx(vp, [p[0] + u[0] * largo, p[1] + u[1] * largo]);
      const lejos = 6 + (Math.abs(u[1]) * m.ancho + Math.abs(u[0]) * m.alto) / 2;
      return [1, -1].map((w) => ({ x: q.x + w * u[1] * lejos, y: q.y + w * u[0] * lejos }));
    })), vistos = sitios.filter(dentro); return vistos.length ? vistos : sitios; });
  };
  v.propios?.propios.valores.forEach((x, k) => {
    if (x.vectores.length === 1) sobreRecta(`l${k}`, `${lambda(v.propios!, k)}${igual(propioLatex(x))}`, pal.etiqueta, [0, 0], parDe(x.vectores[0]));
  });
  if (v.sistema) {
    const p = v.sistema, s = solucionUnica(p), centro: Par = s ?? [(vp.domX[0] + vp.domX[1]) / 2, (vp.domY[0] + vp.domY[1]) / 2];
    rectasDe(p).forEach(({ n: [a, b], c }, i) => {
      const d = a * a + b * b;
      if (!d) return;
      const resto = (c - a * centro[0] - b * centro[1]) / d, pie: Par = [centro[0] + a * resto, centro[1] + b * resto];
      sobreRecta(`r${i}`, `r_{${i + 1}}`, css(colorCurva(v.color + i)), pie, [-b, a]);
      tramos.push([enPx(vp, [pie[0] - b * 1e3, pie[1] + a * 1e3]), enPx(vp, [pie[0] + b * 1e3, pie[1] - a * 1e3])]);
    });
    if (s) { const q = enPx(vp, s), [x, y] = p.solucion.particular!.filas.map((f) => numero(f[0]).tex); if (dentro(q)) poner("sol", `(${x},\\,${y})`, pal.etiqueta, (m) => alrededor(q, m, 0)); }
  }
  const xBotones = vp.anchoPx - bordeDerecho + 4;
  tramos.push([{ x: xBotones, y: 0 }, { x: xBotones, y: 4 * bordeDerecho }]);
  return { etiquetas, obstaculos: { tramos, circulos: [], puntos: v.flechas.map((f) => enPx(vp, puntaDe(v, f, avance))) } };
}
