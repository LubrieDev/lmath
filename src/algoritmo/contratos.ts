import { CODIGOS_FALLA, type CodigoFalla } from "../lenguaje/fallas";

export type Resultado =
  | { readonly falla: CodigoFalla; readonly dato: string }
  | { readonly tipo: "num" | "texto" | "logico" | "lista" | "vacio"; readonly tex: string; readonly texto: string; readonly aprox?: { readonly tex: string; readonly texto: string } };
export interface Renglon {
  readonly t: "entrada" | "formula" | "funcion" | "comprueba" | "mala";
  readonly linea: number;
  /** Lo escrito como fórmula; en una entrada o una línea que no se entiende, tal cual. */
  readonly tex: string;
  readonly nombre: string;
  readonly rotulo: string;
  readonly r: Resultado | null;
}
export interface CeldaVista { readonly col: number; readonly fila: number; readonly contenido: string; readonly r: Resultado }
export interface Paso { readonly linea: number; readonly nombre: string; readonly r: Resultado | null }
export interface VistaAlgoritmo {
  readonly titulo: string;
  readonly renglones: readonly Renglon[];
  readonly celdas: readonly CeldaVista[];
  /** `null`: ese punto no se puede dibujar. */
  readonly graficas: readonly (readonly (readonly (readonly [number, number] | null)[])[])[];
  readonly ejecucion: { readonly desde: number; readonly hasta: number; readonly pasos: readonly Paso[]; readonly total: number; readonly fin: "fin" | "parada" | "falla" } | null;
  readonly sobran: boolean;
}

const texto = (v: unknown): boolean => typeof v === "string" && v.length <= 32768;
const natural = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0;
const objeto = (v: unknown): Record<string, unknown> | null => v && typeof v === "object" ? v as Record<string, unknown> : null;
const lista = (v: unknown, cada: (x: unknown) => boolean, maximo = 20000): boolean => Array.isArray(v) && v.length <= maximo && v.every(cada);
function esResultado(v: unknown): boolean {
  const r = objeto(v);
  if (!r) return false;
  if ("falla" in r) return (CODIGOS_FALLA as readonly unknown[]).includes(r.falla) && texto(r.dato);
  const a = objeto(r.aprox);
  return ["num", "texto", "logico", "lista", "vacio"].includes(r.tipo as string) && texto(r.tex) && texto(r.texto) && (r.aprox === undefined || (!!a && texto(a.tex) && texto(a.texto)));
}
export function esVistaAlgoritmo(v: unknown): v is VistaAlgoritmo {
  const w = objeto(v), e = objeto(w?.ejecucion);
  return !!w && texto(w.titulo) && typeof w.sobran === "boolean"
    && lista(w.renglones, (x) => { const r = objeto(x); return !!r && ["entrada", "formula", "funcion", "comprueba", "mala"].includes(r.t as string) && natural(r.linea) && texto(r.tex) && texto(r.nombre) && texto(r.rotulo) && (r.r === null || esResultado(r.r)); })
    && lista(w.celdas, (x) => { const c = objeto(x); return !!c && natural(c.col) && natural(c.fila) && texto(c.contenido) && esResultado(c.r); })
    && lista(w.graficas, (g) => lista(g, (s) => lista(s, (p) => p === null || (Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && Number.isFinite(n))))))
    && (w.ejecucion === null || (!!e && natural(e.desde) && natural(e.hasta) && natural(e.total) && ["fin", "parada", "falla"].includes(e.fin as string)
      && lista(e.pasos, (x) => { const p = objeto(x); return !!p && natural(p.linea) && texto(p.nombre) && (p.r === null || esResultado(p.r)); })));
}
