import type { AnguloFigura, Figura, Punto } from "./contratos";
import { anguloEn, angulosDe, cruz, distancia2, esRecto, paralelos, resta } from "./medidas";
import { ladosPoligono, regularDe } from "./poligonos";
import { entero, entre, por, seguroIguales, type Valor } from "./surdo";

export interface Marcas {
  readonly rectos: readonly { readonly en: Punto; readonly hacia: readonly [Punto, Punto] }[];
  /** Rayitas en los tramos iguales: `n` es el número de rayas de su grupo. */
  readonly iguales: readonly { readonly a: Punto; readonly b: Punto; readonly n: number }[];
  /** Flechas en los paralelos; `aparte` si el tramo ya lleva rayitas en su centro. */
  readonly paralelos: readonly { readonly a: Punto; readonly b: Punto; readonly n: number; readonly aparte: boolean }[];
  readonly arcos: readonly { readonly en: Punto; readonly hacia: readonly [Punto, Punto]; readonly n: number; readonly raya?: boolean }[];
}

const MAX_GRUPOS = 3;
/** `haz`: lados que se sabe paralelos aunque sus coordenadas no sean exactas. */
interface Tramo { readonly a: Punto; readonly b: Punto; readonly d2: Valor; readonly mitad: string | null; readonly haz?: string; readonly par?: string }

const clave = (p: string, q: string): string => p < q ? `${p}|${q}` : `${q}|${p}`;

/** Junta los elementos que `iguales` demuestra iguales, y deja solo los grupos de dos o más. */
function agrupar<T>(todos: readonly T[], iguales: (a: T, b: T) => boolean): T[][] {
  const grupos: T[][] = [];
  for (const t of todos) {
    const g = grupos.find((x) => iguales(x[0], t));
    if (g) g.push(t); else grupos.push([t]);
  }
  return grupos.filter((g) => g.length > 1).slice(0, MAX_GRUPOS);
}

const mismaRecta = (r: Tramo, s: Tramo): boolean => {
  const u = resta(r.b, r.a), n = cruz(u, resta(s.a, r.a)).n;
  return Math.abs(n) <= 1e-9 * Math.max(r.d2.n, 1e-300);
};

/** Marcas de libro de texto. Solo las que se demuestran con valores exactos o vienen dadas. */
/** Se dibuja con su cuadradito: ni gira en contra, ni da más de una vuelta, ni es el de fuera. */
export const esEscuadra = (a: AnguloFigura): boolean => !a.mayor && (!a.giro || (a.giro.n > 0 && a.giro.n < 180));

