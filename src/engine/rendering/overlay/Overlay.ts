// Overlay: capa de fondo del plano (rejilla tenue, ejes, marcas y números). AGNÓSTICA de la
// matemática: solo necesita el `Viewport`.

import type { Viewport } from "../../contracts";
import { aPantallaX, aPantallaY } from "../../scene/viewport-utils";
import { paletaPlano } from "../paleta";
import { generarMarcasPiCuadradas, marcasPiConPaso, pasoPiCercano, UNIDADES_EJES_NUMERICAS, type UnidadesEjes } from "./graduacionPi";

/** Paso "bonito" (1·10ⁿ, 2·10ⁿ, 5·10ⁿ) que cubre `rango` con ≤ maxTicks divisiones. */
function pasoBonito(rango: number, maxTicks: number): number {
  const base = Math.pow(10, Math.floor(Math.log10(rango / maxTicks)));
  const pasos = [1, 2, 5, 10].map((m) => m * base);
  return pasos.find((p) => rango / p <= maxTicks) ?? pasos[pasos.length - 1];
}

/**
 * Ticks en múltiplos de `paso` dentro de [min,max], con un cap defensivo `capN` de
 * iteraciones. Bucle por ÍNDICE entero, nunca acumulando `t += paso`: con la vista
 * centrada en un valor ENORME (el carril siguiendo 2x·e^(x²+1) lleva domY a ~1e17) el
 * paso (~2) cae por debajo del ULP de t (16) y `t += paso` NO cambia t → bucle infinito
 * en el hilo principal que congelaba Obsidian entero. El índice entero termina siempre;
 * n queda acotado por construcción (rango/paso ≤ maxTicks) y `capN` cubre cualquier
 * aritmética flotante degenerada.
 */
function ticksConPaso(min: number, max: number, paso: number, capN: number): number[] {
  if (!(paso > 0)) return [];
  const inicio = Math.ceil(min / paso) * paso;
  const n = Math.floor((max + 1e-9 - inicio) / paso);
  if (!Number.isFinite(n) || n < 0) return [];
  const ticks: number[] = [];
  for (let i = 0; i <= Math.min(n, capN); i++) {
    ticks.push(parseFloat((inicio + i * paso).toPrecision(10)));
  }
  return ticks;
}

/** Ticks "bonitos" (1·10ⁿ, 2·10ⁿ, 5·10ⁿ) para un rango. */
export function generarTicks(min: number, max: number, maxTicks = 10): number[] {
  const rango = max - min;
  if (!(rango > 0)) return [];
  return ticksConPaso(min, max, pasoBonito(rango, maxTicks), 4 * maxTicks);
}

/** Con los ejes a escalas más distintas que esto, un paso común amontona las etiquetas de uno. */
const DEFORMACION_MAXIMA = 1.5;
const ANCHO_ETIQUETA = 45;

/**
 * Ticks de rejilla con CELDAS CUADRADAS. Salvo con límites propios, la cámara mantiene la
 * escala px/unidad IDÉNTICA en ambos ejes (domX se deriva de domY·aspecto en redimensionar), así que
 * basta con usar EL MISMO paso de mundo en X e Y para que cada celda mida lo mismo en
 * píxeles: mismo paso · misma escala ⇒ mismo lado en px. NO toca los dominios.
 *
 * El paso común se elige a partir del eje MÁS CORTO en mundo (que con escala 1:1 es el
 * más corto en píxeles) para que ese eje conserve ~maxTicks divisiones; el eje más largo
 * recibe proporcionalmente MÁS líneas, todas del mismo tamaño (antes cada eje elegía su
 * paso "bonito" por separado: el ancho caía en 5 y el alto en 2 → celdas rectangulares).
 */
export function generarTicksCuadrados(
  vp: Viewport,
  maxTicks = 10
): { x: number[]; y: number[] } {
  const rangoX = vp.domX[1] - vp.domX[0];
  const rangoY = vp.domY[1] - vp.domY[0];
  if (!(rangoX > 0) || !(rangoY > 0)) return { x: [], y: [] };
  const deformacion = (vp.anchoPx / rangoX) / (vp.altoPx / rangoY);
  if (deformacion > DEFORMACION_MAXIMA || deformacion < 1 / DEFORMACION_MAXIMA) {
    return {
      x: generarTicks(vp.domX[0], vp.domX[1], Math.max(2, Math.floor(vp.anchoPx / ANCHO_ETIQUETA))),
      y: generarTicks(vp.domY[0], vp.domY[1], maxTicks),
    };
  }
  const rangoMin = Math.min(rangoX, rangoY);
  const paso = pasoBonito(rangoMin, maxTicks);
  // El eje largo necesita hasta (rangoMax/rangoMin) veces más líneas que el corto; el
  // cap acompaña esa proporción para no recortar la rejilla en vistas muy apaisadas,
  // manteniéndose acotado (misma defensa anti-cuelgue que generarTicks).
  const cap = 4 * maxTicks * Math.max(1, Math.ceil(Math.max(rangoX, rangoY) / rangoMin));
  return {
    x: ticksConPaso(vp.domX[0], vp.domX[1], paso, cap),
    y: ticksConPaso(vp.domY[0], vp.domY[1], paso, cap),
  };
}

