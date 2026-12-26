import { hueco } from "./comparacion";
import type { AnguloFigura, Declaracion, Punto } from "./contratos";
import { anguloEn, cruz, escalar, esRecto, resta } from "./medidas";
import { entero, mas, menos, por, type Valor } from "./surdo";
import { afinDe, aplicar } from "./transformaciones";

type Medidos = Declaracion & { readonly tipo: "medidos" };

const LARGO = 4;
export const GIRO_MAXIMO = 1080;

export const girar = (p: Punto, centro: Punto, grados: Valor): Punto =>
  aplicar(afinDe({ clase: "giro", centro, grados, eje: null, vector: null, razon: null })!, p);
export const opuestoA = (p: Punto, o: Punto): Punto => ({ x: menos(por(entero(2), o.x), p.x), y: menos(por(entero(2), o.y), p.y) });
export const haciaIzquierda = (o: Punto, a: Punto, b: Punto): boolean => cruz(resta(a, o), resta(b, o)).n >= 0;

/** Lo que mide el menor de los dos ángulos que forman, sin decimales si es redondo. */
export function gradosEntre(o: Punto, a: Punto, b: Punto): Valor {
  if (esRecto(o, a, b)) return entero(90);
  const g = anguloEn(o, a, b) * 180 / Math.PI, redondo = Math.round(g);
  return Math.abs(g - redondo) < 1e-9 ? entero(redondo) : { n: g, x: null };
}

const mismaDireccion = (o: Punto, p: Punto, q: Punto): boolean => {
  const u = resta(p, o), v = resta(q, o), largo = Math.hypot(u.x.n, u.y.n) * Math.hypot(v.x.n, v.y.n);
  return largo > 0 && Math.abs(cruz(u, v).n) <= 1e-7 * largo && escalar(u, v).n > 0;
};

/** Dónde va cada punto que estrenan unos ángulos dados por su medida. `dado`: los puntos que ya había no forman ese ángulo. */
export function colocarMedidos(d: Medidos, grados: readonly Valor[], en: (n: string) => Punto | null, ocupado: readonly Punto[]): ReadonlyMap<string, Punto> | "espera" | "dado" {
  const nuevos = new Set(d.nuevos), puestos = new Map<string, Punto>(), sitio = (n: string): Punto | null => puestos.get(n) ?? en(n);
  if (d.angulos.flat().some((n) => !nuevos.has(n) && !en(n))) return "espera";
  let faltan = d.angulos.map((_, i) => i);
  const enfrentar = (): void => {
    if (!d.opuestos) return;
    const [[a, v, b], [c, , e]] = d.angulos, o = sitio(v);
    if (o) for (const [p, q] of [[a, c], [b, e], [c, a], [e, b]]) { const x = sitio(p); if (x && !sitio(q)) puestos.set(q, opuestoA(x, o)); }
  };
  while (faltan.length) {
    enfrentar();
    const quedan = faltan.filter((i) => {
      const [a, v, b] = d.angulos[i], o = sitio(v), p = sitio(a), q = sitio(b);
      if (!o || (!p && !q)) return true;
      if (a !== b && !q) puestos.set(b, girar(p!, o, grados[i]));
      else if (a !== b && !p) puestos.set(a, girar(q!, o, menos(entero(0), grados[i])));
      return false;
    });
    if (quedan.length === faltan.length) {
      const [a, v] = d.angulos[faltan[0]], previos = [...ocupado, ...puestos.values()], cero = entero(0);
      const o = sitio(v) ?? { x: previos.length ? hueco(previos, [-LARGO, LARGO].map((x) => ({ x: entero(x), y: cero }))) : cero, y: cero };
      puestos.set(v, o);
      puestos.set(a, { x: mas(o.x, entero(LARGO)), y: o.y });
    }
    faltan = quedan;
  }
  enfrentar();
  const o = sitio(d.angulos[0][1])!, alineados = !d.opuestos || d.angulos[0].every((n, i) => i === 1 || mismaDireccion(o, opuestoA(sitio(n)!, o), sitio(d.angulos[1][i])!));
  const cumple = alineados && d.angulos.every(([a, v, b], i) => mismaDireccion(sitio(v)!, girar(sitio(a)!, sitio(v)!, grados[i]), sitio(b)!));
  return cumple ? new Map([...puestos].filter(([n]) => nuevos.has(n))) : "dado";
}

