/** Transporte opt-in dentro del proceso. La anotación demuestra solamente
 * identidad de transporte, nunca corrección de un cálculo hecho por mathjs.
 * Al modificar, clonar o serializar el nodo se pierde esa garantía y se importa
 * conservadoramente. No hay inferencia de exactitud a partir de cifras. */
import { type Nodo } from "../../algebra/expr/nodo";
import { type Expresion } from "../nucleo/expresion";
import { aMathjs, importarMathjsSinProcedencia } from "./mathjs";

const transportes = /* @__PURE__ */ new WeakMap<object, { readonly expresion: Expresion; readonly firma: string }>();

/** Firma estructural sin ejecutar métodos del nodo. Acotada también para
 * entradas externas cíclicas. Distingue -0, NaN y valores no finitos. */
function firma(n: Nodo): string | null {
  let nodos = 0;
  const activos = new Set<object>();
  function recorrer(n: Nodo, profundidad: number): unknown {
    if (++nodos > 2048 || profundidad > 64 || activos.has(n)) throw new RangeError("nodo fuera del límite");
    activos.add(n);
    const hijo = (h: Nodo) => recorrer(h, profundidad + 1);
    let dato: unknown;
    switch (n.type) {
      case "ConstantNode":
        if (typeof n.value !== "number") throw new TypeError("literal no soportado");
        dato = [n.type, Object.is(n.value, -0) ? "-0" : String(n.value)]; break;
      case "SymbolNode": dato = [n.type, n.name]; break;
      case "ParenthesisNode": dato = [n.type, hijo(n.content)]; break;
      case "OperatorNode": dato = [n.type, n.op, n.fn, (n.args ?? []).map(hijo)]; break;
      case "FunctionNode": dato = [n.type, hijo(n.fn), (n.args ?? []).map(hijo)]; break;
      default: throw new TypeError("nodo no soportado");
    }
    activos.delete(n);
    return dato;
  }
  try { return JSON.stringify(recorrer(n, 1)); } catch { return null; }
}

/** Exportación de transporte, no permiso de evaluar o simplificar el nodo como
 * prueba simbólica. Puede fallar donde el formato legado no representa el AST. */
export function aMathjsConProcedencia(e: Expresion): Nodo | null {
  const n = aMathjs(e);
  if (n === null) return null;
  const f = firma(n);
  if (f === null) return null;
  transportes.set(n, { expresion: e, firma: f });
  return n;
}

export function deMathjsConProcedencia(n: Nodo): Expresion | null {
  const f = firma(n);
  if (f === null) return null;
  const guardado = transportes.get(n);
  if (guardado?.firma === f) return guardado.expresion;
  return importarMathjsSinProcedencia(n);
}
