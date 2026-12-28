// Native real closure compiler. Reuses the historical numerical primitives,
// now consuming own operational IR instead of MathJS nodes.
import { leerProgramaNumerico } from "../io/leer/latex";
import type { ProgramaNumerico } from "../io/leer/programaNumerico";
import { atan2Real } from "../../math/atan2Real";
import { acothReal, asechReal, acschReal } from "../../math/inversasHiperbolicas";
import { raizReal as nthRootNativo } from "../../math/raizReal";
import { potenciaRacional } from "../../algebra/potenciaRacional";
import { FUNCIONES_ESCALON_RAPIDAS, FUNCIONES_TRIG_GUARDADAS } from "../../algebra/constantes";
import { aNumero } from "../../math/racional";
import { fichaDe } from "../registro/catalogo";
import { resultadoNumerico, type CausaIncidenciaNumerica, type IncidenciaNumerica, type FuncionNumericaDiagnosticada } from "./resultadoNumerico";
import { esLista } from "../esLista";

export type FuncionNativa = (...valores: number[]) => number;
/** Tracing retains IEEE infinities as signals. Finite evaluation rejects any
 * nonfinite operand/result; rejection can also mean binary64 overflow, not a
 * mathematical proof that the original real expression is undefined. */
// `dominio` prevents finite values from hiding written numerical poles, while
// keeping nonfinite tracing signals and compensable IEEE overflow. It is not a
// real-domain or numerical accuracy certificate.
export type PerfilEvaluacionNumerica = "trazado" | "finito" | "dominio";
type Compilada = (a: number, b: number) => number;
type Observar = (causa: CausaIncidenciaNumerica, operacion: string) => void;

const FUNCIONES_MATH: Readonly<Record<string, (...v: number[]) => number>> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: atan2Real,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  acoth:acothReal,asech:asechReal,acsch:acschReal,
  exp: Math.exp, expm1: Math.expm1, hypot: Math.hypot, abs: Math.abs, sign: Math.sign,
  sqrt: Math.sqrt, cbrt: Math.cbrt,
  log10: Math.log10, log2: Math.log2,
  min: Math.min, max: Math.max,
};

/** Constantes simbólicas de mathjs con equivalente exacto. */
const CONSTANTES: Readonly<Record<string, number>> = {
  pi: Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2, Infinity: Infinity, NaN: NaN,
};

export function potenciaReal(base: number, exponente: number): number {
  if (base === 0 && exponente === 0) return NaN;
  return Math.pow(base, exponente);
}

/** Explicit CAS operation: principal real powers retain their written branch,
 * rather than acquiring the odd-denominator rational-root convention of ^. */
export function potenciaPrincipalReal(base: unknown, exponente: unknown): number {
  if (typeof base !== "number" || typeof exponente !== "number" ||
      !Number.isFinite(base) || !Number.isFinite(exponente) || base === 0 && exponente <= 0) return NaN;
  return Math.pow(base, exponente);
}

/** Logaritmo real: una base inválida no puede convertirse en cero por composición. */
export function logaritmoReal(valor: unknown, base: unknown = Math.E): number {
  if (typeof valor !== "number" || typeof base !== "number" || !(valor > 0) ||
      !(base > 0) || base === 1 || !Number.isFinite(base)) return NaN;
  return Math.log(valor) / Math.log(base);
}


const floorRapido = FUNCIONES_ESCALON_RAPIDAS.floor;
const ceilRapido = FUNCIONES_ESCALON_RAPIDAS.ceil;

function compilarNodo(n: ProgramaNumerico, variables: readonly string[], finitos: boolean, observar?: Observar, dominio = false): Compilada | null {
  const f = compilarOperacion(n, variables, finitos, observar, dominio);
  if (f && observar) {
    // Snapshot descriptive fields; caller-owned IR cannot mutate diagnostics.
    const operacion = n.clase === "binaria" ? n.operador : n.clase === "funcion" ? n.nombre : n.clase;
    const trigonometrica = n.clase === "funcion" && Object.prototype.hasOwnProperty.call(FUNCIONES_TRIG_GUARDADAS, n.nombre);
    return (a, b) => {
      const valor = f(a, b);
      if (Number.isNaN(valor)) observar("resultado-indeterminado", operacion);
      else if (!Number.isFinite(valor)) observar(trigonometrica ? "polo-numerico" : "desbordamiento", operacion);
      return valor;
    };
  }
  // Select the profile during preparation. Existing tracing closures acquire
  // no per-sample finite check, allocation, exact work or profile branch.
  if (!f || !finitos) return f;
  return (a, b) => { const valor = f(a, b); return Number.isFinite(valor) ? valor : NaN; };
}