/** Desde dónde y cuánto abre, en grados y en sentido antihorario; negativo, en el horario. */
export function aberturaDe(a: AnguloFigura): { readonly desde: number; readonly giro: number } {
  const hacia = (p: Punto): number => Math.atan2(p.y.n - a.vertice.y.n, p.x.n - a.vertice.x.n) * 180 / Math.PI;
  const desde = hacia(a.lados[0]);
  if (a.giro) return { desde, giro: a.giro.n };
  let giro = (hacia(a.lados[1]) - desde + 720) % 360;
  if (giro > 180 + 1e-9) giro -= 360;
  return { desde, giro: a.mayor ? giro - Math.sign(giro || 1) * 360 : giro };
}

/** A qué altura va cada arco para que dos ángulos del mismo vértice que se solapan no se pisen: los menores, dentro. */
export function nivelesDe(angulos: readonly AnguloFigura[]): ReadonlyMap<AnguloFigura, number> {
  const puestos: { a: AnguloFigura; s: number; w: number; nivel: number }[] = [];
  const tramos = angulos.filter((a) => !a.clase).map((a) => {
    const { desde, giro } = aberturaDe(a), w = Math.min(360, Math.abs(giro));
    return { a, s: giro < 0 ? desde - w : desde, w };
  }).sort((p, q) => p.w - q.w);
  for (const t of tramos) {
    const dentro = (p: number, q: number, w: number): boolean => ((q - p) % 360 + 720) % 360 < w - 1e-6;
    const ocupados = puestos.filter((p) => Math.hypot(p.a.vertice.x.n - t.a.vertice.x.n, p.a.vertice.y.n - t.a.vertice.y.n) < 1e-9 && (dentro(p.s, t.s, p.w) || dentro(t.s, p.s, t.w))).map((p) => p.nivel);
    let nivel = 0;
    while (ocupados.includes(nivel)) nivel++;
    puestos.push({ ...t, nivel });
  }
  return new Map(puestos.map((p) => [p.a, p.nivel]));
}

export type TipoAngulo = "agudo" | "recto" | "obtuso" | "llano" | "concavo" | "perigonal";
export function tipoAngulo(g: number): TipoAngulo {
  const es = (n: number): boolean => Math.abs(g - n) < 1e-9;
  return es(90) ? "recto" : es(180) ? "llano" : es(360) ? "perigonal" : g < 90 ? "agudo" : g < 180 ? "obtuso" : "concavo";
}
export type ParejaAngulos = "opuestos" | "consecutivos" | "complementarios" | "suplementarios" | "conjugados";
export interface RelacionAngulos { readonly a: AnguloFigura; readonly b: AnguloFigura; readonly son: readonly ParejaAngulos[] }

/** Qué son entre sí dos ángulos: por dónde están y por lo que suman. */
export function parejasDe(angulos: readonly AnguloFigura[]): readonly RelacionAngulos[] {
  const sueltos = angulos.filter((a) => !a.clase && (!a.giro || Math.abs(a.giro.n) <= 360)), sale: RelacionAngulos[] = [];
  const mide = (a: AnguloFigura): number => (a.grados ?? gradosEntre(a.vertice, ...a.lados)).n;
  sueltos.forEach((a, i) => sueltos.slice(i + 1).forEach((b) => {
    const son: ParejaAngulos[] = [], s = mide(a) + mide(b), v = a.nombres[1] === b.nombres[1];
    if (v && a.lados.every((p) => b.lados.some((q) => mismaDireccion(a.vertice, opuestoA(p, a.vertice), q))) && Math.abs(mide(a) - mide(b)) < 1e-7) son.push("opuestos");
    const comun = v ? a.lados.findIndex((p) => b.lados.some((q) => mismaDireccion(a.vertice, p, q))) : -1;
    if (comun >= 0 && !son.length && !a.lados.every((p) => b.lados.some((q) => mismaDireccion(a.vertice, p, q))) && mide(a) + mide(b) <= 360 + 1e-7) {
      const x = aberturaDe(a), y = aberturaDe(b), centro = (z: typeof x): number => (z.desde + z.giro / 2) * Math.PI / 180, p = a.lados[comun];
      const lado = Math.atan2(p.y.n - a.vertice.y.n, p.x.n - a.vertice.x.n), giro = (c: number): number => Math.sin(c - lado);
      if (giro(centro(x)) * giro(centro(y)) < 0) son.push("consecutivos");
    }
    for (const [total, clase] of [[90, "complementarios"], [180, "suplementarios"], [360, "conjugados"]] as const) if (Math.abs(s - total) < 1e-7) son.push(clase);
    if (son.length) sale.push({ a, b, son });
  }));
  return sale;
}
