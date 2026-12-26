import { redondearCoordenada } from "../geometria/lector";
import { type Dato, type Edo, type Grupo, type NombreMetodo, simboloDe } from "./lectura";

/** El bloque sin las líneas de parámetros, que quedan en blanco para que cada renglón conserve su número. */
export function sinParametros(source: string, cuerpo: string): string {
  const quedan = cuerpo.split("\n");
  let i = 0;
  return source.split(/\r?\n/).map((l) => (l === quedan[i] ? quedan[i++] : "")).join("\n");
}
export type Valores = readonly { readonly x: string; readonly v: string }[];
function escritas(d: Edo, datos: readonly Pick<Dato, "cual">[], vs: Valores, antes: string): string {
  // Un punto se sigue escribiendo como punto.
  if (/^\s*\$?\(/.test(antes)) return d.funciones.length > 1 ? `(${vs[0].v}, ${vs[1].v})` : `(${vs[0].x}, ${vs[0].v})`;
  return datos.map((k, i) => `${simboloDe(d, k.cual)}(${vs[i].x}) = ${vs[i].v}`).join(", ");
}
/** El grupo con otros valores, en su primer renglón. */
export function moverGrupo(source: string, d: Edo, g: Grupo, vs: Valores): string {
  const lineas = source.split(/\r?\n/), [primera, ...otras] = g.filas;
  lineas[primera] = escritas(d, g.datos, vs, lineas[primera]);
  return lineas.filter((_, i) => !otras.includes(i)).join("\n");
}
export const alFinal = (source: string, linea: string): string => `${source.replace(/\s+$/, "")}\n${linea}`;
export const anadirGrupo = (source: string, d: Edo, vs: Valores): string => alFinal(source, escritas(d, d.funciones.length > 1 || d.orden === 2 ? [{ cual: 0 }, { cual: 1 }] : [{ cual: 0 }], vs, ""));
export const quitarFilas = (source: string, filas: readonly number[]): string => source.split(/\r?\n/).filter((_, i) => !filas.includes(i)).join("\n");
export const anadirMetodo = (source: string, nombre: NombreMetodo): string => alFinal(source, `${nombre}: h = 0.5, n = 10`);

/** Dónde queda un dato al soltarlo; lo que no se mueve conserva su valor. */
export const redondeado = redondearCoordenada;
