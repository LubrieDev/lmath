import { integrarPorPasos } from "../desarrollo/integral";
import { combinarFracciones, coeficientesAlFrente, sinParentesisRedundantes } from "../algebra/formato";
import { parse, type MathNode, type SimplifyRule } from "mathjs";
import { simplifyAcotado, derivativeAcotado } from "../algebra/expr/simplifyAcotado";

import { normalizarEntrada } from "../algebra/parser";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { compilarFuncion } from "../algebra/evaluador";
import { exponenteRacional } from "../algebra/potenciaRacional";
import {  resimbolizarConstantes, type Nodo } from "../algebra/formato";
import { conConstantesExactas, limpiarFormaExacta } from "../algebra/expr/constantesExactas";
import { diagnosticarConstantes } from "../algebra/expr/diagnosticoConstante";
import { constanteExacta } from "../math/simbolico/constanteExacta";
import { desdeDecimal, suma, rac } from "../math/racional";
import { integrarRacional, integrarHermiteTexto, leerEntradaSimbolica, aMathjs, normalizar, iguales, producto, verificarIgualdadReal, ejecutarProveedorExacto, racionales, derivarGeneral, verificarDerivadaGeneral, encerrarExpresionReal, expresionExactaTexto, simbolosDe } from "../CAS/api";
import { equivalenciaExactaPresentacion } from "../algebra/expr/equivalenciaExacta";
import { integrarEstructural } from "./integracionEstructural";
import { plazoSeguridad } from "../CAS/api";
import { noTras } from "../algebra/patronAislado";

// ─────────────────────────────────────────────
// Integrar (antiderivada simbólica para el bloque _integral)
// ─────────────────────────────────────────────
//
// mathjs SABE derivar simbólicamente pero NO integrar; aquí vive un integrador PROPIO,
// espejo conceptual de solver/derivar.ts. Admite fragmentos declarados —linealidad,
// regla de la potencia, exponenciales, logaritmo `1/x`, trigonométricas básicas y el arco
// tangente `1/(kx²+m)` y los binomios `1/(k(ax+b)^n+c)`, n=2..6, por fracciones parciales—
// sustitución lineal, sustituciones con razón racional exacta, partes para polinomios por
// exp/sin/cos, potencias trigonométricas y fracciones racionales con factores de grado ≤2.
// La admisión Hermite de texto exacto también obtiene partes racionales con factores de
// grado alto cuando el resto libre de cuadrados es cero o tiene residuos racionales;
// usa prueba algebraica y conserva
// el dominio original, antes de construir cualquier nodo numérico de compatibilidad.
//
// Las candidatas de la ruta histórica pasan además una GUARDA numérica —se deriva por diferencias
// finitas y debe reproducir el integrando en una muestra—; si no, se descarta y devuelve
// null. Esta evidencia no constituye prueba simbólica. La guarda usa derivación NUMÉRICA para no depender de que
// mathjs sepa derivar `abs`, `atan`, etc. La constante de integración es irrelevante en una
// integral definida (se cancela en la resta de Barrow), así que la primitiva se da sin `+C`.
//
// Como solver/derivar.ts, produce un STRING mathjs re-parseable; el panel lo pasa por `exprALatex`
// (misma tipografía que _graph). La entrada se normaliza e inserta el producto implícito.

const VAR = "x";

// Muestra para la guarda numérica: valores "anodinos" (no enteros, ambos signos, cerca y
// lejos del 0) para no caer en raíces, simetrías ni singularidades típicas (ídem solver/derivar.ts).
const MUESTRAS = [-7.3, -2.6, -1.2, -0.7, -0.3, 0.4, 1.1, 2.7, 5.8, 11.4];

/**
 * Canonicalización TRIGONOMÉTRICA: reescribe el integrando en el alfabeto mínimo `sin`/`cos` y
 * abre el ángulo doble. Es la reescritura que convierte expresiones "de identidad" en algo que
 * las reglas estructurales de abajo sí reconocen: `1/(csc 2x − cot 2x)` → `sin 2x/(1−cos 2x)` →
 * `cos x/sin x`, que ya es una derivada logarítmica. Se usa SOLO como reintento (ver
 * `integrarExpr`): la forma original va primero, para que `∫sin(2x)` siga saliendo `−cos(2x)/2`
 * y no la versión desarrollada. Las reglas propias van ANTES de las de mathjs para que actúen
 * sobre el árbol antes de que la simplificación genérica lo reordene.
 */
