// La función sobre la que trabajan las herramientas del menú, y cómo escribir otra a partir de ella.
// Toda fórmula nueva se vuelve a leer con el mismo analizador del bloque y se compara, punto a
// punto, con lo que debía valer: si no coincide, no se escribe.

import { evaluarConstante, exprALatex } from "../../CAS/api-legado";
import { extraerIntegral, nombresReservadosIntegral } from "../../CAS/api";
import { separarDirectivas } from "../../engine/parsing/directivas";
import { leerDesigualdad } from "../../engine/parsing/desigualdad";
import { dividirEcuaciones } from "../../engine/parsing/dividirEcuaciones";
import { separarEstilosLinea } from "../../engine/parsing/estiloLinea";
import { separarLimitesVista } from "../../engine/parsing/limitesVista";
import { leerFuncionTaylor, leerLimite, normalizar, sinDefinicion } from "../../engine/parsing/operadorCalculo";
import { leerFormaDeclaracion } from "../../engine/parsing/formaDeclaracion";
import { partirRango, separarParametros, sustituirParametros, type Parametro } from "../../engine/parsing/parametros";
import { separarRestriccion } from "../../engine/parsing/restriccionDominio";
import { curvaExplicita, type CurvaExplicita } from "../../solver/puntosCurva";
import { reconocerValor, valorLatex } from "../../solver/valorExacto";
import { exprExplicita } from "../analysis/clasificacion";
import { incorporarDatos } from "../analysis/datosPlano";
import { ecuacionesDe } from "../edicionFuente";
import { reservadosCalculo } from "../analysis/calculo";

export interface FuncionBloque {
  /** El lado derecho, tal como está escrito. */
  readonly tex: string;
  readonly expr: string;
  /** Lo mismo con los parámetros sustituidos por su valor. */
  readonly exprValor: string;
  readonly curva: CurvaExplicita;
  readonly acotada: boolean;
  readonly poner: (s: string) => string;
  readonly parametros: readonly { readonly parametro: Parametro; readonly linea: string }[];
}

const conDatos = (source: string) =>
  incorporarDatos(separarDirectivas(separarLimitesVista(source, null).source), (s) => ecuacionesDe(s).length > 0);

const curvaPropia = (source: string): string | null => dividirEcuaciones(source).find((l) => !leerDesigualdad(l)) ?? null;

/** Las curvas de un _graph con el número que les da `@n`: la del bloque y las de `plot:`. */
export function curvasEscritas(source: string): readonly string[] {
  const { source: limpio, directivas } = conDatos(source);
  return [curvaPropia(separarEstilosLinea(separarParametros(limpio).source).source) ?? "", ...directivas.trazos.map(({ ecuacion }) => ecuacion)];
}

function funcionEscrita(modo: string, source: string): string | null {
  if (modo === "graph") return curvaPropia(source);
  if (modo === "derivate") {
    const primera = source.split(/\r?\n/).find((l) => l.trim() !== "")?.trim() ?? "";
    return primera.replace(/^\\frac\s*\{\s*d\s*\}\s*\{\s*d\s*x\s*\}\s*/, "") || null;
  }
  if (modo === "integral") return extraerIntegral(source)?.integrando ?? null;
  if (modo === "limit") {
    const l = leerLimite(source);
    return l && l.variable === "x" ? l.expresion : null;
  }
  return modo === "taylor" ? leerFuncionTaylor(source) : null;
}

const reservadosDe = (modo: string, source: string): ReadonlySet<string> | undefined =>
  modo === "integral" ? nombresReservadosIntegral(source) : modo === "derivate" ? new Set(["x", "y"])
    : modo === "limit" || modo === "taylor" || modo === "sum" ? reservadosCalculo(modo, source) : undefined;

export function ponerParametros(modo: string, source: string): (s: string) => string {
  const { parametros } = separarParametros(source, reservadosDe(modo, source));
  return (s) => sustituirParametros(s, parametros);
}

