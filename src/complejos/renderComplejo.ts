import type { Viewport } from "../engine/contracts";
import { colorCurva, paletaPlano, type ColorRGBA } from "../engine/rendering/paleta";
import { aPantallaX, aPantallaY } from "../engine/scene/viewport-utils";
import type { Etiqueta, Obstaculos, Px } from "../geometria/etiquetas";
import type { BloqueComplejo, PiezaNumero } from "./lectura";
import { anguloLatex, moduloLatex, numero } from "./latex";
import { esCero, esImaginario, esReal, type Complejo } from "./numero";
import type { PuntoComplejo } from "./vista";

const LIMITE_PX = 1e6;
const ARCO_PX = 34, PUNTA_PX = 9;
/** Con más números que estos, el plano solo rotula el elegido. */
const ROTULOS_MAXIMOS = 16;
const GIRO_MAXIMO = 12 * Math.PI;

const css = ([r, g, b, a]: ColorRGBA, alfa = 1): string => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a * alfa})`;
const acotar = (v: number): number => Math.max(-LIMITE_PX, Math.min(LIMITE_PX, v));
const enPx = (vp: Viewport, x: number, y: number): Px => ({ x: acotar(aPantallaX(vp, x)), y: acotar(aPantallaY(vp, y)) });
export const complejoAPx = (vp: Viewport, z: Complejo): Px => enPx(vp, z.re.n, z.im.n);
const largoPx = (vp: Viewport, r: number): number => acotar(r / (vp.domX[1] - vp.domX[0]) * vp.anchoPx);

/** Del punto `a` al `b` girando y creciendo a la vez: así se ve que multiplicar es girar y estirar. */
function giro(vp: Viewport, desde: Complejo, radio: number, grados: number): Px[] {
  const total = grados * Math.PI / 180, a0 = Math.atan2(desde.im.n, desde.re.n), n = Math.max(2, Math.min(240, Math.ceil(Math.abs(total) / 0.06) + 1));
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = i / n, r = desde.mod.n * radio ** s, g = a0 + total * s;
    return enPx(vp, r * Math.cos(g), r * Math.sin(g));
  });
}
const conGiro = (p: PiezaNumero): { readonly radio: number; readonly grados: number } | null => {
  const o = p.operacion;
  if (!o || esCero(p.valor)) return null;
  if (o.op === "*" && !esCero(o.a) && o.b.arg) return { radio: o.b.mod.n, grados: o.b.arg.grados };
  if (o.op === "/" && o.b.arg) return { radio: 1 / o.b.mod.n, grados: -o.b.arg.grados };
  if (o.op === "pot" && o.n > 0 && o.a.arg) return { radio: o.a.mod.n ** (o.n - 1), grados: o.a.arg.grados * (o.n - 1) };
  return null;
};
const circunferencias = (b: BloqueComplejo): { readonly r: number; readonly color: number }[] => b.piezas.flatMap((p, color) =>
  p.clase === "raices" && !esCero(p.de) ? [{ r: p.raices[0].mod.n, color }]
    : p.clase === "ecuacion" && p.resolucion.metodo === "binomia" ? [{ r: p.resolucion.raices[0].valor.mod.n, color }]
      : p.clase === "numero" && p.operacion?.op === "abs" ? [{ r: p.operacion.a.mod.n, color }] : []);

export interface Encuadre { readonly x: number; readonly y: number; readonly semiY: number }
export function encuadreComplejo(b: BloqueComplejo, puntos: readonly PuntoComplejo[], ancho: number, alto: number, bordes: { readonly derecho: number; readonly inferior: number }): Encuadre {
  const xs = [0], ys = [0], poner = (x: number, y: number): void => { if (Number.isFinite(x) && Number.isFinite(y)) { xs.push(x); ys.push(y); } };
  for (const { z } of puntos) poner(z.re.n, z.im.n);
  for (const { r } of circunferencias(b)) { poner(r, r); poner(-r, -r); }
  for (const p of b.piezas) if (p.clase === "numero" && p.operacion) {
    const o = p.operacion;
    poner(o.a.re.n, o.a.im.n);
    if ((o.op === "+" || o.op === "-")) poner(o.b.re.n, o.b.im.n);
  }
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], margen = 44;
  const utilX = Math.max(60, ancho - margen - bordes.derecho), utilY = Math.max(60, alto - margen - bordes.inferior);
  const porPixel = Math.max((x1 - x0) / utilX, (y1 - y0) / utilY) || 4 / utilY;
  return { x: (x0 + x1) / 2 + porPixel * (bordes.derecho - margen) / 2, y: (y0 + y1) / 2 - porPixel * (bordes.inferior - margen) / 2, semiY: porPixel * alto / 2 };
}

const conArgumento = (z: Complejo): boolean => z.arg !== null && z.arg.grados !== 0;
const radioArco = (vp: Viewport, z: Complejo): number => Math.min(ARCO_PX, 0.55 * largoPx(vp, z.mod.n));

export function dibujarComplejos(
  ctx: CanvasRenderingContext2D, vp: Viewport, b: BloqueComplejo, puntos: readonly PuntoComplejo[], elegido: string | null, activo: string | null,
): void {
  const pal = paletaPlano(), o = enPx(vp, 0, 0);
  const trazar = (pts: readonly Px[], cerrar = false): void => {
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    if (cerrar) ctx.closePath();
  };
  const pluma = (color: string, ancho: number, trazo: readonly number[] = []): void => { ctx.strokeStyle = color; ctx.lineWidth = ancho; ctx.setLineDash([...trazo]); };
  const punta = (a: Px, c: Px, color: string, largo = PUNTA_PX): void => {
    const d = Math.hypot(c.x - a.x, c.y - a.y);
    if (d < 2) return;
    const u = { x: (c.x - a.x) / d, y: (c.y - a.y) / d }, l = Math.min(largo, d * 0.6);
    ctx.fillStyle = color;
    trazar([c, { x: c.x - u.x * l - u.y * l * 0.42, y: c.y - u.y * l + u.x * l * 0.42 }, { x: c.x - u.x * l + u.y * l * 0.42, y: c.y - u.y * l - u.x * l * 0.42 }], true);
    ctx.fill();
  };
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";

  for (const { r, color } of circunferencias(b)) {
    ctx.beginPath();
    ctx.arc(o.x, o.y, largoPx(vp, r), 0, 2 * Math.PI);
    pluma(css(colorCurva(color), 0.75), 1.3, [6, 5]);
    ctx.stroke();
  }
  b.piezas.forEach((p, i) => {
    const color = colorCurva(i), suyos = puntos.filter((x) => x.pieza === p).map((x) => complejoAPx(vp, x.z));
    if ((p.clase === "raices" || (p.clase === "ecuacion" && p.resolucion.metodo === "binomia")) && suyos.length > 2) {
      trazar(suyos, true);
      ctx.fillStyle = css(color, 0.08);
      ctx.fill();
      pluma(css(color, 0.55), 1.2);
      ctx.stroke();
    }
    if (p.clase === "potencias" && p.potencias.length > 1 && p.de.arg) {
      const g = p.de.arg.grados * (p.potencias.length - 1);
      if (Math.abs(g) * Math.PI / 180 <= GIRO_MAXIMO * 2) { trazar(giro(vp, p.de, p.de.mod.n ** (p.potencias.length - 1), g)); pluma(css(color, 0.7), 1.3, [1.5, 5]); ctx.stroke(); }
    }
    if (p.clase !== "numero" || !p.operacion) return;
    const { op, a } = p.operacion, z = complejoAPx(vp, p.valor), pa = complejoAPx(vp, a);
    if (op === "+" || op === "-") {
      const pb = complejoAPx(vp, p.operacion.b);
      pluma(css(color, 0.75), 1.3, [6, 5]);
      if (op === "+") { trazar([pa, z, pb]); ctx.stroke(); } else { trazar([pb, pa]); ctx.stroke(); punta(pb, pa, css(color, 0.75)); }
    } else if (op === "conj" && !esReal(a)) {
      trazar([pa, z]); pluma(css(color, 0.75), 1.3, [6, 5]); ctx.stroke();
    }
    const g = conGiro(p);
    if (g && Math.abs(g.grados) * Math.PI / 180 <= GIRO_MAXIMO) {
      const camino = giro(vp, a, g.radio, g.grados);
      trazar(camino); pluma(css(color, 0.75), 1.3, [1.5, 5]); ctx.stroke();
      ctx.setLineDash([]);
      punta(camino[camino.length - 2], camino[camino.length - 1], css(color, 0.9), 7);
    }
  });

  const marcado = puntos.find((p) => p.id === elegido);
  if (marcado) {
    const { z } = marcado, p = complejoAPx(vp, z), color = colorCurva(marcado.color);
    if (!esReal(z) && !esImaginario(z)) {
      pluma(pal.etiqueta, 1.1, [3, 4]);
      trazar([{ x: o.x, y: p.y }, p, { x: p.x, y: o.y }]);
      ctx.stroke();
    }
    if (conArgumento(z)) {
      const r = radioArco(vp, z), g = -z.arg!.grados * Math.PI / 180;
      ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.arc(o.x, o.y, r, 0, g, g < 0); ctx.closePath();
      ctx.fillStyle = css(color, 0.18); ctx.fill();
      ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, g, g < 0);
      pluma(css(color), 1.4); ctx.stroke();
    }
  }
  for (const p of puntos) {
    const q = complejoAPx(vp, p.z), solo = p.pieza.clase !== "numero", fuerte = p.id === elegido || p.id === activo, tinta = css(colorCurva(p.color), solo && !fuerte ? 0.6 : 1);
    if (!esCero(p.z)) {
      const d = Math.hypot(q.x - o.x, q.y - o.y), corte = d > PUNTA_PX ? (d - PUNTA_PX * 0.7) / d : 0;
      trazar([o, { x: o.x + (q.x - o.x) * corte, y: o.y + (q.y - o.y) * corte }]);
      pluma(tinta, fuerte ? 2.8 : solo ? 1.3 : 2);
      ctx.stroke();
      punta(o, q, tinta, fuerte ? PUNTA_PX + 2 : PUNTA_PX);
    }
    if (esCero(p.z) || p.movible || solo) {
      ctx.beginPath(); ctx.arc(q.x, q.y, p.id === activo ? 6.5 : 4.5, 0, 2 * Math.PI);
      ctx.fillStyle = css(colorCurva(p.color)); ctx.fill();
      ctx.setLineDash([]); ctx.strokeStyle = pal.halo; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  ctx.restore();
}

/** Ancho aproximado de una fórmula corta ya compuesta: basta para que no se pisen. */
export function medidaDe(tex: string): { readonly ancho: number; readonly alto: number } {
  const fraccion = /\\frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(tex);
  if (fraccion) {
    const [arriba, abajo, resto] = [fraccion[1], fraccion[2], tex.replace(fraccion[0], "")].map(medidaDe);
    return { ancho: 0.75 * Math.max(arriba.ancho, abajo.ancho) + 4 + resto.ancho, alto: 26 };
  }
  const limpio = tex.replace(/\\(?:left|right|,|;|\s)/g, "").replace(/\^\\circ/g, "'").replace(/\\[a-zA-Z]+/g, "x").replace(/[_^]\{?(\w+)\}?/g, "'").replace(/[{}\s]/g, "");
  return { ancho: 9.5 * limpio.replace(/'/g, "").length + 6 * (limpio.split("'").length - 1), alto: 17 };
}

export interface EtiquetaComplejo extends Etiqueta { readonly tex: string; readonly tinta: string }
const ALOJA_ROTULO = 64;
export function etiquetasComplejo(
  vp: Viewport, b: BloqueComplejo, puntos: readonly PuntoComplejo[], elegido: string | null, bordeDerecho: number,
): { readonly etiquetas: readonly EtiquetaComplejo[]; readonly obstaculos: Obstaculos } {
  const pal = paletaPlano(), o = enPx(vp, 0, 0), etiquetas: EtiquetaComplejo[] = [];
  const poner = (id: string, tex: string, tinta: string, candidatos: (m: { ancho: number; alto: number }) => Px[]): void => {
    const m = medidaDe(tex);
    etiquetas.push({ id, tex, tinta, ...m, candidatos: candidatos(m) });
  };
  const dentro = (p: Px): boolean => p.x > -20 && p.x < vp.anchoPx + 20 && p.y > -20 && p.y < vp.altoPx + 20;
  const alrededor = (p: Px, m: { ancho: number; alto: number }): Px[] => {
    const g0 = Math.hypot(p.x - o.x, p.y - o.y) < 1 ? -Math.PI / 4 : Math.atan2(p.y - o.y, p.x - o.x);
    return [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6].flatMap((giroDe) => [8, 15].map((d) => {
      const g = g0 + giroDe;
      return { x: p.x + Math.cos(g) * (d + m.ancho / 2), y: p.y + Math.sin(g) * (d + m.alto / 2) };
    }));
  };
  const yEje = Math.max(14, Math.min(vp.altoPx - 14, o.y)), xEje = Math.max(16, Math.min(vp.anchoPx - 16, o.x));
  const xRe = vp.anchoPx - bordeDerecho - 14;
  poner("eje:re", "\\operatorname{Re}", pal.etiqueta, () => [{ x: xRe, y: yEje - 13 }, { x: xRe, y: yEje + 26 }, { x: xRe - 34, y: yEje - 13 }]);
  poner("eje:im", "\\operatorname{Im}", pal.etiqueta, () => [{ x: xEje + 16, y: 12 }, { x: xEje - 16, y: 12 }, { x: xEje + 16, y: 36 }]);
  const vistos = puntos.filter((p) => p.id === elegido || puntos.length <= ROTULOS_MAXIMOS);
  for (const p of [...vistos].sort((x, y) => Number(y.id === elegido) - Number(x.id === elegido))) {
    const q = complejoAPx(vp, p.z);
    if (dentro(q)) poner(`z:${p.id}`, p.multiplicidad > 1 ? `{${p.tex}\\,(\\times ${p.multiplicidad})}` : p.tex, css(colorCurva(p.color)), (m) => alrededor(q, m));
  }
  const marcado = puntos.find((p) => p.id === elegido);
  if (marcado && !esCero(marcado.z)) {
    const { z } = marcado, q = complejoAPx(vp, z), color = css(colorCurva(marcado.color)), d = Math.hypot(q.x - o.x, q.y - o.y);
    if (dentro(q) && d > 60) {
      const n = { x: -(q.y - o.y) / d, y: (q.x - o.x) / d };
      poner("r", moduloLatex(z).tex, color, (m) => [0.55, 0.7, 0.42].flatMap((s) => [1, -1].map((lado) => {
        const fuera = lado * (6 + Math.abs(n.x) * m.ancho / 2 + Math.abs(n.y) * m.alto / 2);
        return { x: o.x + (q.x - o.x) * s + n.x * fuera, y: o.y + (q.y - o.y) * s + n.y * fuera };
      })));
    }
    if (conArgumento(z) && dentro(o)) {
      const g = -z.arg!.grados * Math.PI / 180, r = radioArco(vp, z);
      poner("arg", anguloLatex(z.arg!).tex, color, (m) => [0.5, 0.65, 0.35, 0.8].flatMap((s) => [8, 16].map((mas) => ({ x: o.x + Math.cos(g * s) * (r + mas + m.ancho / 2), y: o.y + Math.sin(g * s) * (r + mas + m.alto / 2) }))));
    }
    if (!esReal(z) && !esImaginario(z) && dentro(q)) {
      const medio = { x: (o.x + q.x) / 2, y: (o.y + q.y) / 2 }, arriba = q.y < o.y ? -1 : 1, fuera = q.x > o.x ? 1 : -1, im = numero(z.im).tex;
      if (Math.abs(q.x - o.x) > ALOJA_ROTULO) poner("re", numero(z.re).tex, pal.etiqueta, (m) => [6, 14].map((d) => ({ x: medio.x, y: q.y + arriba * (d + m.alto / 2) })));
      if (Math.abs(q.y - o.y) > ALOJA_ROTULO) poner("im", im === "1" ? "i" : im === "-1" ? "-i" : `${im}i`, pal.etiqueta, (m) => [7, 15].map((d) => ({ x: q.x + fuera * (d + m.ancho / 2), y: medio.y })));
    }
  }
  const tramos: [Px, Px][] = [[{ x: o.x, y: 0 }, { x: o.x, y: vp.altoPx }], [{ x: 0, y: o.y }, { x: vp.anchoPx, y: o.y }]];
  const xBotones = vp.anchoPx - bordeDerecho + 4;
  tramos.push([{ x: xBotones, y: 0 }, { x: xBotones, y: 3 * bordeDerecho }]);
  for (const p of puntos) tramos.push([o, complejoAPx(vp, p.z)]);
  for (const p of b.piezas) if (p.clase === "numero" && p.operacion?.op === "+") {
    const z = complejoAPx(vp, p.valor);
    tramos.push([complejoAPx(vp, p.operacion.a), z], [complejoAPx(vp, p.operacion.b), z]);
  }
  return {
    etiquetas,
    obstaculos: { tramos, circulos: circunferencias(b).map(({ r }) => ({ c: o, r: largoPx(vp, r) })), puntos: puntos.map((p) => complejoAPx(vp, p.z)) },
  };
}
