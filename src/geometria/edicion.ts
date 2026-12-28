import type { Centro, CirculoNotable, ClaseAngulo, Declaracion, LineaFigura, PoligonoFigura, Vertices } from "./contratos";
import { leerLinea } from "./lectura";
import { clasificarPoligono } from "./medidas";
import { circuloPoligono, elegirFigura, paresParalelos, regularDe } from "./poligonos";
import { noTras } from "../algebra/patronAislado";

/** Lo que se añade o se quita de una figura con un toque. Los dos primeros llevan centro y círculo. */
const DE_TRIANGULO = [
  "circunscrito", "inscrito", "baricentro", "ortocentro", "altura", "mediana", "bisectriz", "mediatriz", "paralelaMedia", "nuevePuntos", "euler",
] as const;
export type Notable = (typeof DE_TRIANGULO)[number] | "centro" | "apotema" | "radio" | "diagonal" | ClaseAngulo;

interface Pieza { readonly orden: string; readonly letra?: string; readonly centro?: Centro; readonly circulo?: CirculoNotable; readonly linea?: LineaFigura; readonly angulos?: ClaseAngulo }
const PIEZAS: Readonly<Record<Notable, readonly Pieza[]>> = {
  circunscrito: [{ orden: "circumcenter", letra: "O", centro: "circuncentro" }, { orden: "circumcircle", circulo: "circunscrito" }],
  inscrito: [{ orden: "incenter", letra: "I", centro: "incentro" }, { orden: "incircle", circulo: "inscrito" }],
  baricentro: [{ orden: "centroid", letra: "G", centro: "baricentro" }],
  ortocentro: [{ orden: "orthocenter", letra: "H", centro: "ortocentro" }],
  altura: [{ orden: "altitudes", linea: "altura" }],
  mediana: [{ orden: "medians", linea: "mediana" }],
  bisectriz: [{ orden: "bisectors", linea: "bisectriz" }],
  mediatriz: [{ orden: "perpendicular bisectors", linea: "mediatriz" }],
  paralelaMedia: [{ orden: "midsegments", linea: "paralelaMedia" }],
  nuevePuntos: [{ orden: "nine-point circle", circulo: "nuevePuntos" }],
  euler: [{ orden: "euler line", linea: "euler" }],
  centro: [{ orden: "center", letra: "O", centro: "centro" }],
  apotema: [{ orden: "apothem", linea: "apotema" }],
  radio: [{ orden: "radius", linea: "radio" }],
  diagonal: [{ orden: "diagonals", linea: "diagonal" }],
  interior: [{ orden: "interior angles", angulos: "interior" }],
  exterior: [{ orden: "exterior angles", angulos: "exterior" }],
  central: [{ orden: "central angle", angulos: "central" }],
};

/** Lo que tiene sentido añadir a cada figura. */
export function notablesPara(p: PoligonoFigura): readonly Notable[] {
  const angulos: readonly Notable[] = clasificarPoligono(p.vertices) === "cruzado" ? [] : ["interior", "exterior"];
  if (regularDe(p) && (p.vertices.length > 4 || p.dado?.regular)) return ["centro", "apotema", "radio", "circunscrito", "inscrito", ...(p.vertices.length > 3 ? ["diagonal"] as const : []), "central", ...angulos];
  if (p.vertices.length === 3) return [...DE_TRIANGULO, ...angulos];
  return [
    "diagonal", ...(paresParalelos(p).length ? ["altura"] as const : []),
    ...(["circunscrito", "inscrito"] as const).filter((c) => circuloPoligono(p, c)), ...angulos,
  ];
}

/** En un polígono regular el centro es uno solo: sus circunferencias no traen otro. */
const piezasDe = (n: Notable, p: PoligonoFigura): readonly Pieza[] =>
  (n === "circunscrito" || n === "inscrito") && notablesPara(p).includes("centro") ? PIEZAS[n].filter((x) => x.circulo) : PIEZAS[n];

const esPieza = (d: Declaracion, x: Pieza, p: PoligonoFigura, figuras: readonly Vertices[]): boolean =>
  ((d.tipo === "centro" && d.centro === x.centro) || (d.tipo === "circuloNotable" && d.clase === x.circulo)
    || (d.tipo === "lineas" && d.linea === x.linea && d.desde === null) || (d.tipo === "angulos" && d.clase === x.angulos))
  && elegirFigura(d, figuras) === p.nombres;

export function notablesDe(ds: readonly Declaracion[], p: PoligonoFigura, figuras: readonly Vertices[]): ReadonlySet<Notable> {
  return new Set(notablesPara(p).filter((n) => piezasDe(n, p).every((x) => ds.some((d) => esPieza(d, x, p, figuras)))));
}

/** Quita el objeto si ya estaba entero; si no, añade al final lo que falte. */
export function alternarNotable(source: string, cual: Notable, p: PoligonoFigura, figuras: readonly Vertices[]): string {
  const lineas = source.split("\n"), leidas = lineas.map((l) => leerLinea(l)), piezas = piezasDe(cual, p);
  const ds = leidas.filter((d) => d !== null);
  if (notablesDe(ds, p, figuras).has(cual)) {
    const sobra = leidas.map((d) => d !== null && piezas.some((x) => esPieza(d, x, p, figuras)));
    const seUsa = (nombre: string): boolean => lineas.some((l, i) => !sobra[i] && l.includes(nombre));
    return lineas.filter((_, i) => {
      const d = leidas[i];
      return !sobra[i] || (piezas.length > 1 && d?.tipo === "centro" && seUsa(d.nombre));
    }).join("\n");
  }
  const libre = (letra: string): string => {
    for (let k = 0; ; k++) {
      const nombre = k ? `${letra}_${k}` : letra;
      if (!noTras(/[A-Za-z\\]/, new RegExp(`${nombre}(?![_\\d])`)).test(source.replace(/\\[a-zA-Z]+/g, "")) && !figuras.some((f) => f !== p.nombres && f.includes(nombre))) return nombre;
    }
  };
  const nuevas = piezas.filter((x) => !ds.some((d) => esPieza(d, x, p, figuras))).map((x) => {
    const linea = `${x.orden}${x.letra ? ` ${libre(x.letra)}` : ""}`, sola = leerLinea(linea);
    return sola && "figura" in sola && elegirFigura(sola, figuras) === p.nombres ? linea : `${linea}: ${p.nombres.join("")}`;
  });
  return [source.trimEnd(), ...nuevas].join("\n");
}

/** Pasa al otro triángulo que cumple los mismos datos, o vuelve al primero. */
export function alternarSegunda(source: string, vertices: readonly string[]): string {
  return source.split("\n").map((l) => {
    const d = leerLinea(l);
    if (d?.tipo !== "triangulo" || d.vertices.join() !== vertices.join()) return l;
    if (d.segunda) return l.replace(/\s*,\s*second(?=\s*(?:\[|$))/, "");
    const fin = l.indexOf(d.escrita) + d.escrita.length;
    return `${l.slice(0, fin)}, second${l.slice(fin)}`;
  }).join("\n");
}
