import { compilarFuncion } from "../algebra/evaluador";
import { polinomioTaylor } from "./taylor";
import { mismaConstante } from "../expresiones/constantes";
import { derivarExpr } from "./derivar";
import { imagenExacta, poner } from "./puntoExacto";
import { reconocerValor, valorLatex, type ValorCerrado } from "./valorExacto";

export interface Tangente { readonly a: number; readonly fa: number; readonly pendiente: number; readonly ecuacion: string;
  /** Si se demuestra que los números de `ecuacion` son los de la tangente y no decimales cercanos. */
  readonly exacta: boolean }

/** `m·x + b` en LaTeX. */
export function rectaLatex(m: ValorCerrado, b: ValorCerrado): string {
  const mt = valorLatex(m), bt = valorLatex(b);
  if (m.valor === 0) return bt;
  const x = mt === "1" ? "x" : mt === "-1" ? "-x" : `${mt}\\,x`;
  return b.valor === 0 ? x : bt.startsWith("-") ? `${x}${bt}` : `${x}+${bt}`;
}

/** La tangente a `y = expr` en `a`, o `null` si f no es derivable ahí. */
export function tangenteEn(expr: string, a: number): Tangente | null {
  const T = polinomioTaylor(expr, "x", a, 1);
  let fa: number, pendiente: number;
  if (T) [fa, pendiente] = T.coeficientes.map((c) => c.valor);
  else {
    const compilada = compilarFuncion(expr, "x"), h = 1e-5 * Math.max(1, Math.abs(a));
    const f = (x: number): number => { const v = compilada(x); return typeof v === "number" ? v : NaN; };
    const centro = f(a), mi = (centro - f(a - h)) / h, md = (f(a + h) - centro) / h;
    // Con una tangente vertical los dos lados coinciden, pero la pendiente crece al acercarse.
    const lejos = (f(a + 10 * h) - f(a - 10 * h)) / (20 * h), margen = 1e-3 * Math.max(1, Math.abs(mi));
    if (!Number.isFinite(mi + md) || Math.abs(mi - md) > margen || Math.abs((mi + md) / 2 - lejos) > margen) return null;
    fa = centro; pendiente = Number(((mi + md) / 2).toPrecision(8));
  }
  const b = fa - pendiente * a;
  const m = reconocerValor(pendiente), corte = Math.abs(b) < 1e-13 * Math.max(Math.abs(fa), 1) ? { valor: 0, tex: "0" } : reconocerValor(b);
  return { a, fa, pendiente, ecuacion: rectaLatex(m, corte), get exacta() { return demostrada(expr, a, m.tex, corte.tex); } };
}

function demostrada(expr: string, a: number, pendiente: string | null, corte: string | null): boolean {
  const en = reconocerValor(a).tex, derivada = derivarExpr(expr);
  if (en === null || pendiente === null || corte === null || derivada === null) return false;
  if (imagenExacta(derivada, en) !== pendiente) return false;
  const [m, b, x] = [pendiente, corte, en].map((tex) => poner("x", tex));
  return mismaConstante(`(${poner(expr, en)}) - ${m} * ${x}`, b);
}
