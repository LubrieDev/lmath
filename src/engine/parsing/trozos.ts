// Funciones a trozos escritas en LaTeX: `f(x) = \begin{cases} x^2 & x < 0 \\ x & \text{otherwise} \end{cases}` (PURO)
//
// Un `\begin{cases}` es también la llave de un sistema, así que solo se toma por una función a trozos
// el que va detrás de un `=` o el que lleva en cada fila una expresión y, tras el `&`, una condición.
//
// Viaja por el bloque como UNA ecuación de una sola línea, `\begin{cases}…\end{cases}`, con un `y=`
// delante si se escribió. Quien parta por `=` o normalice tiene que preguntar antes `esPorTrozos`:
// las condiciones llevan comparadores y no son parte de la fórmula.

import { normalizarEntrada } from "../../algebra/parser";
import { compilarFuncion, evaluarConstante } from "../../algebra/evaluador";
import { insertarProductoImplicito } from "./productoImplicito";
import { separarRestriccion } from "./restriccionDominio";
import { noTras } from "../../algebra/patronAislado";

export interface TramoX {
  readonly min: number;
  readonly max: number;
  readonly cierraMin: boolean;
  readonly cierraMax: boolean;
}

export interface Trozo {
  /** La expresión, ya normalizada. */
  readonly expr: string;
  readonly escrita: string;
  readonly condicion: string;
  /** Dónde vale, sin lo que ya cubren los trozos de arriba. */
  readonly tramos: readonly TramoX[];
}

export interface FuncionATrozos {
  readonly trozos: readonly Trozo[];
  /** Las abscisas donde empieza o acaba algún trozo, en orden. */
  readonly cortes: readonly number[];
  /** Puntos que cumplen la condición de dos trozos, con el índice de ambos. */
  readonly repetidos: readonly { readonly x: number; readonly trozos: readonly [number, number] }[];
}

interface Conjunto { readonly cortes: readonly number[]; readonly tiene: (x: number) => boolean }

const FIN = String.raw`\\end\{(?:[dr]?cases|array)\}(?:\s*\\right\s*\.)?`;
const INICIO = String.raw`(?:\\left\s*)?(?:\\\{|\\lbrace(?![a-zA-Z]))?\s*\\begin\{(?:[dr]?cases\}|array\}\s*\{[^{}]*\})`;
const GRUPO = new RegExp(String.raw`(=\s*)?${INICIO}([\s\S]*?)${FIN}`, "g");
const SIN_CERRAR = new RegExp(String.raw`(=\s*)?${INICIO}((?:(?!\\end\{)[\s\S])*)$`);
const CANONICA = /^(?:([^=]*)=)?\s*\\begin\{cases\}([\s\S]*)\\end\{cases\}/;

export const esPorTrozos = (ec: string): boolean => {
  const m = CANONICA.exec(ec.trim());
  return m !== null && (m[1] !== undefined || esCuerpo(m[2]));
};

function filasDe(cuerpo: string): string[] {
  const filas = /\\\\/.test(cuerpo) ? cuerpo.split(/\\\\(?:\s*\[[^\]]*\])?/) : cuerpo.split(/\n/);
  return filas.map((f) => f.replace(/\s+/g, " ").trim()).filter((f) => f !== "");
}

const COMPARADOR = /\\(?:leq?|geq?|neq?|lt|gt|in)(?![a-zA-Z])|[<>≤≥≠∈]/;
const TEXTO = /\\(?:text|textrm|textit|textnormal|mathrm|mbox)\s*\{([^{}]*)\}/;

/** `x+y&=2`, la fila de un sistema alineado, no tiene la condición completa a la derecha del `&`. */
function esCuerpo(cuerpo: string): boolean {
  const filas = filasDe(cuerpo);
  return filas.length > 0 && filas.every((f) => {
    const [antes, ...resto] = f.split("&"), despues = resto.join(" ").trim();
    if (!antes.trim() || !despues || /[=<>≤≥]/.test(antes)) return false;
    return TEXTO.test(despues) || (COMPARADOR.test(despues) && !new RegExp(`^(?:=|${COMPARADOR.source})`).test(despues))
      || /^[^=]+=[^=]+$/.test(despues) && filas.some((g) => COMPARADOR.test(g.split("&")[1] ?? ""));
  });
}

