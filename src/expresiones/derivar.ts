import { type E, CER, NUM_E, UN, clave, contiene, div, fun, menos, neg, num, pot, prod, raiz, sum } from "./arbol";

/** Derivada respecto de `x`; `null` si no la tiene en forma elemental, como `n!`. */
export function derivar(e: E, x: string): E | null {
  if (!contiene(e, x)) return CER;
  switch (e.t) {
    case "num": return CER;
    case "sim": return UN;
    case "sum": { const ds = e.xs.map((y) => derivar(y, x)); return ds.includes(null) ? null : sum(...(ds as E[])); }
    case "prod": { const ds = e.xs.map((y) => derivar(y, x)); return ds.includes(null) ? null : sum(...ds.map((d, i) => prod(d!, ...e.xs.filter((_, j) => j !== i)))); }
    case "pot": {
      const db = derivar(e.b, x), de = derivar(e.e, x);
      if (!db || !de) return null;
      if (e.e.t === "num") return prod(e.e, pot(e.b, sum(e.e, num(-1))), db);
      const ln = clave(e.b) === clave(NUM_E) ? UN : fun("ln", e.b);
      return prod(e, contiene(e.b, x) ? sum(prod(de, ln), div(prod(e.e, db), e.b)) : prod(de, ln));
    }
  }
  const [u, b] = e.xs, d = derivar(u, x), c = (f: string): E => fun(f, u), dos = (y: E): E => pot(y, num(2));
  if (!d || (b && contiene(b, x))) return null;
  const f = ((): E | null => {
    switch (e.f) {
      case "ln": return div(UN, u);
      case "log": return div(UN, prod(u, fun("ln", b)));
      case "abs": return div(u, e);
      case "sin": return c("cos");
      case "cos": return neg(c("sin"));
      case "tan": return div(UN, dos(c("cos")));
      case "cot": return neg(div(UN, dos(c("sin"))));
      case "sec": return div(c("sin"), dos(c("cos")));
      case "csc": return neg(div(c("cos"), dos(c("sin"))));
      case "sinh": return c("cosh");
      case "cosh": return c("sinh");
      case "tanh": return div(UN, dos(c("cosh")));
      case "asin": return div(UN, raiz(menos(UN, dos(u))));
      case "acos": return neg(div(UN, raiz(menos(UN, dos(u)))));
      case "atan": return div(UN, sum(UN, dos(u)));
    }
    return null;
  })();
  return f && prod(f, d);
}
