import type { Expresion } from "../nucleo/expresion";
import type { Racional } from "../../math/racional";
import { potenciaRacionalExacta, raizRacional } from "../../math/simbolico/aritmeticaConstante";
import { type RecursosExactos, FalloProveedor, bits } from "../transformar/exactos/recursos";

/** Evaluate the original own AST, before any cancellation/zero folding. Every
 * operand must itself be an admitted defined rational. No interval/float test. */
export function constanteRacionalConRecursos(expresion: Expresion, r: RecursosExactos): Racional {
  let nodos = 0;
  const fuera = (): never => { throw new FalloProveedor("no-soportado", "constante fuera del fragmento racional real exacto"); };
  const aceptar = (q: Racional | null): Racional => q === null ? fuera() : r.entrada(q);
  const paso = () => r.paso();
  const comprobar = (base: bigint, k: number) => r.comprobarBits(bits(base) * k);
  const control = { comprobar, producto: (a: Racional, b: Racional) => r.producto(a, b) };
  function visitar(e: Expresion, profundidad: number): Racional {
    r.paso();
    if (++nodos > r.p.nodos) r.limite("nodos");
    if (profundidad > r.p.profundidad) r.limite("profundidad");
    const h = (e: Expresion) => visitar(e, profundidad + 1);
    switch (e.clase) {
      case "literal": return e.numero.clase === "racional" ? r.entrada(e.numero.valor) : fuera();
      case "suma": case "producto": {
        const hijos = e.clase === "suma" ? e.sumandos : e.factores;
        let q = r.racional(e.clase === "suma" ? 0n : 1n);
        for (const hijo of hijos) {
          const v = h(hijo);
          q = e.clase === "suma" ? r.suma(q, v) : r.producto(q, v);
        }
        return q;
      }
      case "potencia": return aceptar(potenciaRacionalExacta(h(e.base), h(e.exponente), paso, control));
      case "aplicacion": {
        // This is deliberately the historical rational grammar, not a numerical
        // recognition of transcendental values or irrational cancellation.
        const { funcion: f, args } = e;
        if ((f === "sqrt" || f === "cbrt" || f === "abs") && args.length === 1) {
          const a = h(args[0]);
          if (f === "abs") return r.racional(a.n < 0n ? -a.n : a.n, a.d);
          return aceptar(raizRacional(a, f === "sqrt" ? 2 : 3, paso, comprobar));
        }
        if (f === "nthRoot" && args.length === 2) {
          const a = h(args[0]), k = h(args[1]);
          if (k.d !== 1n || k.n < 1n || k.n > 64n) return fuera();
          return aceptar(raizRacional(a, Number(k.n), paso, comprobar));
        }
        if (f === "potenciaReal" && args.length === 2) {
          const a = h(args[0]), k = h(args[1]);
          if (a.n < 0n && k.d !== 1n) return fuera();
          return aceptar(potenciaRacionalExacta(a, k, paso, control));
        }
        return fuera();
      }
      default: return fuera();
    }
  }
  return visitar(expresion, 1);
}