/**
 * Cambia cada función a trozos por lo que devuelva `poner`. Una que aún no se ha cerrado se quita:
 * quien cuenta ecuaciones línea a línea la cuenta en la línea de su `\end`.
 */
export function reemplazarTrozos(source: string, poner: (canonica: string, cuerpo: string) => string): string {
  if (!source.includes("\\begin{")) return source;
  return source.replace(GRUPO, (todo, igual: string | undefined, cuerpo: string) =>
    igual === undefined && !esCuerpo(cuerpo) ? todo
      : (igual ?? "") + poner(`\\begin{cases}${filasDe(cuerpo).join(" \\\\ ")}\\end{cases}`, cuerpo))
    .replace(SIN_CERRAR, (todo, igual: string | undefined, cuerpo: string) => {
      const completas = filasDe(cuerpo.replace(/\\\\(?!.*\\\\)[^\\]*$/s, ""));
      return igual === undefined && !(completas.length > 0 && esCuerpo(completas.join("\\\\"))) ? todo : "";
    });
}

/** El bloque con cada función a trozos cambiada por las expresiones de sus filas, sin las condiciones. */
export const sinCondiciones = (source: string): string =>
  reemplazarTrozos(source, (_, cuerpo) => filasDe(cuerpo).map((f) => partirFila(f)[0]).join("\n"));

/** La expresión y la condición de una fila; sin `&`, la condición empieza en el texto, el espacio ancho o la última coma. */
function partirFila(fila: string): [string, string] {
  const limpia = (s: string) => s.replace(/(?:\\[,;:!]|\\q?quad(?![a-zA-Z])|\\ |[\s,;])+$/, "").trim();
  const i = fila.indexOf("&");
  if (i >= 0) return [limpia(fila.slice(0, i)), fila.slice(i + 1).replace(/&/g, " ").trim()];
  const corte = [TEXTO.exec(fila)?.index, /\\q?quad(?![a-zA-Z])/.exec(fila)?.index, /,(?=[^,]*(?:[<>≤≥≠∈]|\\(?:leq?|geq?|neq?|in)(?![a-zA-Z])))/.exec(fila)?.index]
    .find((n) => n !== undefined && n > 0);
  if (corte !== undefined) return [limpia(fila.slice(0, corte)), fila.slice(corte).replace(/^(?:,|\\q?quad)/, "").trim()];
  const { expr, restriccion } = separarRestriccion(fila);
  return restriccion ? [expr, restriccion.texto.slice(1, -1)] : [limpia(fila), ""];
}

const RESTO = new Set(["otherwise", "else", "elsewhere", "in other cases", "en otro caso", "en otros casos", "en caso contrario", "de lo contrario", "si no", "sino", "resto",
  "caso contrário", "caso contrario", "senão", "nos outros casos", "sonst", "andernfalls", "sinon", "autrement", "altrimenti", "negli altri casi", "aksi halde", "diğer durumlarda",
  "lainnya", "selain itu", "untuk lainnya", "иначе", "в остальных случаях", "в противном случае", "خلاف ذلك", "غير ذلك", "فيما عدا ذلك", "अन्यथा", "それ以外", "その他", "그 외", "그 외의 경우", "其他", "其它", "否则"]);
const SI = new Set(["if", "for", "when", "where", "si", "para", "cuando", "se", "quando", "wenn", "falls", "für", "pour", "quand", "per", "eğer", "ise", "jika", "untuk", "bila", "если", "при", "إذا", "إذا كان", "عندما", "यदि", "のとき", "일 때", "若", "当", "如果"]);
const O = new Set(["or", "o", "ó", "ou", "oder", "veya", "atau", "или", "أو", "या", "または", "또는", "或"]);
const Y = new Set(["and", "y", "e", "und", "et", "ve", "dan", "и", "و", "और", "かつ", "그리고", "且"]);

const palabra = (s: string): string => {
  const w = s.toLowerCase().replace(/[$\s,.;:~]+/g, " ").trim();
  return w === "" || SI.has(w) ? " " : RESTO.has(w) ? " ⊤ " : O.has(w) ? " ∨ " : Y.has(w) ? " ∧ " : s.replace(/\$/g, " ");
};

