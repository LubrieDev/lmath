import { parse } from "mathjs";
import { compilarFuncion } from "../algebra/evaluador";
import { exponenteRacional } from "../algebra/potenciaRacional";
import { constNodo, funcNodo, opNodo, simboloNodo, type Nodo } from "../algebra/formato";
import { restriccionesDe, variablesLibresDe, type Restriccion } from "../math/dominio";

/** Interseca el resultado heredado con las restricciones escritas en el original.
 * No usa muestras para decidir si una exclusión puede eliminarse. Solo omite
 * condiciones que siguen presentes estructuralmente en la derivada.
 * `dom(d, 0/u)` expresa u≠0: 0/0 es NaN, y fuera de cero la guarda vale cero.
 */
export function conservarDominioDerivada(original: string, derivada: Nodo): Nodo {
  const condiciones = [...(restriccionesDe(original) ?? [])];
  const anotar = (tipo: Restriccion["tipo"], n: Nodo) => {
    while (n.type === "ParenthesisNode") n = n.content;
    const expr = n.toString();
    if (variablesLibresDe(expr).length && !condiciones.some(r => r.tipo === tipo && r.expr === expr))
      condiciones.push({ tipo, expr });
  };
  const visitar = (n: Nodo): void => {
    const potencia = n.type === "OperatorNode" && n.op === "^";
    const llamadaPotencia = n.type === "FunctionNode" && n.fn?.name === "pow";
    const raiz = n.type === "FunctionNode" && n.fn?.name === "nthRoot";
    if ((potencia || llamadaPotencia || raiz) && n.args.length === 2 &&
        variablesLibresDe(n.args[1].toString()).length === 0) {
      // Tras sustituir un deslizador, floor/ceil pueden dejar exponentes
      // constantes que el lector compartido de restricciones no pliega.
      try {
        const exponente = compilarFuncion(n.args[1].toString(), "x")(0);
        if (typeof exponente === "number" && Number.isFinite(exponente)) {
          if (raiz) {
            if (Math.abs(exponente % 2) !== 1) anotar("noNegativo", n.args[0]);
            if (exponente < 0) anotar("noCero", n.args[0]);
          } else {
            // pow(0,0) es 1 en mathjs; el operador ^ del motor mantiene
            // la indeterminación 0^0. No uniformar esas convenciones aquí.
            if (exponente < 0 || (potencia && exponente === 0)) anotar("noCero", n.args[0]);
            const racional = potencia ? exponenteRacional(n.args[1]) : null;
            if (racional ? racional[1] !== 0 && racional[1] % 2 === 0 : !Number.isInteger(exponente))
              anotar("noNegativo", n.args[0]);
          }
        }
      } catch { /* La derivación heredada decide si admite el operador. */ }
    }
    if (n.type === "FunctionNode" && n.args.length === 1) {
      const nombre = n.fn?.name;
      if (nombre === "tan" || nombre === "sec")
        anotar("noCero", funcNodo(simboloNodo("cos"), [n.args[0]]));
      if (nombre === "cot" || nombre === "csc")
        anotar("noCero", funcNodo(simboloNodo("sin"), [n.args[0]]));
    }
    n.forEach(visitar);
  };
  visitar(parse(original) as unknown as Nodo);
  const sinParentesis = (n: Nodo): Nodo => n.type === "ParenthesisNode" ? sinParentesis(n.content) : n.map(sinParentesis);
  const clave = (s: string) => sinParentesis(parse(s) as unknown as Nodo).toString();
  const claveNoCero = (n: Nodo): string => {
    n = sinParentesis(n);
    if (n.type === "OperatorNode" && n.op === "^" && n.args.length === 2 &&
        n.args[1].type === "ConstantNode" && Number.isInteger(Number(n.args[1].value)) && Number(n.args[1].value) > 0)
      return claveNoCero(n.args[0]);
    return n.toString();
  };
  const presentes = new Set<string>();
  const noNegativoTotal = (n: Nodo): boolean => {
    n = sinParentesis(n);
    if (n.type === "ConstantNode") return Number.isFinite(Number(n.value)) && Number(n.value) >= 0;
    return n.type === "OperatorNode" && n.op === "^" && n.args.length === 2 &&
      n.args[0].type === "SymbolNode" && n.args[1].type === "ConstantNode" &&
      Number.isInteger(Number(n.args[1].value)) && Number(n.args[1].value) > 0 && Number(n.args[1].value) % 2 === 0;
  };
  const positivoTotal = (n: Nodo): boolean => {
    n = sinParentesis(n);
    if (n.type === "ConstantNode") return Number.isFinite(Number(n.value)) && Number(n.value) > 0;
    if (n.type !== "OperatorNode" || n.op !== "+" || n.args.length !== 2) return false;
    const [a,b] = n.args;
    return (positivoTotal(a) && noNegativoTotal(b)) || (noNegativoTotal(a) && positivoTotal(b));
  };
  const registrar = (tipo: Restriccion["tipo"], n: Nodo): void => {
    n = sinParentesis(n);
    presentes.add(`${tipo}:${n.toString()}`);
    if (tipo !== "noCero" || n.type !== "OperatorNode") return;
    // u^k≠0 (k entero positivo) implica u≠0; un producto no nulo
    // implica que todos sus factores son no nulos. Son implicaciones
    // estructurales, sin simplificación ni comparación por muestreo.
    if (n.op === "*" || (n.op === "/" && n.args.length === 2))
      n.args.forEach(a => registrar("noCero", a));
    if (n.op === "^" && n.args.length === 2 && n.args[1].type === "ConstantNode" &&
        Number.isInteger(Number(n.args[1].value)) && Number(n.args[1].value) > 0)
      registrar("noCero", n.args[0]);
  };
  for (const p of restriccionesDe(derivada.toString()) ?? []) registrar(p.tipo, parse(p.expr) as unknown as Nodo);
  let resultado = derivada;
  const guardar = (cond: Nodo) => { resultado = funcNodo(simboloNodo("dom"), [resultado, cond]); };
  for (const r of condiciones) {
    const u = parse(r.expr) as unknown as Nodo;
    if (presentes.has(`${r.tipo}:${r.tipo === "noCero" ? claveNoCero(u) : clave(r.expr)}`)) continue;
    // x²+c, c>0 no se anula ni introduce dominio propio. Esta prueba
    // acotada evita una guarda redundante; no evalúa puntos de muestra.
    if ((r.tipo === "noCero" || r.tipo === "positivo") && positivoTotal(u)) continue;
    if (r.tipo === "noCero") guardar(opNodo("/", "divide", [constNodo(0), u]));
    else if (r.tipo === "noNegativo") guardar(u);
    else if (r.tipo === "positivo") {
      guardar(u);
      if (!presentes.has(`noCero:${clave(r.expr)}`)) guardar(opNodo("/", "divide", [constNodo(0), u]));
    } else guardar(opNodo("-", "subtract", [constNodo(1), funcNodo(simboloNodo("abs"), [u])]));
  }
  return resultado;
}
