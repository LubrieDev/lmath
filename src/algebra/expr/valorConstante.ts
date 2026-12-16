import { compilarExpresion } from "../evaluador";
import { constanteExacta } from "../../math/simbolico/constanteExacta";
import type { Nodo } from "./nodo";
import { exponenteRacional, potenciaRacional } from "../potenciaRacional";
import { resta, cociente } from "../../math/racional";

const pelar = (n: Nodo): Nodo => n.type === "ParenthesisNode" ? pelar(n.content) : n;

/** Valor escalar: aritmética racional primero. Evita cancelación al restar
 * potencias de bases próximas, o con exponentes próximos a cero. */
export function valorConstanteEstable(n: Nodo): unknown {
  n = pelar(n);
  const exacto = constanteExacta(n);
  if (exacto) return Number(exacto.n)/Number(exacto.d);
  if (n.op === "-" && n.args.length === 2) {
    const a = pelar(n.args[0]), b = pelar(n.args[1]);
    if (a.op === "^" && b.op === "^" && a.args[1].toString() === b.args[1].toString()) {
      const x = valorConstanteEstable(a.args[0]), y = valorConstanteEstable(b.args[0]);
      const p = valorConstanteEstable(a.args[1]);
      if (typeof x === "number" && typeof y === "number" && typeof p === "number" && x > 0 && y > 0) {
        const rx = constanteExacta(a.args[0]), ry = constanteExacta(b.args[0]);
        const ratio = rx && ry && ry.n !== 0n ? cociente(resta(rx,ry),ry) : null;
        const v = Math.pow(y,p)*Math.expm1(p*Math.log1p(ratio ? Number(ratio.n)/Number(ratio.d) : (x-y)/y));
        if (Number.isFinite(v)) return v;
      }
    }
  }
  if (["+","-","*","/","^"].includes(n.op)) {
    const args = n.args.map(valorConstanteEstable);
    if (args.every((v): v is number => typeof v === "number")) {
      const [a,b] = args;
      if (n.op === "+") return args.length === 1 ? a : a+b;
      if (n.op === "-") return args.length === 1 ? -a : a-b;
      if (n.op === "*") return a*b;
      if (n.op === "/") return a/b;
      const racional = exponenteRacional(n.args[1]);
      return racional ? potenciaRacional(a,...racional) : a === 0 && b === 0 ? NaN : Math.pow(a,b);
    }
  }
  return compilarExpresion(n.toString())({});
}
