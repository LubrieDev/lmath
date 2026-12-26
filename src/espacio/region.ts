import type { Funcion3 } from "./compilar";
import type { Caja, Eje, Malla, Objeto3D, Rango, Vec3 } from "./contratos";
import { completar, EJES_DE, mallarExplicita, mallarImplicita } from "./mallas";
import { funcionDe } from "./niveles";
import { cumple, limitar, topes } from "./recorte";

export interface Frontera { readonly objeto: number; readonly g: Funcion3 }
export interface CaraRegion { /** `null` donde solo la corta la caja. */ readonly objeto: number | null; readonly malla: Malla }

export const fronterasDe = (objetos: readonly Objeto3D[]): Frontera[] => objetos.flatMap((o, objeto) =>
  o.tipo === "region" ? [...o.condiciones, ...topes(o.recorte)].map((c) => ({ objeto, g: funcionDe(c) })) : []);

const PRUEBAS: readonly Vec3[] = [[0.31, -0.47, 0.83], [-1.21, 0.36, -0.52], [1.73, 1.14, 2.21], [-0.64, -2.32, 1.37], [2.45, 0.93, -1.88]];
/** `g` despejada en un eje, si entra en ella como un sumando con un coeficiente constante. */
function despejar(g: Funcion3): { eje: Eje; altura: (a: number, b: number) => number } | null {
  for (const eje of [2, 1, 0] as const) {
    const en = (p: Vec3, h: number): number => { const q: [number, number, number] = [...p]; q[eje] = h; return g(...q); };
    let k = NaN;
    const vale = PRUEBAS.every((p) => {
      const cero = en(p, 0), uno = en(p, 1) - cero;
      if (!Number.isFinite(uno)) return true;
      if (Number.isNaN(k)) k = uno;
      return uno !== 0 && Math.abs(uno - k) < 1e-9 * Math.abs(k) && Math.abs(en(p, -2.7) - cero + 2.7 * k) < 1e-9 * (Math.abs(cero) + Math.abs(k) * 10);
    });
    if (!vale || Number.isNaN(k)) continue;
    const [a, b] = EJES_DE[eje];
    return { eje, altura: (u, v) => { const q: [number, number, number] = [0, 0, 0]; q[a] = u; q[b] = v; return -g(...q) / k; } };
  }
  return null;
}

/** Las caras del cuerpo que encierran las condiciones, y con `tapas` también las que abre la caja. */
export function* mallarRegion(fronteras: readonly Frontera[], caja: Caja, n: number, finura: number, tapas: boolean): Generator<void, CaraRegion[]> {
  const caras: CaraRegion[] = [];
  for (const [i, { objeto, g }] of fronteras.entries()) {
    const resto = fronteras.filter((_, k) => k !== i).map((f) => f.g), d = despejar(g);
    const malla = d ? yield* mallarExplicita(d.altura, d.eje, caja[EJES_DE[d.eje][0]], caja[EJES_DE[d.eje][1]], caja[d.eje], 2 * n, finura) : yield* mallarImplicita(g, caja, n);
    caras.push({ objeto, malla: limitar(malla, resto, caja, finura) });
    yield;
  }
  if (tapas) for (const eje of [0, 1, 2] as const) for (const s of [0, 1] as const) {
    const fuera = caja[eje][s] + (s ? 1 : -1) * 1e-6 * (caja[eje][1] - caja[eje][0]), [a, b] = EJES_DE[eje];
    const malla = limitar(yield* mallarExplicita(() => fuera, eje, caja[a], caja[b], [fuera - 1, fuera + 1], 16), fronteras.map((f) => f.g), caja, finura);
    if (malla.indices.length) caras.push({ objeto: null, malla });
  }
  return caras.filter((c) => c.malla.indices.length > 0);
}

const MUESTRAS = 36;
/** Por dónde anda la región: `null` en un eje si no acaba. */
export function extensionDeRegion(fronteras: readonly Frontera[], semilado: number, fijos: readonly (Rango | null)[]): (Rango | null)[] | null {
  const gs = fronteras.map((f) => f.g);
  const mirar = (caja: Caja): [number, number][] | null => {
    const visto: [number, number][] = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]], p: [number, number, number] = [0, 0, 0];
    const v = (e: number, i: number): number => caja[e][0] + (caja[e][1] - caja[e][0]) * i / MUESTRAS;
    for (let k = 0; k <= MUESTRAS; k++) for (let j = 0; j <= MUESTRAS; j++) for (let i = 0; i <= MUESTRAS; i++) {
      p[0] = v(0, i); p[1] = v(1, j); p[2] = v(2, k);
      if (cumple(gs, p)) p.forEach((c, e) => { visto[e][0] = Math.min(visto[e][0], c); visto[e][1] = Math.max(visto[e][1], c); });
    }
    return visto[0][0] <= visto[0][1] ? visto : null;
  };
  for (const h of [semilado, 4 * semilado, semilado / 10]) {
    let caja = [0, 1, 2].map((e) => fijos[e] ?? [-h, h] as const) as unknown as Caja;
    const primera = mirar(caja);
    if (!primera) continue;
    let visto = primera;
    const abierto = visto.map(([a, b], e) => !fijos[e] && (a <= -h + 1e-9 || b >= h - 1e-9));
    for (let vez = 0; vez < 2; vez++) {
      const celda = caja.map(([a, b]) => (b - a) / MUESTRAS), previa: Caja = caja, v: [number, number][] = visto;
      caja = v.map(([a, b], e) => abierto[e] || fijos[e] ? previa[e] : [a - 1.5 * celda[e], b + 1.5 * celda[e]] as const) as unknown as Caja;
      visto = mirar(caja) ?? v;
    }
    const vertices = completar(mallarRegion(fronteras, caja, 24, 0.4, false)).flatMap(({ malla: { posiciones: p, indices } }) => [...new Set(indices)].map((i) => [p[3 * i], p[3 * i + 1], p[3 * i + 2]]));
    return visto.map((r, e) => {
      if (abierto[e]) return null;
      const vs = vertices.map((p) => p[e]);
      return [vs.reduce((m, x) => Math.min(m, x), r[0]), vs.reduce((m, x) => Math.max(m, x), r[1])];
    });
  }
  return null;
}
