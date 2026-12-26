import { deRacional, entero, entre, esNulo, mas, menos, por, valor, type Valor } from "../geometria/surdo";
import { conLiterales, enMatriz, evaluar, leerExpresion, leerNombre, nombresDe, type Funcion, type Nodo } from "./expresion";
import { CON_VECTOR, PALABRAS_ESTUDIO, estudiar, type Hallazgo } from "./estudio";
import { desdeDecimal } from "../math/racional";
import { ErrorMatriz, fallar, type Contexto, type Cosa, type Falla, type Literal } from "./literal";
import {
  altoDe, anchoDe, columnas, crear, esCuadrada, resolverLineal, transponer, type Matriz, type SolucionLineal,
} from "./matriz";
import { propiosDe, type Propios } from "./propios";

export type Operacion =
  | { readonly op: "+" | "-" | "*" | "/"; readonly a: Cosa; readonly b: Cosa }
  | { readonly op: "pot"; readonly a: Matriz; readonly n: number }
  | { readonly op: Exclude<Funcion, "propios" | "raiz">; readonly a: Matriz };

interface Comun { readonly fila: number; readonly nombre: string | null }
export interface PiezaValor extends Comun {
  readonly clase: "valor";
  readonly nodo: Nodo;
  readonly cosa: Exclude<Cosa, { t: "identidad" }>;
  readonly operacion: Operacion | null;
  /** Escrita con números sueltos: sus columnas se pueden arrastrar. */
  readonly escrita: Escrita | null;
}
export interface Escrita { readonly texto: string; readonly celdas: Literal["celdas"] }
export interface PiezaPropios extends Comun { readonly clase: "propios"; readonly nodo: Nodo; readonly de: Matriz; readonly propios: Propios }
export interface PiezaSistema extends Comun {
  readonly clase: "sistema";
  readonly a: Matriz;
  readonly b: Matriz;
  /** Una por columna de `a`; vacía si la incógnita es la matriz entera. */
  readonly incognitas: readonly string[];
  /** La ecuación tal como se planteó: `AX = B`. */
  readonly planteo: { readonly izq: Nodo; readonly der: Nodo; readonly incognita: string } | null;
  /** `XA = B`: se resolvió `AᵀXᵀ = Bᵀ`. */
  readonly traspuesta: boolean;
  readonly solucion: SolucionLineal;
}
export interface PiezaEstudio extends Comun { readonly clase: "estudio"; readonly hallazgo: Hallazgo }
export type Pieza = PiezaValor | PiezaPropios | PiezaSistema | PiezaEstudio;

export type ErrorBloque = { readonly falla: Falla; readonly linea: string } | { readonly falla: { readonly tipo: "repetido"; readonly nombre: string } | { readonly tipo: "cantidad" }; readonly linea: string };
export interface BloqueMatrices { readonly piezas: readonly Pieza[]; readonly error: ErrorBloque | null }

export const MAX_LINEAS = 24;
const RESOLVER = /^\\?solve\s*:?\s*/i;
const ESTUDIAR = new RegExp(`^\\\\?(${Object.keys(PALABRAS_ESTUDIO).join("|")})(?![a-zA-Z])\\s*:?\\s*`, "i");

