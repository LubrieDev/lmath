import type { Funcion3 } from "./compilar";
import { Constructor } from "./constructor";
import { NOMBRES_EJE, type Caja, type Malla, type Objeto3D, type Rango, type Vec3 } from "./contratos";
import { recortarMalla } from "./implicita";
import { funcionDe } from "./niveles";
import { norma, restar, unitario } from "./vectores";

/** Arista más larga que se deja, en partes de la caja: en toda la malla y donde pasa un corte. */
const GRUESA = 1 / 20, FINA = 1 / 220;
const MITADES = 30;

export const condicionesDe = (o: Objeto3D): Funcion3[] => o.condiciones.map(funcionDe);
export const cumple = (gs: readonly Funcion3[], p: Vec3): boolean => gs.every((g) => g(p[0], p[1], p[2]) >= 0);

/** Los topes de `{x \geq 0}` escritos como las demás condiciones. */
export const topes = (recorte: Caja): string[] => recorte.flatMap(([a, b], e) =>
  [...(Number.isFinite(a) ? [`${NOMBRES_EJE[e]}-(${a})`] : []), ...(Number.isFinite(b) ? [`(${b})-${NOMBRES_EJE[e]}`] : [])]);

/** Parte las aristas que cruza algún corte. Decide cada arista por sí sola, así que los vecinos casan. */
function afinar(malla: Malla, gs: readonly Funcion3[], caja: Caja, finura: number): Malla {
  const c = new Constructor(), { posiciones: p, normales: n, uv } = malla, lados = caja.map(([a, b]) => b - a);
  const nor: Vec3[] = [], uvs: [number, number][] = [], signos: number[] = [];
  const signoEn = (q: Vec3): number => gs.reduce((s, g, i) => s + (g(q[0], q[1], q[2]) >= 0 ? 2 ** i : 0), 0);
  const poner = (q: Vec3, m: Vec3, u: number, v: number): number => {
    nor.push(m); uvs.push([u, v]); signos.push(signoEn(q));
    return c.vertice(q, m, u, v);
  };
  for (let i = 0; i < p.length / 3; i++) poner([p[3 * i], p[3 * i + 1], p[3 * i + 2]], [n[3 * i], n[3 * i + 1], n[3 * i + 2]], uv[2 * i], uv[2 * i + 1]);
  const medios = new Map<string, number>();
  const partida = (a: number, b: number): number => {
    const clave = a < b ? `${a},${b}` : `${b},${a}`, previo = medios.get(clave);
    if (previo !== undefined) return previo;
    const pa = c.en(a), pb = c.en(b), largo = Math.hypot(...pa.map((v, e) => (v - pb[e]) / lados[e]));
    const q = pa.map((v, e) => (v + pb[e]) / 2) as unknown as Vec3;
    const parte = largo > GRUESA / finura || largo > FINA / finura && (signos[a] !== signos[b] || signoEn(q) !== signos[a]);
    const id = parte ? poner(q, unitario(nor[a].map((v, e) => v + nor[b][e]) as unknown as Vec3), (uvs[a][0] + uvs[b][0]) / 2, (uvs[a][1] + uvs[b][1]) / 2) : -1;
    medios.set(clave, id);
    return id;
  };
  let pila = Array.from({ length: malla.indices.length / 3 }, (_, i) => [malla.indices[3 * i], malla.indices[3 * i + 1], malla.indices[3 * i + 2]] as const);
  for (let vuelta = 0; pila.length && vuelta < 14; vuelta++) {
    const siguiente: (readonly [number, number, number])[] = [];
    for (const t of pila) {
      const m = [partida(t[0], t[1]), partida(t[1], t[2]), partida(t[2], t[0])], cuantas = m.filter((x) => x >= 0).length;
      if (cuantas === 0) { c.triangulo(t[0], t[1], t[2]); continue; }
      if (cuantas === 3) { siguiente.push([t[0], m[0], m[2]], [m[0], t[1], m[1]], [m[2], m[1], t[2]], [m[0], m[1], m[2]]); continue; }
      const giro = cuantas === 1 ? m.findIndex((x) => x >= 0) : (m.findIndex((x) => x < 0) + 1) % 3;
      const [a, b, d] = [t[giro], t[(giro + 1) % 3], t[(giro + 2) % 3]], mab = m[giro], mbd = m[(giro + 1) % 3];
      if (cuantas === 1) siguiente.push([a, mab, d], [mab, b, d]);
      else siguiente.push([mab, b, mbd], [a, mab, mbd], [a, mbd, d]);
    }
    pila = siguiente;
  }
  for (const t of pila) c.triangulo(t[0], t[1], t[2]);
  return c.malla();
}

/** La parte de la malla donde se cumplen todas las condiciones, con el corte limpio. */
export function limitar(malla: Malla, gs: readonly Funcion3[], caja: Caja, finura = 1): Malla {
  if (!gs.length || !malla.indices.length) return malla;
  const { posiciones: p } = malla, vale = Array.from({ length: p.length / 3 }, (_, i) => cumple(gs, [p[3 * i], p[3 * i + 1], p[3 * i + 2]]));
  const fina = afinar(malla, gs, caja, finura);
  if (vale.every(Boolean) && Array.from({ length: fina.posiciones.length / 3 }, (_, i) => i).every((i) => cumple(gs, [fina.posiciones[3 * i], fina.posiciones[3 * i + 1], fina.posiciones[3 * i + 2]]))) return malla;
  return gs.reduce((m, g) => recortarMalla(m, g), fina);
}

export function limitarTramos(tramos: Float32Array, gs: readonly Funcion3[]): Float32Array {
  if (!gs.length) return tramos;
  const sale: number[] = [];
  for (let i = 0; i < tramos.length; i += 7) {
    const a: Vec3 = [tramos[i], tramos[i + 1], tramos[i + 2]], b: Vec3 = [tramos[i + 3], tramos[i + 4], tramos[i + 5]], va = cumple(gs, a), vb = cumple(gs, b);
    if (!va && !vb) continue;
    let [p, q] = [a, b];
    if (va !== vb) {
      let lo = 0, hi = 1;
      const en = (t: number): Vec3 => [0, 1, 2].map((e) => a[e] + (b[e] - a[e]) * t) as unknown as Vec3;
      for (let k = 0; k < MITADES; k++) { const t = (lo + hi) / 2; if (cumple(gs, en(t)) === va) lo = t; else hi = t; }
      if (va) q = en(lo); else p = en(hi);
    }
    sale.push(...p, ...q, tramos[i + 6] + norma(restar(p, a)));
  }
  return new Float32Array(sale);
}

export function tramoEnCaja(en: Vec3, d: Vec3, tramo: Rango, caja: Caja): Rango | null {
  let [a, b] = tramo;
  for (const e of [0, 1, 2]) {
    if (d[e] === 0) { if (en[e] < caja[e][0] - 1e-9 || en[e] > caja[e][1] + 1e-9) return null; continue; }
    const s = [(caja[e][0] - en[e]) / d[e], (caja[e][1] - en[e]) / d[e]];
    a = Math.max(a, Math.min(...s)); b = Math.min(b, Math.max(...s));
  }
  return a < b ? [a, b] : null;
}
