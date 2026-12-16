import { constNodo, opNodo, terminos, type Nodo } from "../expr/nodo";

const pelar = (n: Nodo): Nodo => n.type === "ParenthesisNode" ? pelar(n.content) : n;

/** Extrae signos EXPLÍCITOS, nunca el signo supuesto de una variable o una suma. */
function extraer(n: Nodo): { negativo: boolean; cuerpo: Nodo } {
  const m = pelar(n);
  if (m.op === "-" && m.args.length === 1) {
    const r = extraer(m.args[0]);
    return { negativo: !r.negativo, cuerpo: r.cuerpo };
  }
  if (m.type === "ConstantNode" && m.value < 0)
    return { negativo: true, cuerpo: constNodo(-m.value) };
  if ((m.op === "*" || m.op === "/") && m.args.length === 2) {
    const a = extraer(m.args[0]), b = extraer(m.args[1]);
    return { negativo: a.negativo !== b.negativo,
      cuerpo: opNodo(m.op, m.op === "*" ? "multiply" : "divide", [a.cuerpo, b.cuerpo], m.implicit) };
  }
  if ((m.op === "+" || m.op === "-") && m.args.length === 2) {
    const ts = terminos(m).map(t => {
      const r = extraer(t.nodo);
      return { negativo: (t.signo < 0) !== r.negativo, cuerpo: r.cuerpo };
    });
    if (ts.every(t => t.negativo))
      return { negativo: true, cuerpo: ts.map(t => t.cuerpo).reduce((a, b) => opNodo("+", "add", [a, b])) };
  }
  return { negativo: false, cuerpo: n };
}

/** Normalización tipográfica en el AST: -a/b, a/-b y -a/-b.
 * No cancela factores ni modifica exponentes/raíces; conserva los ceros del divisor.
 * El AST permite que el impresor respete la precedencia en sumas, potencias y funciones. */
export function normalizarSignosFraccion(n: Nodo): Nodo {
  const m = n.map(h => normalizarSignosFraccion(h));
  if (m.type !== "OperatorNode") return m;
  if (m.op === "/" || m.op === "*") {
    const { negativo, cuerpo } = extraer(m);
    const negar = (v: Nodo): Nodo => v.op === "*"
      ? opNodo("*", "multiply", [negar(v.args[0]), v.args[1]], v.implicit)
      : opNodo("-", "unaryMinus", [v]);
    return negativo ? negar(cuerpo) : cuerpo;
  }
  const b = pelar(m.args[m.args.length - 1]);
  if (b.op === "-" && b.args.length === 1) {
    if (m.op === "-" && m.args.length === 1) return b.args[0];
    if ((m.op === "+" || m.op === "-") && m.args.length === 2)
      return opNodo(m.op === "+" ? "-" : "+", m.op === "+" ? "subtract" : "add", [m.args[0], b.args[0]]);
  }
  return m;
}
