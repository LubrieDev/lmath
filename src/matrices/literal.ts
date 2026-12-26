import type { Complejo } from "../complejos/numero";
import { deReal, esReal } from "../complejos/numero";
import { ErrorComplejo, evaluar as evaluarEntrada, leerExpresion as leerEntrada } from "../complejos/expresion";
import type { Valor } from "../geometria/surdo";
import { altoDe, anchoDe, identidad, type Matriz } from "./matriz";

export type Falla =
  | { readonly tipo: "ilegible" | "irregular" | "tamano" | "incalculable" | "division" | "cuadrada" | "singular" | "potencia" | "noLineal" }
  | { readonly tipo: "desconocido"; readonly nombre: string }
  | { readonly tipo: "suma" | "producto" | "sistema"; readonly a: string; readonly b: string };
export class ErrorMatriz extends Error { constructor(readonly falla: Falla) { super(falla.tipo); } }
export const fallar = (falla: Falla): never => { throw new ErrorMatriz(falla); };

export type Cosa = { readonly t: "escalar"; readonly v: Valor } | { readonly t: "matriz"; readonly m: Matriz }
  /** `k·I`, que toma el tamaño de la matriz con la que se opera. */
  | { readonly t: "identidad"; readonly k: Valor };
export type Contexto = ReadonlyMap<string, Cosa>;

export const LADO_MAXIMO = 8;
export const formaDe = (m: Matriz): string => `${altoDe(m)} \\times ${anchoDe(m)}`;

interface Celda { readonly texto: string; readonly ini: number; readonly fin: number }
export interface Literal {
  readonly m: Matriz;
  /** Dónde está escrita cada entrada dentro del texto leído. */
  readonly celdas: readonly (readonly Celda[])[];
  /** Todas las entradas son números sueltos: se pueden cambiar arrastrando. */
  readonly suelto: boolean;
  readonly barras: boolean;
}

const ENTORNO = /^\\begin\{((?:[pbvBV]|small)?matrix|array)\}(?:\{([^{}]*)\})?/;
const PEGADA = /\\(?:cos|sin|sqrt|d?t?frac|cdot|times)$/;

/** Parte `texto[ini, fin)` por donde diga `corta`, sin entrar en llaves, paréntesis ni corchetes. */
function partir(texto: string, ini: number, fin: number, corta: (i: number) => number): Celda[] {
  const sale: Celda[] = [];
  let desde = ini, nivel = 0;
  const cerrar = (hasta: number): void => {
    const crudo = texto.slice(desde, hasta), quita = crudo.length - crudo.trimStart().length;
    sale.push({ texto: crudo.trim(), ini: desde + quita, fin: desde + quita + crudo.trim().length });
  };
  for (let i = ini; i < fin;) {
    const largo = nivel === 0 ? corta(i) : 0;
    if (largo > 0) { cerrar(i); i += largo; desde = i; continue; }
    if ("{([".includes(texto[i])) nivel++;
    else if ("})]".includes(texto[i])) nivel--;
    i += texto[i] === "\\" ? 2 : 1;
  }
  cerrar(fin);
  return sale;
}
const saltoLatex = (s: string, i: number): number => /^(?:\\\\(?:\s*\[[^\]]*\])?|\\cr(?![a-zA-Z]))/.exec(s.slice(i))?.[0].length ?? 0;
const sinVacias = (cs: readonly Celda[]): readonly Celda[] => cs.filter((c) => c.texto && c.texto !== "\\hline");

