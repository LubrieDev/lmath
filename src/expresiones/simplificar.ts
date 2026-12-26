import { type E, type Leida, clave, leer, letrasDe } from "./arbol";
import { describir } from "./condiciones";
import { type Condicion, condicionesDe, hechosDe } from "./condicionesEscritas";
import { latex } from "./escribir";
import { evaluar } from "./evaluar";
import type { Hechos } from "./cuerpo";
import { contexto, mejorForma, vale } from "./formas";
import { type PasoE, pasosHasta } from "./pasos";

export interface Simplificada {
  readonly de: E;
  readonly e: E;
  readonly tex: string;
  readonly condiciones: readonly string[];
  /** No existe para ningún número real. */
  readonly vacia: boolean;
  readonly cambia: boolean;
  readonly pasos: readonly PasoE[];
}

const PUNTOS = 60;
/** Valores fijos, negativos incluidos y nunca redondos; enteros para las letras que lo piden. */
export function alAzar(letras: readonly string[], enteras: ReadonlySet<string>, n = PUNTOS): Record<string, number>[] {
  let s = 20261224;
  const azar = (): number => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  return Array.from({ length: n }, (_, i) => Object.fromEntries(letras.map((l) => [l, enteras.has(l) ? Math.floor(azar() * 9) : (azar() - (i % 3 === 0 ? 0.5 : 0.15)) * (i % 2 ? 3 : 11) + 0.0137])));
}
/** Un punto donde existen las dos y no valen lo mismo, o donde falta `b`. */
export function discrepan(a: E, b: E, cs: readonly Condicion[]): Record<string, number> | null {
  const letras = [...new Set([...letrasDe(a), ...letrasDe(b)])], enteras = new Set(cs.filter((c) => c.tipo === "entero").flatMap((c) => letrasDe(c.e)));
  for (const en of alAzar(letras, enteras)) {
    const x = evaluar(a, en);
    if (!Number.isFinite(x) || Math.abs(x) > 1e12) continue;
    const y = evaluar(b, en);
    if (!(Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x), Math.abs(y)))) return en;
  }
  return null;
}

/** Lo que se va a enseñar, vuelto a leer, es lo mismo que se calculó. */
export function seRelee(e: E, hechos: Hechos): boolean {
  try { return vale(e, leer(latex(e)).e, hechos); } catch { return false; }
}

export type Nota = "irreducible" | "incompleta" | "sinFormaExacta" | "irreducibleReales" | "noAplica" | "sinDemostrar";
export interface Transformada extends Simplificada { readonly notas: readonly Nota[] }
/** Un resultado que se publica solo si las tres comprobaciones lo confirman. `supuestos`: lo que la transformación exige de más, como `a ≠ 0`. */
export function comprobada({ e, noNegativos }: Leida, r: E, pasos: readonly PasoE[], notas: readonly Nota[] = [], supuestos: readonly Condicion[] = []): Transformada {
  const cs = [...condicionesDe(e, noNegativos), ...supuestos], d = describir(cs), hechos = hechosDe(cs);
  const base = { de: e, condiciones: d.tex, vacia: d.vacia };
  if (d.vacia || !vale(e, r, hechos) || discrepan(e, r, cs) || !seRelee(r, hechos)) return { ...base, e, tex: latex(e), cambia: false, pasos: [], notas: d.vacia ? [] : notas.length ? notas : ["sinDemostrar"] };
  let previo = latex(e);
  const buenos = pasos.filter((p) => { if (p.tex) return true; const t = latex(p.e); if (t === previo || !vale(e, p.e, hechos)) return false; previo = t; return true; });
  return { ...base, e: r, tex: latex(r), cambia: latex(r) !== latex(e), pasos: buenos, notas };
}

export function simplificarLeida({ e, noNegativos }: Leida): Simplificada {
  const cs = condicionesDe(e, noNegativos), d = describir(cs), quieta = { de: e, e, tex: latex(e), condiciones: d.tex, cambia: false, pasos: [] };
  if (d.vacia) return { ...quieta, vacia: true };
  const x = contexto(hechosDe(cs)), r = mejorForma(e, x);
  // Dos caminos que no comparten código: la reducción exacta y el valor en puntos al azar.
  if (clave(r) === clave(e) || !vale(e, r, x.hechos) || discrepan(e, r, cs) || !seRelee(r, x.hechos)) return { ...quieta, vacia: false };
  const pasos = pasosHasta(e, r, x).filter((p) => seRelee(p.e, x.hechos));
  return { de: e, e: r, tex: latex(r), condiciones: d.tex, vacia: false, cambia: true, pasos };
}
/** Lanza `NoLegible` si no se entiende lo escrito. */
export const simplificar = (tex: string): Simplificada => simplificarLeida(leer(tex));
