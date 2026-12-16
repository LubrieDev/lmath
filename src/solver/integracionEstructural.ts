import { parse, type MathNode } from "mathjs";
import { derivativeAcotado } from "../algebra/expr/simplifyAcotado";
import type { Nodo } from "../algebra/expr/nodo";
import { leerEntradaSimbolica, ejecutarProveedorExacto, fichaDe, aMathjs, racionales, type Expresion } from "../CAS/api";

const quitar = (n: Nodo): Nodo => n.type === "ParenthesisNode" ? quitar(n.content) : n;
const depende = (n: Nodo): boolean => n.filter((h: Nodo) => h.isSymbolNode === true && h.name === "x").length > 0;
const leer = (n: Nodo): Expresion | null => leerEntradaSimbolica(n.toString(), "matematico")?.expresion ?? null;
function constanteRacional(n: Nodo): string | null {
  const e = leer(n); if (!e) return null;
  const r = ejecutarProveedorExacto({ operacion: "fraccion", expresion: e, variable: "x" });
  if (r.estado !== "calculado" || r.valor.operacion !== "fraccion") return null;
  const f = r.valor.fraccion;
  if (f.numerador.length > 1 || f.denominador.length !== 1 || f.exclusiones.some(p => !p.length)) return null;
  const q = f.numerador[0] ?? racionales.CERO; return racionales.aTexto(racionales.cociente(q, f.denominador[0]));
}
function atomica(n: Nodo): { argumento: Nodo; primitiva: string } | null {
  n = quitar(n);
  if (n.type === "FunctionNode") {
    const nombre = n.fn.name, ficha = fichaDe(nombre), args = n.args;
    if (nombre === "nthRoot" && args.length === 2 && !depende(args[1])) {
      const q = constanteRacional(args[1]); if (!q || !/^\d+$/.test(q) || Number(q) < 1 || Number(q) > 32) return null;
      return { argumento: args[0], primitiva: `(${q}/(${q}+1))*(${args[0].toString()})*nthRoot((${args[0].toString()}),${q})` };
    }
    if (!ficha?.primitiva || !args.length || args.slice(1).some(depende)) return null;
    const leidos = args.map(leer); if (leidos.some(e => !e)) return null;
    const p = ficha.primitiva(leidos as Expresion[]), texto = p && aMathjs(p)?.toString();
    return texto ? { argumento: args[0], primitiva: texto } : null;
  }
  if (n.type === "OperatorNode" && n.op === "^" && n.args.length === 2 && !depende(n.args[1])) {
    const q = constanteRacional(n.args[1]); if (!q) return null;
    const u = n.args[0]; return { argumento: u, primitiva: q === "-1" ? `log(abs(${u.toString()}),e)` : `(${u.toString()})^((${q})+1)/((${q})+1)` };
  }
  return null;
}
function factores(n: Nodo): Nodo[] {
  n = quitar(n); return n.type === "OperatorNode" && n.op === "*" ? n.args.flatMap(factores) : [n];
}
function sustituirProducto(n: Nodo): string | null {
  const fs = factores(n); if (fs.length < 2 || fs.length > 12) return null;
  for (let i = 0; i < fs.length; i++) {
    const a = atomica(fs[i]); if (!a) continue;
    const d = derivativeAcotado(a.argumento as unknown as MathNode, "x").toString();
    const p = fs.filter((_, j) => i !== j).map(f => `(${f.toString()})`).join("*");
    const c = constanteRacional(parse(`(${p})/(${d})`) as unknown as Nodo);
    if (c && c !== "0") return `(${c})*(${a.primitiva})`;
  }
  return null;
}
function porPartes(n: Nodo): string | null {
  const fs = factores(n); if (fs.length < 2 || fs.length > 12) return null;
  for (let i = 0; i < fs.length; i++) {
    const atom = quitar(fs[i]);
    if (atom.type !== "FunctionNode" || !["exp", "sin", "cos"].includes(atom.fn.name) || atom.args.length !== 1) continue;
    const nombre = atom.fn.name, u = atom.args[0];
    const a = constanteRacional(derivativeAcotado(u as unknown as MathNode, "x") as unknown as Nodo); if (!a || a === "0") continue;
    const P = fs.filter((_, j) => i !== j).map(f => `(${f.toString()})`).join("*"), e = leerEntradaSimbolica(P, "matematico"); if (!e) continue;
    const pol = ejecutarProveedorExacto({ operacion: "polinomio", expresion: e.expresion, variable: "x" });
    if (pol.estado !== "calculado" || pol.valor.operacion !== "polinomio" || pol.valor.polinomio.length > 13) continue;
    let p = parse(P) as unknown as Nodo; const terminos: string[] = [];
    for (let k = 0; k < pol.valor.polinomio.length; k++) {
      const m = k + 1, ciclo = nombre === "sin" ? ["sin", "-cos", "-sin", "cos"] : ["cos", "sin", "-cos", "-sin"];
      const f = nombre === "exp" ? "exp" : ciclo[m % 4];
      terminos.push(`(${k % 2 ? "-1" : "1"})*(${p.toString()})*(${f}(${u.toString()}))/((${a})^${m})`);
      p = derivativeAcotado(p as unknown as MathNode, "x") as unknown as Nodo;
    }
    return terminos.join("+");
  }
  return null;
}
function potenciaTrig(n: Nodo): string | null {
  n = quitar(n); if (n.type !== "OperatorNode" || n.op !== "^" || n.args.length !== 2) return null;
  const f = quitar(n.args[0]), ex = constanteRacional(n.args[1]);
  if (f.type !== "FunctionNode" || !["sin", "cos"].includes(f.fn.name) || f.args.length !== 1 || !ex || !/^\d+$/.test(ex)) return null;
  const k = Number(ex); if (k < 2 || k > 12) return null;
  const u = f.args[0], a = constanteRacional(derivativeAcotado(u as unknown as MathNode, "x") as unknown as Nodo); if (!a || a === "0") return null;
  function reducir(j: number): string {
    if (j === 0) return `(${u.toString()})`; if (j === 1) return f.fn.name === "sin" ? `-cos(${u.toString()})` : `sin(${u.toString()})`;
    const directo = f.fn.name === "sin" ? `-sin(${u.toString()})^${j - 1}*cos(${u.toString()})` : `cos(${u.toString()})^${j - 1}*sin(${u.toString()})`;
    return `((${directo})+${j - 1}*(${reducir(j - 2)}))/${j}`;
  }
  return `(${reducir(k)})/(${a})`;
}
/** Reglas con identidad estructural, sin inferir razones por muestras. La guarda
 * productiva de integrar.ts aporta además evidencia numérica del resultado. */
export function integrarEstructural(n: Nodo): string | null {
  try {
    const a = atomica(n);
    if (a) { const c = constanteRacional(derivativeAcotado(a.argumento as unknown as MathNode, "x") as unknown as Nodo); if (c && c !== "0") return `(${a.primitiva})/(${c})`; }
    return sustituirProducto(n) ?? porPartes(n) ?? potenciaTrig(n);
  } catch { return null; }
}