/** Formato compacto de número para etiquetas de eje. */
export function formatearNumero(n: number): string {
  if (Math.abs(n) < 1e-9) return "0";
  if (Math.abs(n) >= 1000 || (Math.abs(n) < 0.01 && n !== 0)) return n.toExponential(1);
  return parseFloat(n.toPrecision(4)).toString();
}

/** Las etiquetas de un eje. Hasta cien mil, el número entero ocupa menos que su exponencial. */
export function etiquetasEje(valores: readonly number[]): string[] {
  const cortas = valores.map((v) => Math.abs(v) >= 1000 && Math.abs(v) < 1e5 ? String(Number(v.toPrecision(7))) : formatearNumero(v));
  return new Set(cortas).size === cortas.length ? cortas : valores.map((v) => String(Number(v.toPrecision(10))));
}

/** Ambos: el paso numérico o de π más próximo al espaciado ideal del zoom.
 * Una sola elección para X/Y; panear no cambia de familia. El 3 es un candidato
 * numérico de este modo, por lo que una escala próxima a 3 no se fuerza a π.
 * En empate se prefieren números. Los modos fijos conservan sus graduaciones. */
export function generarMarcasAmbos(vp: Viewport) {
  const rx = vp.domX[1] - vp.domX[0], ry = vp.domY[1] - vp.domY[0];
  const vacias = { x: [] as Array<{ valor: number; etiqueta: string }>, y: [] as Array<{ valor: number; etiqueta: string }>, unidad: "numbers" as "numbers" | "pi", paso: 0 };
  if (![...vp.domX, ...vp.domY, rx, ry, vp.anchoPx, vp.altoPx].every(Number.isFinite) ||
      !(rx > 0 && ry > 0 && vp.anchoPx > 0 && vp.altoPx > 0)) return vacias;
  const ideal = Math.max(
    Math.min(rx, ry) / Math.max(5, Math.min(512, Math.floor(Math.min(vp.anchoPx, vp.altoPx) / 65))),
    Math.max(...vp.domX.map(Math.abs), ...vp.domY.map(Math.abs)) * Number.EPSILON * 8,
  );
  if (!Number.isFinite(ideal) || !(ideal > 0)) return vacias;
  const base = 10 ** Math.floor(Math.log10(ideal));
  const candidatos = [1, 2, 3, 5, 10].map(m => m * base).filter(p => p > 0 && Number.isFinite(p));
  if (!candidatos.length) return vacias;
  const numero = candidatos.reduce((a,b) => Math.abs(b-ideal) < Math.abs(a-ideal) ? b : a);
  const pi = pasoPiCercano(ideal), distanciaPi = pi.numerador / pi.denominador * Math.PI;
  const enPi = Math.abs(distanciaPi-ideal) + ideal * 1e-12 < Math.abs(numero-ideal);
  if (enPi) return { ...marcasPiConPaso(vp,pi), unidad: "pi" as const, paso: distanciaPi };
  const marcas = (min: number, max: number) => {
    const primero = Math.ceil(min / numero), ultimo = Math.floor(max / numero);
    if (!Number.isSafeInteger(primero) || !Number.isSafeInteger(ultimo)) return [];
    const resultado: Array<{ valor: number; etiqueta: string }> = [];
    for (let i = 0; i <= Math.min(ultimo - primero, 512); i++) {
      const valor = (primero + i) * numero;
      if (valor < min || valor > max || !Number.isFinite(valor)) continue;
      // Precisión suficiente para distinguir marcas también lejos del origen.
      const cifras = Math.min(16, Math.max(4, Math.ceil(Math.log10(Math.abs(primero + i) + 1)) + 1));
      resultado.push({ valor: valor === 0 ? 0 : valor, etiqueta: String(Number(valor.toPrecision(cifras))) });
    }
    return resultado;
  };
  return { x: marcas(vp.domX[0], vp.domX[1]), y: marcas(vp.domY[0], vp.domY[1]), unidad: "numbers" as const, paso: numero };
}

