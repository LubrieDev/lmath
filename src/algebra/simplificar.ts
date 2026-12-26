import { parse, simplify, type MathNode } from "mathjs";
import { simplifyAcotado } from "./expr/simplifyAcotado";

import { conservarRadianes, normalizarEntrada } from "./parser";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { componenteParametrica } from "../engine/parsing/componentesParametricas";
import { transformarSinRestriccion } from "../engine/parsing/restriccionDominio";
import { bloqueALatex } from "./latex";
import {
  formatearCanonico, racionalizarFracciones, combinarYordenar, combinarFracciones,
  profundidadFraccion, rationalizeSeguro, resimbolizarConstantes, sinParentesisRedundantes, opNodo, type Nodo,
} from "./formato";
import { mismaFuncion, type IntervaloComparacion } from "../math/dominio";
import { diagnosticarConstantes } from "./expr/diagnosticoConstante";
import { conConstantesExactas, limpiarFormaExacta, contieneConstantesAlgebraicas } from "./expr/constantesExactas";
import { compactarExpresion } from "./expr/compactar";
import {
  expandirPolinomioTexto, simplificarElementalTexto, simplificarRacionalTexto, presentarProductoCocientesTexto,
  leerEntradaSimbolica, operarExpresionExacta, verificarOperacionExpresion, expresionExactaTexto,
} from "../CAS/api";
import { sumaComparableNormalizada } from "./expr/ordenExponentes";
import { equivalenciaExactaPresentacion } from "./expr/equivalenciaExacta";
import { funcNodo } from "./expr/nodo";
import { LIMITE_FRACCIONES } from "./expr/fracciones";
import { plegarUnoElevado } from "./expr/plegarUnoElevado";

// ─────────────────────────────────────────────
// Simplificar y expandir
// ─────────────────────────────────────────────
//
// Los adaptadores exactos de polinomios e identidades elementales admiten primero
// sus fragmentos y verifican resultado y formato. El pipeline histórico descrito
// a continuación sigue atendiendo las entradas restantes.
//
// Reduce y DESARROLLA una expresión preservando la equivalencia, reutilizando mathjs:
//   • `rationalize` lleva un polinomio (o fracción de polinomios) a FORMA CANÓNICA:
//     expande potencias enteras y productos, reduce términos semejantes, evalúa
//     constantes, quita ×1/+0/^1 y dobles negativos, y combina fracciones.
//   • Para lo NO polinómico (sin, tan, log…) rationalize no aplica → `simplify` (reduce
//     lo que pueda; sin x + cos x se deja intacto). Así no se modifica lo irreducible.
//   • NO se hace `simplify(rationalize(...))`: simplify re-factoriza lo expandido.
//
// El resultado se reformatea con `formatearCanonico` (variables antes que constantes en
// lo polinómico: `-2x + 6`; "positivos primero" si hay funciones: `2 - tan(x)`) para (a)
// dar la MISMA forma que Despejar —así Simplificar tras Despejar es un no-op— y (b) ser
// IDEMPOTENTE en formato → detectar de forma fiable cuándo la transformación no cambia nada.
//
// Produce ecuaciones como STRING mathjs (encadenable); el LaTeX deriva por `bloqueALatex`.

