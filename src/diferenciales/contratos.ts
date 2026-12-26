export const TIPOS_EDO = ["directa", "separable", "lineal", "bernoulli", "homogenea", "exacta", "factor", "riccati", "sustitucion", "constantes", "euler", "segundo", "sistemaLineal", "sistema", "desconocida"] as const;
export type TipoEdo = typeof TIPOS_EDO[number];
export const REGLAS_EDO = ["despejar", "separar", "integrar", "despejarY", "factorIntegrante", "multiplicar", "cambio", "queda", "deshacer", "comprobarExacta", "potencial", "derivarPotencial", "particularConocida", "caracteristica", "homogenea", "particular", "variacion", "general", "condiciones", "solucion", "matriz", "valoresPropios", "equilibrio"] as const;
export type ReglaEdo = typeof REGLAS_EDO[number];
/** `estable` quiere decir asintóticamente estable. */
export const CLASES_EDO = ["estable", "inestable", "semiestable", "nodoEstable", "nodoInestable", "silla", "focoEstable", "focoInestable", "centro", "degenerado", "sinDecidir"] as const;
export type ClaseEquilibrio = typeof CLASES_EDO[number];
export const NOTAS_EDO = ["sinPrimitiva", "implicita", "sinMetodo", "equilibriosParciales", "rectaEquilibrios", "sinUnicidad", "fueraDominio", "sinSolucion", "infinitas", "soloNumerica"] as const;
export type NotaEdo = typeof NOTAS_EDO[number];

export interface PasoEdo { readonly regla: ReglaEdo; readonly tex: string }
export interface Equilibrio { readonly tex: string; readonly en: readonly number[]; readonly clase: ClaseEquilibrio }
/** Lo que se sabe de la solución que pasa por unas condiciones. */
export interface Particular { readonly tex: string | null; readonly nota: NotaEdo | null; /** `y'` en el primer punto, si las condiciones están en dos. */ readonly pendiente: number | null }
export interface VistaEdo {
  readonly tipo: TipoEdo;
  /** `y = …`, una por rama, o la relación que cumplen `x` e `y`. */
  readonly general: readonly string[];
  /** Soluciones que la general no recoge. */
  readonly singulares: readonly string[];
  /** Lo que se supuso distinto de cero. */
  readonly noNulo: string | null;
  readonly particulares: readonly Particular[];
  readonly equilibrios: readonly Equilibrio[];
  readonly valoresPropios: readonly string[];
  readonly pasos: readonly PasoEdo[];
  readonly notas: readonly NotaEdo[];
}
const texto = (x: unknown): x is string => typeof x === "string" && x.length <= 32768;
const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const una = (xs: readonly unknown[], v: unknown): boolean => xs.includes(v);
const lista = (x: unknown, vale: (v: unknown) => boolean): boolean => Array.isArray(x) && x.length <= 512 && x.every(vale);
export const esEquilibrio = (e: unknown): e is Equilibrio => objeto(e) && texto(e.tex) && lista(e.en, (n) => typeof n === "number") && una(CLASES_EDO, e.clase);
export const esNotaEdo = (n: unknown): n is NotaEdo => una(NOTAS_EDO, n);
export function esVistaEdo(v: unknown): v is VistaEdo {
  return objeto(v) && una(TIPOS_EDO, v.tipo) && lista(v.general, texto) && lista(v.singulares, texto) && (v.noNulo === null || texto(v.noNulo)) && lista(v.valoresPropios, texto)
    && lista(v.particulares, (p) => objeto(p) && (p.tex === null || texto(p.tex)) && (p.nota === null || una(NOTAS_EDO, p.nota)) && (p.pendiente === null || typeof p.pendiente === "number"))
    && lista(v.equilibrios, esEquilibrio)
    && lista(v.pasos, (p) => objeto(p) && una(REGLAS_EDO, p.regla) && texto(p.tex)) && lista(v.notas, esNotaEdo);
}
