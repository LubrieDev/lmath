import { leerIndices, leerTendencia } from "../engine/parsing/operadorCalculo";
import { Falla } from "../lenguaje/fallas";
import { noTras } from "../algebra/patronAislado";

const OPERADOR = /\\(int|lim|sum|prod)(?![a-zA-Z])/g;
const DERIVADA = noTras(/[\w\\]/, /\\[dt]?frac\s*\{\s*d\s*(?:\^\s*\{?\s*(\d+)\s*\}?)?\s*\}\s*\{\s*d\s*(\\?[a-zA-Z]+)\s*(?:\^\s*\{?\s*\d+\s*\}?)?\s*\}|d\s*\/\s*d(\\[a-zA-Z]+|[a-zA-Z])(?![a-zA-Z])/, "\\");
const DIFERENCIAL = /^d\s*(\\[a-zA-Z]+|[a-zA-Z])(?![a-zA-Z])/;

/** Dónde acaba lo que empieza en `i`: al cerrarse el grupo que lo contiene, o donde diga `corta`. */
function finDe(s: string, i: number, corta: (j: number) => boolean): number {
  let hondo = 0;
  for (let j = i; j < s.length; j++) {
    if ("({[".includes(s[j])) hondo++;
    else if (")}]".includes(s[j])) { if (--hondo < 0) return j; }
    else if (hondo === 0 && (";,=<>".includes(s[j]) || corta(j))) return j;
  }
  return s.length;
}
const saltaEspacios = (s: string, i: number): number => i + /^(?:\s|\\[,;:! ])*/.exec(s.slice(i))![0].length;
const lleno = (s: string): string => { if (!s.trim()) throw new Falla("incompleta"); return `(${s.trim()})`; };

function operador(s: string, desde: number, nombre: string, fin: number): string {
  const ind = leerIndices(s, fin), { sub = null, sup = null } = ind ?? {}, i = ind?.fin ?? fin;
  if (nombre === "int") {
    const j = finDe(s, i, (k) => !/\\[a-zA-Z]*$/.test(s.slice(0, k)) && DIFERENCIAL.test(s.slice(k))), d = DIFERENCIAL.exec(s.slice(j));
    if (!d || (sub === null) !== (sup === null)) throw new Falla("incompleta", "dx");
    // Sin más integrales a la izquierda, un segundo `dy` no es de nadie, y se leería como el producto de `d` por `y`.
    if (!/\\int(?![a-zA-Z])/.test(s.slice(0, desde)) && DIFERENCIAL.test(s.slice(j + d[0].length).trimStart())) throw new Falla("incompleta", "\\int");
    return `${s.slice(0, desde)}int(${lleno(s.slice(i, j))};${d[1]}${sub === null ? "" : `;${lleno(sub)};${lleno(sup!)}`})${s.slice(j + d[0].length)}`;
  }
  const j = finDe(s, i, () => false), cuerpo = lleno(s.slice(i, j));
  if (nombre === "lim") {
    const q = sub === null ? null : leerTendencia(sub);
    if (!q) throw new Falla("incompleta", "lim");
    return `${s.slice(0, desde)}lim(${cuerpo};${q.variable};${lleno(q.punto)}${q.lado ? `;"${q.lado > 0 ? "+" : "-"}"` : ""})${s.slice(j)}`;
  }
  const m = /^\s*(\\?[a-zA-Z]+)\s*=([\s\S]+)$/.exec(sub ?? "");
  if (!m || sup === null) throw new Falla("incompleta", nombre);
  return `${s.slice(0, desde)}${nombre}(${cuerpo};${m[1]};${lleno(m[2])};${lleno(sup)})${s.slice(j)}`;
}

/** Los operadores del cálculo, escritos en LaTeX o con sus símbolos, como llamadas: `\int_0^1 x\,dx` es `int((x);x;(0);(1))`. */
export function traducirOperadores(entrada: string): string {
  let s = entrada.replace(/∫/g, "\\int ").replace(/∑/g, "\\sum ").replace(/∏/g, "\\prod ").replace(/\\infty(?![a-zA-Z])|∞/g, " inf ").replace(/\\[,;:! ]/g, " ").replace(/\\(?:mathrm|operatorname|text)\s*\{\s*d\s*\}/g, "d")
    .replace(/((?:^|[^\w\\])lim\s*\([^]*?[;,]\s*-?[\w./]+)\s*\^?\s*([+-])\s*\)/g, '$1;"$2")');
  // De derecha a izquierda, los de dentro ya están escritos cuando toca el de fuera.
  for (let m = [...s.matchAll(OPERADOR)].pop(); m; m = [...s.matchAll(OPERADOR)].pop()) s = operador(s, m.index, m[1], m.index + m[0].length);
  for (let m = DERIVADA.exec(s); m; m = DERIVADA.exec(s)) {
    const i = saltaEspacios(s, m.index + m[0].length), j = finDe(s, i, (k) => k > i && "+-−".includes(s[k]) && !/[\^*/(]\s*$/.test(s.slice(i, k)));
    s = `${s.slice(0, m.index)}diff(${lleno(s.slice(i, j))};${m[2] ?? m[3]}${m[1] ? `;${m[1]}` : ""})${s.slice(j)}`;
  }
  return s;
}

/** Lo que separan los `;` y las comas de fuera de los paréntesis. */
export function porSeparador(s: string): string[] {
  const partes = [""];
  let hondo = 0;
  for (const c of s) {
    if ("({[".includes(c)) hondo++; else if (")}]".includes(c)) hondo--;
    if ((c === ";" || c === ",") && hondo === 0) partes.push(""); else partes[partes.length - 1] += c;
  }
  return partes;
}
