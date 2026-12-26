import { comparada, comparar } from "./comparacion";
import type { Declaracion, Figura, PoligonoFigura, Relacion } from "./contratos";
import { quitarLineas } from "./edicionTransformacion";
import { leerLinea } from "./lectura";

export type Pareja = Relacion | "tales";
type DePareja = Declaracion & { readonly tipo: "comparar" | "tales" };

const misma = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((n) => b.includes(n));

export const parejasPara = (p: PoligonoFigura): readonly Pareja[] => p.vertices.length === 3 ? ["congruentes", "semejantes", "tales"] : ["congruentes", "semejantes"];

const esPareja = (d: Declaracion, cual: Pareja, p: PoligonoFigura, f: Figura): d is DePareja =>
  cual === "tales" ? d.tipo === "tales" && f.tales.some((t) => t.fila === d.fila && misma(t.figura, p.nombres))
    : d.tipo === "comparar" && d.crea !== null && d.pide === cual && misma(d.figuras[0], p.nombres);

export const parejasPuestas = (ds: readonly Declaracion[], p: PoligonoFigura, f: Figura): ReadonlySet<Pareja> =>
  new Set(parejasPara(p).filter((c) => ds.some((d) => esPareja(d, c, p, f))));

function letras(source: string, f: Figura, n: number): string[] {
  const usadas = new Set([...source.replace(/\\[a-zA-Z]+/g, "").replace(/\b[a-z]{2,}\b/g, " ").matchAll(/[A-Z]/g)].map(([l]) => l).concat([...f.puntos.keys()]));
  const sale: string[] = [];
  for (let k = 0; sale.length < n; k++) {
    const vuelta = Math.floor(k / 26), l = String.fromCharCode(65 + (k + 3) % 26) + (vuelta ? `_${vuelta}` : "");
    if (!usadas.has(l)) sale.push(l);
  }
  return sale;
}

/** Quita la copia o la paralela y lo que se apoye en ella; o la añade con letras libres. */
export function alternarPareja(source: string, cual: Pareja, ds: readonly Declaracion[], p: PoligonoFigura, f: Figura): string {
  const sobran = ds.filter((d) => esPareja(d, cual, p, f));
  if (sobran.length) return quitarLineas(source, ds, sobran);
  const figura = p.nombres.join(""), n = p.nombres.length;
  const linea = cual === "tales" ? `thales ${letras(source, f, 2).join("")}: ${figura}, 2/3`
    : cual === "congruentes" ? `congruent ${figura} to ${letras(source, f, n).join("")}` : `similar ${figura} to ${letras(source, f, n).join("")}: k = 3/2`;
  return `${source.trimEnd()}\n${linea}`;
}

export const comparables = (p: PoligonoFigura, f: Figura): readonly PoligonoFigura[] =>
  f.poligonos.filter((q) => q !== p && !q.imagen && q.vertices.length === p.vertices.length && !q.automatico && !p.automatico);

const seComparan = (d: Declaracion | null, p: PoligonoFigura, q: PoligonoFigura): boolean =>
  d?.tipo === "comparar" && !d.crea && d.figuras.some((v) => misma(v, p.nombres)) && d.figuras.some((v) => misma(v, q.nombres));

export const comparadas = (ds: readonly Declaracion[], p: PoligonoFigura, q: PoligonoFigura): boolean => ds.some((d) => seComparan(d, p, q));

/** Quita la comparación, o la escribe con la relación que de verdad tienen y los vértices en correspondencia. */
export function alternarComparacion(source: string, ds: readonly Declaracion[], p: PoligonoFigura, q: PoligonoFigura): string {
  if (comparadas(ds, p, q)) return source.split("\n").filter((l) => !seComparan(leerLinea(l), p, q)).join("\n");
  const c = comparar(comparada(p.nombres, p.vertices, [p], ds), comparada(q.nombres, q.vertices, [q], ds), "congruentes");
  return `${source.trimEnd()}\n${c.relacion === "congruentes" ? "congruent" : "similar"} ${c.a.join("")}, ${c.b.join("")}`;
}