function compilarOperacion(n: ProgramaNumerico, variables: readonly string[], finitos: boolean, observar?: Observar, dominio = false): Compilada | null {
  switch (n.clase) {
    case "numero": {
      const valor = n.valor;
      return Number.isFinite(valor) ? () => valor : null;
    }
    case "nombre": {
      const i = variables.indexOf(n.nombre);
      if (i === 0) return a => a;
      if (i === 1) return (_a, b) => b;
      if (!Object.prototype.hasOwnProperty.call(CONSTANTES, n.nombre)) return null;
      const k = CONSTANTES[n.nombre]; return () => k;
    }
    case "unaria": {
      const p = compilarNodo(n.argumento, variables, finitos, observar, dominio);
      return p === null ? null : n.operador === "+" ? p : (a, b) => -p(a, b);
    }
    case "binaria": {
      const base = compilarNodo(n.izquierda, variables, finitos, observar, dominio), q = compilarNodo(n.derecha, variables, finitos, observar, dominio);
      if (!base || !q) return null;
      // Exact exponent metadata must not hide a nonfinite written operand.
      // Reuse the prepared right closure; do not recompile its subtree.
      const p: Compilada = (finitos || dominio) && n.operador === "^" && n.exponenteExacto
        ? (a, b) => Number.isFinite(q(a, b)) ? base(a, b) : NaN
        : observar && n.operador === "^" && n.exponenteExacto
          ? (a, b) => { const valor = base(a, b); q(a, b); return valor; } : base;
      switch (n.operador) {
        case "+": return (a, b) => p(a, b) + q(a, b);
        case "-": return (a, b) => p(a, b) - q(a, b);
        case "*": return (a, b) => p(a, b) * q(a, b);
        case "/":
          if (dominio) return (a, b) => { const x = p(a, b), y = q(a, b); return y === 0 ? NaN : x / y; };
          if (observar) return (a, b) => {
            const x = p(a, b), y = q(a, b);
            if (y === 0) observar("division-por-cero", "/");
            return x / y;
          };
          return (a, b) => p(a, b) / q(a, b);
        case "mod": return (a, b) => { const x = p(a, b), y = q(a, b); return y === 0 ? x : x - y * Math.floor(x / y); };
        case "^": {
          const exacto = n.exponenteExacto;
          if (!exacto && observar) return (a, b) => {
            const base = p(a, b), exponente = q(a, b);
            if (base === 0 && exponente <= 0) observar("potencia-en-cero", "^");
            return Number.isNaN(base) || !Number.isFinite(exponente) ? NaN : potenciaReal(base, exponente);
          };
          if (!exacto) return (a, b) => {
            const base = p(a, b), exponente = q(a, b);
            return Number.isNaN(base) || !Number.isFinite(exponente) || !Number.isFinite(base) && exponente <= 0 ||
              dominio && base === 0 && exponente <= 0 ? NaN : potenciaReal(base, exponente);
          };
          const entero = exacto.d === 1n, positivo = exacto.n > 0n, cero = exacto.n === 0n;
          // Diagnostic execution can retain compensable overflow, while source
          // guard observations still reject poles hidden by a later operation.
          const noFinitoInvalido = !positivo && !observar;
          const pExacto: Compilada = observar && !positivo
            ? (a, b) => { const valor = p(a, b); if (valor === 0) observar("potencia-en-cero", "^"); return valor; } : p;
          if (exacto.d === 1n && (exacto.n > BigInt(Number.MAX_SAFE_INTEGER) || exacto.n < BigInt(Number.MIN_SAFE_INTEGER))) return null;
          if (n.fraccionEscrita) {
            const numerador = Number(exacto.n), denominador = Number(exacto.d);
            if (!Number.isSafeInteger(numerador) || !Number.isSafeInteger(denominador)) return null;
            return (a, b) => {
              const base = pExacto(a, b);
              return Number.isNaN(base) || !Number.isFinite(base) && noFinitoInvalido || dominio && base === 0 && !positivo
                ? NaN : potenciaRacional(base, numerador, denominador);
            };
          }
          const exponente = aNumero(exacto);
          return (a, b) => {
            const base = pExacto(a, b);
            if (Number.isNaN(base) || !Number.isFinite(base) && noFinitoInvalido || base < 0 && !entero) return NaN;
            // Infinity at a negative-power pole is a tracing signal, not a
            // finite value. Preserve its sign and signed zero for odd integers.
            if (base === 0) return dominio && !positivo ? NaN : exponente === 0 ? (cero ? NaN : positivo ? 0 : Infinity) : potenciaReal(base, exponente);
            return potenciaReal(base, exponente);
          };
        }
      }
      return null;
    }
    case "funcion": {
      const args = n.argumentos.map(x => compilarNodo(x, variables, finitos, observar, dominio));
      if (args.some(x => x === null)) return null;
      const gs = args as Compilada[], [p, q] = gs, nombre = n.nombre;
      const unaria = gs.length === 1;
      const ficha = fichaDe(nombre);
      if (ficha && ficha.aridad !== null && ficha.aridad !== gs.length &&
        !(nombre === "log" && unaria) && !(nombre === "nthRoot" && unaria)) return null;
      if (nombre === "dom") return gs.length === 2 ? (a, b) => {
        const condicion = q(a, b);
        return Number.isFinite(condicion) && condicion >= 0 ? p(a, b) : NaN;
      } : null;
      if (nombre === "potenciaReal") return gs.length === 2 ? (a, b) => potenciaPrincipalReal(p(a, b), q(a, b)) : null;
      const guardada = Object.prototype.hasOwnProperty.call(FUNCIONES_TRIG_GUARDADAS, nombre) ? FUNCIONES_TRIG_GUARDADAS[nombre] : undefined;
      if (guardada && unaria) return dominio
        ? (a, b) => { const v = guardada(p(a, b)); return Number.isFinite(v) ? v : NaN; }
        : (a, b) => guardada(p(a, b));
      if (nombre === "acot") return unaria ? (a, b) => Math.PI / 2 - Math.atan(p(a, b)) : null;
      if (nombre === "acsc") return unaria ? (a, b) => Math.asin(1 / p(a, b)) : null;
      if (nombre === "asec") return unaria ? (a, b) => Math.acos(1 / p(a, b)) : null;
      if (nombre === "floor") return unaria ? (a, b) => floorRapido(p(a, b)) : null;
      if (nombre === "ceil") return unaria ? (a, b) => ceilRapido(p(a, b)) : null;
      if (nombre === "log") {
        if (unaria) return (a, b) => logaritmoReal(p(a, b));
        if (gs.length === 2) return (a, b) => logaritmoReal(p(a, b), q(a, b));
        return null;
      }
      if (dominio && unaria && (nombre === "log10" || nombre === "log2")) {
        const f = nombre === "log10" ? Math.log10 : Math.log2;
        return (a, b) => { const v = p(a, b); return v > 0 ? f(v) : NaN; };
      }
      if (dominio && unaria && nombre === "atanh")
        return (a, b) => { const v = p(a, b); return v > -1 && v < 1 ? Math.atanh(v) : NaN; };
      if (nombre === "nthRoot") {
        if (unaria) return (a, b) => nthRootNativo(p(a, b));
        if (gs.length === 2) return dominio ? (a, b) => {
          const v = p(a, b), k = q(a, b);
          return v === 0 && k < 0 ? NaN : nthRootNativo(v, k);
        } : (a, b) => nthRootNativo(p(a, b), q(a, b));
        return null;
      }
      const f = Object.prototype.hasOwnProperty.call(FUNCIONES_MATH, nombre) ? FUNCIONES_MATH[nombre] : undefined;
      if (!f || !gs.length) return null;
      if (unaria) return (a, b) => f(p(a, b));
      if (gs.length === 2) return (a, b) => f(p(a, b), q(a, b));
      return (a, b) => f(...gs.map(g => g(a, b)));
    }
  }
}

