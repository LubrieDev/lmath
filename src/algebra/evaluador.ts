import { parse, FunctionNode, OperatorNode, ConstantNode, type MathNode } from "mathjs";
import { exponenteRacional, potenciaRacional } from "./potenciaRacional";
import {raizReal} from "../math/raizReal";
import {atan2Real} from "../math/atan2Real";

import {
  FUNCIONES_INVERSAS_EXTRA, FUNCIONES_ESCALON_RAPIDAS, FUNCIONES_SIGNO, FUNCIONES_DOMINIO,
  FUNCIONES_TRIG_GUARDADAS,
} from "./constantes";
import { compilarNativo, potenciaReal, potenciaPrincipalReal, logaritmoReal } from "./compilador";
import { normalizarEntrada } from "./parser";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { CacheAcotada } from "./cacheAcotada";
import type { FuncionNativa } from "./compilador";
import { compilarRealRapido } from "../CAS/api";
import { prepararConstanteDiagnosticadaAcotada } from "./constanteNativa";

// ─────────────────────────────────────────────
// Evaluador (compartido por _graph y _system)
// ─────────────────────────────────────────────

/**
 * El nombre interno de la potencia del motor. `^` de mathjs resuelve a SU `pow` —que da
 * `0^0 = 1`—, así que antes de compilar se reescribe cada `a ^ b` como `powg(a, b)` y el
 * scope inyecta `powg` con la semántica del motor (`potenciaReal`: 0^0 es la forma
 * indeterminada, NaN). Es la mitad mathjs del arreglo del BUG-001; la nativa vive en
 * `potenciaReal` de `CAS/numeros/compiladorReal.ts`, y las dos tienen que coincidir punto a punto porque el
 * validador diferencial compara una contra la otra.
 */
const NOMBRE_POTENCIA = "powg";
const NOMBRE_MODULO_REAL = "absr";

// mathjs permite |sqrt(-1)| = 1 pasando por complejos. El trazado es real: un
// módulo no debe recuperar puntos que una raíz o un logaritmo dejaron fuera.
const moduloReal = (valor: unknown): number => typeof valor === "number" ? Math.abs(valor) : NaN;

/**
 * Lo mismo para las trigonométricas directas: `tan` de mathjs en su polo da el residuo
 * flotante (`1.63e16` en pi/2), no infinito. Cada `tan(u)` se reescribe a `tanG(u)` —y las
 * cinco hermanas— con la implementación guardada de `FUNCIONES_TRIG_GUARDADAS` (BUG-001,
 * familia de `tan(A)` con `A = 90`).
 */
const SUFIJO_TRIG = "G";
const ES_TRIG_GUARDADA = (nombre: string): nombre is keyof typeof FUNCIONES_TRIG_GUARDADAS =>
  Object.prototype.hasOwnProperty.call(FUNCIONES_TRIG_GUARDADAS, nombre);

/** Guardas de potencia, módulo real y trigonometría sobre el árbol, antes de compilar. */
function reescribirNodos(nodo: MathNode): MathNode {
  // `transform` no visita los hijos de un nodo que se sustituye. Reescribirlos antes
  // conserva las guardas también en sin(u^0), sin(u)^2 y potencias anidadas.
  const n = nodo.map((hijo: MathNode) => reescribirNodos(hijo));
  if (n instanceof OperatorNode && n.op === "^" && n.args.length === 2) {
    const racional = exponenteRacional(n.args[1]);
    if (racional) return new FunctionNode("powr", [n.args[0], ...racional.map(v => new ConstantNode(v))]);
    return new FunctionNode(NOMBRE_POTENCIA, n.args);
  }
  const nombreFuncion = n instanceof FunctionNode ? (n.fn as { name?: string } | undefined)?.name : undefined;
  if (n instanceof FunctionNode && nombreFuncion === "nthRoot" && (n.args.length === 1 || n.args.length === 2))
    return new FunctionNode("rootr", n.args);
  if (n instanceof FunctionNode && nombreFuncion === "log" && (n.args.length === 1 || n.args.length === 2))
    return new FunctionNode("logr", n.args);
  if (n instanceof FunctionNode && n.args.length === 1) {
    const nombre = (n.fn as { name?: string } | undefined)?.name ?? "";
    if (ES_TRIG_GUARDADA(nombre)) return new FunctionNode(nombre + SUFIJO_TRIG, n.args);
    if (nombre === "abs") return new FunctionNode(NOMBRE_MODULO_REAL, n.args);
  }
  return n;
}

