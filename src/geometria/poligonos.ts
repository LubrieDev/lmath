import type { ClaseCuadrilatero, ClaseDatoRegular, Declaracion, PoligonoFigura, Punto, Vertices } from "./contratos";
import { angulosDe, area, clasificarPoligono, cruz, distancia, distancia2, escalar, ladosDe, resta, suma } from "./medidas";
import { centroDe, medirTriangulo } from "./notables";
import { senoGrados } from "./resolverTriangulo";
import { entero, entre, mas, menos, por, seguroIguales, valor, type Valor } from "./surdo";

export type TipoCuadrilatero = ClaseCuadrilatero | "isosceles" | "rectangular" | "cualquiera";
export interface Regular {
  readonly n: number;
  readonly lado: Valor;
  readonly radio: Valor;
  readonly apotema: Valor;
  readonly centro: Punto;
  readonly dato: ClaseDatoRegular;
}
export interface Altura { readonly desde: number; readonly base: readonly [Punto, Punto]; readonly pie: Punto; readonly fraccion: number }

const TOLERANCIA = 1e-9;
const iguales = (a: Valor, b: Valor): boolean => seguroIguales(a, b) || Math.abs(a.n - b.n) <= TOLERANCIA * Math.max(Math.abs(a.n), Math.abs(b.n));
export const combinar = (a: Punto, b: Punto, k: Valor): Punto =>
  ({ x: mas(a.x, por(k, menos(b.x, a.x))), y: mas(a.y, por(k, menos(b.y, a.y))) });
const MITAD = entre(entero(1), entero(2));

/** Lados en el orden de los vértices: el `k` va del `k` al siguiente. */
export const ladosPoligono = (p: PoligonoFigura): readonly Valor[] =>
  p.resuelto ? [2, 0, 1].map((k) => p.resuelto!.lados[k]) : p.dado?.lados ?? ladosDe(p.vertices);
export const gradosPoligono = (p: PoligonoFigura): readonly Valor[] =>
  p.resuelto?.angulos ?? p.dado?.angulos ?? angulosDe(p.vertices).map((a) => valor(a * 180 / Math.PI));

const guardados = new WeakMap<PoligonoFigura, Regular | null>();
/** Lado, radio y apotema si todos los lados y ángulos son iguales. */
export function regularDe(p: PoligonoFigura): Regular | null {
  let r = guardados.get(p);
  if (r === undefined) guardados.set(p, r = medirRegular(p));
  return r;
}
function medirRegular(p: PoligonoFigura): Regular | null {
  const n = p.vertices.length, lados = ladosPoligono(p);
  const eje = (c: "x" | "y"): Valor => entre(suma(p.vertices.map((v) => v[c])), entero(n));
  if (p.dado?.regular) return { n, lado: lados[0], ...p.dado.regular, centro: p.imagen ? { x: eje("x"), y: eje("y") } : { x: entero(0), y: entero(0) } };
  const grados = gradosPoligono(p);
  if (!(lados[0].n > 0) || clasificarPoligono(p.vertices) !== "convexo" || !lados.every((l) => iguales(l, lados[0])) || !grados.every((g) => iguales(g, grados[0]))) return null;
  const centro = { x: eje("x"), y: eje("y") };
  return {
    n, lado: lados[0], centro, radio: distancia(centro, p.vertices[0]),
    apotema: distancia(centro, combinar(p.vertices[0], p.vertices[1], MITAD)), dato: "lado",
  };
}

export const areaPoligono = (p: PoligonoFigura): Valor => {
  const r = p.dado?.regular;
  return r ? entre(por(suma(p.dado.lados), r.apotema), entero(2)) : area(p.vertices);
};

/** Los lados opuestos paralelos de un cuadrilátero: `0` si `AB ∥ CD`, `1` si `BC ∥ DA`. */
export function paresParalelos(p: PoligonoFigura): readonly number[] {
  if (p.vertices.length !== 4) return [];
  return [0, 1].filter((k) => {
    if (p.dado?.paralelos.some(([i]) => i === k)) return true;
    const u = resta(p.vertices[k + 1], p.vertices[k]), w = resta(p.vertices[(k + 3) % 4], p.vertices[k + 2]);
    return Math.abs(cruz(u, w).n) <= TOLERANCIA * Math.sqrt(escalar(u, u).n * escalar(w, w).n);
  });
}

/** `null` si los lados se cruzan. */
export function clasificarCuadrilatero(p: PoligonoFigura): TipoCuadrilatero | null {
  const forma = clasificarPoligono(p.vertices);
  if (forma === "cruzado") return null;
  const l = ladosPoligono(p), pares = paresParalelos(p), recto = gradosPoligono(p).map((g) => Math.abs(g.n - 90) < 1e-7);
  if (pares.length === 2) return iguales(l[0], l[1]) ? recto[0] ? "cuadrado" : "rombo" : recto[0] ? "rectangulo" : "paralelogramo";
  if (pares.length === 1) return iguales(l[1 - pares[0]], l[3 - pares[0]]) ? "isosceles" : recto.some(Boolean) ? "rectangular" : "trapecio";
  return (iguales(l[0], l[1]) && iguales(l[2], l[3])) || (iguales(l[1], l[2]) && iguales(l[3], l[0])) ? "cometa" : "cualquiera";
}

