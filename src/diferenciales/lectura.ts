import { type E, CER, NoLegible, UN, contiene, div, esNum, leer, letrasDe, menos, neg, poner } from "../expresiones/arbol";
import { derivar } from "../expresiones/derivar";
import { evaluar } from "../expresiones/evaluar";
import { simplificarLeida } from "../expresiones/simplificar";
import { alPlano, partir } from "../sucesiones/lectura";
import { enComando, noTras } from "../algebra/patronAislado";

/** `cual` es la función en un sistema, y el orden de derivación en una sola ecuación. */
export interface Dato { readonly cual: number; readonly en: E; readonly vale: E; readonly x: number; readonly v: number }
/** Las condiciones que fijan una solución. */
export interface Grupo { readonly datos: readonly Dato[]; readonly filas: readonly number[]; /** Comparte renglón con otro: no se puede reescribir sin tocarlo. */ readonly suelto: boolean }
export const NOMBRES_METODO = ["euler", "backward", "heun", "trapezoid", "rk4"] as const;
export type NombreMetodo = typeof NOMBRES_METODO[number];
export interface Metodo { readonly nombre: NombreMetodo; readonly h: number; readonly n: number; readonly fila: number }

export interface Edo {
  readonly orden: 1 | 2;
  readonly libre: string;
  /** Una función, o las dos de un sistema. */
  readonly funciones: readonly string[];
  /** `y' = f(x, y)`, `y'' = f(x, y, D_1)` o los dos lados derechos del sistema. */
  readonly f: readonly E[];
  /** `m + n·y' = 0`, tal como se escribió. */
  readonly escrita: { readonly m: E; readonly n: E };
  /** Lo que no puede ser cero para despejar la derivada. */
  readonly noNulo: E | null;
  readonly tex: readonly string[];
  readonly grupos: readonly Grupo[];
  readonly metodos: readonly Metodo[];
}
export const FALLAS_EDO = ["vacio", "ilegible", "sinDerivada", "noDespejable", "orden", "sobran", "faltaOtra", "simbolo", "datos", "metodo"] as const;
export type CodigoEdo = typeof FALLAS_EDO[number];
export interface FallaEdo { readonly codigo: CodigoEdo; readonly dato: string }
export class ErrorEdo extends Error { constructor(readonly falla: FallaEdo) { super(falla.codigo); } }
const fallar = (codigo: CodigoEdo, dato = ""): never => { throw new ErrorEdo({ codigo, dato }); };

export const D1 = "D_1", D2 = "D_2", PASOS_MAXIMOS = 200, GRUPOS_MAXIMOS = 24;
export const simple = (e: E): E => simplificarLeida({ e, noNegativos: [] }).e;
/** Los nombres con que `f` recibe sus valores, en orden. */
export const variables = (d: Pick<Edo, "orden" | "libre" | "funciones">): string[] => [d.libre, ...d.funciones, ...(d.orden === 2 ? [D1] : [])];
export const autonoma = (d: Edo): boolean => !d.f.some((e) => contiene(e, d.libre));

