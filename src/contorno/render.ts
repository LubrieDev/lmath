import { contorno } from "../espacio/campos";
import { compilar3D } from "../espacio/compilar";
import { NOMBRES_EJE, type Vec3 } from "../espacio/contratos";
import { matizar, tintaDeAltura } from "../espacio/tintas";
import { css, enPx, escalas, puntaEn } from "../diferenciales/renderEdo";
import { medidaDe } from "../complejos/renderComplejo";
import type { Viewport } from "../engine/contracts";
import { colorCurva, paletaPlano, type ColorRGBA } from "../engine/rendering/paleta";
import { etiquetasEje } from "../engine/rendering/overlay/Overlay";
import type { Etiqueta, Obstaculos, Px } from "../geometria/etiquetas";
import { dibujarFlechas } from "../vector/renderCampo";
import { curvaDeNivel, esLlano, gradienteEn, mallar, nivelesEn, situarNumeros, tramoDe, type Malla, type Numero, type Tramos, type Zona } from "./curvas";
import type { Contorno } from "./lectura";

const CELDA = 4, OPACIDAD = 0.62, FLECHA = 46, RADIO = 5, LETRA = 11;

/** Lo que depende de la vista: se rehace al moverla o al cambiar la función. */
export interface Cuadro { readonly malla: Malla; readonly tramo: readonly [number, number] | null; readonly curvas: readonly { readonly nivel: number; readonly texto: string; readonly tramos: Tramos }[] }
export function cuadroDe(c: Contorno, vp: Viewport): Cuadro {
  const malla = mallar(c.altura, vp, CELDA), tramo = tramoDe(malla, c.altura), niveles = nivelesEn(c.niveles, tramo), textos = etiquetasEje(niveles);
  return { malla, tramo, curvas: niveles.map((nivel, i) => ({ nivel, texto: textos[i].replace("-", "−"), tramos: curvaDeNivel(malla, c.altura, nivel) })) };
}

export const colorPunto = (c: Contorno, i: number): ColorRGBA => { const color = c.escena.gradientes[i].estilo?.color; return colorCurva(typeof color === "number" ? color : i); };
export const colorLigadura = (c: Contorno, i: number): ColorRGBA => { const color = c.escena.ligaduras[i].estilo?.color; return colorCurva(typeof color === "number" ? color : c.escena.gradientes.length + i); };
/** Dónde está cada `gradient:`, en el plano. */
export const puntosDe = (c: Contorno): (readonly [number, number])[] => c.escena.gradientes.map((g) => g.en);

const ANCHO_ESCALA = 132, ALTO_ESCALA = 8, PASO_ESCALA = 3;
/** Lo que ocupa la barra de colores, para que ningún número caiga encima. */
export const zonaEscala = (vp: Viewport, desde: number): Zona => ({ x0: desde, y0: vp.altoPx - 42, x1: desde + ANCHO_ESCALA + 20, y1: vp.altoPx });