const EN_LINEA = noTras(/[\p{L}\\]/iu, new RegExp(`(${[...RESTO, ...SI, "or", "and", "ou", "oder"].sort((a, b) => b.length - a.length).join("|")})(?!\\p{L})`, "giu"));

function preparar(condicion: string): string {
  let s = condicion;
  while (TEXTO.test(s)) s = s.replace(TEXTO, (_, dentro: string) => palabra(dentro));
  return s.replace(EN_LINEA, (w) => palabra(w))
    .replace(/\\(?:left|right|q?quad|displaystyle)(?![a-zA-Z])|\\[,;:! ]|~/g, " ")
    .replace(/\\(?:lvert|rvert|vert|mid)(?![a-zA-Z])/g, "|")
    .replace(/\\leq?(?![a-zA-Z])|≤/g, "<=").replace(/\\geq?(?![a-zA-Z])|≥/g, ">=")
    .replace(/\\neq?(?![a-zA-Z])|≠/g, "!=").replace(/\\lt(?![a-zA-Z])/g, "<").replace(/\\gt(?![a-zA-Z])/g, ">")
    .replace(/\\in(?![a-zA-Z])/g, "∈").replace(/\\cup(?![a-zA-Z])/g, "∪").replace(/\\(?:setminus|smallsetminus|backslash)(?![a-zA-Z])/g, "∖")
    .replace(/\\(?:lor|vee)(?![a-zA-Z])/g, "∨").replace(/\\(?:land|wedge)(?![a-zA-Z])/g, "∧")
    .replace(/[\s,.;:]+$/, "").replace(/^[\s,.;:]+/, "");
}

const TODO: Conjunto = { cortes: [], tiene: () => true };
const NADA: Conjunto = { cortes: [], tiene: () => false };
const cortesDe = (cs: readonly Conjunto[]): number[] => [...new Set(cs.flatMap((c) => c.cortes))];
const union = (cs: readonly Conjunto[]): Conjunto => ({ cortes: cortesDe(cs), tiene: (x) => cs.some((c) => c.tiene(x)) });
const interseccion = (cs: readonly Conjunto[]): Conjunto => ({ cortes: cortesDe(cs), tiene: (x) => cs.every((c) => c.tiene(x)) });
const menos = (a: Conjunto, b: Conjunto): Conjunto => ({ cortes: cortesDe([a, b]), tiene: (x) => a.tiene(x) && !b.tiene(x) });

type Signo = "<" | "<=" | ">" | ">=" | "=" | "!=";
const CUMPLE: Readonly<Record<Signo, (a: number, b: number) => boolean>> = {
  "<": (a, b) => a < b, "<=": (a, b) => a <= b, ">": (a, b) => a > b, ">=": (a, b) => a >= b, "=": (a, b) => a === b, "!=": (a, b) => a !== b,
};
const GIRADO: Readonly<Record<Signo, Signo>> = { "<": ">", "<=": ">=", ">": "<", ">=": "<=", "=": "=", "!=": "!=" };

function cota(s: string): number | null {
  const m = /^([+-]?)\s*(?:\\infty|∞)$/.exec(s.trim());
  return m ? (m[1] === "-" ? -Infinity : Infinity) : evaluarConstante(s.trim());
}

const semirrecta = (s: Signo, c: number): Conjunto => ({ cortes: Number.isFinite(c) ? [c] : [], tiene: (x) => CUMPLE[s](x, c) });

/** `u` como `m·x + b`, o `null` si no lo es. */
function lineal(u: string): { m: number; b: number } | null {
  if (u.trim() === "x") return { m: 1, b: 0 };
  try {
    const f = compilarFuncion(insertarProductoImplicito(normalizarEntrada(u)), "x"), b = f(0) as number, m = (f(1) as number) - b;
    return m !== 0 && [2, -3.7, 11.3].every((x) => Math.abs((f(x) as number) - (m * x + b)) <= 1e-11 * (1 + Math.abs(b) + Math.abs(m * x))) ? { m, b } : null;
  } catch { return null; }
}