/** `null` si el bloque, o la curva que se pide de él, no trata de una función explícita de x. */
export function leerFuncion(modo: string, source: string, numero = 1): FuncionBloque | null {
  try {
    const { source: limpio, directivas } = conDatos(source);
    const reservados = reservadosDe(modo, limpio);
    const { parametros, source: cuerpo } = separarParametros(limpio, reservados);
    const escrita = numero > 1 ? directivas.trazos[numero - 2]?.ecuacion : funcionEscrita(modo, separarEstilosLinea(cuerpo).source);
    if (!escrita) return null;
    const { expr: sinDominio, restriccion } = separarRestriccion(escrita);
    let tex = sinDefinicion(sinDominio);
    if (/=\s*y\s*$/.test(tex)) tex = tex.replace(/=\s*y\s*$/, "").trim();
    const poner = (s: string): string => sustituirParametros(s, parametros);
    const exprValor = exprExplicita([poner(`y = ${tex}`)], false);
    const curva = exprValor === null ? null : curvaExplicita(exprValor, restriccion);
    if (!curva || exprValor === null) return null;
    const lineas = limpio.split(/\r?\n/);
    return {
      tex, expr: normalizar(tex), exprValor, curva, acotada: restriccion !== null, poner,
      parametros: parametros.map((parametro) => ({
        parametro, linea: [...lineas].reverse().find((l) => leerFormaDeclaracion(partirRango(l).declaracion, reservados)?.nombre === parametro.nombre) ?? "",
      })),
    };
  } catch { return null; }
}

/** Las declaraciones de los parámetros que usa un texto, para llevarlas a otro bloque. */
export function declaracionesDe(f: FuncionBloque, texto: string): string[] {
  const lineas: string[] = [];
  let usado = texto;
  // De abajo arriba: un parámetro solo puede salir de los que tiene encima.
  for (const { parametro, linea } of [...f.parametros].reverse()) {
    if (!linea || sustituirParametros(usado, [parametro]) === usado) continue;
    lineas.unshift(linea.trim());
    if (parametro.depende) usado += `\n${linea.slice(linea.indexOf("=") + 1)}`;
  }
  return lineas;
}

export function valorDe(texto: string, poner: (s: string) => string): number | null {
  const v = evaluarConstante(poner(texto));
  return v !== null && Number.isFinite(v) ? v : null;
}

export const enVariable = (expr: string, por: string): string => expr.replace(/\bx\b/g, `(${por})`);

const MUESTRAS = 61;
type Real = (x: number) => number;

function compilarTex(tex: string, poner: (s: string) => string): Real | null {
  try {
    const expr = exprExplicita([poner(`y = ${tex}`)], false);
    return expr === null ? null : curvaExplicita(expr, null)?.f ?? null;
  } catch { return null; }
}

const muestras = ([a, b]: readonly [number, number]): number[] =>
  Array.from({ length: MUESTRAS }, (_, i) => a + (b - a) * (i + 0.3719) / MUESTRAS);

/** El tramo donde `f` tiene valor, si es uno solo y no llega a los dos bordes: `{x \geq 0}`. */
function tramoDefinido(f: Real, xs: readonly number[]): string | null {
  const ok = xs.map((x) => Number.isFinite(f(x)));
  const i = ok.indexOf(true), j = ok.lastIndexOf(true);
  if (i < 0 || ok.slice(i, j + 1).includes(false)) return null;
  const borde = (dentro: number, fuera: number): string => {
    for (let k = 0; k < 60; k++) { const m = (dentro + fuera) / 2; if (Number.isFinite(f(m))) dentro = m; else fuera = m; }
    return valorLatex(reconocerValor(Math.abs(dentro) < 1e-12 ? 0 : Number(dentro.toPrecision(12))));
  };
  const a = i > 0 ? borde(xs[i], xs[i - 1]) : null, b = j < xs.length - 1 ? borde(xs[j], xs[j + 1]) : null;
  return a && b ? `{${a} \\leq x \\leq ${b}}` : a ? `{x \\geq ${a}}` : b ? `{x \\leq ${b}}` : null;
}

/** La primera fórmula que vale lo que `objetivo`, con el dominio que le falte. */
export function escribirFuncion(
  candidatas: readonly (string | null)[], objetivo: Real, poner: (s: string) => string,
  dominio: readonly [number, number], comparar: (g: Real) => Real = (g) => g,
): string | null {
  const xs = muestras(dominio), reales = xs.filter((x) => Number.isFinite(objetivo(x)));
  if (reales.length < 4) return null;
  for (const tex of candidatas) {
    if (!tex) continue;
    const g = compilarTex(tex, poner);
    if (!g) continue;
    const h = comparar(g);
    if (!reales.every((x) => Math.abs(h(x) - objetivo(x)) <= 1e-5 * Math.max(1, Math.abs(objetivo(x))))) continue;
    if (xs.every((x) => Number.isFinite(objetivo(x)) || !Number.isFinite(g(x)))) return tex;
    const tramo = tramoDefinido(objetivo, xs);
    if (tramo) return `${tex} ${tramo}`;
  }
  return null;
}

export const enLatex = (expr: string | null): string | null => {
  if (expr === null) return null;
  try { return exprALatex(expr).replace(/^- /, "-") || null; } catch { return null; }
};