/** Las diagonales son perpendiculares si y solo si `a² + c² = b² + d²`. */
export function diagonalesPerpendiculares(p: PoligonoFigura): boolean {
  const q = ladosPoligono(p).map((l, k) => p.dado ? por(l, l) : distancia2(p.vertices[k], p.vertices[(k + 1) % 4]));
  return q.length === 4 && seguroIguales(mas(q[0], q[2]), mas(q[1], q[3]));
}

/** Una altura por cada par de lados paralelos o, con `desde`, la que sale de ese vértice. */
export function alturasDe(p: PoligonoFigura, desde: number | null): readonly Altura[] {
  const v = p.vertices;
  return paresParalelos(p).map((par) => {
    const k = desde ?? (par + 3) % 4, i = k === par || k === par + 1 ? par + 2 : par;
    const a = v[i], b = v[(i + 1) % 4], u = resta(b, a), f = entre(escalar(resta(v[k], a), u), escalar(u, u));
    return { desde: k, base: [a, b], pie: combinar(a, b, f), fraccion: f.n };
  });
}

export const cruceDiagonales = (v: readonly Punto[]): Punto | null => {
  const r = resta(v[2], v[0]), s = resta(v[3], v[1]), det = cruz(r, s);
  return det.n === 0 ? null : combinar(v[0], v[2], entre(cruz(resta(v[1], v[0]), s), det));
};

/** Longitudes distintas de las diagonales de un polígono regular, de menor a mayor. */
export const diagonalesRegular = (r: Regular): readonly Valor[] =>
  Array.from({ length: Math.max(0, Math.floor(r.n / 2) - 1) }, (_, i) =>
    por(por(entero(2), r.radio), senoGrados(entre(entero(180 * (i + 2)), entero(r.n)))));

/** La circunferencia que pasa por todos los vértices o que toca todos los lados, si existe. */
export function circuloPoligono(p: PoligonoFigura, clase: "circunscrito" | "inscrito"): { readonly en: Punto; readonly radio: Valor } | null {
  const reg = regularDe(p), v = p.vertices;
  if (reg) return { en: reg.centro, radio: clase === "circunscrito" ? reg.radio : reg.apotema };
  if (clasificarPoligono(v) !== "convexo") return null;
  if (clase === "circunscrito") {
    if (area([v[0], v[1], v[2]]).n === 0) return null;
    const en = centroDe(medirTriangulo([v[0], v[1], v[2]]), "circuncentro"), radio = distancia(en, v[0]);
    return v.every((q) => Math.abs(distancia(en, q).n - radio.n) <= TOLERANCIA * radio.n) ? { en, radio } : null;
  }
  const l = ladosPoligono(p), n = v.length, radio = entre(por(entero(2), area(v)), suma(l));
  const u = resta(v[1], v[0]), w = resta(v[n - 1], v[0]), giro = cruz(u, w);
  // Del vértice al punto de tangencia hay r·cot(A/2) = r·(1 + cos A)/sen A.
  const signo = entero(giro.n < 0 ? -1 : 1), t = entre(por(radio, mas(por(l[0], l[n - 1]), escalar(u, w))), por(signo, giro));
  const a = entre(t, l[0]), b = entre(por(signo, radio), l[0]);
  const en = { x: menos(mas(v[0].x, por(a, u.x)), por(b, u.y)), y: mas(mas(v[0].y, por(a, u.y)), por(b, u.x)) };
  return v.every((q, k) => {
    const d = Math.abs(cruz(resta(v[(k + 1) % n], q), resta(en, q)).n) / l[k].n;
    return Math.abs(d - radio.n) <= TOLERANCIA * radio.n;
  }) ? { en, radio } : null;
}

type Pedido = Declaracion & { readonly tipo: "centro" | "circuloNotable" | "lineas" | "angulos" | "tales" };
const deTriangulos = (d: Pick<Pedido, "tipo"> & { readonly centro?: string; readonly clase?: string; readonly linea?: string }): boolean =>
  d.tipo === "tales" || (d.tipo === "centro" ? ["baricentro", "ortocentro", "exincentro"].includes(d.centro!)
    : d.tipo === "circuloNotable" ? d.clase === "exinscrito" || d.clase === "nuevePuntos"
    : d.tipo === "lineas" && ["mediana", "bisectriz", "paralelaMedia", "euler"].includes(d.linea!));

/** La figura a la que se refiere una línea: la nombrada o, si no se dice, la única posible sin contar las imágenes. */
export function elegirFigura(d: Pedido, figuras: readonly Vertices[], imagenes: readonly Vertices[] = []): Vertices | "sinTriangulo" | "cualTriangulo" | "sinPoligono" | "cualPoligono" {
  const solo = deTriangulos(d), validas = solo ? figuras.filter((f) => f.length === 3) : figuras;
  if (d.figura) {
    const pedida = d.figura;
    return [...validas, ...imagenes.filter((f) => !solo || f.length === 3)].find((f) => f.length === pedida.length && f.every((n) => pedida.includes(n))) ?? (solo ? "sinTriangulo" : "sinPoligono");
  }
  const triangulos = solo || (figuras.length > 0 && figuras.every((f) => f.length === 3));
  return validas.length === 1 ? validas[0] : validas.length ? triangulos ? "cualTriangulo" : "cualPoligono" : solo ? "sinTriangulo" : "sinPoligono";
}