/** Todas las formas de escribir una derivada pasan a ser comillas: `y''`. */
function conComillas(s: string): { readonly s: string; readonly libre: string | null } {
  let libre: string | null = null;
  const con = (x: string): void => { if (libre && libre !== x) fallar("ilegible", s); libre = x; };
  const comillas = (n: string | undefined): string => "'".repeat(Number(n ?? 1));
  const r = alPlano(s).replace(/[′’]/g, "'").replace(/″/g, "''").replace(/\\prime/g, "'").replace(/\^\s*\{\s*('(?:\s*')*)\s*\}/g, (_, q: string) => q.replace(/\s/g, "")).replace(/\^\s*'/g, "'")
    .replace(/\\(?:mathrm|operatorname|text)\s*\{\s*d\s*\}/g, "d").replace(/\\(d?)dot\s*(?:\{\s*([a-zA-Z])\s*\}|([a-zA-Z]))/g, (_, d: string, a?: string, b?: string) => { con("t"); return `${a ?? b}${d ? "''" : "'"}`; })
    .replace(/\\[dt]?frac\s*\{\s*d\s*(?:\^\s*\{?\s*(\d)\s*\}?)?\s*([a-zA-Z])\s*\}\s*\{\s*d\s*([a-z])\s*(?:\^\s*\{?\s*(\d)\s*\}?)?\s*\}/g, (_, n: string | undefined, y: string, x: string) => { con(x); return `${y}${comillas(n)}`; })
    .replace(noTras(/[a-zA-Z\\]/, /d\s*(?:\^\s*\{?\s*(\d)\s*\}?)?\s*([a-zA-Z])\s*\/\s*d\s*([a-z])(?![a-z])\s*(?:\^\s*\{?\s*(\d)\s*\}?)?/g), (_, n: string | undefined, y: string, x: string) => { con(x); return `${y}${comillas(n)}`; });
  return { s: r, libre };
}
const DIFERENCIAL = noTras(enComando, /d([a-z])(?![a-zA-Z])/g), PRIMAS = noTras(enComando, /([a-zA-BF-Z])('+)/g);
const DATO = /^\s*([a-zA-BF-Z])('*)\s*\(([^=]*)\)\s*=\s*([^=]+)$/, METODO = /^\s*\\?(euler|backward|heun|trapezoid|rk4)\b\s*:?\s*(.*)$/i;

interface Renglon { readonly fila: number; readonly s: string; readonly original: string }

/** `escrito`: el mismo bloque, renglón a renglón, con los parámetros por su letra, para enseñarlo. */
export function leerEdo(source: string, escrito = source): Edo {
  let libre: string | null = null;
  const lineas = source.split(/\r?\n/).map((l, fila): Renglon => {
    const c = conComillas(l.trim().replace(/^\$+|\$+$/g, ""));
    if (c.libre) { if (libre && libre !== c.libre) fallar("ilegible", l.trim()); libre = c.libre; }
    return { fila, s: c.s.trim(), original: l.trim() };
  }).filter((l) => l.s !== "");
  if (!lineas.length) fallar("vacio");
  const metodos: Metodo[] = [], puntos: { readonly fila: number; readonly s: string }[] = [], ecuaciones: Renglon[] = [];
  for (const l of lineas) {
    const m = METODO.exec(l.s);
    if (m) { metodos.push(metodo(m, l)); continue; }
    const trozos = partir(l.s).map((p) => p.texto.trim()).filter(Boolean);
    const sonDatos = trozos.length > 0 && trozos.every((p) => { const d = DATO.exec(p); return /^\([^=]*\)$/.test(p) || (d !== null && !/^\s*[a-z]\s*$/.test(d[3])); });
    if (sonDatos) puntos.push(...trozos.map((s) => ({ fila: l.fila, s })));
    else ecuaciones.push(...(trozos.length > 1 && trozos.every((p) => p.includes("=")) ? trozos.map((s) => ({ ...l, s, original: s })) : [l]));
  }
  const conPrimas = [...new Set(ecuaciones.flatMap((l) => [...l.s.matchAll(PRIMAS)].map((m) => m[1])))];
  if (!conPrimas.length && ecuaciones.length === 1) {
    const ds = [...new Set([...ecuaciones[0].s.matchAll(DIFERENCIAL)].map((m) => m[1]))];
    if (ds.length === 2) {
      const y = ds.includes("y") ? "y" : ds[1], x = ds.find((d) => d !== y)!;
      libre = x;
      ecuaciones[0] = { ...ecuaciones[0], s: ecuaciones[0].s.replace(DIFERENCIAL, (_, l: string) => (l === y ? `${y}'` : "(1)")) };
      conPrimas.push(y);
    }
  }
  if (!ecuaciones.length) fallar("sinDerivada", lineas[0].original);
  if (!conPrimas.length) fallar("sinDerivada", ecuaciones[0].original);
  if (conPrimas.length > 2) fallar("sobran", ecuaciones[2]?.original ?? "");
  const funciones = conPrimas.includes("x") ? ["x", ...conPrimas.filter((l) => l !== "x")] : conPrimas;
  if (ecuaciones.length > funciones.length) fallar("sobran", ecuaciones[funciones.length].original);
  if (ecuaciones.length < funciones.length) fallar("faltaOtra", ecuaciones[0].original);
  const altos = ecuaciones.flatMap((l) => [...l.s.matchAll(PRIMAS)].map((m) => m[2].length)), orden = Math.max(...altos);
  if (orden > 2 || (orden === 2 && funciones.length > 1)) fallar("orden", ecuaciones[0].original);
  const marca = (y: string, n: number): string => funciones.length > 1 ? `D_${funciones.indexOf(y) + 1}` : `D_${n}`;
  const aplicada = noTras(enComando, new RegExp(`([${funciones.join("")}])('*)\\s*\\(\\s*([a-z])\\s*\\)`, "g"));
  const lados = ecuaciones.map((l) => {
    let s = l.s.replace(aplicada, (todo, y: string, p: string, x: string) => { if (funciones.includes(x)) return todo; if (libre && libre !== x) return fallar("ilegible", l.original); libre = x; return y + p; });
    s = s.replace(PRIMAS, (_, y: string, p: string) => `(${marca(y, p.length)})`);
    const p = s.split("=");
    if (p.length !== 2) fallar("ilegible", l.original);
    try { return { a: leer(p[0]).e, b: leer(p[1]).e, l }; } catch (x) { if (x instanceof NoLegible) return fallar("ilegible", l.original); throw x; }
  });
  const letras = new Set(lados.flatMap((x) => [...letrasDe(x.a), ...letrasDe(x.b)])), deduce = (): string => funciones.includes("x") ? "t" : letras.has("x") ? "x" : letras.has("t") ? "t" : "x";
  const x = libre ?? deduce(), marcas = funciones.length > 1 ? [D1, D2] : orden === 2 ? [D1, D2] : [D1];
  for (const l of letras) if (l !== x && !funciones.includes(l) && !marcas.includes(l)) fallar("simbolo", l);
  if (funciones.includes(x)) fallar("ilegible", ecuaciones[0].original);

  const despejadas = marcasDe(funciones.length, orden).map((d, i) => {
    const l = funciones.length > 1 ? lados.find((q) => contiene(q.a, d) || contiene(q.b, d)) ?? fallar("faltaOtra", funciones[i]) : lados[0];
    if (funciones.length > 1 && marcas.some((o) => o !== d && (contiene(l.a, o) || contiene(l.b, o)))) fallar("noDespejable", l.l.original);
    return despejar(l.a, l.b, d, l.l.original);
  });
  const base = { orden: orden as 1 | 2, libre: x, funciones };
  return {
    ...base, f: despejadas.map((q) => q.f), escrita: { m: despejadas[0].m, n: despejadas[0].n }, noNulo: despejadas.map((q) => q.noNulo).find((q) => q !== null) ?? null,
    tex: (() => { const filas = escrito.split(/\r?\n/); return ecuaciones.some((l, i) => ecuaciones[i + 1]?.fila === l.fila) ? [filas[ecuaciones[0].fila].trim()] : ecuaciones.map((l) => filas[l.fila].trim().replace(/^\$+|\$+$/g, "")); })(), grupos: agrupar(puntos, base), metodos,
  };
}
const marcasDe = (n: number, orden: number): string[] => n > 1 ? [D1, D2] : [orden === 2 ? D2 : D1];

function despejar(a: E, b: E, d: string, original: string): { f: E; m: E; n: E; noNulo: E | null } {
  if (a.t === "sim" && a.s === d && !contiene(b, d)) return { f: b, m: neg(b), n: UN, noNulo: null };
  const F = menos(a, b), crudo = derivar(F, d), n = crudo && simple(crudo);
  if (!n || esNum(n, 0)) return fallar("sinDerivada", original);
  if (contiene(n, d)) return fallar("noDespejable", original);
  const m = simple(poner(F, d, CER));
  return { f: simple(neg(div(m, n))), m, n, noNulo: n.t === "num" ? null : n };
}

const constante = (s: string, original: string): { e: E; n: number } => {
  let e: E;
  try { e = leer(s).e; } catch (x) { if (x instanceof NoLegible) return fallar("ilegible", original); throw x; }
  const l = letrasDe(e)[0];
  if (l) fallar("simbolo", l);
  const n = evaluar(e);
  return Number.isFinite(n) ? { e: simple(e), n } : fallar("ilegible", original);
};
function agrupar(puntos: readonly { readonly fila: number; readonly s: string }[], { orden, funciones }: Pick<Edo, "orden" | "funciones">): Grupo[] {
  const grupos: { datos: Dato[]; filas: number[] }[] = [], hacen = funciones.length * orden;
  let abierto: { datos: Dato[]; filas: number[] } | null = null;
  const cerrar = (): void => { if (abierto && abierto.datos.length < hacen) fallar("datos", puntos.find((p) => p.fila === abierto!.filas[0])!.s); abierto = null; };
  const meter = (d: Dato, fila: number): void => {
    if (abierto && funciones.length > 1 && (abierto.datos.some((o) => o.cual === d.cual) || abierto.datos[0].x !== d.x)) cerrar();
    // Una derivada no fija nada sin su valor en el mismo punto, y dos valores en el mismo punto se contradicen.
    if (abierto && orden === 2 && abierto.datos.some((o) => o.x === d.x ? o.cual === d.cual : o.cual + d.cual > 0)) fallar("datos", puntos.find((p) => p.fila === fila)!.s);
    if (!abierto) grupos.push(abierto = { datos: [], filas: [] });
    abierto.datos.push(d);
    if (!abierto.filas.includes(fila)) abierto.filas.push(fila);
    if (abierto.datos.length === hacen) abierto = null;
  };
  for (const { s, fila } of puntos) {
    const d = DATO.exec(s);
    if (d) {
      const [, y, primas, en, vale] = d, i = funciones.indexOf(y);
      if (i < 0 || primas.length >= orden) fallar("datos", s);
      const a = constante(en, s), b = constante(vale, s);
      meter({ cual: funciones.length > 1 ? i : primas.length, en: a.e, vale: b.e, x: a.n, v: b.n }, fila);
      continue;
    }
    const p = partir(s.slice(1, -1));
    if (p.length !== 2 || orden === 2) fallar("datos", s);
    const [a, b] = p.map((q) => constante(q.texto, s));
    cerrar();
    if (funciones.length === 1) meter({ cual: 0, en: a.e, vale: b.e, x: a.n, v: b.n }, fila);
    else [a, b].forEach((q, cual) => meter({ cual, en: CER, vale: q.e, x: 0, v: q.n }, fila));
  }
  cerrar();
  if (grupos.length > GRUPOS_MAXIMOS) fallar("sobran", puntos[puntos.length - 1].s);
  return grupos.map((g) => ({ datos: [...g.datos].sort((a, b) => a.cual - b.cual || a.x - b.x), filas: g.filas, suelto: g.filas.every((f) => !grupos.some((o) => o !== g && o.filas.includes(f))) }));
}
/** Los valores en un mismo punto, listos para avanzar desde él; `null` si están repartidos en dos. */
export const inicial = (g: Grupo): { readonly x: number; readonly u: readonly number[] } | null => g.datos.every((d) => d.x === g.datos[0].x) ? { x: g.datos[0].x, u: g.datos.map((d) => d.v) } : null;

function metodo(m: RegExpExecArray, l: Renglon): Metodo {
  let h = 0.5, n = 10;
  for (const { texto } of partir(m[2])) {
    if (!texto.trim()) continue;
    const p = /^\s*([hn])\s*=\s*(.+)$/.exec(texto), v = p ? constante(p[2], l.original).n : NaN;
    if (!p || v === 0 || (p[1] === "n" && !(Number.isInteger(v) && v > 0 && v <= PASOS_MAXIMOS))) return fallar("metodo", l.original);
    if (p[1] === "h") h = v; else n = v;
  }
  return { nombre: m[1].toLowerCase() as NombreMetodo, h, n, fila: l.fila };
}
export const simboloDe = (d: Edo, cual: number): string => d.funciones.length > 1 ? d.funciones[cual] : d.funciones[0] + "'".repeat(cual);