export interface Opciones { readonly marcas: readonly Vec3[]; readonly activa: number | null; /** Dónde empieza la barra de colores. */ readonly escala: number; readonly vedado: readonly Zona[]; readonly crearLienzo: () => HTMLCanvasElement }
export function dibujarContorno(ctx: CanvasRenderingContext2D, vp: Viewport, c: Contorno, cuadro: Cuadro, o: Opciones): void {
  const pal = paletaPlano(), conColor = c.aspecto.has("colors") && cuadro.tramo !== null, { malla, tramo } = cuadro;
  const parte = (z: number): number => !tramo || esLlano(tramo) ? 0.5 : (z - tramo[0]) / (tramo[1] - tramo[0]);
  /** Sin mapa detrás, el valor lo dice la propia curva; con la misma luz en todas se ven en claro y en oscuro. */
  const tintaNivel = (z: number): string => conColor ? pal.textoCrosshair : css(matizar(tintaDeAltura(parte(z)), 0.62, 1.15));
  const trazar = (t: Tramos): void => { ctx.beginPath(); for (let i = 0; i < t.length; i += 4) { ctx.moveTo(t[i], t[i + 1]); ctx.lineTo(t[i + 2], t[i + 3]); } ctx.stroke(); };
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.setLineDash([]);
  const eje = enPx(vp, 0, 0), letras: Zona[] = [{ x0: eje.x, y0: 0, x1: eje.x + 28, y1: 32 }, { x0: vp.anchoPx - 72, y0: eje.y - 30, x1: vp.anchoPx, y1: eje.y + 30 }];
  for (const { nivel, tramos } of cuadro.curvas) { ctx.strokeStyle = tintaNivel(nivel); ctx.globalAlpha = conColor ? 0.7 : 1; ctx.lineWidth = conColor ? 1.1 : 1.6; trazar(tramos); }
  ctx.globalAlpha = 1;
  if (c.aspecto.has("labels")) {
    ctx.font = `${LETRA}px ${pal.fuente}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const conAncho = cuadro.curvas.map((k) => ({ ...k, ancho: ctx.measureText(k.texto).width + 6 }));
    const numeros: Numero[] = situarNumeros(conAncho, malla, c.altura, { ancho: vp.anchoPx, alto: vp.altoPx }, [...o.vedado, ...letras, ...(conColor ? [zonaEscala(vp, o.escala)] : []), ...puntosDe(c).map(([x, y]) => { const p = enPx(vp, x, y); return { x0: p.x - 14, y0: p.y - 14, x1: p.x + 14, y1: p.y + 14 }; })]);
    for (const { x, y, giro, nivel } of numeros) {
      const { texto, ancho } = conAncho.find((k) => k.nivel === nivel)!;
      ctx.save();
      ctx.translate(x, y); ctx.rotate(giro);
      ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = "#000";
      ctx.fillRect(-ancho / 2, -LETRA / 2 - 1, ancho, LETRA + 2);
      ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = tintaNivel(nivel);
      ctx.fillText(texto, 0, 0.5);
      ctx.restore();
    }
  }
  if (c.aspecto.has("gradient")) {
    ctx.globalAlpha = 0.75;
    const paso = (vp.domX[1] - vp.domX[0]) / vp.anchoPx;
    dibujarFlechas(ctx, vp, { en: (x, y) => gradienteEn(c.altura, x, y, paso) }, conColor ? pal.textoCrosshair : pal.etiqueta, 17);
    ctx.globalAlpha = 1;
  }
  c.escena.ligaduras.forEach((l, i) => {
    const g = compilar3D(l.expr, NOMBRES_EJE)!;
    ctx.strokeStyle = css(colorLigadura(c, i)); ctx.lineWidth = 2.6;
    trazar(contorno((x, y) => g(x, y, 0), [[...vp.domX], [...vp.domY], [0, 1]], Math.ceil(vp.anchoPx / 6)).flatMap(([a, b]) => { const p = enPx(vp, ...a), q = enPx(vp, ...b); return [p.x, p.y, q.x, q.y]; }));
  });
  const disco = (q: Px, r: number, tinta: string): void => { ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 2 * Math.PI); ctx.fillStyle = tinta; ctx.fill(); ctx.strokeStyle = pal.halo; ctx.lineWidth = 1.3; ctx.stroke(); };
  for (const [x, y] of o.marcas) disco(enPx(vp, x, y), 4.2, pal.puntoNotable);
  const [sx, sy] = escalas(vp);
  puntosDe(c).forEach(([x, y], i) => {
    const q = enPx(vp, x, y), z = c.altura(x, y), tinta = css(colorPunto(c, i));
    if (Number.isFinite(z)) {
      ctx.strokeStyle = tinta; ctx.lineWidth = 2.4;
      trazar(curvaDeNivel(malla, c.altura, z));
      const [a, b] = gradienteEn(c.altura, x, y, 1 / sx), vx = a * sx, vy = -b * sy, l = Math.hypot(vx, vy);
      if (Number.isFinite(l) && l > 1e-6 * Math.max(1, Math.abs(z)) * sx) {
        const fin = { x: q.x + vx / l * FLECHA, y: q.y + vy / l * FLECHA };
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(fin.x, fin.y); ctx.stroke();
        puntaEn(ctx, fin, vx, vy, 6.5, tinta);
      }
    }
    disco(q, o.activa === i ? 7 : RADIO, tinta);
  });
  if (conColor && tramo) {
    if (!esLlano(tramo)) barra(tramo);
    // Al final y por debajo: así el color no tiñe la rejilla ni los números de los ejes.
    ctx.globalCompositeOperation = "destination-over"; ctx.globalAlpha = OPACIDAD; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(imagen(), -CELDA / 2, -CELDA / 2, malla.nx * CELDA, malla.ny * CELDA);
  }
  ctx.restore();

  function imagen(): HTMLCanvasElement {
    const lienzo = o.crearLienzo(), { nx, ny, v } = malla;
    lienzo.width = nx; lienzo.height = ny;
    const cc = lienzo.getContext("2d")!, datos = cc.createImageData(nx, ny);
    for (let i = 0; i < v.length; i++) {
      if (Number.isNaN(v[i])) continue;
      const [r, g, b] = tintaDeAltura(parte(v[i]));
      datos.data[4 * i] = r * 255; datos.data[4 * i + 1] = g * 255; datos.data[4 * i + 2] = b * 255; datos.data[4 * i + 3] = 255;
    }
    cc.putImageData(datos, 0, 0);
    return lienzo;
  }
  function barra([a, b]: readonly [number, number]): void {
    const x0 = o.escala, y = vp.altoPx - 16, [ta, tb] = etiquetasEje([a, b].map((k) => Number(k.toPrecision(3)))).map((s) => s.replace("-", "−"));
    ctx.clearRect(x0, y - 18, ANCHO_ESCALA, ALTO_ESCALA + 22);
    for (let k = 0; k < ANCHO_ESCALA; k += PASO_ESCALA) { ctx.fillStyle = css(tintaDeAltura((k + PASO_ESCALA / 2) / ANCHO_ESCALA)); ctx.fillRect(x0 + k, y, PASO_ESCALA, ALTO_ESCALA); }
    ctx.fillStyle = pal.textoCrosshair;
    for (const { nivel } of cuadro.curvas) { const u = parte(nivel); if (u > 0 && u < 1) ctx.fillRect(x0 + u * ANCHO_ESCALA - 0.5, y, 1, ALTO_ESCALA); }
    ctx.font = `${LETRA}px ${pal.fuente}`; ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left"; ctx.fillText(ta, x0, y - 5);
    ctx.textAlign = "right"; ctx.fillText(tb, x0 + ANCHO_ESCALA, y - 5);
  }
}

export interface EtiquetaContorno extends Etiqueta { readonly tex: string; readonly tinta: string }
const cifra = (k: number): string => String(Number(k.toPrecision(4)));
/** Los nombres de los ejes y, donde está el cursor o el punto agarrado, lo que vale la función. */
export function etiquetasContorno(vp: Viewport, c: Contorno, lectura: { readonly x: number; readonly y: number; readonly punto: number | null } | null, bordeDerecho: number): { readonly etiquetas: readonly EtiquetaContorno[]; readonly obstaculos: Obstaculos } {
  const pal = paletaPlano(), eje = enPx(vp, 0, 0), derecha = vp.anchoPx - bordeDerecho, etiquetas: EtiquetaContorno[] = [];
  const poner = (id: string, tex: string, tinta: string, candidatos: (m: { ancho: number; alto: number }) => Px[]): void => { const m = medidaDe(tex); etiquetas.push({ id, tex, tinta, ...m, candidatos: candidatos(m) }); };
  const y = Math.max(20, Math.min(vp.altoPx - 20, eje.y)), x = Math.max(20, Math.min(vp.anchoPx - 20, eje.x));
  poner("ejeH", "x", pal.etiqueta, (m) => [-1, 1].map((w) => ({ x: derecha - m.ancho / 2 - 4, y: y + w * (6 + m.alto / 2) })));
  poner("ejeV", "y", pal.etiqueta, (m) => [1, -1].map((w) => ({ x: x + w * (8 + m.ancho / 2), y: 12 + m.alto / 2 })));
  if (lectura) {
    const z = c.altura(lectura.x, lectura.y), q = enPx(vp, lectura.x, lectura.y);
    if (Number.isFinite(z)) poner("lectura", `f\\left(${cifra(lectura.x)},\\ ${cifra(lectura.y)}\\right)=${cifra(z)}`, lectura.punto === null ? pal.textoCrosshair : css(colorPunto(c, lectura.punto)),
      (m) => [1, -1].flatMap((w) => [{ x: q.x + 14 + m.ancho / 2, y: q.y - w * (10 + m.alto / 2) }, { x: q.x - 14 - m.ancho / 2, y: q.y - w * (10 + m.alto / 2) }]));
  }
  return { etiquetas, obstaculos: { tramos: [], circulos: [], puntos: [] } };
}
