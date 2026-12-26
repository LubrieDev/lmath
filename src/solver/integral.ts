import {presentarRacionalTexto,primitivaLaurentTexto,integrarCuadradoAfinTexto,leerEntradaSimbolica,presentarProductoCocientesTexto} from "../CAS/api";
import { equivalenciaExactaPresentacion } from "../algebra/expr/equivalenciaExacta";
import { normalizarEntrada } from "../algebra/parser";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { exprALatex } from "../algebra/latex";
import { formaCorta } from "../expresiones/presentar";
import { limpiarTex, opcionesTexExactas } from "../algebra/latex/nodoATex";
import { compilarExpresion } from "../algebra/evaluador";
import { simplificarEcuaciones, simplificarEnIntervalo } from "../algebra/simplificar";
import { parse, type MathNode } from "mathjs";
import { simplifyAcotado } from "../algebra/expr/simplifyAcotado";
import { constanteExacta } from "../math/simbolico/constanteExacta";
import { plegarUnoElevado } from "../algebra/expr/plegarUnoElevado";
import { radicalDecimalViable } from "../algebra/potenciaRacional";
import type { Nodo } from "../algebra/expr/nodo";
import { expandirFactorRacionalConstante } from "../algebra/expr/expansion";
import { conConstantesExactas, limpiarFormaExacta, normalizarConstantesExactas, racionalizarBinomiosConstantes } from "../algebra/expr/constantesExactas";
import { combinarFracciones, formatearCanonico, rationalizeSeguro } from "../algebra/formato";
import { diagnosticarConstantes } from "../algebra/expr/diagnosticoConstante";
import { integrarExpr, primitivaHermiteLatexExacta } from "./integrar";
import { extraerIntegral, intervaloHermiteTextoValido, convergenciaRacionalTexto, primitivaIntegralDefinidaExactaTexto, expresionExactaLatex, racional, type Integral, type PuntoLimiteRacional } from "../CAS/api";


// ─────────────────────────────────────────────
// Integral definida (bloque _integral)
// ─────────────────────────────────────────────
//
// El bloque _integral grafica una función f(x) (el INTEGRANDO, un objeto explícito
// normal reutilizando todo el motor de _graph) y, encima, sombrea la región bajo la
// curva entre dos límites a y b mostrando el VALOR del área con signo. Aquí quedan el
// LaTeX histórico del panel y la evaluación de límites; la lectura vive en CAS/puente.
//
// La entrada PRINCIPAL es LaTeX —`\int_{a}^{b} x^{2}\,dx`—, la forma en que de verdad se
// escribe una integral; se acepta además, por comodidad, una forma por líneas
// (`f(x)=…` / `a=…` / `b=…`). Sigue el mismo patrón que solver/derivar.ts: extrae piezas de texto
// crudas y deja que cada consumidor las pase por el pipeline compartido
// (`insertarProductoImplicito(normalizarEntrada(…))` para graficar/evaluar, `exprALatex`
// para el panel) → tipografía y semántica idénticas a _graph, sin duplicar reglas.

// Compatibilidad para herramientas históricas; los consumidores usan CAS/api.
export { type Integral, extraerIntegral, nombresReservadosIntegral, notacionLatex } from "../CAS/api";

/**
 * Evalúa un límite (`a`/`b`) a número, o null si es simbólico o no evaluable (`a`, `b` sin
 * valor, `\pi/0`…). Lo usan el área y el panel para decidir si hay un valor que mostrar.
 * Pasa por la MISMA ruta que grafica el motor.
 */
