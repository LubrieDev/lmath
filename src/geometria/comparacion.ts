import type { ComparacionFigura, Criterio, Declaracion, PoligonoFigura, Punto, Vertices } from "./contratos";
import { anguloEn, areaConSigno, cruz, distancia, escalar, resta } from "./medidas";
import { ladosPoligono } from "./poligonos";
import { entero, entre, por, seguroIguales, type Valor } from "./surdo";

export interface Comparada {
  readonly nombres: Vertices;
  readonly vertices: readonly Punto[];
  /** El lado `k` va del vértice `k` al siguiente. */
  readonly lados: readonly Valor[];
  /** Los datos con que se escribió, si es un triángulo dado por sus medidas. */
  readonly datos: (Declaracion & { readonly tipo: "triangulo" })["datos"];
}

/** Las medidas de la figura en el orden en que se nombra, que puede no ser el que tenía. */
export function comparada(nombres: Vertices, vertices: readonly Punto[], poligonos: readonly PoligonoFigura[], ds: readonly Declaracion[]): Comparada {
  const n = nombres.length, p = poligonos.find((q) => q.nombres.length === n && q.nombres.every((x) => nombres.includes(x))), suyos = p && ladosPoligono(p);
  const lados = nombres.map((x, i) => {
    const a = p?.nombres.indexOf(x) ?? -1, b = p?.nombres.indexOf(nombres[(i + 1) % n]) ?? -1;
    const k = a < 0 ? -1 : b === (a + 1) % n ? a : a === (b + 1) % n ? b : -1;
    return k < 0 ? distancia(vertices[i], vertices[(i + 1) % n]) : suyos![k];
  });
  const d = ds.find((q): q is Declaracion & { readonly tipo: "triangulo" } => q.tipo === "triangulo" && q.vertices.length === n && q.vertices.every((x) => nombres.includes(x)));
  return { nombres, vertices, lados, datos: d ? d.datos.map((x) => ({ ...x, k: nombres.indexOf(d.vertices[x.k]) as 0 | 1 | 2 })) : [] };
}

const iguales = (a: Valor, b: Valor): boolean => a.x && b.x ? seguroIguales(a, b) : Math.abs(a.n - b.n) <= 1e-9 * Math.max(Math.abs(a.n), Math.abs(b.n));

/** Las formas de recorrer un polígono: desde cada vértice y en los dos sentidos. Las de un triángulo son todas sus permutaciones. */
const recorridos = (n: number): number[][] =>
  [1, -1].flatMap((s) => Array.from({ length: n }, (_, desde) => Array.from({ length: n }, (_, i) => (desde + s * i + n * n) % n)));

/** La razón `b / a` si las dos figuras son semejantes con ese recorrido. */
function razonCon(a: Comparada, b: Comparada, orden: readonly number[]): Valor | null {
  const n = orden.length, lado = (i: number): Valor => b.lados[(orden[i] + 1) % n === orden[(i + 1) % n] ? orden[i] : orden[(i + 1) % n]];
  if (!a.lados.every((l, i) => iguales(por(l, lado(0)), por(lado(i), a.lados[0])))) return null;
  const k = lado(0).n / a.lados[0].n, largo = (v: readonly Punto[], i: number, j: number): number => Math.hypot(v[i].x.n - v[j].x.n, v[i].y.n - v[j].y.n);
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    const p = k * largo(a.vertices, i, j), q = largo(b.vertices, orden[i], orden[j]);
    if (Math.abs(p - q) > 1e-7 * Math.max(p, q)) return null;
  }
  return entre(lado(0), a.lados[0]);
}

type Prueba = Pick<ComparacionFigura, "criterio" | "angulos" | "pares" | "comun" | "opuestos">;

/** El lado que comparten, y el vértice común en el que sus ángulos son opuestos. */
function compartido(a: Comparada, b: Comparada, orden: readonly number[]): Pick<Prueba, "comun" | "opuestos"> {
  const en = (i: number): string => b.nombres[orden[i % 3]], lados = [0, 1, 2].filter((i) => [a.nombres[i], a.nombres[(i + 1) % 3]].every((n) => n === en(i) || n === en(i + 1)));
  const enfrentados = (i: number, j: number): boolean => {
    const u = resta(a.vertices[j], a.vertices[i]), w = resta(b.vertices[orden[j]], b.vertices[orden[i]]);
    return escalar(u, w).n < 0 && Math.abs(cruz(u, w).n) <= 1e-9 * Math.hypot(u.x.n, u.y.n) * Math.hypot(w.x.n, w.y.n);
  };
  const vertices = [0, 1, 2].filter((i) => a.nombres[i] === en(i) && enfrentados(i, (i + 1) % 3) && enfrentados(i, (i + 2) % 3));
  return { comun: lados.length === 1 ? lados[0] : null, opuestos: vertices[0] ?? null };
}