export class Overlay {
  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly unidades: UnidadesEjes = UNIDADES_EJES_NUMERICAS,
    private readonly capas: { readonly ejes: boolean; readonly rejilla: boolean } = { ejes: true, rejilla: true }
  ) {}

  /** Pinta el fondo + grid + ejes + ticks + etiquetas para este viewport. */
  dibujar(vp: Viewport): void {
    const ctx = this.ctx;
    const W = vp.anchoPx;
    const H = vp.altoPx;

    // Fondo: SOLO se limpia. El color de la superficie lo pone el CSS del canvas
    // (`--background-primary` de Obsidian), así el plano es del mismo material que la nota
    // y sigue al tema —incluidos los de la comunidad— sin repintar nada.
    ctx.clearRect(0, 0, W, H);

    // Una sola graduación para los dos ejes, tanto en números como en π.
    const adaptativas = this.unidades.unidadEjes === "both" ? generarMarcasAmbos(vp) : null;
    const enPi = adaptativas ? adaptativas.unidad === "pi" : this.unidades.unidadEjes === "pi";
    const numericos = enPi || adaptativas ? { x: [], y: [] } : generarTicksCuadrados(vp);
    const { x: marcasX, y: marcasY } = adaptativas ?? (enPi ? generarMarcasPiCuadradas(vp) : {
      x: etiquetasEje(numericos.x).map((etiqueta, i) => ({ valor: numericos.x[i], etiqueta })),
      y: etiquetasEje(numericos.y).map((etiqueta, i) => ({ valor: numericos.y[i], etiqueta })),
    });
    const pal = paletaPlano();

    // Rejilla tenue.
    ctx.strokeStyle = pal.rejilla;
    ctx.lineWidth = 0.5;
    if (this.capas.rejilla) for (const { valor: x } of marcasX) {
      const px = aPantallaX(vp, x);
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke();
    }
    if (this.capas.rejilla) for (const { valor: y } of marcasY) {
      const py = aPantallaY(vp, y);
      ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke();
    }

    if (!this.capas.ejes) return;

    // Ejes principales.
    ctx.strokeStyle = pal.eje;
    ctx.lineWidth = 1;
    if (vp.domY[0] <= 0 && vp.domY[1] >= 0) {
      const y = aPantallaY(vp, 0);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    if (vp.domX[0] <= 0 && vp.domX[1] >= 0) {
      const x = aPantallaX(vp, 0);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }

    // Marcas + números, anclados al eje (o al borde si el eje no se ve).
    const ceroY = Math.max(4, Math.min(H - 4, aPantallaY(vp, 0)));
    const ceroX = Math.max(4, Math.min(W - 4, aPantallaX(vp, 0)));
    ctx.font = `11px ${paletaPlano().fuente}`;

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    let finEtiquetaX = -Infinity;
    for (const { valor: x, etiqueta } of marcasX) {
      if (enPi || adaptativas ? x === 0 : Math.abs(x) < 1e-9) continue;
      const px = aPantallaX(vp, x);
      if (px < 10 || px > W - 10) continue;
      ctx.strokeStyle = pal.marca; ctx.lineWidth = 0.75;
      ctx.beginPath(); ctx.moveTo(px, ceroY - 3); ctx.lineTo(px, ceroY + 3); ctx.stroke();
      ctx.fillStyle = pal.etiqueta;
      if (enPi || adaptativas) {
        const mitad = ctx.measureText(etiqueta).width / 2;
        if (px - mitad < Math.max(2, finEtiquetaX + 8) || px + mitad > W - 2) continue;
        finEtiquetaX = px + mitad;
      }
      ctx.fillText(etiqueta, px, Math.min(ceroY + 5, H - 13));
    }

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (const { valor: y, etiqueta } of marcasY) {
      if (enPi || adaptativas ? y === 0 : Math.abs(y) < 1e-9) continue;
      const py = aPantallaY(vp, y);
      if (py < 10 || py > H - 10) continue;
      ctx.strokeStyle = pal.marca; ctx.lineWidth = 0.75;
      ctx.beginPath(); ctx.moveTo(ceroX - 3, py); ctx.lineTo(ceroX + 3, py); ctx.stroke();
      ctx.fillStyle = pal.etiqueta;
      const etiquetaX = Math.min(W - 2, Math.max(ceroX - 6, ctx.measureText(etiqueta).width + 2));
      ctx.fillText(etiqueta, etiquetaX, py);
    }
  }
}
