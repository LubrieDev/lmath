// `x^y = 2` es `y = ln 2 / ln x`: muy lejos, seguir la curva pierde el trozo pegado a `x = 1`, y trazar una función no.

import { type E, contiene, div, esNum, fun, igualE, inv, leer, letrasDe, menos, neg, NoLegible, pot, prod, sum } from "../../expresiones/arbol";
import { recta, simple } from "../../expresiones/ceros";
import { latex } from "../../expresiones/escribir";
import { evaluar } from "../../expresiones/evaluar";
import { separarRestriccion } from "../parsing/restriccionDominio";

const solo = (e: E, letra: string): boolean => letrasDe(e).join() === letra;
const esPotencia = (e: E): e is E & { t: "pot" } => e.t === "pot" && letrasDe(e.e).length > 0 && letrasDe(e).length > 1;

/** La función `f(x)` en LaTeX, o `null`. Con 1 a la derecha no hay función: `x = 1` entera también cumple. */
export function exponenteDespejado(ecuacion: string): string | null {
  if (!ecuacion.includes("^")) return null;
  try {
    const { expr, restriccion, ilegible } = separarRestriccion(ecuacion), lados = expr.split("=");
    if (restriccion || ilegible || lados.length !== 2) return null;
    const [a, b] = lados.map((l) => leer(l).e), e = menos(a, b), ts = e.t === "sum" ? e.xs : [e];
    const con = ts.flatMap((t) => { const p = (t.t === "prod" ? t.xs : [t]).find(esPotencia); return p ? [{ t, p }] : []; });
    if (con.length !== 1) return null;
    const [{ t, p }] = con, k = prod(...(t.t === "prod" ? t.xs : [t]).filter((x) => x !== p)), resto = sum(...ts.filter((x) => x !== t));
    if (letrasDe(k).length || letrasDe(resto).length) return null;
    const c = simple(div(neg(resto), k));
    if (!(evaluar(c) > 0) || esNum(c, 1)) return null;
    if (solo(p.b, "x")) {
      const r = recta(p.e, "y");
      return r && !contiene(r.a, "y") && !contiene(r.b, "y") ? latex(div(menos(div(fun("ln", c), fun("ln", p.b)), r.b), r.a)) : null;
    }
    return p.b.t === "sim" && p.b.s === "y" && solo(p.e, "x") && !igualE(p.e, p.b) ? latex(pot(c, inv(p.e))) : null;
  } catch (e) {
    if (e instanceof NoLegible) return null;
    throw e;
  }
}