export interface Renglon { readonly texto: string; readonly fila: number; readonly hasta: number }
/** Junta en un renglón las matrices escritas en varias líneas. */
export function renglones(source: string): readonly Renglon[] {
  const lineas = source.split(/\r?\n/), salida: Renglon[] = [];
  const falta = (s: string): boolean => (s.match(/\\begin\{/g)?.length ?? 0) > (s.match(/\\end\{/g)?.length ?? 0) || (s.match(/\[/g)?.length ?? 0) > (s.match(/\]/g)?.length ?? 0);
  for (let i = 0; i < lineas.length; i++) {
    const fila = i;
    let texto = lineas[i];
    if (!texto.trim() || texto.trim().startsWith("%")) continue;
    while (falta(texto) && i + 1 < lineas.length) texto += `\n${lineas[++i]}`;
    salida.push({ texto: texto.trim(), fila, hasta: i });
  }
  return salida;
}
/** Las ecuaciones de un `cases`, `aligned`…, una por renglón. */
function desplegar({ texto, fila, hasta }: Renglon): readonly Renglon[] {
  const m = /^(?:\\left\s*\\\{\s*)?\\begin\{(cases|aligned|align\*?|array)\}(?:\{[^{}]*\})?([\s\S]*)\\end\{\1\}(?:\s*\\right\s*\.)?$/.exec(texto);
  return !m || !m[2].includes("=") ? [{ texto, fila, hasta }]
    : m[2].split(/\\\\/).map((e) => ({ texto: e.replace(/&/g, " ").replace(/\s+/g, " ").trim(), fila, hasta })).filter((e) => e.texto);
}

type Lineal = { readonly k: Valor; readonly c: ReadonlyMap<string, Valor> };
const CERO = entero(0);
function lineal(n: Nodo, ctx: Contexto): Lineal {
  const ver = (x: Nodo): Lineal => lineal(x, ctx), nunca = (): never => fallar({ tipo: "noLineal" });
  const juntar = (a: Lineal, b: Lineal, f: typeof mas): Lineal => ({
    k: f(a.k, b.k), c: new Map([...new Set([...a.c.keys(), ...b.c.keys()])].map((v) => [v, f(a.c.get(v) ?? CERO, b.c.get(v) ?? CERO)])),
  });
  const escalar = (a: Lineal, k: Valor): Lineal => ({ k: por(a.k, k), c: new Map([...a.c].map(([v, x]) => [v, por(x, k)])) });
  if (n.t === "nombre" && !ctx.has(n.n)) return { k: CERO, c: new Map([[n.n, entero(1)]]) };
  if (![...nombresDe(n)].some((x) => !ctx.has(x))) { const c = evaluar(n, ctx); return c.t === "escalar" ? { k: c.v, c: new Map() } : nunca(); }
  if (n.t === "neg") return escalar(ver(n.a), entero(-1));
  if (n.t !== "op") return nunca();
  const a = ver(n.a), b = ver(n.b);
  switch (n.op) {
    case "+": return juntar(a, b, mas);
    case "-": return juntar(a, b, menos);
    case "*": return !b.c.size ? escalar(a, b.k) : !a.c.size ? escalar(b, a.k) : nunca();
    case "/": return b.c.size ? nunca() : esNulo(b.k) ? fallar({ tipo: "division" }) : escalar(a, entre(entero(1), b.k));
  }
}
const ORDEN_INCOGNITAS = "xyzwuvst";
const ordenIncognita = (a: string, b: string): number => {
  const [la, sa = ""] = a.split("_"), [lb, sb = ""] = b.split("_");
  const pa = ORDEN_INCOGNITAS.indexOf(la), pb = ORDEN_INCOGNITAS.indexOf(lb);
  if (la !== lb) return pa >= 0 && pb >= 0 ? pa - pb : pa >= 0 ? -1 : pb >= 0 ? 1 : la < lb ? -1 : 1;
  return Number(sa) - Number(sb) || (sa < sb ? -1 : 1);
};

function operacionDe(n: Nodo, ctx: Contexto): Operacion | null {
  if (n.t === "op") { const a = evaluar(n.a, ctx), b = evaluar(n.b, ctx); return a.t === "matriz" || b.t === "matriz" ? { op: n.op, a, b } : null; }
  if (n.t === "neg") { const b = evaluar(n.a, ctx); return b.t === "matriz" ? { op: "*", a: { t: "escalar", v: entero(-1) }, b } : null; }
  if (n.t === "pot") { const a = evaluar(n.a, ctx); return a.t === "matriz" ? { op: "pot", a: a.m, n: n.n } : null; }
  return n.t === "fn" && n.f !== "propios" && n.f !== "raiz" ? { op: n.f, a: enMatriz(evaluar(n.a, ctx)) } : null;
}

const escalarDe = (n: number): Valor => { const q = desdeDecimal(String(n)); return valor(n, q && deRacional(q)); };
interface Ecuacion { readonly texto: string; readonly fila: number; readonly l: Lineal }

/** Lee el bloque de arriba abajo; las ecuaciones lineales seguidas forman un sistema. */
export function leerMatrices(source: string, parametros: ReadonlyMap<string, number> = new Map()): BloqueMatrices {
  const ctx = new Map<string, Cosa>([...parametros].map(([n, v]) => [n, { t: "escalar", v: escalarDe(v) }])), piezas: Pieza[] = [];
  let abierto: Ecuacion[] = [], linea = "";
  try {
    for (const r of renglones(source).flatMap(desplegar)) {
      linea = r.texto;
      const e = leerRenglon(r);
      if (e) { abierto.push(e); if (abierto.length > 8) fallar({ tipo: "tamano" }); } else if (piezas.length > MAX_LINEAS) return { piezas, error: { falla: { tipo: "cantidad" }, linea } };
    }
    cerrarSistema();
  } catch (e) {
    if (e instanceof Repetido) return { piezas, error: { falla: { tipo: "repetido", nombre: e.message }, linea } };
    if (!(e instanceof ErrorMatriz)) throw e;
    return { piezas, error: { falla: e.falla, linea } };
  }
  return { piezas, error: null };

  function cerrarSistema(): void {
    if (!abierto.length) return;
    const es = abierto;
    abierto = [];
    const incognitas = [...new Set(es.flatMap((e) => [...e.l.c.keys()]))].sort(ordenIncognita);
    if (incognitas.length > 8) fallar({ tipo: "tamano" });
    const a = crear(es.length, incognitas.length, (i, j) => es[i].l.c.get(incognitas[j]) ?? CERO), b = crear(es.length, 1, (i) => menos(CERO, es[i].l.k));
    piezas.push({ clase: "sistema", fila: es[0].fila, nombre: null, a, b, incognitas, planteo: null, traspuesta: false, solucion: resolverLineal(a, b) });
  }

  function leerRenglon({ texto, fila }: Renglon): Ecuacion | null {
    const partes = texto.split("=");
    if (partes.length === 2 && !partes[1].trim()) partes.pop();
    if (partes.length > 2 || partes.some((p) => !p.trim())) return fallar({ tipo: "ilegible" });
    const derecha = partes[partes.length - 1], nombre = partes.length === 2 ? leerNombre(partes[0]) : null;
    if (partes.length === 1 && RESOLVER.test(derecha.trim())) { cerrarSistema(); piezas.push(leerResolver(derecha.trim().replace(RESOLVER, ""), fila)); return null; }
    const estudio = partes.length === 1 ? ESTUDIAR.exec(derecha.trim()) : null;
    if (estudio) { cerrarSistema(); piezas.push(leerEstudio(estudio, derecha.trim(), fila)); return null; }
    const der = leerExpresion(derecha, ctx), libres = [...nombresDe(der)].filter((n) => !ctx.has(n));
    const delSistema = nombre !== null && abierto.some((e) => e.l.c.has(nombre));
    if (partes.length === 2 && (!nombre || libres.length > 0 || delSistema) && !(nombre && /^[A-Z]/.test(nombre) && !delSistema)) {
      const izq = leerExpresion(partes[0], ctx), deMatrices = conMatrices(izq) || conMatrices(der);
      if (!deMatrices) {
        const a = lineal(izq, ctx), b = lineal(der, ctx), l: Lineal = { k: menos(a.k, b.k), c: new Map([...new Set([...a.c.keys(), ...b.c.keys()])].map((v) => [v, menos(a.c.get(v) ?? CERO, b.c.get(v) ?? CERO)])) };
        if (!l.c.size) fallar({ tipo: "noLineal" });
        return { texto, fila, l };
      }
      cerrarSistema();
      piezas.push(leerMatricial(izq, der, fila));
      return null;
    }
    cerrarSistema();
    if (partes.length === 2 && !nombre) return fallar({ tipo: "ilegible" });
    if (nombre && ctx.has(nombre)) throw new Repetido(nombre);
    if (der.t === "fn" && der.f === "propios") {
      const de = enMatriz(evaluar(der.a, ctx));
      if (!esCuadrada(de)) fallar({ tipo: "cuadrada" });
      piezas.push({ clase: "propios", fila, nombre: null, nodo: der.a, de, propios: propiosDe(de) });
      return null;
    }
    const v = evaluar(der, ctx), cosa: PiezaValor["cosa"] = v.t === "identidad" ? { t: "matriz", m: enMatriz(v) } : v;
    if (nombre) ctx.set(nombre, cosa);
    const lit = der.t === "lit" && der.l.suelto && der.l.celdas.length ? der.l : null, desde = texto.length - derecha.length;
    piezas.push({
      clase: "valor", fila, nombre, nodo: der, cosa, operacion: operacionDe(der, ctx),
      escrita: lit && partes.length === (texto.includes("=") ? 2 : 1) ? { texto, celdas: lit.celdas.map((f) => f.map((c) => ({ ...c, ini: c.ini + desde, fin: c.fin + desde }))) } : null,
    });
    return null;
  }
  function conMatrices(n: Nodo): boolean {
    return conLiterales(n) || [...nombresDe(n)].some((x) => /^[A-Z]/.test(x) || (ctx.get(x)?.t ?? "escalar") !== "escalar");
  }

  function leerEstudio([dicho, palabra]: RegExpExecArray, texto: string, fila: number): PiezaEstudio {
    const que = PALABRAS_ESTUDIO[palabra.toLowerCase()], resto = texto.slice(dicho.length), conVector = CON_VECTOR.has(que), coma = conVector ? comaDe(resto) : -1;
    if (conVector && coma < 0) return fallar({ tipo: "ilegible" });
    const leer = (s: string): { nodo: Nodo; m: Matriz } => { const nodo = leerExpresion(s, ctx); return { nodo, m: enMatriz(evaluar(nodo, ctx)) }; };
    const a = leer(coma < 0 ? resto : resto.slice(0, coma));
    return { clase: "estudio", fila, nombre: null, hallazgo: estudiar(que, a.m, a.nodo, coma < 0 ? null : leer(resto.slice(coma + 1)), (n) => ctx.has(n)) };
  }
  /** `solve A, b`, o `solve M` con una matriz ampliada. */
  function leerResolver(resto: string, fila: number): PiezaSistema {
    const coma = comaDe(resto);
    const leer = (s: string): Matriz => enMatriz(evaluar(leerExpresion(s, ctx), ctx));
    const m = leer(coma < 0 ? resto : resto.slice(0, coma)), corte = m.corte ?? anchoDe(m) - 1;
    if (coma < 0 && corte < 1) fallar({ tipo: "irregular" });
    return sistema(coma < 0 ? columnas(m, 0, corte) : m, coma < 0 ? columnas(m, corte, anchoDe(m)) : leer(resto.slice(coma + 1)), fila);
  }
  function sistema(a: Matriz, b: Matriz, fila: number): PiezaSistema {
    if (altoDe(a) !== altoDe(b)) return fallar({ tipo: "sistema", a: `${altoDe(a)} \\times ${anchoDe(a)}`, b: `${altoDe(b)} \\times ${anchoDe(b)}` });
    const n = anchoDe(a), incognitas = anchoDe(b) > 1 ? [] : n <= 3 ? [..."xyz"].slice(0, n) : Array.from({ length: n }, (_, i) => `x_${i + 1}`);
    return { clase: "sistema", fila, nombre: null, a: { filas: a.filas }, b: { filas: b.filas }, incognitas, planteo: null, traspuesta: false, solucion: resolverLineal(a, b) };
  }

  function leerMatricial(izq: Nodo, der: Nodo, fila: number): PiezaSistema {
    const libres = [...new Set([...nombresDe(izq), ...nombresDe(der)])].filter((n) => !ctx.has(n));
    if (libres.length === 0) return fallar({ tipo: "ilegible" });
    const incognita = libres.length > 1 ? libres.find((n) => /^[xX]/.test(n)) ?? libres[libres.length - 1] : libres[0], otra = libres.find((n) => n !== incognita);
    if (otra) return fallar({ tipo: "desconocido", nombre: otra });
    const es = (n: Nodo): boolean => n.t === "nombre" && n.n === incognita;
    if (nombresDe(der).has(incognita)) return nombresDe(izq).has(incognita) ? fallar({ tipo: "noLineal" }) : leerMatricial(der, izq, fila);
    if (izq.t !== "op" || izq.op !== "*" || (!es(izq.b) && !es(izq.a))) return fallar({ tipo: "noLineal" });
    const traspuesta = es(izq.a), a = enMatriz(evaluar(traspuesta ? izq.b : izq.a, ctx)), b = enMatriz(evaluar(der, ctx), altoDe(a));
    const s = traspuesta ? sistema(transponer(a), transponer(b), fila) : sistema(a, b, fila);
    return { ...s, incognitas: anchoDe(s.b) > 1 || traspuesta ? [] : s.incognitas, planteo: { izq, der, incognita }, traspuesta };
  }
}
/** La coma que separa los dos datos de una orden, fuera de corchetes y paréntesis. */
function comaDe(s: string): number {
  let nivel = 0;
  for (let i = 0; i < s.length; i++) if ("[({".includes(s[i])) nivel++; else if ("])}".includes(s[i])) nivel--; else if (s[i] === "," && nivel === 0) return i;
  return -1;
}
class Repetido extends Error {}

/** Un nombre de incógnita, no de mando: evita que `x = 3` se convierta en deslizador. */
export const esIncognita = (n: string): boolean => /^[xyzwuv](?:_?\w{1,2})?$/.test(n);