/** Las partes en que se apoya un criterio cuando se conocen todas: mejor las que comparten las dos figuras. */
function partesDe(criterio: Criterio, a: Comparada, { comun, opuestos }: Pick<Prueba, "comun" | "opuestos">, congruentes: boolean): Pick<Prueba, "criterio" | "angulos" | "pares"> | null {
  const s = comun ?? 0, recto = [0, 1, 2].find((i) => Math.abs(anguloEn(a.vertices[i], a.vertices[(i + 1) % 3], a.vertices[(i + 2) % 3]) - Math.PI / 2) < 1e-9);
  const i = opuestos ?? recto ?? s;
  switch (criterio) {
    case "LLL": return { criterio, angulos: [], pares: [0, 1, 2] };
    case "LAL": return { criterio, angulos: [i], pares: [i, (i + 2) % 3] };
    case "AA": return congruentes ? null : { criterio, angulos: opuestos === null ? [0, 1] : [opuestos, (opuestos + 1) % 3], pares: [] };
    case "ALA": return congruentes ? { criterio, angulos: [s, (s + 1) % 3], pares: [s] } : null;
    case "AAL": return congruentes ? { criterio, angulos: [s, (s + 2) % 3], pares: [s] } : null;
    case "HC": return congruentes && recto !== undefined ? { criterio, angulos: [recto], pares: [(recto + 1) % 3, comun !== null && comun !== (recto + 1) % 3 ? comun : recto] } : null;
  }
}

/** El criterio pedido o el que basta con los datos escritos en los dos triángulos; con los lados conocidos por las coordenadas, los tres lados. */
function criterioDe(a: Comparada, b: Comparada, orden: readonly number[], congruentes: boolean, pedido: Criterio | null): Prueba {
  const juntos = compartido(a, b, orden), elegido = pedido && partesDe(pedido, a, juntos, congruentes);
  if (elegido) return { ...elegido, ...juntos };
  if (!a.datos.length && !b.datos.length) return { ...partesDe(juntos.opuestos === null ? "LLL" : "LAL", a, juntos, congruentes)!, ...juntos };
  const comun = (clase: "lado" | "angulo"): number[] => [0, 1, 2].filter((k) =>
    a.datos.some((d) => d.clase === clase && d.k === k) && b.datos.some((d) => d.clase === clase && d.k === orden[k]) || k === (clase === "angulo" ? juntos.opuestos : juntos.comun === null ? null : (juntos.comun + 2) % 3));
  const lados = comun("lado"), angulos = comun("angulo"), dados = (c: Comparada): number => c.datos.filter((d) => d.clase === "angulo").length;
  const con = (criterio: Criterio, ...angulos: number[]) => ({
    criterio, angulos, ...juntos,
    pares: criterio === "LLL" ? [0, 1, 2] : criterio === "AA" ? [] : lados.slice(0, angulos.length > 1 ? 1 : 2).map((k) => (k + 1) % 3),
  });
  if (lados.length === 3) return con("LLL");
  const entreLados = lados.length === 2 ? 3 - lados[0] - lados[1] : -1;
  if (angulos.includes(entreLados)) return con("LAL", entreLados);
  if (!congruentes) return dados(a) >= 2 && dados(b) >= 2 ? con("AA", ...angulos) : con("LLL");
  if (angulos.length >= 2 && lados.length) return con(angulos.includes(lados[0]) ? "AAL" : "ALA", ...angulos);
  const recto = a.datos.find((d) => d.clase === "angulo" && /^\s*90\s*(?:°|\^\s*\{?\s*\\circ\s*\}?)?\s*$/.test(d.texto));
  return lados.length === 2 && recto && angulos.includes(recto.k) && lados.includes(recto.k) ? con("HC", recto.k) : con("LLL");
}

