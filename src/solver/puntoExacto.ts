import { parse } from "mathjs";
import { compilarFuncion } from "../algebra/evaluador";
import { normalizarEntrada } from "../algebra/parser";
import { mismaConstante } from "../expresiones/constantes";
import { puntoALatex } from "../engine/analysis/formatoNumero";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { variablesLibresDe } from "../math/dominio";
import { ecuacionAPolinomio } from "../math/extraer";
import { gradoY } from "../math/polinomio2";
import { raicesConForma } from "../math/simbolico/raicesSimbolicas";
import { evaluarExacto } from "../math/simbolico/polinomioExacto";
import { aLatexE, aNumeroE, cocienteE, type ValorExacto } from "../math/simbolico/valorExacto";
import { RANGO_X, type Vertice } from "./analisis";
import { derivarExpr } from "./derivar";
import { afinarExtremo, curvaExplicita } from "./puntosCurva";
import { reconocerValor } from "./valorExacto";

const CERCA = 1e-6;
/** Separación de las muestras con las que `analizarFuncion` busca los extremos. */
const PASO = (RANGO_X.max - RANGO_X.min) / RANGO_X.pasos;
const CACHE = new Map<string, string>();

const escribir = (tex: string): string => `(${insertarProductoImplicito(normalizarEntrada(tex))})`;
export const poner = (expr: string, tex: string): string => expr.replace(/\bx\b/g, escribir(tex));
const numero = (expr: string): ((x: number) => number) => { const f = compilarFuncion(expr, "x"); return (x) => { const v: unknown = f(x); return typeof v === "number" ? v : NaN; }; };

/** Si se demuestra que la constante `expr` vale lo que dice `tex`. */
export const valeExactamente = (expr: string, tex: string): boolean => mismaConstante(expr, escribir(tex));

const enX = (ecuacion: string): ReturnType<typeof ecuacionAPolinomio> => {
  const q = ecuacionAPolinomio(ecuacion);
  return q && gradoY(q.p) === 0 && gradoY(q.denominador) === 0 ? q : null;
};

/** Donde puede haber un extremo: los ceros de la derivada y los de lo que va dentro de un valor absoluto. */
function condiciones(expr: string): string[] {
  const salen: string[] = [], df = derivarExpr(expr);
  if (df !== null) salen.push(df);
  try {
    parse(expr).traverse((n) => {
      const { type, fn, args } = n as unknown as { type: string; fn?: { name?: string }; args?: readonly unknown[] };
      if (type === "FunctionNode" && fn?.name === "abs" && args?.length === 1) salen.push(String(args[0]));
    });
  } catch { /* Sin árbol quedan los ceros de la derivada. */ }
  return salen.filter((c) => variablesLibresDe(c).join() === "x");
}

function extremoExacto(expr: string, x: number): { tex: string; valor: ValorExacto | null } | null {
  for (const condicion of condiciones(expr)) {
    const q = enX(`${condicion} = 0`);
    if (q) {
      const raiz = raicesConForma(q.p[0]).find((r) => Math.abs(r.raiz.valor - x) <= CERCA * Math.max(1, Math.abs(x)));
      if (raiz?.exacto) return { tex: aLatexE(raiz.exacto), valor: raiz.exacto };
      continue;
    }
    const { tex } = reconocerValor(x);
    if (tex !== null && valeExactamente(poner(condicion, tex), "0")) return { tex, valor: null };
  }
  return null;
}

export const abscisaExacta = (expr: string, x: number): string | null => extremoExacto(expr, x)?.tex ?? null;

/** `f(x)` en forma cerrada; `null` si no se puede demostrar ninguna. */
export function imagenExacta(expr: string, x: string, valor: ValorExacto | null = null): string | null {
  if (valor) {
    const q = enX(`${expr} = 0`), n = q && evaluarExacto(q.p[0], valor), d = q && evaluarExacto(q.denominador[0], valor);
    const v = n && d && aNumeroE(d) !== 0 ? cocienteE(n, d) : null;
    if (v) return aLatexE(v);
  }
  const puesta = poner(expr, x), v = numero(puesta)(0), { tex } = reconocerValor(Math.abs(v) < 1e-14 ? 0 : v);
  return tex !== null && Number.isFinite(v) && valeExactamente(puesta, tex) ? tex : null;
}

/** El extremo de `y = expr` que está cerca de `v`: `(1/6, −1/36)`, o `≈` con sus decimales si no se demuestra. */
export function extremoLatex(expr: string, v: Vertice): string {
  const clave = `${expr}\u0000${v.tipo}${v.x}`, guardado = CACHE.get(clave);
  if (guardado !== undefined) return guardado;
  const curva = curvaExplicita(expr, null), fino = curva ? afinarExtremo(curva, v, PASO, 1) : v;
  const p = extremoExacto(expr, fino.x), y = p && imagenExacta(expr, p.tex, p.valor);
  const sale = p && y ? `\\left(${p.tex},\\ ${y}\\right)` : `\\approx ${puntoALatex(fino.x, fino.y)}`;
  if (CACHE.size >= 256) CACHE.clear();
  CACHE.set(clave, sale);
  return sale;
}
