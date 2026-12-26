import type { Funcion3 } from "./compilar";
import type { Rango, Vec3 } from "./contratos";
import { norma, restar } from "./vectores";

type Funcion2 = (a: number, b: number) => number;

export type TipoCritico = "minimo" | "maximo" | "silla";
export interface PuntoCritico { readonly a: number; readonly b: number; readonly valor: number; readonly tipo: TipoCritico }

const limpio = (v: number, escala: number): number => {
  // Seis cifras: por debajo queda el ruido de las derivadas numéricas.
  const r = Number(v.toPrecision(6));
  return Math.abs(r) < 1e-6 * escala ? 0 : r;
};

/** Puntos con plano tangente horizontal dentro de la vista, por Newton desde una rejilla. */
export function puntosCriticos(f: Funcion2, ra: Rango, rb: Rango): PuntoCritico[] {
  const N = 28, la = ra[1] - ra[0], lb = rb[1] - rb[0], ha = la * 1e-4, hb = lb * 1e-4;
  const grad = (a: number, b: number): [number, number] =>
    [(f(a + ha, b) - f(a - ha, b)) / (2 * ha), (f(a, b + hb) - f(a, b - hb)) / (2 * hb)];
  const hess = (a: number, b: number): [number, number, number] => {
    const c = f(a, b);
    return [(f(a + ha, b) - 2 * c + f(a - ha, b)) / (ha * ha),
      (f(a + ha, b + hb) - f(a + ha, b - hb) - f(a - ha, b + hb) + f(a - ha, b - hb)) / (4 * ha * hb),
      (f(a, b + hb) - 2 * c + f(a, b - hb)) / (hb * hb)];
  };
  let escala = 0;
  const encontrados: PuntoCritico[] = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const v = f(ra[0] + la * i / N, rb[0] + lb * j / N);
    if (Number.isFinite(v)) escala = Math.max(escala, Math.abs(v));
  }
  if (escala === 0) return [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let a = ra[0] + la * (i + 0.5) / N, b = rb[0] + lb * (j + 0.5) / N, ok = false;
    for (let k = 0; k < 12; k++) {
      const [ga, gb] = grad(a, b), [aa, ab, bb] = hess(a, b), det = aa * bb - ab * ab;
      if (!Number.isFinite(det) || det === 0) break;
      const pa = (ga * bb - gb * ab) / det, pb = (gb * aa - ga * ab) / det;
      a -= pa; b -= pb;
      if (Math.abs(a - ra[0] - la / 2) > la || Math.abs(b - rb[0] - lb / 2) > lb) break;
      if (Math.abs(pa) < 1e-7 * la && Math.abs(pb) < 1e-7 * lb) { ok = true; break; }
    }
    if (!ok || a < ra[0] || a > ra[1] || b < rb[0] || b > rb[1]) continue;
    if (encontrados.some((p) => Math.abs(p.a - a) < 1e-4 * la && Math.abs(p.b - b) < 1e-4 * lb)) continue;
    const [aa, ab, bb] = hess(a, b), det = aa * bb - ab * ab, valor = f(a, b);
    // Con el hessiano casi nulo la clasificación sería ruido.
    if (!Number.isFinite(valor) || Math.abs(det) < 1e-6 * (escala / (la * lb)) ** 2) continue;
    encontrados.push({
      a: limpio(a, la), b: limpio(b, lb), valor: limpio(valor, escala),
      tipo: det < 0 ? "silla" : aa > 0 ? "minimo" : "maximo",
    });
  }
  return encontrados.sort((p, q) => Math.hypot(p.a, p.b) - Math.hypot(q.a, q.b));
}

/** ¿Es `f = 0` un plano? Dos triángulos lo dibujan exacto. */
export function esPlano(f: Funcion3): boolean {
  const d = f(0, 0, 0), k = [f(1, 0, 0) - d, f(0, 1, 0) - d, f(0, 0, 1) - d], escala = Math.max(...k.map(Math.abs));
  return escala > 0 && Number.isFinite(escala + d) && ([[1.7, -2.3, 0.6], [-3.1, 0.4, 2.2], [0.35, 3.7, -1.9], [2.9, 2.1, 3.3], [-0.8, -1.6, -2.7]] as const)
    .every(([x, y, z]) => Math.abs(d + k[0] * x + k[1] * y + k[2] * z - f(x, y, z)) < 1e-9 * (Math.abs(d) + escala * 10));
}

/** Longitud de una curva por Richardson sobre poligonales; `null` si no converge o se corta. */
export function longitudDeCurva(r: (t: number) => Vec3, [a, b]: Rango): number | null {
  const medir = (n: number): number => {
    let suma = 0, previo = r(a);
    for (let i = 1; i <= n; i++) { const p = r(a + (b - a) * i / n); suma += norma(restar(p, previo)); previo = p; }
    return suma;
  };
  const [l1, l2, l3] = [1000, 2000, 4000].map(medir), q1 = l2 + (l2 - l1) / 3, q2 = l3 + (l3 - l2) / 3;
  return Number.isFinite(q2) && Math.abs(q2 - q1) < 1e-6 * (1 + q2) ? limpio(q2, 1) : null;
}