export function marcasDe(f: Figura): Marcas {
  const partidos = new Set(f.mitades.map((m) => clave(...m.de)));
  const tramos = new Map<string, Tramo>();
  const poner = (p: string, q: string, a: Punto, b: Punto, mitad: string | null = null, d2 = distancia2(a, b)): void => {
    const k = clave(p, q);
    if (!tramos.has(k)) tramos.set(k, { a, b, d2, mitad });
  };
  const rectos: Marcas["rectos"][number][] = [], arcos: Marcas["arcos"][number][] = [];
  const aristas: Tramo[] = [], vistas = new Set<string>();
  const arista = (p: string, q: string, a: Punto, b: Punto, haz?: string): void => {
    if (vistas.has(clave(p, q))) return;
    vistas.add(clave(p, q));
    aristas.push({ a, b, d2: distancia2(a, b), mitad: null, haz });
  };

  const cuadrados = new Map<Valor, Valor>();
  const alCuadrado = (l: Valor): Valor => { const c = cuadrados.get(l) ?? por(l, l); cuadrados.set(l, c); return c; };
  const conAngulo = new Set(f.angulos.map((a) => a.nombres[1]));
  const comparados = f.comparaciones.filter((c) => c.relacion !== null), comparado = (n: readonly string[]): boolean => comparados.some((c) => [c.a, c.b].some((v) => v.length === n.length && v.every((x) => n.includes(x))));
  let arco = 0;
  for (const p of f.poligonos) {
    const n = p.vertices.length, exactos = p.resuelto?.angulos ?? p.dado?.angulos, lados = p.resuelto || p.dado ? ladosPoligono(p) : null, regular = regularDe(p) !== null;
    const recto = p.vertices.map((v, i) => exactos ? seguroIguales(exactos[i], entero(90)) : esRecto(v, p.vertices[(i + n - 1) % n], p.vertices[(i + 1) % n]));
    const interiores = angulosDe(p.vertices);
    p.vertices.forEach((v, i) => {
      const a = p.vertices[(i + n - 1) % n], b = p.vertices[(i + 1) % n];
      if (recto[i] && interiores[i] < Math.PI) rectos.push({ en: v, hacia: [a, b] });
      if (p.imagen) return;
      poner(p.nombres[i], p.nombres[(i + 1) % n], v, b, null, lados ? alCuadrado(lados[i]) : undefined);
      const haz = p.dado?.paralelos.findIndex((par) => par.includes(i)) ?? -1;
      if (n > 3 && !regular && !recto.every(Boolean)) arista(p.nombres[i], p.nombres[(i + 1) % n], v, b, haz < 0 ? undefined : `${p.nombres.join()}/${haz}`);
    });
    if (n !== 3 || regular || p.imagen) continue;
    const opuestos = p.resuelto?.lados ?? p.vertices.map((_, i) => distancia2(p.vertices[(i + 1) % 3], p.vertices[(i + 2) % 3]));
    const delVertice = p.vertices.map((v) => f.rectas.find((r) => r.parte && r.a === v));
    const numero: number[] = [];
    delVertice.forEach((r, i) => {
      if (!r?.parte) return;
      const igual = [0, 1, 2].find((j) => j < i && numero[j] && seguroIguales(opuestos[i], opuestos[j]));
      numero[i] = igual === undefined ? ++arco : numero[igual];
      for (const lado of r.parte) arcos.push({ en: r.a, hacia: [lado, r.b], n: numero[i], raya: true });
    });
    if (!comparado(p.nombres)) for (const g of agrupar([0, 1, 2], (i, j) => seguroIguales(opuestos[i], opuestos[j]))) {
      const libres = g.filter((i) => !delVertice[i]);
      if (libres.length < 2) continue;
      if (++arco > MAX_GRUPOS) break;
      for (const i of libres) if (!conAngulo.has(p.nombres[i]))
        arcos.push({ en: p.vertices[i], hacia: [p.vertices[(i + 1) % 3], p.vertices[(i + 2) % 3]], n: arco });
    }
  }
  for (const r of f.rectas) {
    if (r.pie && !r.pie.hacia.some((h) => distancia2(h, r.pie!.en).n === 0)) rectos.push({ en: r.pie.en, hacia: r.pie.hacia });
    if (r.imagen) continue;
    if (r.tipo === "segmento" && r.extremos && r.clase !== "tales" && r.clase !== "ladoAngulo") poner(...r.extremos, r.a, r.b, null, r.cuadrado);
    else if (r.cuadrado) poner(`/${r.fila}`, `/${f.rectas.indexOf(r)}`, r.a, r.b, null, r.cuadrado);
    if (r.clase === "tales" && r.desde) {
      const [p, q] = r.desde.figura.slice(1), a = f.puntos.get(p), b = f.puntos.get(q);
      if (a && b) arista(p, q, a.en, b.en, `/tales${r.fila}`);
      arista(...r.extremos!, r.a, r.b, `/tales${r.fila}`);
    } else if (r.extremos && r.clase !== "ladoAngulo") arista(...r.extremos, r.a, r.b);
    else if (!r.pie && !r.clase) aristas.push({ a: r.a, b: r.b, d2: distancia2(r.a, r.b), mitad: null });
  }
  for (const a of f.angulos) if (a.clase !== "interior" && esEscuadra(a) && (a.grados ? seguroIguales(a.grados, entero(90)) : esRecto(a.vertice, ...a.lados))) rectos.push({ en: a.vertice, hacia: a.lados });

  for (const m of f.mitades) {
    const d2 = entre(distancia2(m.a, m.b), entero(4)), k = clave(...m.de);
    for (const [n, q] of [[m.de[0], m.a], [m.de[1], m.b]] as const) tramos.set(clave(n, m.punto ?? `/${k}`), { a: q, b: m.en, d2, mitad: k });
  }
  comparados.forEach((c, q) => {
    const n = c.a.length;
    if (c.relacion === "congruentes") c.pares.forEach((i) => {
      const x = c.a[i], j = (i + 1) % n, ka = clave(x, c.a[j]), kb = clave(c.b[i], c.b[j]), par = `${q}/${i}`;
      if (ka === kb) return;
      for (const [k, v] of [[ka, c.va], [kb, c.vb]] as const) if (!tramos.get(k)?.par) tramos.set(k, { ...(tramos.get(k) ?? { a: v[i], b: v[j], d2: distancia2(v[i], v[j]), mitad: null }), par });
    });
    if (n !== 3) return;
    // Los lados que se deducen quedan sin rayitas, para que se vea en qué se apoya el criterio.
    if (c.relacion === "congruentes") for (const v of [c.a, c.b]) v.forEach((x, i) => {
      const k = clave(x, v[(i + 1) % 3]);
      if (!tramos.get(k)?.par) tramos.delete(k);
    });
    const grados = c.va.map((v, i) => anguloEn(v, c.va[(i + 1) % 3], c.va[(i + 2) % 3])), datos = c.criterio, numeros: number[] = [];
    // Un criterio de lados se marca con rayitas; los demás, también con los ángulos que usan.
    const cuales = c.relacion === "semejantes" ? [0, 1, 2] : datos === "LLL" || datos === null ? [] : c.angulos;
    for (const i of cuales) {
      const recto = Math.abs(grados[i] - Math.PI / 2) < 1e-9, igual = cuales.find((k) => k < i && numeros[k] && Math.abs(grados[k] - grados[i]) < 1e-9);
      if (!recto) numeros[i] = igual === undefined ? Math.max(0, ...numeros.filter(Boolean)) + 1 : numeros[igual];
      for (const [nombres, v] of [[c.a, c.va], [c.b, c.vb]] as const) {
        const en = v[i], hacia = [v[(i + 1) % 3], v[(i + 2) % 3]] as const;
        if (conAngulo.has(nombres[i]) || arcos.some((a) => a.en === en)) continue;
        if (recto) rectos.push({ en, hacia }); else arcos.push({ en, hacia, n: numeros[i] });
      }
    }
  });
  const contados = [...tramos].filter(([k, t]) => !partidos.has(k) && t.d2.n > 0).map(([, t]) => t);
  const conRayas = new Set<Tramo>();
  const iguales = agrupar(contados, (a, b) => (a.mitad !== null && a.mitad === b.mitad) || (a.par !== undefined && a.par === b.par) || a.d2 === b.d2 || seguroIguales(a.d2, b.d2))
    .flatMap((g, i) => g.map((t) => { conRayas.add(t); return { a: t.a, b: t.b, n: i + 1 }; }));

  const conCentroOcupado = (t: Tramo): boolean =>
    [...conRayas].some((r) => (r.a === t.a && r.b === t.b) || (r.a === t.b && r.b === t.a));
  const flechas = agrupar(aristas.filter((t) => t.d2.n > 0), (r, s) => (r.haz !== undefined && r.haz === s.haz) || paralelos(resta(r.b, r.a), resta(s.b, s.a)))
    .map((g) => g.filter((t, i) => g.findIndex((s) => mismaRecta(s, t)) === i)).filter((g) => g.length > 1)
    .flatMap((g, i) => g.map((t) => {
      const u = resta(g[0].b, g[0].a), v = resta(t.b, t.a), alReves = u.x.n * v.x.n + u.y.n * v.y.n < 0;
      return { a: alReves ? t.b : t.a, b: alReves ? t.a : t.b, n: i + 1, aparte: conCentroOcupado(t) };
    }));
  const sinRepetir = rectos.filter((r, i) => rectos.findIndex((q) => q.en === r.en && q.hacia.every((h) => r.hacia.includes(h))) === i);
  return { rectos: sinRepetir, iguales, paralelos: flechas, arcos };
}