export function evaluarLimite(raw: string): number | null {
  const norm = insertarProductoImplicito(normalizarEntrada(raw.trim()));
  if (norm === "") return null;
  try {
    const v = compilarExpresion(norm)({});
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Un exponente decimal que NO da un radical legible se escribe como la fracción que ya es:
 * `x^{0.1}` → `x^{\frac{1}{10}}`, `3^{1-0.1}` → `3^{\frac{9}{10}}`. Los coeficientes de este mismo
 * panel ya salen en fracciones; un exponente decimal junto a ellos mezclaba las dos notaciones,
 * y con un deslizador (que entrega `0.1`, no `1/10`) pasaba siempre.
 *
 * Solo cuando no cambia el significado ni el dominio (ver «Decimal exponents and readable
 * radicals» en docs/modules/algebra.md): la fracción reducida tiene denominador ≤ 10 (`0.333` y
 * `0.98` conservan su decimal, como dice la política); y el denominador es par, o la base es una
 * constante positiva, o es la variable con el intervalo entero en positivos —un denominador
 * impar sobre una base negativa añadiría una rama real que el evaluador decimal no admite—.
 * Si hay un radical legible no se toca: esa decisión sigue siendo de la política compartida.
 */
function exponentesDecimalesEnFraccion(expr: string, it?: Integral): string {
  try {
    const nodo = parse(insertarProductoImplicito(normalizarEntrada(expr))) as unknown as Nodo;
    const a = it ? evaluarLimite(it.a) : null, b = it ? evaluarLimite(it.b) : null;
    const intervaloPositivo = a !== null && b !== null && Math.min(a, b) > 0;
    let cambio = false;
    const nuevo = nodo.transform((n: Nodo) => {
      if (n.type !== "OperatorNode" || n.op !== "^" || n.args?.length !== 2) return n;
      const [base, exponente] = n.args;
      if (!exponente.filter((h: Nodo) => h.type === "ConstantNode" && !Number.isInteger(h.value)).length) return n;
      const r = constanteExacta(exponente);
      if (!r || r.d === 1n || r.d > 10n) return n;
      if (radicalDecimalViable(r, base.toString(), exponente.toString())) return n;
      const b0 = constanteExacta(base);
      const variable = base.type === "SymbolNode" && it !== undefined && base.name === it.variable;
      if (!(r.d % 2n === 0n || (b0 !== null && b0.n > 0n) || (variable && intervaloPositivo))) return n;
      cambio = true;
      if (b0 !== null && b0.n > 0n && b0.n === b0.d) return parse("1") as unknown as Nodo;
      return parse(`(${base.toString()})^(${r.n}/${r.d})`) as unknown as Nodo;
    });
    return cambio ? nuevo.toString() : expr;
  } catch { return expr; }
}

/** La integral tal como la muestran los paneles de operador y primitiva. */
function integralParaMostrar(source: string): Integral | null {
  const it = extraerIntegral(source);
  return it && { ...it, integrando: plegarUnoElevado(it.integrando), integrandoDisplay: plegarUnoElevado(it.integrandoDisplay) };
}

/** LaTeX de una pieza cruda por el pipeline compartido; marcador si falla/está vacía. */
function latexSeguro(expr: string, it?: Integral): string {
  expr = exponentesDecimalesEnFraccion(expr, it);
  try {
    const norm = insertarProductoImplicito(normalizarEntrada(expr));
    const nodo = parse(norm) as unknown as Nodo;
    const candidata = exprALatex(expr, true);
    const vuelta = insertarProductoImplicito(normalizarEntrada(candidata));
    // Typography also compacts arithmetic. Check the actual printed expression,
    // rather than only the compatibility parser's intermediate tree.
    if (!equivalenciaExactaPresentacion(norm, nodo.toString())) {
      const leida = leerEntradaSimbolica(norm, "lmath");
      return leida ? expresionExactaLatex(leida.expresion) : "\\text{[...]}";
    }
    // Keep the ordinary function glyphs but skip algebraic compaction when its
    // output is unproved. This tree still contains the written affine divisor.
    if (!equivalenciaExactaPresentacion(norm, vuelta, it ? {variable:it.variable,inferior:it.a,superior:it.b} : undefined))
      return limpiarTex(nodo.toTex(opcionesTexExactas(nodo)));
    return candidata || "\\text{[...]}";
  } catch {
    return "\\text{[...]}";
  }
}

function limiteLatex(expr: string): string {
  try {
    const norm = insertarProductoImplicito(normalizarEntrada(expr));
    // Reuse the domain-checked simplifier before exact display normalization.
    // Root extraction alone can leave an unreduced coefficient: 2*sqrt(3)/4.
    const reducida = simplificarEcuaciones([norm])[0];
    const candidata = normalizarConstantesExactas(parse(reducida) as unknown as Nodo).toString();
    return latexSeguro(equivalenciaExactaPresentacion(norm, candidata) ? candidata : norm);
  } catch { return latexSeguro(expr); }
}

function expandirNumeradorConstante(n: Nodo): Nodo {
  const expandir = (m: Nodo): Nodo => m.filter((h, path) => h.isSymbolNode === true && path !== "fn").length ? m
    : conConstantesExactas(m, protegida => rationalizeSeguro(protegida) ?? protegida);
  if (n.type === "ParenthesisNode" || (n.op === "-" && n.args.length === 1))
    return n.map(expandirNumeradorConstante);
  if (n.op === "/") return n.map((h, path) => path === "args[0]" ? expandir(h) : h);
  return expandir(n);
}

function expresionSimplificada(it: Integral, expr: string, reducir = true): string {
  const norm = insertarProductoImplicito(normalizarEntrada(expr));
  // El diagnóstico impide reducir una expresión inválida, pero la conversión
  // tipográfica a fracciones se aplica siempre después, en latexSeguro.
  if (diagnosticarConstantes(norm)) return norm;
  const a = evaluarLimite(it.a), b = evaluarLimite(it.b);
  const intervalo = a !== null && b !== null && Number.isFinite(a) && Number.isFinite(b)
    ? { variable: it.variable, min: Math.min(a, b), max: Math.max(a, b) } : undefined;
  const simplificar = (s: string) => intervalo
    ? simplificarEnIntervalo(s, intervalo, [it.a, it.b]) : simplificarEcuaciones([s])[0];
  const sencilla = reducir ? simplificar(expr) : norm;
  const original = parse(sencilla) as unknown as Nodo;
  // Protege raíces y potencias mientras reduce coeficientes, después aplana las
  // fracciones. No pasar de nuevo por el simplificador: reintroduce x^(-p/q).
  const presentar = (n: Nodo): string => formatearCanonico(limpiarFormaExacta(conConstantesExactas(
    limpiarFormaExacta(n), protegida => combinarFracciones(simplifyAcotado(
      protegida as unknown as MathNode,
      [...simplifyAcotado.rules, "(n1+n2)/n3 -> n1/n3+n2/n3"], {},
      { fractionsLimit: 1000000000 },
    ) as unknown as Nodo), true), false));
  const contextoExacto={variable:it.variable,inferior:it.a,superior:it.b};
  let mejor = equivalenciaExactaPresentacion(norm,sencilla,contextoExacto) ? sencilla : norm;
  // Candidate lengths are measured only after proving their actual value and
  // domain. Repeated strings need one formatting pass per presentation search.
  const longitudes=new Map<string,number>();
  const longitud=(texto:string):number=>{
    const anterior=longitudes.get(texto);if(anterior!==undefined)return anterior;
    const valor=latexSeguro(texto,it).length;longitudes.set(texto,valor);return valor;
  };
  const vistas=new Set<string>();
  const candidatas = [original];
  // También se mira antes de simplificar: expandir x*(a√p-b√q) puede
  // ocultar que el denominador contiene un binomio constante racionalizable.
  for (const base of [original, normalizarConstantesExactas(parse(norm) as unknown as Nodo)]) {
    const conjugada = racionalizarBinomiosConstantes(base).toString();
    if (conjugada !== base.toString()) candidatas.push(parse(simplificar(conjugada)) as unknown as Nodo);
  }
  for (const n of candidatas) {
    const presentada = presentar(n);
    // El conjugado puede dejar k*(a*sqrt(p)+b*sqrt(q)). Desarrollarlo permite
    // comparar la fracción final, sin penalizar los paréntesis intermedios.
    // Solo se expande el numerador constante, con presupuesto y raíces
    // protegidas: distribuir el denominador escondería de nuevo el conjugado.
    const expandida = formatearCanonico(expandirNumeradorConstante(parse(presentada) as unknown as Nodo));
    for (const candidata of [presentada, expandida]) {
      if(vistas.has(candidata))continue;vistas.add(candidata);
      if(equivalenciaExactaPresentacion(norm,candidata,contextoExacto)&&longitud(candidata)<longitud(mejor))mejor=candidata;
    }
  }
  // Preferencia final de presentación: k*(a-b) → k*a-k*b solo en
  // denominadores constantes. Aplicar después de elegir el conjugado evita
  // ocultarlo durante la búsqueda; la identidad distributiva conserva sus ceros.
  let desarrollado = false;
  const desarrollar = (n: Nodo): Nodo => {
    const m = n.map(desarrollar);
    return m.op === "/" ? m.map((h, path) => {
      if (path !== "args[1]") return h;
      const expandida = expandirFactorRacionalConstante(h);
      if (expandida !== h) desarrollado = true;
      return expandida;
    }) : m;
  };
  const final = desarrollar(parse(mejor) as unknown as Nodo);
  const candidata = desarrollado ? formatearCanonico(final) : mejor;
  return equivalenciaExactaPresentacion(norm, candidata, contextoExacto) ? candidata : norm;
}

/**
 * LaTeX del OPERADOR sin evaluar (vista "Original" del panel): `\int_{a}^{b} f\,dx`, con
 * cada pieza por el pipeline tipográfico compartido (misma tipografía que _graph).
 * Bloque no reconocido → operador con marcadores `\text{[...]}` (sigue leyéndose como una
 * integral incompleta, no como texto suelto).
 */
export function integralOperadorLatex(source: string): string {
  const it = integralParaMostrar(source);
  if (!it) return `\\int_{\\text{[...]}}^{\\text{[...]}}\\text{[...]}\\,dx`;
  const productoPropio = presentarProductoCocientesTexto(it.integrandoDisplay, { soloLaurentTrascendente: true });
  if (productoPropio.estado === "calculado")
    return `\\int_{${limiteLatex(it.a)}}^{${limiteLatex(it.b)}} ${productoPropio.valor.latex}\\,d${it.variable}`;
  // El integrando se muestra SIMPLIFICADO, igual que el operador de _derivate muestra la
  // función ya simplificada: misma filosofía "tu expresión original, adaptada al bloque".
  // Si la simplificación falla, se conserva el integrando crudo (nunca rompe el panel).
  let integrando = it.integrandoDisplay;
  try { integrando = expresionSimplificada(it, integrando); } catch { /* conserva el crudo */ }
  const exacta=presentarRacionalTexto(it.integrando,{intervalo:[it.a,it.b]},it.variable==="x"?latexSeguro(integrando,it):undefined);
  const cuerpo=exacta.estado==="verificada"?exacta.latex.replace(/\bx\b/g,it.variable):exacta.estado==="conservada"?latexSeguro(it.integrandoDisplay,it):latexSeguro(integrando,it);
  return `\\int_{${limiteLatex(it.a)}}^{${limiteLatex(it.b)}} ${cuerpo}\\,d${it.variable}`;
}

/**
 * LaTeX de la PRIMITIVA en forma de la regla de Barrow (vista "Primitiva" del panel):
 * `\left[F(x)\right]_{a}^{b}`, con `F` la antiderivada simbólica del integrando (`integrarExpr`)
 * por el pipeline tipográfico compartido y los límites simplificados. Devuelve null si el integrador
 * NO cubre este integrando (o su primitiva no supera la guarda numérica): el panel cae entonces
 * al VALOR numérico, igual que antes. Es el análogo de `derivadaLatex` para _integral, pero
 * puede fallar (integrar es más difícil que derivar), y por eso avisa con null en vez de un
 * marcador `\text{[...]}` (que sí se usa cuando ni siquiera hay una integral reconocible).
 */
const primitivasImpropias = new Map<string, string>();
export function integralPrimitivaLatex(source: string): string | null {
  const it = integralParaMostrar(source);
  if (!it) return null;
  const almacenada = primitivasImpropias.get(source); if (almacenada !== undefined) return almacenada;
  if (!/(?:∞|infty|Infinity|\binf\b)/.test(it.a + it.b)) {
    const afin = integrarCuadradoAfinTexto(it.integrando, undefined, {}, texto => {
      const propuesta = formatearCanonico(combinarFracciones(parse(texto) as unknown as Nodo));
      return { texto: propuesta, latex: exprALatex(propuesta) };
    });
    if (afin.estado === "conservada") return null;
    if (afin.estado === "verificada") {
      const presentada = /^[a-zA-Z]$/.test(it.variable) && it.variable !== "x" ? afin.latex.replace(/\bx\b/g, it.variable) : afin.latex;
      return `\\left[${presentada}\\right]_{${limiteLatex(it.a)}}^{${limiteLatex(it.b)}}`;
    }
  }
  const convergencia = convergenciaRacionalTexto(it.integrando, it.a, it.b);
  if (convergencia.estado === "calculado") {
    if (convergencia.valor.tipo === "divergente") return null;
    if (convergencia.valor.tipo === "impropia-convergente") {
      const r = primitivaIntegralDefinidaExactaTexto(it.integrando, it.a, it.b);
      if (r.estado !== "calculado" || r.valor.tipo !== "primitiva") return null;
      const presentada = /^[a-zA-Z]$/.test(it.variable) && it.variable !== "x" ? r.valor.latex.replace(/\bx\b/g, it.variable) : r.valor.latex;
      // Independent endpoint limits express ordinary convergence. Greek bound
      // variables cannot collide with the parser's one-letter Latin variable.
      const sentido = r.valor.integral.convergencia.orientacion;
      // Render the certified exact bounds, bypassing compatibility arithmetic.
      const extremo = (punto: PuntoLimiteRacional, signo: "+" | "-") => punto.tipo === "infinito"
        ? `${punto.signo < 0 ? "-" : ""}\\infty` : `${expresionExactaLatex(racional(punto.valor))}^{${signo}}`;
      const a = extremo(r.valor.integral.convergencia.inferior, sentido < 0 ? "-" : "+");
      const b = extremo(r.valor.integral.convergencia.superior, sentido < 0 ? "+" : "-");
      // Root sums bind alpha themselves. Use distinct endpoint names rather
      // than giving that root variable a second meaning in the same formula.
      const [inicio, fin] = r.valor.representacion === "raices" ? ["\\gamma", "\\delta"] : ["\\alpha", "\\beta"];
      const latex = `\\lim_{\\substack{${fin}\\to ${b}\\\\${inicio}\\to ${a}}}\\left[${presentada}\\right]_{${inicio}}^{${fin}}`;
      if (primitivasImpropias.size >= 32) primitivasImpropias.delete(primitivasImpropias.keys().next().value!);
      primitivasImpropias.set(source, latex); return latex;
    }
  } else if (convergencia.estado !== "no-soportado") return null;
  const primitiva = integrarExpr(it.integrando);
  if (!primitiva) {
    const r = primitivaIntegralDefinidaExactaTexto(it.integrando, it.a, it.b);
    if (r.estado !== "calculado" || r.valor.tipo !== "primitiva") return null;
    const presentada = /^[a-zA-Z]$/.test(it.variable) && it.variable !== "x" ? r.valor.latex.replace(/\bx\b/g, it.variable) : r.valor.latex;
    const extremo = (punto: PuntoLimiteRacional) => punto.tipo === "infinito"
      ? `${punto.signo < 0 ? "-" : ""}\\infty` : expresionExactaLatex(racional(punto.valor));
    return `\\left[${presentada}\\right]_{${extremo(r.valor.integral.convergencia.inferior)}}^{${extremo(r.valor.integral.convergencia.superior)}}`;
  }
  const hermite = primitivaHermiteLatexExacta(it.integrando);
  if (hermite !== null) {
    const intervalo = intervaloHermiteTextoValido(it.integrando, it.a, it.b);
    if (intervalo.estado !== "calculado" || !intervalo.valor) return null;
    const presentada = /^[a-zA-Z]$/.test(it.variable) && it.variable !== "x" ? hermite.replace(/\bx\b/g, it.variable) : hermite;
    return `\\left[${presentada}\\right]_{${limiteLatex(it.a)}}^{${limiteLatex(it.b)}}`;
  }
  // La primitiva se computa en `x` (integrarExpr trabaja en su `VAR`); se re-expresa en la
  // variable ESCRITA por el usuario para que el corchete de Barrow y el operador coincidan
  // (`\int_0^1 t^2\,dt` → `[t^3/3]`, no `[x^3/3]`). Solo variables de una letra distintas de x.
  const enVar = /^[a-zA-Z]$/.test(it.variable) && it.variable !== "x"
    ? primitiva.replace(/\bx\b/g, it.variable) : primitiva;
  let presentada = enVar;
  try { presentada = expresionSimplificada(it, enVar, false); } catch { /* conserva la primitiva verificada */ }
  let exacta=primitivaLaurentTexto(it.integrando);
  const propuesta=it.variable==="x"?latexSeguro(presentada,it):undefined;
  // Keep a compact exact provider result when conservative legacy cleanup has
  // retained a long, unsimplified coefficient. Shorter historical proposals
  // still require the provider's independent derivative check.
  if(exacta.estado==="verificada"&&propuesta&&propuesta.length<exacta.latex.length)
    exacta=primitivaLaurentTexto(it.integrando,{},propuesta);
  if(exacta.estado==="conservada")return null;
  const latex=exacta.estado==="verificada"?exacta.latex.replace(/\bx\b/g,it.variable):propuesta??latexSeguro(presentada,it);
  return `\\left[${formaCorta(latex)?.tex ?? latex}\\right]_{${limiteLatex(it.a)}}^{${limiteLatex(it.b)}}`;
}

/**
 * LaTeX de la integral EVALUADA (vista "Valor" del panel): `\int_{a}^{b} f\,dx <conector> <cuerpo>`.
 * `conector` es `=` (valor exacto) o `\approx` (impropia convergente, valor aproximado). El
 * cuerpo lo provee el llamador ya renderizado (número o etiqueta), como `derivar.derivadaLatex`.
 */
export function integralValorLatex(source: string, cuerpoLatex: string, conector = "="): string {
  return `${integralOperadorLatex(source)} ${conector} ${cuerpoLatex}`;
}