function celdasDeCorchetes(texto: string, ini: number, fin: number): { readonly filas: readonly (readonly Celda[])[]; readonly corte: number } {
  const dentro = texto.slice(ini, fin);
  const anidadas = /^\s*\[/.test(dentro) ? sinVacias(partir(texto, ini, fin, (i) => texto[i] === "," || texto[i] === ";" ? 1 : 0)).map((c) => ({ ...c, ini: c.ini + 1, fin: c.fin - 1 })) : null;
  const filas = anidadas ?? sinVacias(partir(texto, ini, fin, (i) => texto[i] === ";" || texto[i] === "\n" ? 1 : saltoLatex(texto, i)));
  let corte = -1;
  const leidas = filas.map((f) => {
    const lados = partir(texto, f.ini, f.fin, (i) => texto[i] === "|" ? 1 : 0);
    const porComas = /[,&]/.test(texto.slice(f.ini, f.fin));
    const partes = lados.map((l) => sinVacias(partir(texto, l.ini, l.fin, (i) => {
      if (porComas) return texto[i] === "," || texto[i] === "&" ? 1 : 0;
      const largo = /^\s+/.exec(texto.slice(i, l.fin))?.[0].length ?? 0;
      if (!largo) return 0;
      const antes = texto.slice(l.ini, i), despues = texto.slice(i + largo, l.fin);
      return /[-+*/^]$/.test(antes) || /^[*/^]/.test(despues) || /^[-+]\s/.test(despues) || PEGADA.test(antes) ? 0 : largo;
    })));
    const aqui = lados.length === 2 ? partes[0].length : 0;
    if (lados.length > 2 || (corte >= 0 && corte !== aqui)) fallar({ tipo: "irregular" });
    corte = aqui;
    return partes.flat();
  });
  return { filas: leidas, corte: Math.max(0, corte) };
}
function celdasDeEntorno(texto: string, ini: number, fin: number, columnas: string | undefined): { readonly filas: readonly (readonly Celda[])[]; readonly corte: number } {
  const filas = sinVacias(partir(texto, ini, fin, (i) => saltoLatex(texto, i)))
    .map((f) => partir(texto, f.ini, f.fin, (i) => texto[i] === "&" ? 1 : 0)
      .map((c) => { const raya = /^(?:\\hline\s*)+/.exec(c.texto)?.[0].length ?? 0; return { texto: c.texto.slice(raya), ini: c.ini + raya, fin: c.fin }; }));
  const raya = columnas?.replace(/[^lcr|]/g, "").replace(/^\||\|$/g, "").indexOf("|") ?? -1;
  return { filas, corte: Math.max(0, raya) };
}

const complejos = (ctx: Contexto): ReadonlyMap<string, Complejo> => new Map([...ctx].flatMap(([n, c]) => c.t === "escalar" ? [[n, deReal(c.v)] as const] : []));
export function valorDeEntrada(texto: string, escalares: ReadonlyMap<string, Complejo>): Valor {
  const n = leerEntrada(texto);
  if (!n) return fallar({ tipo: "ilegible" });
  try {
    const z = evaluarEntrada(n, escalares);
    return esReal(z) ? z.re : fallar({ tipo: "incalculable" });
  } catch (e) {
    if (e instanceof ErrorComplejo) return fallar(e.falla);
    throw e;
  }
}
const NOMBRE_SUELTO = /^\\?([a-zA-Z]+)(?:_\{?(\w{1,2})\}?)?$/;

function componer({ filas, corte }: ReturnType<typeof celdasDeCorchetes>, barras: boolean, ctx: Contexto): Literal {
  if (!filas.length || filas.some((f) => f.length === 0 || f.some((c) => !c.texto) || f.length !== filas[0].length)) return fallar({ tipo: "irregular" });
  const nombrada = (c: Celda): Cosa | undefined => { const m = NOMBRE_SUELTO.exec(c.texto); return m ? ctx.get(m[2] ? `${m[1]}_${m[2]}` : m[1]) ?? (m[1] === "I" ? { t: "identidad", k: identidad(1).filas[0][0] } : undefined) : undefined; };
  if (filas.length === 1 && filas[0].some((c) => nombrada(c)?.t === "matriz")) {
    const cosas = filas[0].map(nombrada), alto = altoDe((cosas.find((c) => c?.t === "matriz") as { m: Matriz }).m);
    const partes = cosas.map((c) => c?.t === "matriz" ? c.m : c?.t === "identidad" ? identidad(alto, c.k) : fallar({ tipo: "irregular" }));
    if (partes.some((p) => altoDe(p) !== alto)) return fallar({ tipo: "irregular" });
    const ancho = (ps: readonly Matriz[]): number => ps.reduce((s, p) => s + anchoDe(p), 0), izquierda = corte || (partes.length === 2 ? 1 : 0);
    if (alto > LADO_MAXIMO || ancho(partes) > 2 * LADO_MAXIMO) return fallar({ tipo: "tamano" });
    return { m: { filas: partes[0].filas.map((_, i) => partes.flatMap((p) => p.filas[i])), ...(izquierda ? { corte: ancho(partes.slice(0, izquierda)) } : {}) }, celdas: [], suelto: false, barras };
  }
  if (filas.length > LADO_MAXIMO || filas[0].length > (corte ? 2 * LADO_MAXIMO : LADO_MAXIMO)) return fallar({ tipo: "tamano" });
  const escalares = complejos(ctx);
  return {
    m: { filas: filas.map((f) => f.map((c) => valorDeEntrada(c.texto, escalares))), ...(corte && corte < filas[0].length ? { corte } : {}) },
    celdas: filas, barras, suelto: filas.every((f) => f.every((c) => /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(c.texto))),
  };
}

const MARCA = "§";
/** Saca las matrices escritas y deja en su lugar `§0§`, `§1§`… */
export function extraerLiterales(texto: string, ctx: Contexto): { readonly resto: string; readonly literales: readonly Literal[] } {
  const literales: Literal[] = [];
  let resto = "";
  const poner = (l: Literal): void => { literales.push(l); resto += `${MARCA}${literales.length - 1}${MARCA}`; };
  if (texto.includes(MARCA)) return fallar({ tipo: "ilegible" });
  for (let i = 0; i < texto.length;) {
    const e = ENTORNO.exec(texto.slice(i));
    if (e) {
      const cierre = `\\end{${e[1]}}`, fin = texto.indexOf(cierre, i);
      if (fin < 0) return fallar({ tipo: "ilegible" });
      poner(componer(celdasDeEntorno(texto, i + e[0].length, fin, e[1] === "array" ? e[2] : undefined), e[1] === "vmatrix", ctx));
      i = fin + cierre.length;
    } else if (texto[i] === "[" && !/\\sqrt\s*$/.test(texto.slice(0, i))) {
      let nivel = 0, fin = i;
      do { if (texto[fin] === "[") nivel++; else if (texto[fin] === "]") nivel--; fin++; } while (nivel > 0 && fin < texto.length);
      if (nivel > 0) return fallar({ tipo: "ilegible" });
      const dentro = texto.slice(i + 1, fin - 1);
      if (/^\s*\\begin\{/.test(dentro)) { const r = extraerLiterales(dentro.replace(/\\right\s*$/, ""), ctx); literales.push(...r.literales); resto += `(${r.resto.replace(/§(\d+)§/g, (_, k: string) => `${MARCA}${Number(k) + literales.length - r.literales.length}${MARCA}`)})`; }
      else poner(componer(celdasDeCorchetes(texto, i + 1, i + 1 + dentro.replace(/\\right\s*$/, "").length), false, ctx));
      i = fin;
    } else resto += texto[i++];
  }
  return { resto, literales };
}
