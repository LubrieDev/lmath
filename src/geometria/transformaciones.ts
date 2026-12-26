import type { Declaracion, Punto, TransformacionFigura } from "./contratos";
import { escalar, resta } from "./medidas";
import { cosenoGrados, senoGrados } from "./resolverTriangulo";
import { entero, entre, mas, menos, por, type Valor } from "./surdo";
import { vuelta } from "./circulos";

/** `x' = a·x + b·y + e`, `y' = c·x + d·y + f`. */
export interface Afin { readonly a: Valor; readonly b: Valor; readonly c: Valor; readonly d: Valor; readonly e: Valor; readonly f: Valor }
export type Movimiento = Pick<TransformacionFigura, "clase" | "centro" | "eje" | "vector" | "grados" | "razon">;

const CERO = entero(0), UNO = entero(1), VUELTA = entero(360);

export const aplicar = (m: Afin, p: Punto): Punto => ({
  x: mas(mas(por(m.a, p.x), por(m.b, p.y)), m.e), y: mas(mas(por(m.c, p.x), por(m.d, p.y)), m.f),
});

/** La misma parte lineal, con `en` como punto que no se mueve. */
const fijando = (en: Punto, a: Valor, b: Valor, c: Valor, d: Valor): Afin => {
  const q = aplicar({ a, b, c, d, e: CERO, f: CERO }, en);
  return { a, b, c, d, e: menos(en.x, q.x), f: menos(en.y, q.y) };
};

/** `null` si faltan datos o el eje no es una recta. */
export function afinDe(m: Movimiento): Afin | null {
  switch (m.clase) {
    case "traslacion": return m.vector && { a: UNO, b: CERO, c: CERO, d: UNO, e: m.vector.x, f: m.vector.y };
    case "giro": {
      if (!m.centro || !m.grados) return null;
      const g = vuelta(m.grados), bajo = g.n > 180, medio = bajo ? menos(VUELTA, g) : g, cos = cosenoGrados(medio), alto = senoGrados(medio), sen = bajo ? menos(CERO, alto) : alto;
      return fijando(m.centro, cos, menos(CERO, sen), sen, cos);
    }
    case "central": return m.centro && fijando(m.centro, entero(-1), CERO, CERO, entero(-1));
    case "homotecia": return m.centro && m.razon && fijando(m.centro, m.razon, CERO, CERO, m.razon);
    case "axial": {
      if (!m.eje) return null;
      const u = resta(m.eje.b, m.eje.a), l = escalar(u, u);
      if (!(l.n > 0)) return null;
      const p = entre(menos(por(u.x, u.x), por(u.y, u.y)), l), q = entre(por(entero(2), por(u.x, u.y)), l);
      return fijando(m.eje.a, p, q, q, menos(CERO, p));
    }
  }
}

export interface Guias {
  readonly tramos: readonly { readonly a: Punto; readonly b: Punto; readonly flecha: boolean }[];
  /** El recorrido de un punto que gira, con el signo de su giro. */
  readonly arco: { readonly en: Punto; readonly desde: Punto; readonly grados: number } | null;
}
/** Con más vértices, una guía por cada uno tapa la figura. */
const GUIAS_MAXIMAS = 6;
const lejos = (p: Punto, q: Punto): number => Math.hypot(p.x.n - q.x.n, p.y.n - q.y.n);

/** Las líneas que en un libro unen cada punto con su imagen. */
export function guiasDe(t: TransformacionFigura): Guias {
  const pares = t.pares.filter(([p, q]) => lejos(p, q) > 1e-9 * (1 + Math.abs(p.x.n) + Math.abs(p.y.n)));
  if (!pares.length) return { tramos: [], arco: null };
  if (t.clase === "giro") {
    const o = t.centro!, [p, q] = pares.reduce((m, x) => lejos(x[0], o) > lejos(m[0], o) + 1e-9 ? x : m);
    return { tramos: [{ a: o, b: p, flecha: false }, { a: o, b: q, flecha: false }], arco: { en: o, desde: p, grados: t.grados!.n } };
  }
  const elegidos = pares.length > GUIAS_MAXIMAS ? pares.slice(0, 1) : pares;
  if (t.clase === "homotecia") {
    const o = t.centro!, k = t.razon!.n;
    return { tramos: elegidos.map(([p, q]) => ({ a: k < 0 ? p : o, b: k < 0 || k > 1 ? q : p, flecha: false })), arco: null };
  }
  return { tramos: elegidos.map(([a, b]) => ({ a, b, flecha: t.clase === "traslacion" })), arco: null };
}

type DeTransformacion = Declaracion & { readonly tipo: "transformacion" };
export const objetoDe = (d: DeTransformacion): readonly string[] => "circulo" in d.objeto ? [d.objeto.circulo] : d.objeto.puntos;
