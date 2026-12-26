import type { FuncionReal } from "../../contracts";

type Intervalo = readonly [number, number];
interface Lado { alcance: number; valor(distancia: number): number }

const ALCANCES = [2 ** -12, 2 ** -9, 2 ** -6];
const ACUERDO = 1e-6;
const MAX_CEROS = 128;

// La parábola por r, 2r y 4r tiene que acertar en r/2, un punto que no ha usado: un polo, por lento
// que sea, un pico o una oscilación no lo cumplen y se quedan con sus valores.
function ajustar(f: FuncionReal, q: number, sentido: 1 | -1): Lado | null {
  for (const alcance of ALCANCES) {
    const r = alcance * Math.max(1, Math.abs(q));
    const en = (d: number) => f.eval(q + sentido * d);
    const a = en(r), b = en(2 * r), c = en(4 * r), prueba = en(r / 2);
    if (![a, b, c, prueba].every(Number.isFinite)) return null;
    const p1 = (b - a) / r, p2 = ((c - b) / (2 * r) - p1) / (3 * r);
    const valor = (d: number) => a + (d - r) * (p1 + p2 * (d - 2 * r));
    if (Math.abs(valor(r / 2) - prueba) <= ACUERDO * Math.max(Math.abs(a), Math.abs(b), Math.abs(c))) return { alcance: r, valor };
  }
  return null;
}

function cerosEnVista(d: (x: number) => number, [a, b]: Intervalo, anchoPx: number): number[] {
  const n = Math.min(1024, Math.max(128, Math.ceil(anchoPx / 2)));
  const xs = Float64Array.from({ length: n + 3 }, (_, i) => a + ((i - 1) / n) * (b - a)), ys = xs.map(d);
  const ceros: number[] = [];
  for (let i = 1; i < xs.length && ceros.length < MAX_CEROS; i++) {
    const p = ys[i - 1], q = ys[i];
    if (q === 0) ceros.push(xs[i]);
    else if (p * q < 0) {
      let lo = xs[i - 1], hi = xs[i];
      for (let k = 0; k < 60; k++) {
        const m = (lo + hi) / 2;
        if (d(m) * p > 0) lo = m; else hi = m;
      }
      ceros.push(hi);
    } else if (i > 1 && Math.abs(p) <= Math.abs(ys[i - 2]) && Math.abs(p) < Math.abs(q)) {
      let lo = xs[i - 2], hi = xs[i];
      for (let k = 0; k < 60; k++) {
        const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
        if (Math.abs(d(m1)) < Math.abs(d(m2))) hi = m2; else lo = m1;
      }
      const m = (lo + hi) / 2;
      if (Math.abs(d(m)) <= 1e-9 * Math.max(Math.abs(ys[i - 2]), Math.abs(q))) ceros.push(m);
    }
  }
  return ceros;
}

/**
 * Pegado a un hueco como el de (x²−9)/(x+3), el cociente de dos números casi nulos es puro redondeo:
 * da −4 o −8 donde la curva pasa por −6, o ∞ si el numerador no llega a anularse. Ahí se sigue la
 * curva que marcan los puntos de alrededor.
 */
export function sinRedondeoEnHuecos(f: FuncionReal, vista: Intervalo, anchoPx: number): (x: number) => number {
  const huecos: { q: number; enQ: number; izquierda: Lado | null; derecha: Lado | null }[] = [];
  const candidatos = [...(f.puntosDeInteres?.slice(0, MAX_CEROS) ?? []).filter((q) => !Number.isFinite(f.eval(q))), ...(f.denominadores ?? []).flatMap((d) => cerosEnVista(d, vista, anchoPx))];
  for (const q of candidatos) {
    if (!Number.isFinite(q) || huecos.some((h) => Math.abs(h.q - q) < ALCANCES[0])) continue;
    const izquierda = ajustar(f, q, -1), derecha = ajustar(f, q, 1);
    if (!izquierda && !derecha) continue;
    const y = f.eval(q);
    huecos.push({ q, enQ: Number.isFinite(y) || !izquierda || !derecha ? y : NaN, izquierda, derecha });
  }
  if (!huecos.length) return (x) => f.eval(x);
  return (x) => {
    for (const { q, enQ, izquierda, derecha } of huecos) {
      if (x === q) return enQ;
      const lado = x < q ? izquierda : derecha;
      if (lado && Math.abs(x - q) < lado.alcance) return lado.valor(Math.abs(x - q));
    }
    return f.eval(x);
  };
}