/** Las guardas trigonométricas con el sufijo que les pone la reescritura (`tan` → `tanG`). */
const FUNCIONES_TRIG_REESCRITAS = Object.fromEntries(
  Object.entries(FUNCIONES_TRIG_GUARDADAS).map(([nombre, fn]) => [nombre + SUFIJO_TRIG, fn])
);

// Las expresiones escalares solo consultan los nombres presentes en su árbol.
// Los nodos con asignaciones, acceso a objetos o funciones de transformación
// conservan el scope completo y fresco de siempre.
const FUNCIONES_ESCALARES = new Set([
  "sin", "cos", "tan", "sec", "csc", "cot", "asin", "acos", "atan", "atan2",
  "sinh", "cosh", "tanh", "asinh", "acosh", "atanh", "sech", "csch", "coth",
  "exp", "sqrt", "cbrt", "nthRoot", "abs", "sign", "min", "max", "floor", "ceil",
  "log", "log10", "log2", "erf", "gamma", "powr", "powg", "logr", "rootr", "absr", "potenciaReal",
  ...Object.keys(FUNCIONES_TRIG_REESCRITAS), ...Object.keys(FUNCIONES_INVERSAS_EXTRA),
  ...Object.keys(FUNCIONES_ESCALON_RAPIDAS), ...Object.keys(FUNCIONES_SIGNO), ...Object.keys(FUNCIONES_DOMINIO),
]);

function prepararFunciones(raiz: MathNode): Record<string, unknown> {
  const todas: Record<string, unknown> = {
    [NOMBRE_POTENCIA]: potenciaReal, [NOMBRE_MODULO_REAL]: moduloReal, potenciaReal: potenciaPrincipalReal,
    logr: logaritmoReal, rootr: raizReal, powr: potenciaRacional, atan2: atan2Real, ...FUNCIONES_TRIG_REESCRITAS,
    ...FUNCIONES_INVERSAS_EXTRA, ...FUNCIONES_ESCALON_RAPIDAS, ...FUNCIONES_SIGNO, ...FUNCIONES_DOMINIO,
  };
  const nombres = new Set<string>();
  let escalar = true;
  raiz.traverse(n => {
    if (n.type === "SymbolNode") nombres.add((n as MathNode & { name: string }).name);
    else if (n.type === "FunctionNode") {
      if (!FUNCIONES_ESCALARES.has((n as FunctionNode).fn.name)) escalar = false;
    } else if (n.type !== "ConstantNode" && n.type !== "OperatorNode" && n.type !== "ParenthesisNode") escalar = false;
  });
  if (!escalar) return todas;
  return Object.fromEntries(Object.entries(todas).filter(([nombre]) => nombres.has(nombre)));
}

// Solo se reutilizan cierres numéricos nativos ya validados. La ruta general
// puede tener estado (asignaciones, funciones de usuario) y siempre se compila de nuevo.
const funcionesNativas = new CacheAcotada<FuncionNativa>();
const camposNativos = new CacheAcotada<FuncionNativa>();

// Compila una expresión YA NORMALIZADA (ver normalizarEntrada) a una función que
// la evalúa en un scope dado. Prepara las guardas y las trigonométricas inversas que
// mathjs no trae nativas (FUNCIONES_INVERSAS_EXTRA: acsc/asec/acot), de modo que
// _graph y _system reconozcan EXACTAMENTE las mismas funciones. Devuelve
// NaN ante cualquier error de evaluación (símbolo libre, fuera de dominio…). El
// nodo se compila UNA sola vez; la función devuelta reutiliza esa compilación.
export function compilarExpresion(
  expr: string
): (scope: Record<string, number>) => unknown {
  const raiz = reescribirNodos(parse(expr));
  const compilada = raiz.compile();
  const funciones = prepararFunciones(raiz);
  // FUNCIONES_ESCALON_RAPIDAS sombrea floor/ceil de mathjs (12× más caras por el
  // dispatch typed-function; ver algebra/constantes.ts) — mismo mecanismo que las inversas.
  return (scope) => {
    try {
      // FUNCIONES_SIGNO (pm/mp) da valor a la rama PRINCIPAL del doble signo: sin ellas
      // `±` sería un símbolo libre y toda la expresión evaluaría NaN (ver algebra/constantes.ts).
      // mathjs tipa `evaluate` como `any`; se acota a `unknown` para que el valor
      // (number | Complex | NaN…) obligue a los consumidores a estrecharlo.
      return compilada.evaluate({
        ...scope,
        ...funciones,
      }) as unknown;
    }
    catch { return NaN; }
  };
}

