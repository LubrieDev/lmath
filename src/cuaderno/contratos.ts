import type { Descartada } from "../expresiones/ecuacion";
import { REGLAS_ALGEBRA } from "../expresiones/pasos";
import { REGLAS_ECUACION, type ReglaEcuacion } from "../expresiones/pasosEcuacion";
import { ACCIONES, type Accion, type FallaLectura } from "./lineas";

export const REGLAS_CUADERNO: readonly ReglaEcuacion[] = [...REGLAS_ECUACION, ...REGLAS_ALGEBRA];
export const NOTAS = [
  "irreducible", "irreducibleReales", "incompleta", "sinFormaExacta", "noAplica", "sinDemostrar", "sinRadicales", "formulaLarga", "puedeFaltar", "ventana",
  "igual", "vacia", "ninguna", "ningunaPedida", "todas", "todosLosNumeros", "masComplejas", "noSe", "demostrada", "falsa", "dominiosDistintos",
] as const;
export type NotaTarjeta = typeof NOTAS[number];
export const MOTIVOS = ["noExiste", "noCumple", "fuera"] as const;

/** Todo es texto: la tarjeta se calcula en el worker y cruza entre hilos. */
export interface PasoTarjeta { readonly regla: ReglaEcuacion; readonly tex: string; readonly dato?: string }
export interface SolucionTarjeta { readonly tex: string; readonly condiciones: readonly string[]; /** El valor en decimales, si el escrito es exacto y no es ya un número entero. */ readonly aprox?: string }
export interface DescartadaTarjeta { readonly tex: string; readonly motivo: Descartada["motivo"]; /** `1 \ne -1` */ readonly prueba?: string }
export interface Dibujo { readonly modo: "graph" | "system"; readonly source: string }
export interface Tarjeta {
  readonly clase: "expresion" | "ecuacion";
  readonly accion: Accion;
  /** La letra con la que se trabaja, como la nombra el álgebra. */
  readonly letra: string | null;
  readonly escrita: string;
  /** Lo que sale de una expresión; `null` si es una ecuación o si nada cambia. */
  readonly resultado: string | null;
  readonly soluciones: readonly SolucionTarjeta[];
  readonly descartadas: readonly DescartadaTarjeta[];
  readonly complejas: readonly string[];
  readonly condiciones: readonly string[];
  readonly notas: readonly NotaTarjeta[];
  /** Hasta dónde se buscó, para la nota `ventana`. */
  readonly ventana: readonly [string, string] | null;
  readonly ejemplo: { readonly valores: string; readonly prueba: string } | null;
  readonly pasos: readonly PasoTarjeta[];
  /** Las demás acciones que dan algo distinto. */
  readonly otras: readonly Accion[];
  /** Las letras que se pueden despejar, escritas en LaTeX. */
  readonly letras: readonly { readonly nombre: string; readonly tex: string }[];
  readonly copia: string;
  readonly dibujo: Dibujo | null;
}
export type FallaTarjeta = FallaLectura | { readonly tipo: "ilegible" | "desigualdad" | "pideIgualdad" | "pideExpresion" | "variasIgualdades" } | { readonly tipo: "restriccion"; readonly palabra: string };
export type Calculada = { readonly tarjeta: Tarjeta } | { readonly falla: FallaTarjeta };
const FALLAS: readonly FallaTarjeta["tipo"][] = ["desconocida", "letra", "sinExpresion", "ilegible", "desigualdad", "pideIgualdad", "pideExpresion", "variasIgualdades", "restriccion"];

type Registro = Record<string, unknown>;
const esRegistro = (v: unknown): v is Registro => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const texto = (v: unknown): v is string => typeof v === "string" && v.length <= 32768;
const quiza = (v: unknown): boolean => v === undefined || texto(v);
const nuloO = (f: (v: unknown) => boolean) => (v: unknown): boolean => v === null || f(v);
const lista = (v: unknown, f: (x: unknown) => boolean, max = 1024): boolean => Array.isArray(v) && v.length <= max && v.every(f);
const una = (xs: readonly string[]) => (v: unknown): boolean => typeof v === "string" && xs.includes(v);
/** Lo que llega del worker, antes de pintarlo. */
export function esCalculada(v: unknown): v is Calculada {
  if (!esRegistro(v)) return false;
  if (v.falla !== undefined) return esRegistro(v.falla) && una(FALLAS)(v.falla.tipo) && quiza(v.falla.palabra);
  const t = v.tarjeta;
  return esRegistro(t) && una(["expresion", "ecuacion"])(t.clase) && una(ACCIONES)(t.accion) && nuloO(texto)(t.letra) && texto(t.escrita) && nuloO(texto)(t.resultado) && texto(t.copia) &&
    lista(t.soluciones, (s) => esRegistro(s) && texto(s.tex) && lista(s.condiciones, texto) && quiza(s.aprox)) &&
    lista(t.descartadas, (d) => esRegistro(d) && texto(d.tex) && una(MOTIVOS)(d.motivo) && quiza(d.prueba)) &&
    lista(t.complejas, texto) && lista(t.condiciones, texto) && lista(t.notas, una(NOTAS)) && nuloO((w) => lista(w, texto, 2) && (w as unknown[]).length === 2)(t.ventana) &&
    nuloO((e) => esRegistro(e) && texto(e.valores) && texto(e.prueba))(t.ejemplo) && lista(t.pasos, (p) => esRegistro(p) && una(REGLAS_CUADERNO)(p.regla) && texto(p.tex) && quiza(p.dato)) &&
    lista(t.otras, una(ACCIONES)) && lista(t.letras, (l) => esRegistro(l) && texto(l.nombre) && texto(l.tex)) &&
    nuloO((d) => esRegistro(d) && una(["graph", "system"])(d.modo) && texto(d.source))(t.dibujo);
}
