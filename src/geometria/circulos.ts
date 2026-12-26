import type { AnguloFigura, ArcoFigura, CirculoFigura, Punto, PuntoFigura } from "./contratos";
import { cruz, distancia2, escalar, resta } from "./medidas";
import { combinar } from "./poligonos";
import { cosenoGrados, senoGrados } from "./resolverTriangulo";
import { entero, entre, esNulo, mas, menos, por, raiz, seguroIguales, valor, type Valor } from "./surdo";

const TOLERANCIA = 1e-9;
const VUELTA = entero(360);
export const MEDIA_VUELTA = entero(180);
const cuadrado = (v: Valor): Valor => por(v, v);
const girar = (u: Punto): Punto => ({ x: menos(entero(0), u.y), y: u.x });
const avanzar = (p: Punto, u: Punto, k: Valor): Punto => ({ x: mas(p.x, por(k, u.x)), y: mas(p.y, por(k, u.y)) });

export type Circulo = Pick<CirculoFigura, "en" | "radio">;

/** El punto de la circunferencia a `grados` del semieje horizontal derecho. */
export const puntoEnVuelta = (c: Circulo, grados: Valor): Punto => {
  const g = vuelta(grados), alto = g.n > 180 ? menos(entero(0), senoGrados(menos(VUELTA, g))) : senoGrados(g);
  const ancho = g.n > 180 ? cosenoGrados(menos(VUELTA, g)) : cosenoGrados(g);
  return { x: mas(c.en.x, por(c.radio, ancho)), y: mas(c.en.y, por(c.radio, alto)) };
};

/** El mismo giro entre 0° y 360°. */
export function vuelta(g: Valor): Valor {
  const n = Math.floor(g.n / 360);
  return n === 0 ? g : menos(g, entero(360 * n));
}

export const estaEn = (c: Circulo, p: Punto): boolean => {
  const r2 = c.radio.n ** 2;
  return Math.abs(distancia2(c.en, p).n - r2) <= TOLERANCIA * r2;
};

type EnCirculo = Pick<PuntoFigura, "en" | "vuelta" | "circulo">;

/** Grados de `a` a `b` en sentido antihorario; exactos si los puntos se dieron por su giro o el coseno los demuestra. */
export function barrido(c: CirculoFigura, a: EnCirculo, b: EnCirculo): Valor {
  if (a.vuelta && b.vuelta && a.circulo === c && b.circulo === c) return vuelta(menos(b.vuelta, a.vuelta));
  const u = resta(a.en, c.en), w = resta(b.en, c.en), cos = entre(escalar(u, w), cuadrado(c.radio));
  let g = Math.atan2(cruz(u, w).n, escalar(u, w).n) * 180 / Math.PI;
  if (g < 0) g += 360;
  const entera = Math.round(g);
  return Math.abs(g - entera) < 1e-7 && seguroIguales(cos, cosenoGrados(entero(entera > 180 ? 360 - entera : entera))) ? entero(entera % 360) : valor(g);
}

export interface Tramo { readonly a: EnCirculo; readonly b: EnCirculo; readonly grados: Valor }

/** El arco menor entre dos puntos o, con `por`, el que pasa por él. */
export function tramoEntre(c: CirculoFigura, a: EnCirculo, b: EnCirculo, pasa: EnCirculo | null): Tramo {
  const grados = barrido(c, a, b), directo = pasa ? barrido(c, a, pasa).n < grados.n : grados.n <= 180 + 1e-9;
  return directo ? { a, b, grados } : { a: b, b: a, grados: menos(VUELTA, grados) };
}

/** Los puntos donde tocan las tangentes desde `p`: él mismo, dos o, si está dentro, ninguno. */
export function toquesDesde(c: Circulo, p: Punto): { readonly toques: readonly Punto[]; readonly cuadrado: Valor } {
  const u = resta(p, c.en), d2 = escalar(u, u), resto = menos(d2, cuadrado(c.radio));
  if (estaEn(c, p)) return { toques: [p], cuadrado: entero(0) };
  if (resto.n < 0) return { toques: [], cuadrado: resto };
  const cerca = avanzar(c.en, u, entre(cuadrado(c.radio), d2)), lado = entre(por(c.radio, raiz(resto)), d2), n = girar(u);
  return { toques: [avanzar(cerca, n, lado), avanzar(cerca, n, menos(entero(0), lado))], cuadrado: resto };
}

