import { racionalCercano, reconocerValor, racionalLatex } from "./valorExacto";
import { desarrollar, coeficientesTaylor, limiteDe } from "./serieLocal";
import { type Racional, rac, aNumero } from "../math/racional";

export const GRADO_MAXIMO = 10;

export interface Coeficiente { readonly valor: number; readonly exacto: Racional | null; readonly tex: string | null }

export interface PolinomioTaylor {
  /** De grado 0 a n: cₖ de (x − a)ᵏ. */
  readonly coeficientes: readonly Coeficiente[];
  /** El primer término no nulo que se deja fuera, si está dentro de lo calculado. */
  readonly siguiente: { readonly grado: number; readonly coeficiente: Coeficiente } | null;
}

/** La derivada k-ésima suele ser un racional pequeño aunque cₖ = f⁽ᵏ⁾(a)/k! no lo parezca. */
function coeficiente(valor: number, k: number): Coeficiente {
  if (valor === 0) return { valor, exacto: rac(0n), tex: "0" };
  let factorial = 1n;
  for (let i = 2n; i <= BigInt(k); i++) factorial *= i;
  const directo = racionalCercano(valor);
  const derivada = directo ? null : racionalCercano(valor * Number(factorial), 4096);
  const exacto = directo ?? (derivada && rac(derivada.n, derivada.d * factorial));
  if (exacto) return { valor: aNumero(exacto), exacto, tex: racionalLatex(exacto) };
  return { valor, exacto: null, tex: reconocerValor(valor).tex };
}

/** `null` si f no tiene desarrollo de potencias enteras en `a`, igual por los dos lados. */
export function polinomioTaylor(expr: string, variable: string, a: number, grado: number): PolinomioTaylor | null {
  try {
    const margen = grado + 4;
    const lado = (s: 1 | -1): number[] | null => {
      const d = desarrollar(expr, variable, { a, lado: s });
      return limiteDe(d).tipo === "finito" ? coeficientesTaylor(d, margen) : null;
    };
    const c = lado(1), otro = lado(-1);
    if (!c || !otro) return null;
    const escala = Math.max(...c.map(Math.abs));
    if (c.some((v, k) => Math.abs(v - otro[k] * (k % 2 ? -1 : 1)) > 1e-9 * escala)) return null;
    const todos = c.map(coeficiente);
    const i = todos.findIndex((x, k) => k > grado && x.valor !== 0);
    return {
      coeficientes: todos.slice(0, grado + 1),
      siguiente: i < 0 ? null : { grado: i, coeficiente: todos[i] },
    };
  } catch { return null; }
}