const REGLAS_TRIG: SimplifyRule[] = [
  { l: "csc(n1)", r: "1/sin(n1)" },
  { l: "sec(n1)", r: "1/cos(n1)" },
  { l: "cot(n1)", r: "cos(n1)/sin(n1)" },
  { l: "tan(n1)", r: "sin(n1)/cos(n1)" },
  { l: "sin(2*n1)", r: "2*sin(n1)*cos(n1)" },
  { l: "cos(2*n1)", r: "1-2*sin(n1)^2" },
  ...(simplifyAcotado.rules as SimplifyRule[]),
];

/** ¿La expresión contiene la variable de integración `x`? (un factor sin x es constante). */
function dependeDeX(n: Nodo): boolean {
  return n.filter((nodo: Nodo) => nodo.isSymbolNode === true && nodo.name === VAR).length > 0;
}

/** Valor numérico de un nodo CONSTANTE (sin x), o null si no evalúa a un número finito. */
function valorConstante(n: Nodo): number | null {
  try {
    const exacta = constanteExacta(n);
    const v = exacta ? Number(exacta.n)/Number(exacta.d) : n.evaluate();
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Coeficiente `a` de `u = a·x + b` si `u` es AFÍN en x (derivada constante NO nula), o null.
 * Es el gozne de la sustitución lineal: si du/dx es una constante a≠0, entonces u es una recta
 * y `∫f(u)dx = (1/a)F(u)`. Para `u = x` da a=1; para `2x+1` da 2; para `x²` (derivada 2x, no
 * constante) da null → esa función no admite la sustitución simple.
 */
function coefLineal(u: Nodo): string | null {
  try {
    const texto = u.toString(); if (texto.length > 512) return null;
    const entrada = leerEntradaSimbolica(texto, "lmath"); if (!entrada) return null;
    const inicio = performance.now(), opciones = () => ({ presupuesto: {
      operaciones: 12000, bits: 1024, milisegundos: Math.max(0, Math.floor(plazoSeguridad(24) - (performance.now() - inicio))),
    } });
    const p = ejecutarProveedorExacto({ operacion: "polinomio", expresion: entrada.expresion, variable: VAR }, opciones());
    if (p.estado === "calculado" && p.valor.operacion === "polinomio") {
      const v = p.valor.polinomio;
      if (v.length !== 2 || v[1].n === 0n) return null;
      const coeficiente = racionales.aTexto(v[1]);
      if (equivalenciaExactaPresentacion(coeficiente, parse(coeficiente).toString())) return coeficiente;
      // Preserve the original arithmetic when a collected numerator cannot be
      // represented by the compatibility parser (e.g. 1+10^-20).
      return derivativeAcotado(u as unknown as MathNode, VAR, { simplify: false }).toString();
    }
    if (p.estado !== "no-soportado") return null;
    const d = derivarGeneral(entrada.expresion, VAR, 1, opciones());
    if (d.estado !== "calculado" || simbolosDe(d.valor.derivada).length
        || !verificarDerivadaGeneral(entrada.expresion, VAR, 1, d.valor, opciones())) return null;
    const c = encerrarExpresionReal({ dominio: "real", expresion: d.valor.derivada, bitsAbsolutos: 8 }, opciones());
    return c.estado === "calculado" && (c.valor.inferior.n > 0n || c.valor.superior.n < 0n)
      ? expresionExactaTexto(d.valor.derivada) : null;
  } catch {
    return null;
  }
}

/** Factores de un PRODUCTO de nivel superior (solo `*`): `a*b*c` → [a,b,c]. */
function factoresProducto(n: Nodo): Nodo[] {
  if (n.type === "ParenthesisNode") return factoresProducto(n.content);
  if (n.type === "OperatorNode" && n.op === "*" && n.args.length === 2)
    return [...factoresProducto(n.args[0]), ...factoresProducto(n.args[1])];
  return [n];
}

/**
 * `∫ u^n dx` con `n` constante y `u = base` AFÍN en x. Regla de la potencia con sustitución
 * lineal: `n≠−1 → u^(n+1)/((n+1)·a)`; `n=−1 → ln|u|/a`. Devuelve string o null (base no afín).
 */
function integrarPotencia(base: Nodo, n: number, racional?: readonly [number, number] | null): string | null {
  const a = coefLineal(base);
  if (a === null) return null;
  const u = base.toString();
  if (n === -1) return `log(abs(${u}), e)/(${a})`; // ∫u⁻¹ = ln|u|/a
  const exacto = desdeDecimal(String(n));
  const siguiente = exacto && suma(exacto,rac(1n));
  const np1 = siguiente ? Number(siguiente.n)/Number(siguiente.d) : n + 1;
  if (racional && racional[1] !== 0) {
    const [p, q] = racional;
    return `((${u})^((${p + q})/${q}))*${q}/((${p + q})*(${a}))`;
  }
  return `((${u})^(${np1}))/((${np1})*(${a}))`;
}

/**
 * `∫ 1/q dx` con `q` dependiente de x. Casos: `q = base^k` (k const, base afín) → potencia de
 * exponente −k; `q` afín → `ln|q|/a`; `q = k·x²+m` (k,m>0, sin término lineal) → arco tangente
 * `atan(x·√(k/m))/√(k·m)`; binomio `k*u^n+b` → fracciones parciales reales.
 * null si no encaja ninguno.
 */
function integrarReciproco(q: Nodo): string | null {
  if (q.type === "ParenthesisNode") return integrarReciproco(q.content);
  if (q.type === "OperatorNode" && q.op === "*") {
    const fs = factoresProducto(q), variables = fs.filter(dependeDeX);
    if (variables.length === 1) {
      const I = integrarReciproco(variables[0]);
      const constantes = fs.filter(f => !dependeDeX(f));
      if (I !== null && constantes.length)
        return `(${I})/(${constantes.map(f => `(${f.toString()})`).join("*")})`;
    }
  }
  if (q.type === "OperatorNode" && q.op === "^" && q.args.length === 2 && !dependeDeX(q.args[1])) {
    const k = valorConstante(q.args[1]);
    if (k === null) return null;
    if (k === 1) return integrarReciproco(q.args[0]);
    const racional = exponenteRacional(q.args[1]);
    return integrarPotencia(q.args[0], -k, racional && [-racional[0],racional[1]]);
  }
  const a = coefLineal(q);
  if (a !== null) return `log(abs(${q.toString()}), e)/(${a})`;
  return integrarArcotangente(q) ?? integrarBinomio(q);
}

/** Raíces conjugadas de t^n+signo: coseno y seno exactos del semiplano superior. */
const RAICES_BINOMIOS: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  "2:1": [["0", "1"]],
  "2:-1": [],
  "3:1": [["1/2", "sqrt(3)/2"]],
  "3:-1": [["-1/2", "sqrt(3)/2"]],
  "4:1": [["sqrt(2)/2", "sqrt(2)/2"], ["-sqrt(2)/2", "sqrt(2)/2"]],
  "4:-1": [["0", "1"]],
  "5:1": [["(1+sqrt(5))/4", "sqrt(10-2*sqrt(5))/4"], ["(1-sqrt(5))/4", "sqrt(10+2*sqrt(5))/4"]],
  "5:-1": [["(sqrt(5)-1)/4", "sqrt(10+2*sqrt(5))/4"], ["-(1+sqrt(5))/4", "sqrt(10-2*sqrt(5))/4"]],
  "6:1": [["sqrt(3)/2", "1/2"], ["0", "1"], ["-sqrt(3)/2", "1/2"]],
  "6:-1": [["1/2", "sqrt(3)/2"], ["-1/2", "sqrt(3)/2"]],
};

function sinParentesis(n: Nodo): Nodo {
  return n.type === "ParenthesisNode" ? sinParentesis(n.content) : n;
}

/**
 * Fracciones parciales reales de 1/(k*u^n+b), u afín, n=2..6 y k,b constantes
 * reales no nulas. Con r=raíz_n(|b/k|), t=u/r y signo=sgn(b/k), cada raíz
 * conjugada c±is aporta signo*(-c*ln(t²-2ct+1)+2s*atan((t-c)/s))/n.
 * Las raíces reales aportan -signo*z*ln|t-z|/n. Se conserva la escala
 * 1/(k*u'*r^(n-1)) y el polo: no se cancela ningún factor del integrando.
 */
function integrarBinomio(q: Nodo): string | null {
  q = sinParentesis(q);
  if (q.type !== "OperatorNode" || !["+", "-"].includes(q.op) || q.args.length !== 2) return null;
  const [izquierda, derecha] = q.args;
  const dependeIzquierda = dependeDeX(izquierda), dependeDerecha = dependeDeX(derecha);
  if (dependeIzquierda === dependeDerecha) return null;
  const termino = dependeIzquierda ? izquierda : derecha;
  const constante = dependeIzquierda ? derecha : izquierda;
  const b = valorConstante(constante);
  if (b === null || b === 0) return null;
  const signoTermino = !dependeIzquierda && q.op === "-" ? -1 : 1;
  const signoConstante = dependeIzquierda && q.op === "-" ? -1 : 1;
  const factores = factoresProducto(termino);
  const variables = factores.filter(dependeDeX);
  if (variables.length !== 1) return null;
  let monomio = sinParentesis(variables[0]);
  let signoMonomio = signoTermino;
  if (monomio.type === "OperatorNode" && monomio.op === "-" && monomio.args.length === 1) {
    signoMonomio *= -1;
    monomio = sinParentesis(monomio.args[0]);
  }
  if (monomio.type !== "OperatorNode" || monomio.op !== "^" || monomio.args.length !== 2 || dependeDeX(monomio.args[1])) return null;
  const n = valorConstante(monomio.args[1]);
  if (n === null || !Number.isInteger(n) || n < 2 || n > 6) return null;
  const base = monomio.args[0], a = coefLineal(base);
  if (a === null) return null;
  const k = `(${signoMonomio})*(${factores.filter(f => !dependeDeX(f)).map(f => `(${f.toString()})`).join("*") || "1"})`;
  const valorK = valorConstante(parse(k) as unknown as Nodo);
  if (valorK === null || valorK === 0) return null;
  const signo = Math.sign(signoConstante * b) * Math.sign(valorK);
  const pares = RAICES_BINOMIOS[`${n}:${signo}`];
  const r = `nthRoot((${signo * signoConstante})*(${constante.toString()})/(${k}),${n})`;
  const t = `((${base.toString()})/(${r}))`;
  const terminos: string[] = [];
  if (signo === -1) terminos.push(`log(abs(${t}-1),e)/${n}`);
  if ((signo === 1 && n % 2 === 1) || (signo === -1 && n % 2 === 0))
    terminos.push(`(${signo})*log(abs(${t}+1),e)/${n}`);
  for (const [c, s] of pares) {
    const cuadratica = `(${t}^2-2*(${c})*${t}+1)`;
    terminos.push(`(${signo})*(-(${c})*log(${cuadratica},e)+2*(${s})*atan((${t}-(${c}))/(${s})))/${n}`);
  }
  // La pendiente también permanece simbólica (p.ej. sqrt(2), no su decimal).
  const pendiente = a;
  return `(${terminos.join("+")})/((${k})*(${pendiente})*(${r})^${n - 1})`;
}

/** `∫ 1/(k·x²+m) dx = atan(x·√(k/m))/√(k·m)` con k,m>0 y SIN término lineal; si no, null. */
function integrarArcotangente(q: Nodo): string | null {
  try {
    const e = leerEntradaSimbolica(q.toString(), "matematico"); if (!e) return null;
    const r = ejecutarProveedorExacto({ operacion: "polinomio", expresion: e.expresion, variable: VAR });
    if (r.estado !== "calculado" || r.valor.operacion !== "polinomio") return null;
    const p = r.valor.polinomio;
    if (p.length !== 3 || p[1].n !== 0n || p[2].n <= 0n || p[0].n <= 0n) return null;
    const k = racionales.aTexto(p[2]), m = racionales.aTexto(p[0]);
    return `atan(x*sqrt((${k})/(${m})))/sqrt((${k})*(${m}))`;
  } catch {
    return null;
  }
}

/**
 * DERIVADA LOGARÍTMICA: `∫ (c·q'/q) dx = c·ln|q|`. El cociente con x en numerador Y
 * denominador, del que cuelga una familia entera: `∫tan = ∫sin/cos`,
 * `∫cot = ∫cos/sin`, `∫2x/(x²+1)`, `∫f'/f` en general.
 *
 * Se deriva q y se demuestra simbólicamente p=c*q'. Una razón aproximadamente
 * constante en unos puntos no autoriza esta regla. La guarda global aporta otra
 * comprobación, sin sustituir esa identidad exacta.
 */
function integrarDerivadaLogaritmica(p: Nodo, q: Nodo): string | null {
  try {
    const dq = derivativeAcotado(q as unknown as MathNode, VAR) as unknown as Nodo;
    const razon = conConstantesExactas(parse(`(${p.toString()})/(${dq.toString()})`) as unknown as Nodo, n => simplifyAcotado(n as unknown as MathNode) as unknown as Nodo);
    if (dependeDeX(razon)) return null;
    const P = leerEntradaSimbolica(p.toString(), "matematico"), D = leerEntradaSimbolica(dq.toString(), "matematico"), C = leerEntradaSimbolica(razon.toString(), "matematico");
    if (!P || !D || !C) return null;
    const esperado = producto([C.expresion, D.expresion]);
    if (!iguales(normalizar(P.expresion), normalizar(esperado)) && !verificarIgualdadReal(P.expresion, esperado, { uso: "integrar", variable: VAR, supuestos: [] })) return null;
    return `(${razon.toString()})*log(abs(${q.toString()}), e)`;
  } catch { return null; }
}

/** `∫ b^u dx` con base `b` constante y exponente `u` AFÍN: `b^u/(a·ln b)` (b=e ⇒ ln b=1). */
function integrarExponencial(base: Nodo, exp: Nodo): string | null {
  const a = coefLineal(exp);
  if (a === null) return null;
  const b = base.toString();
  return `((${b})^(${exp.toString()}))/((${a})*log(${b}, e))`;
}

/** Tabla de antiderivadas de `f(u)` con `u` AFÍN (`a = du/dx`): trig, exp, √. null si no está. */
function integrarFuncion(nombre: string, arg: Nodo): string | null {
  const a = coefLineal(arg);
  if (a === null) return null; // argumento no afín: sin sustitución simple
  const u = arg.toString();
  switch (nombre) {
    case "sin": return `-cos(${u})/(${a})`;
    case "cos": return `sin(${u})/(${a})`;
    case "exp": return `exp(${u})/(${a})`;
    case "tan": return `-log(abs(cos(${u})), e)/(${a})`; // ∫tan = −ln|cos|
    case "cot": return `log(abs(sin(${u})), e)/(${a})`; // ∫cot = ln|sin|
    case "sec": return `log(abs(sec(${u})+tan(${u})), e)/(${a})`;
    case "csc": return `-log(abs(csc(${u})+cot(${u})), e)/(${a})`;
    case "sinh": return `cosh(${u})/(${a})`;
    case "cosh": return `sinh(${u})/(${a})`;
    case "sqrt": return `(2*(${u})^(3/2))/(3*(${a}))`; // ∫√u = (2/3)u^{3/2}/a
    default: return null;
  }
}

/**
 * Integra un nodo respecto de x devolviendo un STRING mathjs de la antiderivada, o null si no
 * sabe. Estructura: constante → c·x; suma/resta → linealidad; producto con UN solo factor
 * dependiente de x → saca las constantes; división → 1/constante o constante/q; potencia →
 * regla de la potencia o exponencial; función de un argumento → tabla; `x` suelto → x²/2.
 */
function integrar(n: Nodo): string | null {
  const basica = integrarBasica(n);
  if (basica !== null) return basica;
  const estructural = integrarEstructural(n);
  if (estructural !== null) return estructural;
  const leida = leerEntradaSimbolica(n.toString(), "matematico");
  if (!leida) return null;
  const r = integrarRacional(leida.expresion, VAR);
  return r.estado === "calculado" ? aMathjs(r.valor.primitiva)?.toString() ?? null : null;
}
function integrarBasica(n: Nodo): string | null {
  if (n.type === "ParenthesisNode") return integrar(n.content);

  // Constante (sin x): ∫c dx = c·x.
  if (!dependeDeX(n)) return `(${n.toString()})*x`;

  if (n.type === "OperatorNode") {
    const { op, args } = n;

    // Linealidad: ∫(f±g) = ∫f ± ∫g.
    if ((op === "+" || op === "-") && args.length === 2) {
      const A = integrar(args[0]);
      const B = integrar(args[1]);
      return A !== null && B !== null ? `(${A})${op}(${B})` : null;
    }
    if (op === "-" && args.length === 1) {
      const A = integrar(args[0]);
      return A !== null ? `-(${A})` : null;
    }

    // Producto: se sacan los factores constantes; solo integrable si queda UN factor con x
    // (no hay regla del producto general para integrar; dos factores con x → null).
    if (op === "*") {
      const factores = factoresProducto(n);
      const xdep = factores.filter(dependeDeX);
      if (xdep.length !== 1) return null;
      const I = integrar(xdep[0]);
      if (I === null) return null;
      const consts = factores.filter((f) => !dependeDeX(f));
      if (consts.length === 0) return I;
      return `(${consts.map((f) => `(${f.toString()})`).join("*")})*(${I})`;
    }

    // División.
    if (op === "/" && args.length === 2) {
      const [p, q] = args;
      if (!dependeDeX(q)) {
        const I = integrar(p); // ∫(p/const) = (1/const)·∫p
        return I !== null ? `(${I})/(${q.toString()})` : null;
      }
      if (!dependeDeX(p)) {
        const I = integrarReciproco(q); // ∫(const/q) = const·∫(1/q)
        return I !== null ? `(${p.toString()})*(${I})` : null;
      }
      return integrarDerivadaLogaritmica(p, q); // p y q con x: solo si p = c·q' (⇒ c·ln|q|)
    }

    // Potencia.
    if (op === "^" && args.length === 2) {
      const [base, exp] = args;
      if (dependeDeX(exp)) {
        return dependeDeX(base) ? null : integrarExponencial(base, exp); // b^u (b const)
      }
      const n2 = valorConstante(exp);
      if (n2 === -1) return integrarReciproco(base);
      return n2 !== null ? integrarPotencia(base, n2, exponenteRacional(exp)) : null;
    }
  }

  if (n.type === "FunctionNode") {
    const nombre = n.fn.name;
    const q = nombre === "sqrt" ? 2 : nombre === "cbrt" ? 3 :
      nombre === "nthRoot" && n.args.length === 2 ? valorConstante(n.args[1]) : null;
    if (q !== null && Number.isInteger(q) && q > 0) {
      let base = n.args[0];
      while (base.type === "ParenthesisNode") base = base.content;
      let p = 1;
      if (base.type === "OperatorNode" && base.op === "^") {
        const exponente = valorConstante(base.args[1]);
        if (exponente !== null && Number.isInteger(exponente)) { p = exponente; base = base.args[0]; }
      }
      // Una raíz par de una potencia par es un valor absoluto, no x^(p/q).
      if (q % 2 === 1 || p % 2 !== 0) return integrarPotencia(base, p / q, [p, q]);
    }
    if (n.args.length === 1) return integrarFuncion(nombre, n.args[0]);
  }

  if (n.type === "SymbolNode" && n.name === VAR) return "x^2/2"; // ∫x dx

  return null;
}

/**
 * ¿La derivada de `primitiva` reproduce `integrando` en la muestra? Deriva por DIFERENCIAS
 * FINITAS centradas (no depende de la derivación simbólica de mathjs) y compara. Ignora los
 * puntos donde el integrando o la primitiva no son finitos (dominio parcial) y exige un mínimo
 * de coincidencias para no aceptar por vacuidad. La constante de integración no afecta (se
 * deriva). Es evidencia numérica adicional, no una demostración de identidad.
 */
function verificaNumerica(integrando: string, primitiva: string): boolean {
  let f: (v: number) => unknown, F: (v: number) => unknown;
  try {
    f = compilarFuncion(integrando, VAR);
    F = compilarFuncion(primitiva, VAR);
  } catch {
    return false;
  }
  const h = 1e-6;
  let comparables = 0;
  for (const x of MUESTRAS) {
    const vf = f(x);
    if (typeof vf !== "number" || !Number.isFinite(vf)) continue;
    const F1 = F(x + h), F0 = F(x - h);
    if (typeof F1 !== "number" || typeof F0 !== "number" || !Number.isFinite(F1) || !Number.isFinite(F0)) return false;
    const aprox = (F1 - F0) / (2 * h); // derivada numérica central
    if (Math.abs(aprox - vf) > 1e-4 * (1 + Math.abs(vf))) return false;
    comparables++;
  }
  return comparables >= 3;
}

/**
 * Antiderivada simbólica de una expresión respecto de x, como STRING mathjs re-parseable, o
 * null si el integrador no la cubre o la GUARDA numérica la rechaza. Sin `+C` (irrelevante en
 * la integral definida). La entrada se normaliza (LaTeX/Unicode → mathjs) e inserta el producto
 * implícito, igual que el resto del pipeline.
 */
const cachePrimitivas = new Map<string, { texto: string; latexHermite?: string }>();
/** Only exact strings leave the private cache, never a mutable symbolic AST. */
export function primitivaHermiteLatexExacta(expr: string): string | null { return cachePrimitivas.get(expr)?.latexHermite ?? null; }
/** mathjs escribe `10000001` como `1.0000001e+7`. */
const CON_EXPONENTE = noTras(/[\w.]/, /(\d+)(?:\.(\d+))?e\+(\d+)/g);
const enterosSinExponente = (escrito: string, entera: string, decimales = "", cifras: string): string =>
  Number(cifras) <= 15 && decimales.length <= Number(cifras) ? entera + decimales.padEnd(Number(cifras), "0") : escrito;

export function integrarExpr(expr: string): string | null {
  if (cachePrimitivas.has(expr)) return cachePrimitivas.get(expr)!.texto;
  const hermite = integrarHermiteTexto(expr);
  if (hermite.estado === "conservada") return null;
  const resultado = hermite.estado === "verificada" ? hermite.texto : calcularPrimitiva(expr)?.replace(CON_EXPONENTE, enterosSinExponente) ?? null;
  // The legacy null result also includes an exhausted exact guard. It cannot
  // establish permanent lack of support: a later request gets its own budget.
  // Keep only obtained primitives; do not retry within this same request.
  if (resultado === null) return null;
  if (cachePrimitivas.size >= 64) cachePrimitivas.delete(cachePrimitivas.keys().next().value!);
  cachePrimitivas.set(expr, { texto: resultado, ...(hermite.estado === "verificada" ? { latexHermite: hermite.latex } : {}) });
  return resultado;
}

function calcularPrimitiva(expr: string): string | null {
  const norm = insertarProductoImplicito(normalizarEntrada(expr.trim())), inicio = performance.now();
  if (norm === "") return null;
  if (diagnosticarConstantes(norm)) return null;
  let raiz: Nodo;
  try {
    raiz = parse(norm) as unknown as Nodo;
    if (!equivalenciaExactaPresentacion(norm, raiz.toString())) return null;
  } catch {
    return null;
  }
  // Forma ORIGINAL primero (conserva la tipografía natural: `∫sin(2x) = −cos(2x)/2`); si no la
  // cubre, se reintenta sobre la canonicalización trigonométrica, que resuelve las expresiones
  // escritas "por identidad" (`1/(csc 2x − cot 2x)` es `cot x`). La guarda de abajo compara
  // siempre contra el integrando ORIGINAL, así que el reintento no puede colar una primitiva mala.
  let cruda = integrar(raiz);
  if (cruda === null) {
    try {
      cruda = integrar(conConstantesExactas(raiz, n => simplifyAcotado(n as unknown as MathNode, REGLAS_TRIG) as unknown as Nodo));
    } catch {
      return null;
    }
  }
  if (cruda === null) {
    // Si el integrador se quedó sin plazo, la forma no debe depender de lo rápido que sea el equipo.
    if (performance.now() - inicio >= plazoSeguridad(24)) return null;
    const porPasos = integrarPorPasos(expr)?.F.toString();
    return porPasos && verificaNumerica(norm, porPasos) ? porPasos : null;
  }

  // Limpieza (fracciones colapsadas, constantes reducidas: log(e)→1, etc.) y RE-SIMBOLIZACIÓN
  // de las constantes que simplify decimaliza (`∫2^x = 2^x/\ln 2`, no `1.4427·2^x`), último
  // paso para que simplify no las vuelva a decimalizar. Tolerante: conserva la cruda si falla.
  let limpio = cruda;
  try {
    limpio = conConstantesExactas(parse(cruda) as unknown as Nodo, n =>
      combinarFracciones(combinarFracciones(limpiarFormaExacta(resimbolizarConstantes(
        simplifyAcotado(n as unknown as MathNode, {}, { fractionsLimit: 1000000000 }) as unknown as Nodo))))).toString();
    limpio = limpiarFormaExacta(sinParentesisRedundantes(coeficientesAlFrente(parse(limpio) as unknown as Nodo))).toString();
  } catch { /* se conserva la cruda, sin decimalizarla como alternativa */ }

  if (limpio !== cruda) {
    // Numerical closeness cannot authorize rounding an exact coefficient.
    if (!equivalenciaExactaPresentacion(cruda, limpio)) limpio = cruda;
  }
  if (verificaNumerica(norm, limpio)) return limpio;
  // simplify puede decimalizar 5/3 y perder el dominio negativo de una raíz impar.
  return verificaNumerica(norm, cruda) ? cruda : null;
}
