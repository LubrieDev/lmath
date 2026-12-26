import { type E, NoLegible, contiene, leer, menos, num, poner } from "./arbol";
import { simple } from "./ceros";
import { resolver } from "./ecuacion";
import { latex } from "./escribir";

/** Alturas sin nada de particular, una a cada lado del eje. */
const ALTURAS = [num(7, 5), num(-13, 11)];

/**
 * Las rectas `x = c` que cumplen la ecuación enteras, como `x = 0` en `|xy| = x`. Despejar la `y` las pierde, porque
 * divide entre algo que ahí vale cero. `null`: puede haber alguna que no se sabe escribir.
 */
export function verticalesDe(ecuacion: string): string[] | null {
  const lados = ecuacion.split("=");
  if (lados.length !== 2) return [];
  try {
    const [a, b] = lados.map((l) => leer(l).e), e: E = menos(a, b), salen = new Set<string>();
    if (!contiene(e, "x") || !contiene(e, "y")) return [];
    for (const h of ALTURAS) {
      const r = resolver(`${latex(poner(a, "y", h))}=${latex(poner(b, "y", h))}`, { letra: "x", conPasos: false });
      for (const { v, periodo } of r.soluciones) {
        if (!v || contiene(v, "x") || !esNula(simple(poner(e, "x", v)))) continue;
        if (periodo) return null;
        salen.add(latex(v));
      }
    }
    return [...salen];
  } catch (x) {
    if (x instanceof NoLegible) return [];
    throw x;
  }
}
const esNula = (e: E): boolean => e.t === "num" && e.v.n === 0n;