// Reglas EXTRA sobre las de fábrica de `simplify`. Solo identidades válidas en TODO ℝ
// (no alteran el dominio de lo graficado, que es la expresión original):
//   • log(e^u) = u — cierto para todo u real (e^u > 0 siempre). mathjs no la trae y
//     dejaba `\ln(e^{3x})` sin reducir; con ella → `3x`.
// NO se añade la inversa e^(log u) = u: solo vale para u > 0 (cambiaría el dominio
// aparente respecto de la curva dibujada). Mismo criterio por el que (x²−1)/(x−1)
// NO se cancela a x+1 (difieren en x=1).
const REGLAS_SIMPLIFY: unknown[] = (simplify as unknown as { rules: unknown[] }).rules
  .concat([
    // `log(e^u) = u` vale en TODO ℝ (`e^u > 0` siempre). Se cubren las DOS escrituras del
    // logaritmo natural: la de mathjs (`log` de un argumento) y la que emiten nuestros
    // módulos con la base explícita (`log(u, e)`), necesaria desde que un `log` sin base
    // significa base 10 al releerse. La inversa `e^(log u) = u` NO se añade: solo vale para
    // u > 0 y cambiaría el dominio aparente respecto de la curva dibujada.
    "log(e^n1) -> n1", "log(e) -> 1",
    "log(e^n1, e) -> n1", "log(e, e) -> 1",
    // Identidades trigonométricas que mathjs tampoco trae. Todas valen en TODO ℝ, que es
    // el listón de esta lista: la pitagórica no tiene excepciones, y las tres paridades
    // conservan el dominio exacto (`tan(-x)` y `-tan(x)` tienen los mismos polos). Se dejan
    // FUERA las que mueven el dominio o solo valen en un intervalo (`asin(sin x) = x` no es
    // cierta fuera de [−π/2, π/2]) y las que no simplifican nada (`2 sin x cos x = sin 2x`
    // es un cambio de forma, no una reducción).
    "sin(n1)^2 + cos(n1)^2 -> 1",
    "cos(n1)^2 + sin(n1)^2 -> 1",
    "sin(-n1) -> -sin(n1)",
    "cos(-n1) -> cos(n1)",
    "tan(-n1) -> -tan(n1)",
    // La raíz par de un cuadrado es el VALOR ABSOLUTO, no la base. `√(u²) = u` es el error de
    // manual —falso para todo u<0— y por evitarlo el motor no reducía nada: dejaba `√(x²)` tal
    // cual, que es correcto pero es el radical de un cuadrado sin resolver. `|u|` sí es cierto
    // en TODO ℝ, y además es la forma canónica real de esa expresión.
    "sqrt(n1^2) -> abs(n1)",
    "nthRoot(n1^2, 2) -> abs(n1)",
    // Y al revés: elevar un módulo al cuadrado lo borra, porque el cuadrado ya es no negativo.
    // Las dos formas están definidas en todo ℝ y valen lo mismo, así que la igualdad no lleva
    // condición. Encadenadas, `√(|u|²)` acaba en `|u|`.
    "abs(n1)^2 -> n1^2",
    "abs(-n1) -> abs(n1)",
    "abs(abs(n1)) -> abs(n1)",
  ]);

// Presupuesto de las fracciones que mathjs recupera durante el álgebra general.
// La legibilidad de exponentes decimales se decide aparte en potenciaRacional:
// conConstantesExactas protege los rechazados antes de entrar en mathjs.
const OPCIONES_SIMPLIFY = { fractionsLimit: LIMITE_FRACCIONES };

/** Simplifica y expande una expresión YA NORMALIZADA (mathjs). Nodo equivalente, o null.
 *  La expansión pasa por `rationalizeSeguro`: si el polinomio desbordaría el presupuesto
 *  de monomios (el corazón `(x²+y²−1)³=x²y³` colgaba aquí el hilo de Obsidian, y con él
 *  la nota entera) se cae a `simplify`, que NO expande potencias y siempre termina. La
 *  fórmula se muestra entonces sin desarrollar: degradación honesta, no congelación. */
export function simplificarExpr(exprNorm: string): Nodo | null {
  let base: Nodo;
  try { base = parse(exprNorm) as unknown as Nodo; } catch { return null; }
  return conConstantesExactas(base, (protegida) => {
    const contieneFracciones = contieneConstantesAlgebraicas(base) && protegida.filter(n => n.op === "/").length > 0;
    const r = contieneFracciones ? null : rationalizeSeguro(protegida);
    if (r) return r;
    try {
      return simplifyAcotado(protegida as unknown as MathNode, REGLAS_SIMPLIFY as never,
        {}, contieneFracciones ? { fractionsLimit: 1000000000 } : OPCIONES_SIMPLIFY) as unknown as Nodo;
    } catch { return protegida; }
  });
}

// El guardián de fidelidad (valor Y dominio) vive en `math/dominio`, con el análisis de
// condiciones del que depende, y lo comparte con `derivar`: los dos hacen la misma pregunta
// —«¿esta forma es la misma función que aquella?»— y tenían dos respuestas distintas, las dos
// ciegas al mismo punto.

/** Formato final compartido: reordena factores/combina semejantes (`combinarYordenar`),
 *  recupera fracciones exactas de los decimales de `rationalize` (`0.5x`→`x/2`), RE-SIMBOLIZA
 *  las constantes irracionales que `rationalize`/`simplify` decimalizan (`sqrt(2)`→`1.4142…`,
 *  `\pi`, `\ln k`; mismo paso que cierra `derivar`/`integrar`) y ordena canónico (variables
 *  antes que constantes). Idempotente en formato. */
function formatear(n: Nodo): string {
  // `sinParentesisRedundantes` cierra el formato: sin él, un mismo árbol se serializaba distinto
  // según cómo se hubiera construido (`(3) / (y)` vs `3 / y`) y Simplificar no era idempotente.
  return formatearCanonico(limpiarFormaExacta(conConstantesExactas(n, protegida =>
    resimbolizarConstantes(racionalizarFracciones(combinarYordenar(protegida)))), false));
}

