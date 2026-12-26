import { redondearCoordenada } from "../geometria/lector";
import { alPlano, renglones, type BloqueSucesiones, type Escrita, type Sucesion } from "./lectura";
import { propiedadesDe } from "./propiedades";
import { haySolo } from "./vista";

export type Anadido = "termino" | "suma" | "serie" | "banda";
export const EPSILON = "\\varepsilon = 0.1";

export function lineasDe(b: BloqueSucesiones, s: Sucesion): readonly { readonly que: Anadido; readonly linea: string }[] {
  const de = haySolo(b) ? "" : `(${s.nombre})`, lejos = Math.min(s.hasta, s.desde + (s.desde ? 19 : 20)), diez = Math.min(s.hasta, s.desde + (s.desde ? 9 : 10)), { limite } = propiedadesDe(s);
  return [
    ...(s.hasta === Infinity ? [{ que: "termino" as const, linea: `${s.nombre}_{${lejos}}` }] : []),
    { que: "suma", linea: `S_{${diez}}${de}` },
    ...(s.hasta === Infinity ? [{ que: "serie" as const, linea: `S_\\infty${de}` }] : []),
    ...(limite?.tipo === "finito" ? [{ que: "banda" as const, linea: EPSILON }] : []),
  ];
}
const clave = (s: string): string => alPlano(s).replace(/[\s{}]/g, "").replace(/^\\varepsilon=.*$/, "\\varepsilon");
export const estaPuesta = (source: string, linea: string): boolean => renglones(source).some((r) => clave(r.texto) === clave(linea));
export function alternarLinea(source: string, linea: string): string {
  const puestas = new Set(renglones(source).filter((r) => clave(r.texto) === clave(linea)).map((r) => r.fila));
  return puestas.size ? source.split(/\r?\n/).filter((_, i) => !puestas.has(i)).join("\n") : `${source.replace(/\s+$/, "")}\n${linea}`;
}

/** La misma línea con el primer término en otro valor. */
export const moverInicial = ({ texto, ini, fin }: Escrita, v: number, porPixel: number): string => texto.slice(0, ini) + redondearCoordenada(v, porPixel) + texto.slice(fin);
/** `movidas` va del renglón tal como está escrito al nuevo. */
export function escribirMovidas(source: string, movidas: ReadonlyMap<string, string>): string {
  const lineas = source.split(/\r?\n/), hechas = new Set<string>();
  for (const { texto, fila } of renglones(source)) {
    const nueva = movidas.get(texto);
    if (nueva === undefined || hechas.has(texto)) continue;
    hechas.add(texto);
    lineas[fila] = `${/^\s*/.exec(lineas[fila])![0]}${nueva}`;
  }
  return lineas.join("\n");
}