// Atajo para funciones de UNA variable (p.ej. la f(x) de _graph): compila la
// expresión y devuelve g(v) = expr evaluada con { [varName]: v }. Equivale a
// evaluar la expresión con esa única variable en el scope.
//
// ACELERACIÓN (compilador nativo): antes de quedarse con el camino de mathjs se intenta
// GENERAR el JS equivalente, que evita el despacho de typed-function y la construcción
// del scope en cada muestra (medido: 2,3×–18× sobre el trazador completo, con geometría
// bit-idéntica). El compilador solo devuelve una función si supera su validación
// diferencial contra ESTE mismo `evaluar`; si no, se sigue por mathjs como siempre. El
// contrato de salida no cambia: `unknown`, porque el camino de mathjs puede devolver un
// Complex y los consumidores ya lo estrechan.
export function compilarFuncion(
  expr: string,
  varName: string
): (v: number) => unknown {
  const clave = `${varName.length}:${varName}${expr}`;
  const anterior = funcionesNativas.obtener(clave);
  if (anterior) return v => anterior(v);
  const propia = compilarRealRapido(expr, [varName]);
  if (propia) {
    funcionesNativas.guardar(clave, propia);
    return v => propia(v);
  }
  const evaluar = compilarExpresion(expr);
  const nativa = compilarNativo(expr, [varName], ([v]) => evaluar({ [varName]: v }));
  if (nativa) {
    funcionesNativas.guardar(clave, nativa);
    return (v) => nativa(v);
  }
  return (v) => evaluar({ [varName]: v });
}

// Variante de DOS variables para los campos escalares implícitos F(x,y) (misma
// aceleración y mismas garantías que `compilarFuncion`). Existe aparte porque
// `compilarExpresion` recibe un scope genérico y el compilador nativo necesita saber los
// nombres de las variables por adelantado.
export function compilarCampo(
  expr: string,
  varX = "x",
  varY = "y"
): (x: number, y: number) => unknown {
  const clave = `${varX.length}:${varX}${varY.length}:${varY}${expr}`;
  const anterior = camposNativos.obtener(clave);
  if (anterior) return (x, y) => anterior(x, y);
  const propia = compilarRealRapido(expr, [varX, varY]);
  if (propia) {
    camposNativos.guardar(clave, propia);
    return (x, y) => propia(x, y);
  }
  const evaluar = compilarExpresion(expr);
  const nativa = compilarNativo(expr, [varX, varY], ([x, y]) => evaluar({ [varX]: x, [varY]: y }));
  if (nativa) {
    camposNativos.guardar(clave, nativa);
    return (x, y) => nativa(x, y);
  }
  return (x, y) => evaluar({ [varX]: x, [varY]: y });
}

/**
 * Un número ESCRITO por el usuario, evaluado, o `null` si no es un número real.
 *
 * Es el atajo para los sitios donde una expresión no es una curva sino un VALOR suelto: el
 * extremo de un intervalo (`2\pi`), el ángulo de un _trig, la componente de un vector. Pasa
 * por el pipeline de entrada completo, así que acepta exactamente lo mismo que cualquier bloque
 * (`\frac{\pi}{6}`, `2\pi`, `-\sqrt{2}`, `30°`), y evalúa con el ámbito VACÍO, que es la
 * definición de constante que no se queda corta: lo que dependa de una variable sale NaN, y eso
 * es la respuesta correcta —no es un número, es una regla—.
 *
 * `null` y no NaN porque el consumidor tiene que DECIDIR qué hacer con la ausencia (rechazar la
 * restricción, velar el bloque, no dibujar), y un NaN que se propaga silenciosamente es
 * justamente lo que impide decidir.
 */
export function evaluarConstante(expr: string): number | null {
  const limpio = expr.trim();
  if (!limpio) return null;
  try {
    const normalizada = insertarProductoImplicito(normalizarEntrada(limpio));
    const propia = prepararConstanteDiagnosticadaAcotada(normalizada);
    if (propia.estado === "calculado") {
      const resultado = propia.valor();
      // Admitted rejection/indeterminacy is final. Compatibility is only for
      // syntax/semantics outside native admission, not recovery of source holes.
      return resultado.estado === "aproximado" ? resultado.valor : null;
    }
    if (propia.estado !== "no-soportado") return null;
    const valor = compilarExpresion(normalizada)({});
    return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
  } catch {
    return null;
  }
}
