// Temporary parser adapter for syntax outside the own normalized admission.
// Mathematical evaluation stays in the single own numerical IR backend.
import { parse } from "mathjs";
import { compilarProgramaReal, type ProgramaNumerico, type FuncionNativa } from "../CAS/api";
import { exponenteRacional } from "./potenciaRacional";

interface NodoCompatibilidad {
  type?: string; value?: unknown; name?: string; content?: NodoCompatibilidad;
  fn?: string | { name?: string }; args?: NodoCompatibilidad[];
}

export function compilarConParserMathjs(texto: string, variables: readonly string[]): FuncionNativa | null {
  let nodos = 0;
  function bajar(n: NodoCompatibilidad, nivel: number): ProgramaNumerico | null {
    if (!n || ++nodos > 2048 || nivel > 64) return null;
    if (n.type === "ConstantNode") return typeof n.value === "number" && Number.isFinite(n.value) ? { clase: "numero", valor: n.value } : null;
    if (n.type === "SymbolNode") return typeof n.name === "string" ? { clase: "nombre", nombre: n.name } : null;
    if (n.type === "ParenthesisNode") return bajar(n.content!, nivel + 1);
    if (n.type !== "OperatorNode" && n.type !== "FunctionNode") return null;
    const args = (n.args ?? []).map(h => bajar(h, nivel + 1));
    if (args.some(h => h === null)) return null;
    const hs = args as ProgramaNumerico[];
    if (n.type === "FunctionNode") {
      const nombre = typeof n.fn === "string" ? n.fn : n.fn?.name;
      if (!nombre) return null;
      if (["pm", "pm2", "mp", "mp2"].includes(nombre)) return hs.length === 1
        ? nombre.startsWith("mp") ? { clase: "unaria", operador: "-", argumento: hs[0] } : hs[0] : null;
      return { clase: "funcion", nombre, argumentos: hs };
    }
    if (hs.length === 1 && (n.fn === "unaryMinus" || n.fn === "unaryPlus"))
      return { clase: "unaria", operador: n.fn === "unaryMinus" ? "-" : "+", argumento: hs[0] };
    const ops = { add: "+", subtract: "-", multiply: "*", divide: "/", pow: "^", mod: "mod" } as const;
    const operador = typeof n.fn === "string" ? ops[n.fn as keyof typeof ops] : undefined;
    if (!operador || hs.length !== 2) return null;
    const fraccion = operador === "^" ? exponenteRacional(n.args![1]) : null;
    if (fraccion && fraccion[1] === 0) return null;
    return { clase: "binaria", operador, izquierda: hs[0], derecha: hs[1],
      fraccionEscrita: !!fraccion, exponenteExacto: fraccion ? { n: BigInt(fraccion[0]), d: BigInt(fraccion[1]) } : undefined };
  }
  try {
    const programa = bajar(parse(texto) as unknown as NodoCompatibilidad, 1);
    return programa ? compilarProgramaReal(programa, variables) : null;
  } catch { return null; }
}