/** Los mismos tres datos en otro sitio: el ángulo que no está entre los lados, o el lado que no está entre los ángulos. */
function motivoDe(a: Comparada, b: Comparada): ComparacionFigura["motivo"] {
  if (a.datos.length !== 3 || b.datos.length !== 3) return null;
  const lee = (c: Comparada) => {
    const datos = c.datos.map(({ clase, k }) => ({ clase, k, n: clase === "lado" ? c.lados[(k + 1) % 3].n : anguloEn(c.vertices[k], c.vertices[(k + 1) % 3], c.vertices[(k + 2) % 3]) * 180 / Math.PI })).sort((p, q) => p.clase.localeCompare(q.clase) || q.n - p.n);
    const lados = datos.filter((d) => d.clase === "lado"), clase = lados.length === 2 ? "angulo" as const : "lado" as const, solo = datos.find((d) => d.clase === clase)!, otros = datos.filter((d) => d !== solo);
    return { datos, clase, solo, otros, enMedio: otros.every((d) => d.k !== solo.k) };
  };
  const x = lee(a), y = lee(b);
  const mismos = x.datos.every((d, i) => d.clase === y.datos[i].clase && Math.abs(d.n - y.datos[i].n) <= 1e-9 * Math.max(1, d.n));
  if (!mismos || x.otros.length !== 2 || x.enMedio === y.enMedio) return null;
  const fuera = x.enMedio ? y : x, texto = (d: (typeof x.datos)[number]): string => `${Number(d.n.toPrecision(5))}${d.clase === "angulo" ? "°" : ""}`;
  return { clase: fuera.clase, figura: (x.enMedio ? b : a).nombres, dato: texto(fuera.solo), otros: [texto(fuera.otros[0]), texto(fuera.otros[1])] };
}

const plana = (c: Comparada): boolean => Math.abs(areaConSigno(c.vertices).n) <= 1e-12 * c.lados.reduce((s, l) => s + l.n ** 2, 0);

/** Busca la correspondencia entre vértices, primero la escrita, y la razón entre las dos figuras. */
export function comparar(a: Comparada, b: Comparada, pide: ComparacionFigura["pide"], pedido: Criterio | null = null): Omit<ComparacionFigura, "fila" | "estilo" | "construida"> {
  const base = { pide, a: a.nombres, va: a.vertices, ladosA: a.lados };
  if (!plana(a) && !plana(b)) for (const orden of recorridos(a.nombres.length)) {
    const razon = razonCon(a, b, orden);
    if (!razon) continue;
    const relacion = iguales(razon, entero(1)) ? "congruentes" : "semejantes", n = orden.length;
    return {
      ...base, relacion, razon, b: orden.map((k) => b.nombres[k]), vb: orden.map((k) => b.vertices[k]),
      ladosB: orden.map((k, i) => b.lados[(k + 1) % n === orden[(i + 1) % n] ? k : orden[(i + 1) % n]]),
      ...(n === 3 ? criterioDe(a, b, orden, relacion === "congruentes" && pide === "congruentes", pedido) : { criterio: null, angulos: [], pares: orden.map((_, i) => i), comun: null, opuestos: null }),
      motivo: relacion === "semejantes" && pide === "congruentes" ? motivoDe(a, b) : null,
    };
  }
  return { ...base, relacion: null, razon: null, criterio: null, angulos: [], pares: [], comun: null, opuestos: null, motivo: pide === "congruentes" ? motivoDe(a, b) : null, b: b.nombres, vb: b.vertices, ladosB: b.lados };
}

/** Cuánto hay que correr a la derecha una figura para que no pise lo que ya hay, en un número redondo. */
export function hueco(puestas: readonly Punto[], nueva: readonly Punto[]): Valor {
  const extremos = (ps: readonly Punto[]): readonly [number, number] => [Math.min(...ps.map((p) => p.x.n)), Math.max(...ps.map((p) => p.x.n))];
  const [a0, a1] = extremos(puestas), [b0, b1] = extremos(nueva), aire = 0.35 * Math.max(a1 - a0, b1 - b0);
  if (!(aire > 0)) return entero(0);
  const e = Math.floor(Math.log10(aire)), n = Math.ceil((a1 + aire - b0) / 10 ** e);
  return e >= 0 ? entero(n * 10 ** e) : entre(entero(n), entero(10 ** -e));
}
