const DENSIDADES = [4096, 65536] as const;
const CERCANAS = 1200;
/** Con menos muestras por raíz ya no se distinguen dos vecinas y se podría saltar alguna. */
const MUESTRAS_POR_RAIZ = 8;

function puntos(a: number, b: number, n: number): number[] {
  const xs: number[] = [];
  for (let k = 0; k <= n; k++) xs.push(a + ((b - a) * k) / n);
  // Alejándose mucho, lo que pasa cerca del origen cabe entre dos muestras iguales.
  for (let k = 0; k < CERCANAS; k++) {
    const v = 10 ** (-3 + (6 * k) / CERCANAS);
    if (v > a && v < b) xs.push(v);
    if (-v > a && -v < b) xs.push(-v);
  }
  return xs.sort((p, q) => p - q);
}

function bisecar(g: (x: number) => number, a: number, b: number, ga: number): number {
  for (let i = 0; i < 100; i++) {
    const m = (a + b) / 2;
    if (m <= a || m >= b) break;
    const gm = g(m);
    if (gm === 0) return m;
    if (gm > 0 === ga > 0) { a = m; ga = gm; } else b = m;
  }
  return (a + b) / 2;
}

function minimo(h: (x: number) => number, a: number, b: number): number {
  for (let i = 0; i < 90; i++) {
    const u = a + (b - a) * 0.382, v = a + (b - a) * 0.618;
    if (h(u) < h(v)) b = v; else a = u;
  }
  return (a + b) / 2;
}

/** Último punto donde `g` existe, entre `dentro` (existe) y `fuera` (no existe). */
function borde(g: (x: number) => number, dentro: number, fuera: number): number {
  for (let i = 0; i < 100; i++) {
    const m = (dentro + fuera) / 2;
    if (m === dentro || m === fuera) break;
    if (Number.isFinite(g(m))) dentro = m; else fuera = m;
  }
  const redondo = Math.abs(dentro) < 1e-12 ? 0 : Number(dentro.toPrecision(12));
  return Number.isFinite(g(redondo)) && Math.abs(g(redondo)) <= Math.abs(g(dentro)) ? redondo : dentro;
}

export interface OpcionesRaices {
  /**
   * El dominio incluye sus bordes (`√u`, `arcsin u`). Con un logaritmo o un cociente el borde queda fuera:
   * `x·ln x` tiende a 0 en `x = 0`, pero ahí no vale nada.
   */
  readonly bordesIncluidos?: boolean;
}

/**
 * Ceros numéricos de `g` en `[a, b]`, también los que la curva solo toca; `null` si hay demasiados para
 * fiarse. Es una búsqueda por muestras: no demuestra que no haya más.
 */
export function raicesEnVista(g: (x: number) => number, a: number, b: number, opciones: OpcionesRaices = {}): number[] | null {
  for (const n of DENSIDADES) { const r = buscar(g, a, b, n, opciones); if (r) return r; }
  return null;
}

function buscar(g: (x: number) => number, a: number, b: number, n: number, { bordesIncluidos = false }: OpcionesRaices): number[] | null {
  const xs = puntos(a, b, n), ys = xs.map(g), sale: number[] = [];
  const tamanos = ys.map(Math.abs).filter(Number.isFinite).sort((p, q) => p - q), ruido = 4e-15 * (tamanos[tamanos.length >> 1] ?? 0);
  const cruce = (p: number, q: number, gp: number): void => {
    const r = bisecar(g, p, q, gp);
    if (Math.abs(g(r)) <= Math.max(Math.abs(gp), Math.abs(g(q)))) sale.push(r);
  };
  const enBorde = (dentro: number, fuera: number): void => {
    const r = borde(g, dentro, fuera), v = Math.abs(g(r));
    if (v === 0 || (bordesIncluidos && v <= 1e-6 * Math.abs(g(dentro)))) sale.push(r);
  };
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i], y1 = ys[i + 1], y2 = ys[i + 2];
    if (y === 0) { sale.push(xs[i]); continue; }
    if (i + 1 === xs.length || y1 === 0) continue;
    if (Number.isFinite(y) !== Number.isFinite(y1)) {
      if (Number.isFinite(y)) enBorde(xs[i], xs[i + 1]); else enBorde(xs[i + 1], xs[i]);
    } else if (!Number.isFinite(y)) continue;
    else if (y > 0 !== y1 > 0) cruce(xs[i], xs[i + 1], y);
    else if (Number.isFinite(y2) && y > 0 === y2 > 0 && Math.abs(y1) < Math.abs(y) && Math.abs(y1) <= Math.abs(y2)) {
      const signo = Math.sign(y), r = minimo((x) => signo * g(x), xs[i], xs[i + 2]), v = signo * g(r);
      if (v < 0) { cruce(xs[i], r, y); cruce(r, xs[i + 2], g(r)); }
      else if (v <= Math.min(ruido, 0.01 * Math.abs(y))) sale.push(r);
    }
  }
  sale.sort((p, q) => p - q);
  const distintas = sale.filter((r, i) => i === 0 || r - sale[i - 1] > 1e-9 * (1 + Math.abs(r)));
  return distintas.length * MUESTRAS_POR_RAIZ > n ? null : distintas;
}
