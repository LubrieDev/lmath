import type { Equilibrio } from "../diferenciales/contratos";
import type { Escena } from "../diferenciales/escena";
import { Curvas, css, enPx, escalas, puntaEn, trazarSuave } from "../diferenciales/renderEdo";
import type { Viewport } from "../engine/contracts";
import { type ColorRGBA, colorCurva, paletaPlano } from "../engine/rendering/paleta";
import { aPantallaX, aPantallaY } from "../engine/scene/viewport-utils";
import type { Marca } from "./bloqueVector";
import { type CampoPlano, sistemaDe } from "./campo";

/** El campo listo para pintarse; las líneas ya calculadas se guardan con él. */
export interface CampoDibujado { readonly campo: CampoPlano; readonly escena: Escena; readonly curvas: Curvas }
export const prepararCampo = (campo: CampoPlano, equilibrios: readonly Equilibrio[]): CampoDibujado => ({
  campo, curvas: new Curvas(),
  escena: { d: sistemaDe(campo.f, campo.letras), F: (_, [x, y]) => [...campo.en(x, y)], conFase: true, salidas: [], corridas: [], equilibrios },
});

const REJA = 34, LARGO = 30, MINIMO = 3;
/** Una flecha por celda, centrada en su punto; las largas son las de los vectores mayores de la vista. */
export function dibujarFlechas(ctx: CanvasRenderingContext2D, vp: Viewport, { en }: Pick<CampoPlano, "en">, tinta: string, desfase: number): void {
  const [sx, sy] = escalas(vp), x0 = ((aPantallaX(vp, 0) % REJA) + REJA) % REJA - REJA, y0 = ((aPantallaY(vp, 0) % REJA) + REJA) % REJA - REJA;
  const flechas: { x: number; y: number; vx: number; vy: number; m: number }[] = [];
  for (let x = x0 + desfase; x < vp.anchoPx + REJA; x += REJA) for (let y = y0 + desfase; y < vp.altoPx + REJA; y += REJA) {
    const [p, q] = en(vp.domX[0] + x / sx, vp.domY[1] - y / sy), vx = p * sx, vy = -q * sy, m = Math.hypot(vx, vy);
    if (m > 0 && Number.isFinite(m)) flechas.push({ x, y, vx, vy, m });
  }
  const orden = flechas.map((f) => f.m).sort((a, b) => a - b), tope = orden[Math.floor(0.95 * (orden.length - 1))] ?? 1;
  ctx.strokeStyle = tinta; ctx.lineWidth = 1.4; ctx.setLineDash([]);
  for (const { x, y, vx, vy, m } of flechas) {
    // La raíz deja ver también los vectores pequeños sin igualarlos a los grandes.
    const largo = LARGO * Math.sqrt(Math.min(1, m / tope));
    if (largo < MINIMO) continue;
    const ux = vx / m, uy = vy / m, lado = Math.min(4.4, largo * 0.3), cuello = largo / 2 - lado;
    ctx.beginPath(); ctx.moveTo(x - ux * largo / 2, y - uy * largo / 2); ctx.lineTo(x + ux * cuello, y + uy * cuello); ctx.stroke();
    puntaEn(ctx, { x: x + ux * cuello, y: y + uy * cuello }, vx, vy, lado, tinta);
  }
}

const BORDE = 10;
function dibujarLinea(ctx: CanvasRenderingContext2D, vp: Viewport, { escena, curvas }: CampoDibujado, p: readonly [number, number], tinta: string): void {
  const [sx, sy] = escalas(vp), { puntos } = curvas.de(escena, { x: 0, u: p }, true, vp);
  const trazo = puntos.map(({ x, u }) => { const [a, b] = escena.F(x, u); return { t: x, q: enPx(vp, u[0], u[1]), vx: a * sx, vy: -b * sy }; });
  ctx.setLineDash([]); ctx.strokeStyle = tinta; ctx.lineWidth = 2.4;
  trazarSuave(ctx, trazo);
  const vistos = trazo.filter(({ q }) => q.x > BORDE && q.x < vp.anchoPx - BORDE && q.y > BORDE && q.y < vp.altoPx - BORDE), medio = vistos[Math.floor(vistos.length * 0.62)];
  if (medio) puntaEn(ctx, medio.q, medio.vx, medio.vy, 6, tinta);
}

/** Con un campo, cada línea toma el color de su punto; con varios, el de su campo. */
export const colorLinea = (campos: readonly CampoDibujado[], c: CampoDibujado, m: Marca): ColorRGBA => colorCurva(campos.length > 1 ? c.campo.rol : m.rol);
export function dibujarCampos(ctx: CanvasRenderingContext2D, vp: Viewport, campos: readonly CampoDibujado[], salidas: readonly Marca[]): void {
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  campos.forEach((c, i) => {
    ctx.globalAlpha = 0.62;
    dibujarFlechas(ctx, vp, c.campo, css(colorCurva(c.campo.rol)), REJA / 2 + i * REJA / campos.length);
    ctx.globalAlpha = 1;
  });
  for (const c of campos) for (const m of salidas) dibujarLinea(ctx, vp, c, m.en, css(colorLinea(campos, c, m)));
  const pal = paletaPlano();
  for (const c of campos) for (const { en, clase } of c.escena.equilibrios) {
    const q = enPx(vp, en[0], en[1]), lleno = clase === "nodoEstable" || clase === "focoEstable";
    ctx.beginPath(); ctx.arc(q.x, q.y, 4.5, 0, 2 * Math.PI);
    ctx.fillStyle = lleno ? pal.etiqueta : pal.halo; ctx.fill();
    ctx.strokeStyle = lleno ? pal.halo : pal.etiqueta; ctx.lineWidth = 1.8; ctx.stroke();
  }
  ctx.restore();
}
