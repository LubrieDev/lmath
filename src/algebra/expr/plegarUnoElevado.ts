import { parse } from "mathjs";
import { normalizarEntrada } from "../parser";
import { insertarProductoImplicito } from "../../engine/parsing/productoImplicito";
import { constanteExacta } from "../../math/simbolico/constanteExacta";
import type { Nodo } from "./nodo";

/**
 * `1^e` vale 1 para todo exponente que sea una constante exacta. El simplificador general no
 * reduce una potencia de constantes con exponente decimal y, al no poder demostrar que el
 * resultado coincide con lo escrito, devolvía TODA la expresión sin tocar (`3(1-0.3)` sin
 * multiplicar, `\frac{7}{10}1` en una primitiva). Se pliega antes de simplificar y solo cuando
 * el exponente es exacto: `1^{1/0}` no se toca. Si no hay nada que plegar devuelve el texto
 * recibido, byte por byte.
 */
export function plegarUnoElevado(texto: string): string {
  if (!texto.includes("^")) return texto;
  try {
    const nodo = parse(insertarProductoImplicito(normalizarEntrada(texto))) as unknown as Nodo;
    let cambio = false;
    const nuevo = nodo.transform((n: Nodo) => {
      if (n.type !== "OperatorNode" || n.op !== "^" || n.args?.length !== 2) return n;
      const base = constanteExacta(n.args[0]);
      if (!base || base.n !== base.d || constanteExacta(n.args[1]) === null) return n;
      cambio = true;
      return parse("1") as unknown as Nodo;
    });
    return cambio ? nuevo.toString() : texto;
  } catch { return texto; }
}