const costo = (n: Nodo): [number, number] => [profundidadFraccion(n), n.toString().length];
const menor = (a: [number, number], b: [number, number]): boolean =>
  a[0] !== b[0] ? a[0] < b[0] : a[1] < b[1];

/** Simplifica un lado (o expresión suelta) y lo devuelve como string mathjs, en orden
 *  canónico (variables antes que constantes). Si no se puede, la forma normalizada. */
function simplificarLadoBase(lado: string, intervalo?: IntervaloComparacion): string {
  // A close sampled value cannot authorize decimalization of a rational
  // coefficient. Existing exact consumers keep precedence; compatibility
  // candidates with decimal/scientific literals or partial trig functions need
  // the existing exact value/domain proof too. A finite grid misses isolated
  // periodic poles (0*tan(u) must not become an everywhere-defined zero).
  // Unproved or exhausted proposals retain the source.
  const formasEquivalentes = (a: string, b: string) => mismaFuncion(a, b, intervalo) &&
    (!( /(?:\d+\.\d*|\.\d+|\d+[eE][+-]?\d+)/.test(a) ||
      /\b(?:tan|sec|cot|csc|coth|csch)\s*\(/.test(a + " " + b)) || equivalenciaExactaPresentacion(a, b));
  const norm = insertarProductoImplicito(normalizarEntrada(lado.trim()));
  if (diagnosticarConstantes(norm)) return norm;
  const n = simplificarExpr(norm);
  if (!n) return norm;
  let actual = formatear(n);
  if (contieneConstantesAlgebraicas(parse(norm) as unknown as Nodo)) {
    const plana = formatear(conConstantesExactas(n, m => combinarFracciones(limpiarFormaExacta(m))));
    if (formasEquivalentes(plana, norm)) actual = plana;
  }
  // GUARDIÁN DE FIDELIDAD sobre el resultado principal (no solo sobre las
  // candidatas de más abajo). `simplify`/`rationalize` de mathjs son álgebra FORMAL: reducen
  // `0/0` a `0` —FABRICAN un valor donde no hay ninguno— y el panel acababa mostrando
  // `f(x)=0` sobre un plano velado con "Indeterminada" (y `\frac{d}{dx}(0)`, y `∫₀¹0\,dx`:
  // el mismo `simplificarEcuaciones` alimenta todos esos paneles). Si la forma
  // simplificada NO coincide con la escrita —incluida la NO-FINITUD— se conserva la escrita:
  // el panel nunca puede afirmar algo que la función no dice.
  if (!formasEquivalentes(actual, norm)) {
    const original = parse(norm) as unknown as Nodo;
    if (!contieneConstantesAlgebraicas(original)) return norm;
    const exacta = formatear(conConstantesExactas(original, protegida =>
      combinarFracciones(simplifyAcotado(protegida as unknown as MathNode, {}, { fractionsLimit: 1000000000 }) as unknown as Nodo), true));
    return formasEquivalentes(exacta, norm) ? exacta : norm;
  }
  // Solo intervenimos ante una FRACCIÓN DE FRACCIONES (anidamiento ≥2): con funciones,
  // `rationalize` se rinde y `simplify` a veces EMPEORA la forma (convierte una suma de
  // fracciones legible en una anidada, `arccot(x²)/(2√x) − 2x√x/(x⁴+1)` → `(…)/√x`). Todo lo
  // ya plano queda BYTE-IDÉNTICO a antes → idempotencia y tests intactos.
  let curNodo: Nodo;
  try { curNodo = parse(actual) as unknown as Nodo; } catch { return actual; }
  if (profundidadFraccion(curNodo) < 2) return actual;
  // Candidatas MÁS PLANAS (menos anidada, luego más corta):
  //  · la ENTRADA ORIGINAL formateada — si `simplify` la anidó de más, se RECUPERA la forma
  //    legible del usuario (`arccot(x²)/(2√x) − 2x√x/(x⁴+1)`, no su versión combinada);
  //  · `combinarFracciones` — aplana a UNA fracción (`(sin x/2 + cos x/3)/x` → `(3sin+2cos)/6x`).
  // Se adopta la de menor coste que sea numéricamente EQUIVALENTE al ORIGINAL (no cambiar el
  // dominio graficado: combinar puede cancelar √u/√u). Si ninguna mejora, se conserva `actual`.
  const candidatas: string[] = [];
  try { candidatas.push(formatear(parse(norm) as unknown as Nodo)); } catch { /* original no reparseable */ }
  try { candidatas.push(formatear(conConstantesExactas(n, combinarFracciones))); } catch { /* estructura no soportada */ }
  let mejorStr = actual, mejorCosto = costo(curNodo);
  for (const s of candidatas) {
    try {
      const cost = costo(parse(s) as unknown as Nodo);
      if (menor(cost, mejorCosto) && formasEquivalentes(s, norm)) { mejorStr = s; mejorCosto = cost; }
    } catch { /* candidata inválida */ }
  }
  return mejorStr;
}

function simplificarLado(ladoEscrito: string, intervalo?: IntervaloComparacion, limitesExactos?: readonly [string, string]): string {
  // `1^e = 1` para cualquier exponente exacto, y el simplificador general no lo demuestra.
  const lado = plegarUnoElevado(ladoEscrito);
  const exacta = expandirPolinomioTexto(lado.trim(), {}, texto => {
    try {
      // Se formatea la expansión ya demostrada. El adaptador certifica también
      // esta propuesta; si el parseo de compatibilidad redondeó un literal,
      // conserva el texto generado directamente sobre Q.
      const n = parse(texto) as unknown as Nodo;
      return formatear(compactarExpresion(n));
    } catch { return texto; }
  });
  if (exacta.estado === "verificada") return conservarRadianes(exacta.texto);
  if (exacta.estado === "conservada") return lado.trim();
  const racional = simplificarRacionalTexto(lado.trim(), { intervalo: limitesExactos }, (texto, opciones) => {
    try {
      // Complex fraction sums do not need another historical rationalize pass.
      // Its optional proposal can dominate the bounded exact operation.
      if (limitesExactos || (lado.match(/\/(?!\/)|\\frac/g)?.length ?? 0) > 3)
        return formatear(parse(texto) as unknown as Nodo);
      const candidata = simplificarLadoBase(lado, intervalo);
      let cociente = parse(candidata) as unknown as Nodo;
      while (cociente.type === "ParenthesisNode") cociente = cociente.content;
      if (cociente.type === "OperatorNode" && cociente.op === "/" && cociente.args.length === 2) {
        let den = cociente.args[1];
        while (den.type === "ParenthesisNode") den = den.content;
        // Historical rationalize can leave 12*(12*x+19) on the first call,
        // then expand it on the next. Reuse native polynomial expansion only
        // for this denominator product; keep numerator, powers and written
        // domain-preserving source forms. No quotient cancellation occurs.
        if (den.type === "OperatorNode" && den.op === "*" &&
            den.filter(n => n.type === "OperatorNode" && (n.op === "+" || n.op === "-") && n.args.length === 2).length) {
          const entrada = leerEntradaSimbolica(den.toString(), "lmath");
          if (entrada) {
            // This quotient has already passed rational admission. Use the
            // kernel operation with its original counters/deadline, rather
            // than opening a second text-admission session for a subexpression.
            const peticion = { operacion: "expandir" as const, expresion: entrada.expresion, variables: ["x"] };
            const expandida = operarExpresionExacta(peticion, opciones);
            if (expandida.estado === "calculado" && expandida.valor.operacion === "expandir" &&
                verificarOperacionExpresion(peticion, expandida.valor, opciones)) {
              const denCanonico = formatear(parse(expresionExactaTexto(expandida.valor.expresion)) as unknown as Nodo);
              return formatearCanonico(opNodo("/", "divide",
                [cociente.args[0], parse(denCanonico) as unknown as Nodo]));
            }
          }
        }
      }
      // The enclosing adapter proves coefficients AND every exclusion for
      // either proposal, within the original shared 24-ms operation budget.
      return candidata;
    } catch { return texto; }
  });
  if (racional.estado === "verificada") return racional.texto;
  if (racional.estado === "conservada") {
    const original = insertarProductoImplicito(normalizarEntrada(lado.trim()));
    // Only restore the established spacing when every written token survives.
    // Parsing may round large/decimal literals: that candidate must be rejected.
    // This is typography only, including after an exhausted proof budget.
    // Never retry algebra or accept a changed literal, operator or grouping.
    if (original.length <= 512 && (racional.motivo.startsWith("presupuesto:") ||
        racional.motivo === "dominio racional paramétrico sin prueba completa")) try {
      const espaciada = parse(original).toString();
      if (espaciada.replace(/\s/g, "") === original.replace(/\s/g, "")) return espaciada;
    } catch { /* conserve the original expression */ }
    return original;
  }
  const cocientes = presentarProductoCocientesTexto(lado.trim(), { soloLaurentTrascendente: true });
  if (cocientes.estado === "calculado") return cocientes.valor.texto;
  if (cocientes.estado !== "no-soportado") return lado.trim();
  const elemental = simplificarElementalTexto(lado.trim(), {}, texto => {
    try {
      // Also format fractions inside function arguments. The exact adapter
      // re-reads this proposal and rejects any cancellation that changes a hole.
      const fracciones = (n: Nodo): Nodo => {
        const m = n.map(fracciones);
        // Use the established polynomial order inside absolute values too.
        // The exact consumer re-reads this formatting proposal before adoption.
        if (m.type === "FunctionNode" && m.fn.name === "abs" && m.args.length === 1)
          return funcNodo(m.fn, [parse(formatearCanonico(m.args[0])) as unknown as Nodo]);
        return m.type === "OperatorNode" && (m.op === "*" || m.op === "/" || m.op === "^") ? combinarFracciones(m) : m;
      };
      return formatear(fracciones(limpiarFormaExacta(compactarExpresion(parse(texto) as unknown as Nodo))));
    } catch { return texto; }
  });
  if (elemental.estado === "verificada") {
    // An elementary theorem can remove the last function (abs(y)^2 -> y^2).
    // Use the same exact polynomial writer as the next call would use, even
    // when the optional general formatter was skipped under its time budget.
    const polinomio = expandirPolinomioTexto(elemental.texto);
    return polinomio.estado === "verificada" ? polinomio.texto : elemental.texto;
  }
  if (elemental.estado === "conservada") return lado.trim();
  // A second pass may have no remaining exact rewrite. Do not round its
  // written coefficients merely to enter the historical double parser.
  if (/\d{16}/.test(lado)) return lado.trim();
  // The polynomial/exact identity routes above retain precedence. For an
  // admitted written sum, preserve its additive normal form: mathjs simplify
  // would otherwise refactor 3*x+x*sqrt(x) as x*(sqrt(x)+3).
  const base = simplificarLadoBase(lado, intervalo);
  const entradaOrden = insertarProductoImplicito(normalizarEntrada(lado.trim()));
  if (entradaOrden.length <= 512) {
    try {
      let resultado = parse(base) as unknown as Nodo;
      while (resultado.type === "ParenthesisNode"
          || resultado.type === "OperatorNode" && resultado.args.length === 1) {
        resultado = resultado.type === "ParenthesisNode" ? resultado.content : resultado.args[0];
      }
      if (resultado.type === "OperatorNode" && resultado.op === "*"
          && resultado.filter(n => n.type === "OperatorNode" && ["+", "-"].includes(n.op) && n.args.length === 2).length > 0) {
        const sumaOrdenada = sumaComparableNormalizada(parse(entradaOrden) as unknown as Nodo);
        if (sumaOrdenada !== null) return formatearCanonico(sumaOrdenada);
      }
    } catch { /* Unsupported compatibility syntax retains the historical route. */ }
  }
  try {
    const n = parse(base) as unknown as Nodo;
    const compacto = compactarExpresion(n);
    return compacto.toString() === n.toString() ? base
      : formatearCanonico(sinParentesisRedundantes(compacto));
  } catch { return base; }
}

/** Presentación de un integrando sobre su intervalo cerrado de integración.
 * Fuera de él no se modifica la expresión que se grafica ni su dominio. */
export function simplificarEnIntervalo(expr: string, intervalo: IntervaloComparacion, limitesExactos?: readonly [string, string]): string {
  return simplificarLado(expr, intervalo, limitesExactos);
}

/** Simplifica y expande cada ecuación de un bloque (ambos lados). Devuelve strings
 *  re-parseables (para encadenar/comparar transformaciones). */
export function simplificarEcuaciones(ecuaciones: readonly string[]): string[] {
  return ecuaciones.map((entrada) => transformarSinRestriccion(entrada, (ec) => {
    // Componente paramétrica (`x(t)=…`): el LHS no es una expresión sino una DECLARACIÓN de
    // función del parámetro. Pasarlo por el pipeline lo leería como el producto `x·t` y el
    // panel acabaría mostrando `t·x = …` (una implícita inventada). Se simplifica el cuerpo y
    // se reconstruye la declaración.
    const comp = componenteParametrica(ec);
    if (comp) return `${comp.eje}(t) = ${simplificarLado(comp.expr)}`;
    const partes = ec.split("=");
    if (partes.length === 2) return `${simplificarLado(partes[0])} = ${simplificarLado(partes[1])}`;
    return simplificarLado(ec); // expresión suelta
  }));
}

/** LaTeX del bloque simplificado y expandido (deriva del string por el pipeline). */
export function simplificarBloqueLatex(ecuaciones: readonly string[]): string {
  return bloqueALatex(simplificarEcuaciones(ecuaciones));
}