function comparar(izq: string, signo: Signo, der: string): Conjunto | null {
  const c = cota(der);
  if (c === null) return cota(izq) === null ? null : comparar(der, GIRADO[signo], izq);
  const abs = /^\|([^|]+)\|$/.exec(izq.trim());
  if (abs) {
    const dentro = (s: Signo, v: number) => comparar(abs[1], s, String(v));
    if (c < 0) return signo[0] === ">" || signo === "!=" ? TODO : NADA;
    const partes = signo[0] === "<" ? [dentro(signo, c), dentro(GIRADO[signo], -c)] : signo === "!=" ? [dentro("!=", c), dentro("!=", -c)] : [dentro(signo, c), dentro(GIRADO[signo], -c)];
    if (partes.includes(null)) return null;
    return (signo[0] === "<" || signo === "!=" ? interseccion : union)(partes as Conjunto[]);
  }
  const recta = lineal(izq);
  if (!recta) return null;
  const { m, b } = recta, corte = m === 1 && b === 0 ? c : Number(((c - b) / m).toPrecision(15));
  return semirrecta(m > 0 ? signo : GIRADO[signo], corte === 0 ? 0 : corte);
}

function pertenencia(s: string): Conjunto | null {
  const partes = s.split("∪").map((p): Conjunto | null => {
    const r = /^\s*(?:\\mathbb\s*\{?\s*R\s*\}?|\\R(?![a-zA-Z])|ℝ)\s*(?:∖\s*(.+))?$/.exec(p);
    const puntos = (t: string): Conjunto | null => {
      const m = /^\\?\{(.+?)\\?\}$/.exec(t.trim()), valores = m?.[1].split(/[,;]/).map(cota);
      return !valores || valores.includes(null) ? null : union(valores.map((v) => semirrecta("=", v!)));
    };
    if (r) { const fuera = r[1] === undefined ? NADA : puntos(r[1]); return fuera && menos(TODO, fuera); }
    const m = /^\s*([[\](])([^,;]+)[,;]([^,;]+)([[\])])\s*$/.exec(p);
    if (!m) return puntos(p);
    const a = cota(m[2]), b = cota(m[3]);
    if (a === null || b === null || a > b || m[4] === "(") return null;
    return interseccion([semirrecta(m[1] === "[" ? ">=" : ">", a), semirrecta(m[4] === "]" ? "<=" : "<", b)]);
  });
  return partes.includes(null) ? null : union(partes as Conjunto[]);
}

function leerAtomo(s: string): Conjunto | null {
  const en = s.split("∈");
  if (en.length === 2) return en[0].trim() === "x" ? pertenencia(en[1]) : null;
  const trozos = s.split(/(<=|>=|!=|<|>|=)/).map((p) => p.trim());
  if (trozos.length < 3 || en.length > 1 || trozos.includes("")) return null;
  const pares: (Conjunto | null)[] = [];
  for (let i = 1; i < trozos.length; i += 2) pares.push(comparar(trozos[i - 1], trozos[i] as Signo, trozos[i + 1]));
  return pares.includes(null) ? null : interseccion(pares as Conjunto[]);
}

function leerCondicion(condicion: string, previos: Conjunto): Conjunto | null {
  const s = preparar(condicion);
  if (s === "" || s === "⊤") return menos(TODO, previos);
  const alternativas = s.split("∨").map((alternativa) => {
    const atomos = (alternativa.includes("∈") ? alternativa.split("∧") : alternativa.split(/∧|,/)).map(leerAtomo);
    return atomos.includes(null) ? null : interseccion(atomos as Conjunto[]);
  });
  return alternativas.includes(null) ? null : union(alternativas as Conjunto[]);
}

function tramosDe({ cortes, tiene }: Conjunto): TramoX[] {
  const cs = [...cortes].sort((a, b) => a - b), salida: TramoX[] = [];
  let abierto: { min: number; cierraMin: boolean } | null = null;
  cs.forEach((c, i) => {
    const antes = tiene(i === 0 ? c - Math.max(1, Math.abs(c)) : (cs[i - 1] + c) / 2), en = tiene(c);
    const despues = tiene(i === cs.length - 1 ? c + Math.max(1, Math.abs(c)) : (c + cs[i + 1]) / 2);
    if (antes) abierto ??= { min: -Infinity, cierraMin: false };
    if (antes && !(en && despues)) { salida.push({ ...abierto!, max: c, cierraMax: en }); abierto = null; }
    else if (!antes && en && !despues) salida.push({ min: c, max: c, cierraMin: true, cierraMax: true });
    if (despues && !(antes && en)) abierto = { min: c, cierraMin: en };
  });
  if (cs.length === 0 ? tiene(0) : abierto) salida.push({ ...(abierto ?? { min: -Infinity, cierraMin: false }), max: Infinity, cierraMax: false });
  return salida;
}