/** Parse/prepare once, then evaluate only binary64 closures. Unknown grammar,
 * closed nonrational exponent proofs and more than two variables remain outside
 * this increment; callers retain the existing compatibility fallback. */
export function compilarRealRapido(texto: string, variables: readonly string[], perfil: PerfilEvaluacionNumerica = "trazado"): FuncionNativa | null {
  if (perfil !== "trazado" && perfil !== "finito" && perfil !== "dominio") return null;
  const programa = leerProgramaNumerico(texto);
  return programa ? compilarProgramaReal(programa, variables, perfil) : null;
}

/** The temporary compatibility parser also lowers into this same numerical
 * backend. It never supplies MathJS nodes to the emitter. */
export function compilarProgramaReal(programa: ProgramaNumerico, variables: readonly string[], perfil: PerfilEvaluacionNumerica = "trazado"): FuncionNativa | null {
  return prepararPrograma(programa, variables, perfil);
}

function prepararPrograma(programa: ProgramaNumerico, variables: readonly string[], perfil: PerfilEvaluacionNumerica, observar?: Observar): FuncionNativa | null {
  if (perfil !== "trazado" && perfil !== "finito" && perfil !== "dominio") return null;
  if (variables.length > 2 || new Set(variables).size !== variables.length) return null;
  // Bound the public IR before recursive compilation, including forged/cyclic data.
  const pila = [{ n: programa, nivel: 1 }]; let nodos = 0;
  while (pila.length) {
    const { n, nivel } = pila.pop()!;
    if (!n || ++nodos > 2048 || nivel > 64) return null;
    if (n.clase === "binaria") {
      if (!["+", "-", "*", "/", "^", "mod"].includes(n.operador)) return null;
      if (n.exponenteExacto && (typeof n.exponenteExacto.n !== "bigint" || typeof n.exponenteExacto.d !== "bigint" || n.exponenteExacto.d <= 0n ||
        n.exponenteExacto.n >= 1n << 4096n || n.exponenteExacto.n <= -(1n << 4096n) || n.exponenteExacto.d >= 1n << 4096n)) return null;
      pila.push({ n: n.izquierda, nivel: nivel + 1 }, { n: n.derecha, nivel: nivel + 1 });
    } else if (n.clase === "unaria") {
      if (n.operador !== "+" && n.operador !== "-") return null;
      pila.push({ n: n.argumento, nivel: nivel + 1 });
    } else if (n.clase === "funcion") {
      if (!esLista(n.argumentos) || n.argumentos.length > 2048) return null;
      for (const h of n.argumentos) pila.push({ n: h, nivel: nivel + 1 });
    } else if (n.clase !== "numero" && n.clase !== "nombre") return null;
    if (observar && n.clase === "nombre" && !variables.includes(n.nombre) &&
        Object.prototype.hasOwnProperty.call(CONSTANTES, n.nombre) && !Number.isFinite(CONSTANTES[n.nombre])) return null;
  }
  const raiz = compilarNodo(programa, variables, perfil === "finito", observar, perfil === "dominio");
  if (raiz === null) return null;
  // Keep nonfinite tracing signals at actual poles. Only a *finite* composed
  // value must be rejected when it hides an undefined written operand. The
  // ordinary IEEE closure is retried only after a guarded NaN, never for each
  // valid sample; both closures are prepared once, with no sample allocations.
  const ieee = perfil === "dominio" ? compilarNodo(programa, variables, false) : null;
  const evaluar: Compilada = ieee ? (a, b) => {
    const v = raiz(a, b);
    if (!Number.isNaN(v)) return v;
    const señal = ieee(a, b);
    return Number.isFinite(señal) ? NaN : señal;
  } : raiz;
  return variables.length === 2 ? (a, b) => evaluar(a, b) : a => evaluar(a, 0);
}

/** Same prepared emitter with request-local observations. Finite answers may
 * retain compensated IEEE overflow; zero denominators/power poles are never
 * erased. This is binary64 evaluation, NOT proof of the original real domain.
 * No exact sessions, parsing or mathematical certification during execution. */
export function compilarProgramaRealDiagnosticado(programa: ProgramaNumerico, variables: readonly string[]): FuncionNumericaDiagnosticada | null {
  let actual: IncidenciaNumerica[] | undefined;
  const f = prepararPrograma(programa, variables, "trazado", (causa, operacion) => {
    if (!actual) throw new Error("Diagnóstico fuera de ejecución");
    actual.push({ causa, operacion });
  });
  if (!f) return null;
  const aridad = variables.length;
  return (...valores) => {
    if (valores.length !== aridad) return { estado: "entrada-invalida", motivo: "aridad" };
    if (valores.some(v => !Number.isFinite(v))) return { estado: "entrada-invalida", motivo: "valor-no-finito" };
    const anterior = actual, incidencias: IncidenciaNumerica[] = [];
    actual = incidencias;
    try { return resultadoNumerico(f(...valores), incidencias); }
    finally { actual = anterior; }
  };
}

