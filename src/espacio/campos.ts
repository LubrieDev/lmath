import { compilar3D } from "./compilar";
import { Constructor } from "./constructor";
import { NOMBRES_EJE, type Caja, type Componentes, type Malla, type Vec3 } from "./contratos";
import { finito, norma, restar, escalar, sumar, cruz, unitario } from "./vectores";

export const CAJA_CAMPO: Caja = [[-2, 2], [-2, 2], [-2, 2]];
const POR_LADO = 5, CARAS = 10, TALLO = 0.022, PUNTA = 0.07, CABEZA = 0.3;

/** Una flecha por celda, con el centro en su sitio; las largas son las de los vectores mayores. */
export function mallarCampo(componentes: Componentes, caja: Caja, dentro: (p: Vec3) => boolean): Malla {
  const [f, g, h] = componentes.map((c) => compilar3D(c, NOMBRES_EJE)!), c = new Constructor(), celda = caja.map(([a, b]) => (b - a) / POR_LADO), lado = Math.min(...celda);
  const flechas: { en: Vec3; v: Vec3; m: number }[] = [];
  for (let i = 0; i < POR_LADO; i++) for (let j = 0; j < POR_LADO; j++) for (let k = 0; k < POR_LADO; k++) {
    const en = [i, j, k].map((q, e) => caja[e][0] + celda[e] * (q + 0.5)) as unknown as Vec3;
    if (!dentro(en)) continue;
    const v: Vec3 = [f(...en), g(...en), h(...en)], m = norma(v);
    if (finito(v) && m > 0) flechas.push({ en, v, m });
  }
  const orden = flechas.map((q) => q.m).sort((a, b) => a - b), tope = orden[Math.floor(0.95 * (orden.length - 1))] ?? 1;
  for (const { en, v, m } of flechas) {
    // La raíz deja ver también los vectores pequeños sin igualarlos a los grandes.
    const largo = 0.92 * lado * Math.sqrt(Math.min(1, m / tope));
    if (largo > 0.06 * lado) flecha(c, sumar(en, escalar(v, -largo / (2 * m))), unitario(v), largo, lado);
  }
  return c.malla();
}

function flecha(c: Constructor, desde: Vec3, d: Vec3, largo: number, lado: number): void {
  const u = unitario(cruz(Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0], d)), w = cruz(d, u), punta = Math.min(CABEZA * lado, 0.45 * largo), tallo = TALLO * lado, ancho = PUNTA * lado * punta / (CABEZA * lado) + 0.4 * tallo;
  const radial = (i: number): Vec3 => { const a = 2 * Math.PI * i / CARAS; return sumar(escalar(u, Math.cos(a)), escalar(w, Math.sin(a))); };
  const cuello = sumar(desde, escalar(d, largo - punta)), fin = sumar(desde, escalar(d, largo));
  const aro = (en: Vec3, r: number, normal: (i: number) => Vec3): number[] => Array.from({ length: CARAS }, (_, i) => c.vertice(sumar(en, escalar(radial(i), r)), normal(i)));
  const abajo = aro(desde, tallo, radial), arriba = aro(cuello, tallo, radial), tapa = aro(cuello, ancho, () => escalar(d, -1)), centro = c.vertice(cuello, escalar(d, -1)), pie = aro(desde, tallo, () => escalar(d, -1)), medio = c.vertice(desde, escalar(d, -1));
  const cono = (i: number): Vec3 => unitario(sumar(escalar(radial(i), punta), escalar(d, ancho))), base = aro(cuello, ancho, cono);
  for (let i = 0; i < CARAS; i++) {
    const s = (i + 1) % CARAS;
    c.triangulo(abajo[i], abajo[s], arriba[i]); c.triangulo(abajo[s], arriba[s], arriba[i]);
    c.triangulo(centro, tapa[s], tapa[i]); c.triangulo(medio, pie[s], pie[i]);
    c.triangulo(base[i], base[s], c.vertice(fin, cono(i + 0.5)));
  }
}

export interface Triedro { readonly en: Vec3; readonly tangente: Vec3; readonly normal: Vec3; readonly binormal: Vec3 }
/** `null` donde la curva se para o va recta: allí no hay normal. */
export function triedroDe(r: (t: number) => Vec3, t: number): Triedro | null {
  const h = 1e-3 * (1 + Math.abs(t)), en = r(t), q = [-2, -1, 1, 2].map((k) => r(t + k * h));
  const uno = escalar(sumar(escalar(restar(q[2], q[1]), 8), restar(q[0], q[3])), 1 / (12 * h));
  const dos = escalar(sumar(sumar(escalar(sumar(q[1], q[2]), 16), escalar(sumar(q[0], q[3]), -1)), escalar(en, -30)), 1 / (12 * h * h));
  const b = cruz(uno, dos), v = norma(uno);
  if (!finito(b) || v < 1e-9 || norma(b) < 1e-7 * v * v) return null;
  const tangente = unitario(uno), binormal = unitario(b);
  return { en, tangente, normal: cruz(binormal, tangente), binormal };
}

export function contorno(g: (x: number, y: number) => number, [[x0, x1], [y0, y1]]: Caja, n: number): (readonly [readonly [number, number], readonly [number, number]])[] {
  const X = (i: number): number => x0 + (x1 - x0) * i / n, Y = (j: number): number => y0 + (y1 - y0) * j / n, v = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => g(X(i), Y(j)) || 1e-300));
  const tramos: (readonly [readonly [number, number], readonly [number, number]])[] = [];
  const corte = (a: readonly [number, number], b: readonly [number, number]): readonly [number, number] => {
    let [p, q] = [0, 1];
    const en = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], signo = Math.sign(g(...a) || 1e-300);
    for (let k = 0; k < 30; k++) { const m = (p + q) / 2; if (Math.sign(g(...en(m))) === signo) p = m; else q = m; }
    return en((p + q) / 2);
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const t of [[[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]]]) {
    const vs = t.map(([a, b]) => v[i + a][j + b]);
    if (!vs.every(Number.isFinite) || vs.every((w) => w > 0) || vs.every((w) => w < 0)) continue;
    const ps = [0, 1, 2].flatMap((k) => { const m = (k + 1) % 3; return vs[k] * vs[m] < 0 ? [corte([X(i + t[k][0]), Y(j + t[k][1])], [X(i + t[m][0]), Y(j + t[m][1])])] : []; });
    if (ps.length === 2) tramos.push([ps[0], ps[1]]);
  }
  return tramos;
}
