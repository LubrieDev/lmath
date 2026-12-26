import { referencias } from "./construccion";
import type { ClaseTransformacion, Declaracion, PoligonoFigura } from "./contratos";
import { estrena, leerLinea } from "./lectura";
import { objetoDe } from "./transformaciones";

export const TRANSFORMACIONES = ["traslacion", "giro", "axial", "central", "homotecia"] as const satisfies readonly ClaseTransformacion[];

const deFigura = (d: Declaracion, p: PoligonoFigura): d is Declaracion & { readonly tipo: "transformacion" } =>
  d.tipo === "transformacion" && objetoDe(d).length === p.nombres.length && objetoDe(d).every((n) => p.nombres.includes(n));

export const transformacionesPuestas = (ds: readonly Declaracion[], p: PoligonoFigura): ReadonlySet<ClaseTransformacion> =>
  new Set(ds.flatMap((d) => deFigura(d, p) ? [d.con.clase] : []));

/** Quita unas líneas y las que se apoyan en los puntos que creaban. */
export function quitarLineas(source: string, ds: readonly Declaracion[], cuales: readonly Declaracion[]): string {
  const sobran = new Set(cuales), nombres = new Set(cuales.flatMap(estrena));
  for (let previo = -1; previo !== sobran.size;) {
    previo = sobran.size;
    for (const d of ds) if (!sobran.has(d) && [...referencias(d), ...("figura" in d && d.figura ? d.figura : [])].some((n) => nombres.has(n))) {
      sobran.add(d);
      estrena(d).forEach((n) => nombres.add(n));
    }
  }
  const escritas = new Set([...sobran].map((d) => d.escrita));
  return source.split("\n").filter((l) => { const d = leerLinea(l); return !d || !escritas.has(d.escrita); }).join("\n");
}

/** Quita la transformación y lo construido sobre su imagen; o la añade, con los puntos de la propia figura. */
export function alternarTransformacion(source: string, clase: ClaseTransformacion, ds: readonly Declaracion[], p: PoligonoFigura): string {
  const sobran = ds.filter((d) => deFigura(d, p) && d.con.clase === clase);
  if (sobran.length) return quitarLineas(source, ds, sobran);
  const xs = p.vertices.map((v) => v.x.n), n = xs.length, ancho = Math.max(...xs) - Math.min(...xs), k = xs.indexOf(Math.max(...xs));
  const sig = xs[(k + 1) % n] >= xs[(k + n - 1) % n] ? (k + 1) % n : (k + n - 1) % n, pivote = p.nombres[k], figura = p.nombres.join("");
  const lejos = Number((ancho * 1.25).toPrecision(2));
  const orden = {
    traslacion: `translate ${figura}: (${Number.isInteger(lejos) || lejos < 4 ? lejos : Math.ceil(lejos)}, 0)`, giro: `rotate ${figura}: ${pivote}, 90°`,
    axial: `reflect ${figura}: ${pivote}${p.nombres[sig]}`, central: `reflect ${figura}: ${pivote}`, homotecia: `dilate ${figura}: ${pivote}, 2`,
  }[clase];
  return `${source.trimEnd()}\n${orden}`;
}
