import type { Caja, Eje, Malla, Vec3 } from "./contratos";

const leer = (p: Float32Array, i: number): Vec3 => [p[3 * i], p[3 * i + 1], p[3 * i + 2]];

/** Los puntos donde el triángulo cruza `eje = nivel`, o `null` si no lo cruza. */
function cruce(p: Float32Array, a: number, b: number, c: number, eje: Eje, nivel: number): readonly [Vec3, Vec3] | null {
  const sale: Vec3[] = [];
  for (const [i, j] of [[a, b], [b, c], [c, a]]) {
    const vi = p[3 * i + eje] - nivel, vj = p[3 * j + eje] - nivel;
    if ((vi < 0) === (vj < 0)) continue;
    const t = vi / (vi - vj);
    const q = [0, 1, 2].map((e) => p[3 * i + e] + t * (p[3 * j + e] - p[3 * i + e]));
    q[eje] = nivel;
    sale.push([q[0], q[1], q[2]]);
  }
  return sale.length === 2 ? [sale[0], sale[1]] : null;
}

/** Los cortes de la malla con cada plano `eje = nivel`, siete números por tramo como los de una curva. */
export function nivelesDeMalla({ posiciones: p, indices: ix }: Malla, eje: Eje, niveles: readonly number[]): Float32Array[] {
  const datos: number[][] = niveles.map(() => []);
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]], va = p[3 * a + eje], vb = p[3 * b + eje], vc = p[3 * c + eje];
    const min = Math.min(va, vb, vc), max = Math.max(va, vb, vc);
    niveles.forEach((nivel, k) => {
      if (nivel < min || nivel > max) return;
      const tramo = cruce(p, a, b, c, eje, nivel);
      if (tramo) datos[k].push(...tramo[0], ...tramo[1], 0);
    });
  }
  return datos.map((d) => new Float32Array(d));
}

/** El contorno de la superficie: donde acaba la malla y donde la corta la caja. */
export function bordeDeMalla(malla: Malla, caja: Caja): Float32Array {
  const { posiciones: p, indices: ix } = malla, n = p.length / 3, usos = new Map<number, number>();
  for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = ix[i + k], b = ix[i + (k + 1) % 3], clave = Math.min(a, b) * n + Math.max(a, b);
    usos.set(clave, (usos.get(clave) ?? 0) + 1);
  }
  const lado = Math.max(...caja.map(([a, b]) => b - a)), grano = 1e-5 * (Number.isFinite(lado) ? lado : 1);
  const sitio = (v: Vec3): string => v.map((c) => Math.round(c / grano)).join();
  // La costura de una superficie cerrada por sus parámetros son dos bordes en el mismo sitio.
  const sueltas = new Map<string, readonly [Vec3, Vec3] | null>();
  for (const [clave, veces] of usos) {
    if (veces !== 1) continue;
    const a = leer(p, Math.floor(clave / n)), b = leer(p, clave % n), sa = sitio(a), sb = sitio(b);
    if (sa === sb) continue;
    const donde = sa < sb ? `${sa}|${sb}` : `${sb}|${sa}`;
    sueltas.set(donde, sueltas.has(donde) ? null : [a, b]);
  }
  const datos: number[] = [];
  for (const s of sueltas.values()) if (s) datos.push(...s[0], ...s[1], 0);
  for (const eje of [0, 1, 2] as const) {
    // Una cresta que solo toca la caja no es un corte.
    const [a, b] = caja[eje], roce = Number.isFinite(b - a) ? 2e-5 * (b - a) : 0, niveles = [a - roce, b + roce].filter(Number.isFinite);
    for (const t of nivelesDeMalla(malla, eje, niveles)) for (const v of t) datos.push(v);
  }
  return new Float32Array(datos);
}