const raices = (d: Valor, escala: number): Valor[] => {
  if (d.x ? esNulo(d) : Math.abs(d.n) <= TOLERANCIA * escala) return [entero(0)];
  if (d.n < 0) return [];
  const r = raiz(d);
  return [r, menos(entero(0), r)];
};

export function corteRecta(c: Circulo, a: Punto, b: Punto): readonly Punto[] {
  const u = resta(b, a), v = resta(a, c.en), A = escalar(u, u), B = escalar(v, u);
  if (A.n === 0) return [];
  const disc = menos(cuadrado(B), por(A, menos(escalar(v, v), cuadrado(c.radio))));
  return raices(disc, A.n * c.radio.n ** 2).map((r) => combinar(a, b, entre(menos(entero(0), mas(B, r)), A)));
}

export function corteCirculos(c: Circulo, d: Circulo): readonly Punto[] {
  const u = resta(d.en, c.en), d2 = escalar(u, u), r2 = cuadrado(c.radio);
  if (d2.n <= TOLERANCIA * r2.n) return [];
  const k = entre(menos(mas(d2, r2), cuadrado(d.radio)), por(entero(2), d2)), n = girar(u), pie = avanzar(c.en, u, k);
  return raices(menos(entre(r2, d2), cuadrado(k)), r2.n / d2.n).map((r) => avanzar(pie, n, r));
}

/** Si el ángulo tiene el vértice en el centro o en la circunferencia y sus lados llegan a ella, y qué arco abarca. */
export function anguloEnCirculo(
  a: AnguloFigura, circulos: readonly CirculoFigura[], puntos: ReadonlyMap<string, PuntoFigura>,
): AnguloFigura["abarca"] {
  const [p, v, q] = a.nombres.map((n) => puntos.get(n));
  if (!p || !v || !q) return undefined;
  for (const c of circulos) {
    if (c.interior || !estaEn(c, p.en) || !estaEn(c, q.en)) continue;
    if (distancia2(c.en, v.en).n <= TOLERANCIA ** 2 * c.radio.n ** 2) return { clase: "central", arco: tramoEntre(c, p, q, null).grados };
    if (!estaEn(c, v.en)) continue;
    const { grados } = tramoEntre(c, p, q, v);
    return { clase: "inscrito", arco: menos(VUELTA, grados) };
  }
  return undefined;
}

/** `pi·π + resto`: las medidas de un arco mezclan múltiplos de π con raíces. */
export interface ConPi { readonly pi: Valor; readonly resto: Valor }
export interface MedidasArco { readonly longitud: Valor; readonly area: ConPi | null; readonly perimetro: ConPi; readonly cuerda: Valor }

export const senoVuelta = (g: Valor): Valor => g.n > 180 ? menos(entero(0), senoGrados(menos(VUELTA, g))) : senoGrados(g);

/** `longitud` va dividida entre π. */
export function medirArco({ clase, radio, grados, a, b }: ArcoFigura): MedidasArco {
  const cero = entero(0), longitud = entre(por(radio, grados), MEDIA_VUELTA), sector = entre(por(cuadrado(radio), grados), VUELTA);
  const coseno = cosenoGrados(grados.n > 180 ? menos(VUELTA, grados) : grados);
  const cuerda = grados.x ? raiz(por(por(entero(2), cuadrado(radio)), menos(entero(1), coseno))) : raiz(distancia2(a, b));
  return {
    longitud, cuerda,
    area: clase === "arco" ? null : { pi: sector, resto: clase === "sector" ? cero : menos(cero, entre(por(cuadrado(radio), senoVuelta(grados)), entero(2))) },
    perimetro: { pi: longitud, resto: clase === "sector" ? por(entero(2), radio) : cuerda },
  };
}