export const enTramo = (t: TramoX, x: number): boolean => (x > t.min || (t.cierraMin && x === t.min)) && (x < t.max || (t.cierraMax && x === t.max));

export const LADO_IZQUIERDO = /^\s*(?:y|[a-zA-Z]\s*(?:\\left)?\s*\(\s*x\s*(?:\\right)?\s*\))\s*$/;

const leidas = new Map<string, FuncionATrozos | { readonly ilegible: string }>();

/** Lee una ecuación que cumple `esPorTrozos`; `ilegible` es la fila o el lado izquierdo que no se entiende. */
export function leerTrozos(ec: string): FuncionATrozos | { readonly ilegible: string } {
  const previa = leidas.get(ec);
  if (previa) return previa;
  const leida = leer(ec);
  if (leidas.size > 100) leidas.clear();
  leidas.set(ec, leida);
  return leida;
}

function leer(ec: string): FuncionATrozos | { readonly ilegible: string } {
  const { expr: entera, restriccion, ilegible } = separarRestriccion(ec);
  if (ilegible) return { ilegible };
  const m = CANONICA.exec(entera.trim())!, sobra = entera.trim().slice(m[0].length).trim();
  if (sobra) return { ilegible: sobra };
  if (m[1] !== undefined && !LADO_IZQUIERDO.test(m[1])) return { ilegible: `${m[1].trim()} =` };
  if (restriccion && restriccion.variable !== "x") return { ilegible: restriccion.texto };
  const recorte: Conjunto = !restriccion ? TODO : interseccion([
    semirrecta(restriccion.estrictas.includes(restriccion.min) ? ">" : ">=", restriccion.min),
    semirrecta(restriccion.estrictas.includes(restriccion.max) ? "<" : "<=", restriccion.max)]);
  const filas = filasDe(m[2]), trozos: Trozo[] = [], conjuntos: Conjunto[] = [], repetidos: FuncionATrozos["repetidos"][number][] = [];
  if (filas.length === 0) return { ilegible: "\\begin{cases}" };
  for (const [i, fila] of filas.entries()) {
    const [escrita, condicion] = partirFila(fila), previos = union(conjuntos);
    // Sin condición, solo la última fila puede ser «en los demás casos».
    const suyo = escrita === "" || (condicion === "" && i < filas.length - 1) ? null : leerCondicion(condicion, previos);
    if (!suyo) return { ilegible: fila.replace(/\s*&\s*/g, " & ") };
    conjuntos.forEach((c, j) => {
      const comun = interseccion([c, suyo, recorte]);
      for (const t of tramosDe(comun)) {
        const xs = t.min === t.max ? [t.min] : [Number.isFinite(t.min + t.max) ? (2 * t.min + t.max) / 3 + 0.0123 * (t.max - t.min) : Number.isFinite(t.min) ? t.min + 0.7131 : Number.isFinite(t.max) ? t.max - 0.7131 : 0.7131];
        for (const x of xs) repetidos.push({ x, trozos: [j, i] });
      }
    });
    trozos.push({ expr: insertarProductoImplicito(normalizarEntrada(escrita)), escrita, condicion, tramos: tramosDe(interseccion([menos(suyo, previos), recorte])) });
    conjuntos.push(suyo);
  }
  const cortes = [...new Set(trozos.flatMap(({ tramos }) => tramos.flatMap((t) => [t.min, t.max])))].filter(Number.isFinite).sort((a, b) => a - b);
  return { trozos, cortes, repetidos };
}

export const trozoEn = (f: FuncionATrozos, x: number): Trozo | null => f.trozos.find(({ tramos }) => tramos.some((t) => enTramo(t, x))) ?? null;

/** Las filas con su condición tal como se escribieron, para componer la fórmula. */
export function filasEscritas(ec: string): { readonly lado: string | null; readonly filas: readonly (readonly [string, string])[]; readonly dominio: string } {
  const { expr, restriccion } = separarRestriccion(ec), m = CANONICA.exec(expr.trim())!;
  return { lado: m[1]?.trim() ?? null, filas: filasDe(m[2]).map(partirFila), dominio: restriccion?.texto ?? "" };
}
