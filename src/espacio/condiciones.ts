import { evaluarConstante } from "../algebra/evaluador";
import { COMPARADOR, grupoFinal, HAY_COMPARADOR, sentidoDe } from "../engine/parsing/restriccionDominio";
import { normalizar3D } from "./compilar";
import type { Desigualdad, Rango } from "./contratos";

export const LIBRE: Rango = [-Infinity, Infinity];
const INFINITO = /^([+-]?)\s*(?:\\infty|∞|Infinity)$/;
const OTROS_SIGNOS = /\\(lt|gt|leqslant|geqslant)(?![a-zA-Z])/g;
const VARIABLE = /^[a-zA-Z][a-zA-Z0-9]*$/;
/** `phi` es también la razón áurea para quien lee números; en este bloque, entre llaves, es el ángulo. */
export const POLAR = "polar";
export const sinPhi = (texto: string): string => texto.replace(/\b(?:var)?phi\b/g, POLAR);

export type Cadena = Desigualdad;

/** `null` si no hay comparador fuera de los grupos, o si los sentidos se contradicen. */
export function leerCadena(texto: string): Cadena | null {
  const trozos = texto.replace(OTROS_SIGNOS, (_, s: string) => s[0] === "l" ? "<" : ">").split(COMPARADOR);
  if (trozos.length < 3) return null;
  const lados = trozos.filter((_, i) => i % 2 === 0).map((s) => s.trim()), signos = trozos.filter((_, i) => i % 2 === 1).map(sentidoDe);
  const equilibrado = (s: string): boolean => (s.match(/[([{]/g)?.length ?? 0) === (s.match(/[)\]}]/g)?.length ?? 0);
  if (new Set(signos).size > 1 || !lados.every((s) => s !== "" && !s.includes("=") && equilibrado(s))) return null;
  return { lados: lados.map((s) => { const m = INFINITO.exec(s); return m ? `${m[1]}Infinity` : sinPhi(normalizar3D(s)); }), signos };
}

const cota = (s: string): number | null => /^[+-]?Infinity$/.test(s) ? Number(s) : s === POLAR ? null : evaluarConstante(s);

/** La cadena como intervalo de una sola variable; `null` si relaciona expresiones. */
export function intervaloDe({ lados, signos }: Cadena): { variable: string; tramo: Rango } | null {
  const donde = lados.findIndex((s) => VARIABLE.test(s) && cota(s) === null);
  if (donde < 0 || lados.length > 3 || lados.length === 3 && donde !== 1) return null;
  const antes = donde > 0 ? cota(lados[donde - 1]) : undefined, despues = donde < lados.length - 1 ? cota(lados[donde + 1]) : undefined;
  if (antes === null || despues === null) return null;
  const sube = signos[0] === "le", bajo = sube ? antes : despues, alto = sube ? despues : antes;
  return { variable: lados[donde], tramo: [bajo ?? -Infinity, alto ?? Infinity] };
}

/** Lo que no puede ser negativo para que la cadena se cumpla. */
export const diferencias = ({ lados, signos }: Cadena): string[] => signos.flatMap((s, i) => {
  const [menor, mayor] = s === "le" ? [lados[i], lados[i + 1]] : [lados[i + 1], lados[i]];
  return [menor, mayor].some((l) => /^[+-]?Infinity$/.test(l)) ? [] : [`(${mayor})-(${menor})`];
});

export interface Condiciones {
  readonly expr: string;
  readonly tramos: ReadonlyMap<string, Rango>;
  readonly cadenas: readonly Cadena[];
  /** Todas, también las que ya son un tramo: aquí conservan su forma exacta. */
  readonly escritas: readonly Cadena[];
  readonly ilegible: boolean;
  /** Algún intervalo va al revés, o dos no tienen nada en común. */
  readonly vacia: boolean;
}

/** Aparta todos los grupos `{…}` del final que llevan un comparador. */
export function separarCondiciones(linea: string): Condiciones {
  const tramos = new Map<string, Rango>(), cadenas: Cadena[] = [], escritas: Cadena[] = [];
  let expr = linea.trim(), vacia = false;
  for (;;) {
    const grupo = grupoFinal(expr), separado = grupo !== null && (grupo.antes === "" || /[\s}]$/.test(grupo.antes));
    const cadena = grupo && leerCadena(grupo.interior);
    if (!grupo || !cadena) return { expr, tramos, cadenas, escritas, ilegible: separado && (!grupo.interior.trim() || HAY_COMPARADOR.test(grupo.interior)), vacia };
    escritas.unshift(cadena);
    const intervalo = intervaloDe(cadena);
    if (intervalo) {
      const { variable, tramo } = intervalo, previo = tramos.get(variable) ?? LIBRE;
      const comun: Rango = [Math.max(tramo[0], previo[0]), Math.min(tramo[1], previo[1])];
      vacia ||= !(comun[0] < comun[1]);
      tramos.set(variable, comun);
    } else cadenas.unshift(cadena);
    expr = grupo.antes.trim();
  }
}
