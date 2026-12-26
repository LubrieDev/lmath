import type { Punto } from "./contratos";
import { absoluto, entero, entre, esNulo, mas, menos, por, raiz, seguroIguales, type Valor } from "./surdo";

export const resta = (a: Punto, b: Punto): Punto => ({ x: menos(a.x, b.x), y: menos(a.y, b.y) });
export const escalar = (u: Punto, v: Punto): Valor => mas(por(u.x, v.x), por(u.y, v.y));
export const cruz = (u: Punto, v: Punto): Valor => menos(por(u.x, v.y), por(u.y, v.x));

export const distancia2 = (a: Punto, b: Punto): Valor => { const d = resta(b, a); return escalar(d, d); };
export const distancia = (a: Punto, b: Punto): Valor => raiz(distancia2(a, b));

export const suma = (vs: readonly Valor[]): Valor => vs.reduce((s, v) => mas(s, v), entero(0));

/** El ángulo en `v` entre los lados hacia `a` y `b`, de 0 a π. */
export function anguloEn(v: Punto, a: Punto, b: Punto): number {
  const u = resta(a, v), w = resta(b, v);
  return Math.atan2(Math.abs(cruz(u, w).n), escalar(u, w).n);
}

export const esRecto = (v: Punto, a: Punto, b: Punto): boolean => {
  const u = resta(a, v), w = resta(b, v);
  return esNulo(escalar(u, w)) && u.x.n ** 2 + u.y.n ** 2 > 0 && w.x.n ** 2 + w.y.n ** 2 > 0;
};

export const paralelos = (u: Punto, w: Punto): boolean => esNulo(cruz(u, w));

const doble = (v: readonly Punto[]): Valor =>
  suma(v.slice(1, -1).map((p, i) => cruz(resta(p, v[0]), resta(v[i + 2], v[0]))));

/** Área con signo: positiva si los vértices giran en sentido antihorario. */
export const areaConSigno = (v: readonly Punto[]): Valor => entre(doble(v), entero(2));
export const area = (v: readonly Punto[]): Valor => absoluto(areaConSigno(v));

export const ladosDe = (v: readonly Punto[]): readonly Valor[] => v.map((p, i) => distancia(p, v[(i + 1) % v.length]));

/** El ángulo interior en cada vértice, también los mayores de 180° de un polígono cóncavo. */
export function angulosDe(v: readonly Punto[]): readonly number[] {
  const giro = Math.sign(areaConSigno(v).n) || 1;
  return v.map((p, i) => {
    const sig = resta(v[(i + 1) % v.length], p), ant = resta(v[(i + v.length - 1) % v.length], p);
    const a = Math.atan2(giro * cruz(sig, ant).n, escalar(sig, ant).n);
    return a < -1e-12 ? a + 2 * Math.PI : Math.abs(a);
  });
}

export type ClaseLados = "equilatero" | "isosceles" | "escaleno";
export type ClaseAngulos = "acutangulo" | "rectangulo" | "obtusangulo";
export type ClasePoligono = "convexo" | "concavo" | "cruzado";

const casi = (v: Valor, escala: number): boolean => v.x ? esNulo(v) : Math.abs(v.n) <= 1e-12 * escala;

/** `null` si los tres puntos están alineados. */
export function clasificarTriangulo(v: readonly Punto[]): { readonly lados: ClaseLados; readonly angulos: ClaseAngulos } | null {
  const d = v.map((_, i) => distancia2(v[(i + 1) % 3], v[(i + 2) % 3])), escala = d[0].n + d[1].n + d[2].n;
  if (casi(doble(v), escala)) return null;
  const iguales = [[0, 1], [1, 2], [2, 0]].filter(([i, j]) => casi(menos(d[i], d[j]), escala)).length;
  const e = v.map((p, i) => escalar(resta(v[(i + 1) % 3], p), resta(v[(i + 2) % 3], p)));
  return {
    lados: iguales === 3 ? "equilatero" : iguales ? "isosceles" : "escaleno",
    angulos: e.some((x) => casi(x, escala)) ? "rectangulo" : e.some((x) => x.n < 0) ? "obtusangulo" : "acutangulo",
  };
}

function seCortan(a: Punto, b: Punto, c: Punto, d: Punto): boolean {
  const lado = (p: Punto, q: Punto, r: Punto): number => Math.sign(cruz(resta(q, p), resta(r, p)).n);
  return lado(a, b, c) * lado(a, b, d) < 0 && lado(c, d, a) * lado(c, d, b) < 0;
}

export function clasificarPoligono(v: readonly Punto[]): ClasePoligono {
  const n = v.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (seCortan(v[i], v[i + 1], v[j], v[(j + 1) % n])) return "cruzado";
  }
  return angulosDe(v).some((a) => a > Math.PI + 1e-12) ? "concavo" : "convexo";
}

/** `ax + by + c = 0` con coeficientes enteros sencillos si los hay; si no, `null`. */
export function coeficientesRecta(a: Punto, b: Punto): readonly [Valor, Valor, Valor] | null {
  const d = resta(b, a);
  let [p, q] = [d.y, menos(entero(0), d.x)];
  let r = menos(entero(0), mas(por(p, a.x), por(q, a.y)));
  const guia = p.n !== 0 ? p : q;
  if (guia.n === 0) return null;
  if (guia.n < 0) [p, q, r] = [p, q, r].map((v) => menos(entero(0), v)) as [Valor, Valor, Valor];
  const racionales = [p, q, r].map((v) => v.x && (v.x.length === 0 ? { n: 0n, d: 1n } : v.x.length === 1 && v.x[0].r === 1n ? v.x[0].c : null));
  if (racionales.every((c) => c !== null)) {
    const mcd = (a: bigint, b: bigint): bigint => { while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a; };
    const den = racionales.reduce((m, c) => m * c!.d / mcd(m, c!.d), 1n);
    const ns = racionales.map((c) => c!.n * (den / c!.d)), g = ns.reduce(mcd, 0n);
    if (ns.every((n) => n / g < 1_000_000n && n / g > -1_000_000n)) return ns.map((n) => entero(Number(n / g))) as [Valor, Valor, Valor];
  }
  const k = [p, q, r].map((v) => entre(v, p.n !== 0 ? p : q));
  return [k[0], k[1], k[2]];
}

export { seguroIguales };
