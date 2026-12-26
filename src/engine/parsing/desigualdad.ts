import { esPorTrozos } from "./trozos";
import { separarRestriccion, type RestriccionDominio } from "./restriccionDominio";

export type SignoDesigualdad = "<" | "<=" | ">" | ">=";

/** `1 < y <= x` son tres lados y dos signos. */
export interface Desigualdad {
  readonly lados: readonly string[];
  readonly signos: readonly SignoDesigualdad[];
}

/** Una línea de desigualdades: basta con que se cumpla una de las `cadenas` (`x < -2 \\lor x > 3`). */
export interface LineaDesigualdad {
  readonly cadenas: readonly Desigualdad[];
  readonly restriccion: RestriccionDominio | null;
}

// La guarda de letra evita leer `\left` como `\le` y `\gtrsim` como `\gt`.
const SIGNO = /^(?:\\(leqslant|geqslant|leq|geq|le|ge|lt|gt)(?![a-zA-Z])|(<=|>=|≤|≥|<|>))/;
const POR_ESCRITURA: Readonly<Record<string, SignoDesigualdad>> = {
  leqslant: "<=", leq: "<=", le: "<=", "<=": "<=", "≤": "<=", lt: "<", "<": "<",
  geqslant: ">=", geq: ">=", ge: ">=", ">=": ">=", "≥": ">=", gt: ">", ">": ">",
};

export const esEstricta = (s: SignoDesigualdad): boolean => s === "<" || s === ">";

/** `null` si no es una desigualdad entera: sin comparador, con un lado vacío, con un `=` o con sentidos opuestos. */
function leerCadena(expr: string): Desigualdad | null {
  const lados: string[] = [], signos: SignoDesigualdad[] = [];
  let profundidad = 0, inicio = 0;
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    if ("([{".includes(c)) profundidad++;
    else if (")]}".includes(c)) profundidad--;
    if (profundidad !== 0) continue;
    const m = SIGNO.exec(expr.slice(i, i + 12));
    if (m) {
      lados.push(expr.slice(inicio, i).trim());
      signos.push(POR_ESCRITURA[m[1] ?? m[2]]);
      inicio = i + m[0].length;
      i = inicio - 1;
    } else if (c === "=") return null;
  }
  if (signos.length === 0) return null;
  lados.push(expr.slice(inicio).trim());
  if (lados.includes("") || new Set(signos.map((s) => s[0])).size > 1) return null;
  return { lados, signos };
}

const DISYUNCION = /\\lor(?![a-zA-Z])|\\vee(?![a-zA-Z])|∨|\\text\s*\{\s*(?:or|o|ou|oder)\s*\}|\s+(?:or|o)\s+/;

export function leerDesigualdad(linea: string): LineaDesigualdad | null {
  if (esPorTrozos(linea)) return null;
  const { expr, restriccion } = separarRestriccion(linea);
  const cadenas = expr.split(DISYUNCION).map(leerCadena);
  return cadenas.includes(null) ? null : { cadenas: cadenas as Desigualdad[], restriccion };
}
