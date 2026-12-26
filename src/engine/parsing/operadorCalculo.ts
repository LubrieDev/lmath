import { normalizarEntrada } from "../../algebra/parser";
import { insertarProductoImplicito } from "./productoImplicito";

/** Las piezas van tal como se escribieron; `normalizar` las lleva al motor. */
export interface LimiteEscrito {
  readonly expresion: string;
  readonly variable: string;
  readonly punto: string;
  /** −1 por la izquierda, 1 por la derecha, 0 por los dos lados. */
  readonly lado: -1 | 0 | 1;
}

export interface SumaEscrita {
  readonly producto: boolean;
  readonly termino: string;
  readonly variable: string;
  readonly desde: string;
  readonly hasta: string;
}

export const normalizar = (s: string): string => insertarProductoImplicito(normalizarEntrada(s));

/** Letras sueltas y griegas: lo que el motor admite como nombre de variable. */
const VARIABLE = String.raw`\\?[a-zA-Z]+`;

function leerGrupo(s: string, i: number): { texto: string; fin: number } | null {
  while (/\s/.test(s[i] ?? "")) i++;
  if (i >= s.length) return null;
  if (s[i] === "{") {
    for (let j = i, nivel = 0; j < s.length; j++) {
      if (s[j] === "{") nivel++;
      else if (s[j] === "}" && --nivel === 0) return { texto: s.slice(i + 1, j), fin: j + 1 };
    }
    return null;
  }
  // Un parámetro sin llaves (`^N`) llega aquí con su valor entre paréntesis.
  const suelto = /^\([^()]*\)/.exec(s.slice(i)) ?? /^(?:\\[a-zA-Z]+|-?\d+(?:\.\d+)?|\S)/.exec(s.slice(i))!;
  return { texto: suelto[0], fin: i + suelto[0].length };
}

const limpiar = (s: string): string => s
  .replace(/[\u200B\u200C\u200D\uFEFF]/gu, "")
  .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, " ")
  .replace(/\\(?:displaystyle|limits|nolimits)(?![a-zA-Z])/g, " ")
  .trim();

export function leerIndices(s: string, i: number): { sub: string | null; sup: string | null; fin: number } | null {
  let sub: string | null = null, sup: string | null = null;
  for (let k = 0; k < 2; k++) {
    while (/\s/.test(s[i] ?? "")) i++;
    const marca = s[i];
    if (marca !== "_" && marca !== "^") break;
    const g = leerGrupo(s, i + 1);
    if (!g) return null;
    if (marca === "_") sub = g.texto; else sup = g.texto;
    i = g.fin;
  }
  return { sub, sup, fin: i };
}

/** `x \to a^+`, con la flecha escrita de cualquiera de las tres maneras. */
export function leerTendencia(s: string): Omit<LimiteEscrito, "expresion"> | null {
  const m = new RegExp(String.raw`^\s*(${VARIABLE})\s*(?:\\to(?![a-zA-Z])|\\rightarrow(?![a-zA-Z])|->|→)\s*([\s\S]+?)\s*$`).exec(s);
  if (!m) return null;
  const variable = normalizarEntrada(m[1]).trim();
  if (!/^[a-zA-Z]+$/.test(variable)) return null;
  const conLado = /^([\s\S]*?[^\s^])\s*\^\s*(?:\{\s*([+-])\s*\}|([+-]))$/.exec(m[2]) ?? /^(\S*[\d\w)}])([+-])$/.exec(m[2]);
  if (!conLado) return { variable, punto: m[2], lado: 0 };
  return { variable, punto: conLado[1], lado: (conLado[2] ?? conLado[3]) === "+" ? 1 : -1 };
}

export const sinDefinicion = (s: string): string =>
  s.replace(/^\s*(?:y|[a-zA-Z]\s*(?:\\left)?\(\s*\\?[a-zA-Z]+\s*(?:\\right)?\))\s*=/, "").trim();

/** `\lim_{x \to a} f`, o la función y la tendencia en dos líneas. */
export function leerLimite(source: string): LimiteEscrito | null {
  const s = limpiar(source);
  const m = /\\lim(?![a-zA-Z])/.exec(s);
  if (m) {
    const ind = leerIndices(s, m.index + m[0].length);
    const t = ind?.sub != null ? leerTendencia(ind.sub) : null;
    const expresion = ind ? s.slice(ind.fin).trim() : "";
    return t && expresion !== "" && !expresion.includes("=") ? { ...t, expresion } : null;
  }
  const lineas = s.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "");
  const i = lineas.findIndex((l) => leerTendencia(l) !== null);
  if (i < 0 || lineas.length !== 2) return null;
  const expresion = sinDefinicion(lineas[1 - i]);
  return expresion === "" || expresion.includes("=") ? null : { ...leerTendencia(lineas[i])!, expresion };
}

/** `\sum_{n=1}^{N} a_n` y `\prod`, con los índices en cualquier orden. */
export function leerSuma(source: string): SumaEscrita | null {
  const s = limpiar(source);
  const m = /\\(sum|prod)(?![a-zA-Z])/.exec(s);
  if (!m) return null;
  const ind = leerIndices(s, m.index + m[0].length);
  if (!ind || ind.sub === null || ind.sup === null) return null;
  const indice = new RegExp(String.raw`^\s*(${VARIABLE})\s*=\s*([\s\S]+)$`).exec(ind.sub);
  const termino = s.slice(ind.fin).trim();
  if (!indice || termino === "" || termino.includes("=")) return null;
  const variable = normalizarEntrada(indice[1]).trim();
  if (!/^[a-zA-Z]+$/.test(variable)) return null;
  return { producto: m[1] === "prod", termino, variable, desde: indice[2].trim(), hasta: ind.sup.trim() };
}

/** La función de un bloque _taylor: su primera línea, sin el `f(x) =`. */
export function leerFuncionTaylor(source: string): string | null {
  const linea = limpiar(source).split(/\r?\n/).map((l) => l.trim()).find((l) => l !== "");
  const f = linea ? sinDefinicion(linea) : "";
  return f === "" || f.includes("=") ? null : f;
}
