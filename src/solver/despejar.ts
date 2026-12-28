import { parse } from "mathjs";
import { simplifyAcotado } from "../algebra/expr/simplifyAcotado";

import { inversionTrig, despejeTrigCuadratico, type TrigInvertible } from "./despejeInverso";
import { normalizarEntrada, contieneYLibre, convertirPotenciasRacionales } from "../algebra/parser";
import { compilarExpresion } from "../algebra/evaluador";
import { mismaFuncion, variablesLibresDe, restriccionesDe } from "../math/dominio";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { ramaDoble } from "../engine/parsing/dobleSigno";
import { componenteParametrica } from "../engine/parsing/componentesParametricas";
import { transformarSinRestriccion } from "../engine/parsing/restriccionDominio";
import { bloqueALatex } from "../algebra/latex";
import { simplificarCondiciones } from "./condiciones";
import { simplificarExpr } from "../algebra/simplificar";
import { equivalenciaExactaPresentacion } from "../algebra/expr/equivalenciaExacta";
import { type ResultadoDespeje } from "./despeje/contrato";
// El despejador se reparte en tres piezas; esta conserva el ALGORITMO (llevar todo a
// D = lhs − rhs, elegir estrategia, validar) y delega el resto.
import {
  conDominio, contieneY, despejeAbsoluto, despejeMultiplicativo,
  despejePotencia, despejeRaiz, despejeRaizDePotencia, despejeReciproco,
  despejeTrigCero, despejeTrigInverso, exponenteEntero, exponenteY,
  limpiarRHS, linealEnY, renderProducto,
} from "./despeje/estrategias";
import { mcdEnteros } from "./despeje/aritmetica";
import { desParen } from "../algebra/expr/nodo";
import { embellecerConstantes } from "./despeje/presentacion";
import { resolver } from "../expresiones/ecuacion";
import { ramaReal, solucionValida, evaluadorDe } from "./despeje/verificacion";
import {
  contieneVariable, terminos, factores, flip, renderTerminos, renderCanonico,
  racionalizarFracciones, formatearCanonico, profundidadFraccion, type Termino, type Factor,
  type Nodo, esSiempreNegativo,
} from "../algebra/formato";
import { noTras } from "../algebra/patronAislado";

// Despeje de la variable y
//
// Aísla y en una ecuación, RESPETANDO la formalidad. Estrategia aditiva: se lleva todo
// a D = (lhs) − (rhs), se aplanan los términos con su signo (`terminos`) y los que NO
// contienen y pasan al otro lado con el signo cambiado. El lado derecho se serializa
// con los POSITIVOS primero (`renderTerminos`) → `2 - tan(x)`, nunca `-tan(x) + 2`.
//
// El núcleo (`despejar`) produce la ecuación como STRING mathjs re-parseable, para poder
// ENCADENAR transformaciones (p.ej. despejar y luego simplificar) y detectar si una
// transformación cambia algo. El LaTeX se deriva pasando ese string por el pipeline del
// panel (`bloqueALatex`), así el despeje comparte tipografía con el resto.
//
// Alcance ("despeja lo más que pueda; si no, detente"):
//   • lado-y = `y` (coef +1)  → y = …            (completo)
//   • lado-y = c·y (c libre de y) → y = (…)/c      (completo; −1 se absorbe negando)
//   • lado-y = (libres de y)·yⁿ (n entero) → se dividen los libres y se saca la raíz
//     n-ésima. IMPAR: `x³+y³=9` → `y = ∛(9−x³)` (raíz real única). PAR: `x²+y²=16` →
//     `y = ±√(16−x²)` (las DOS ramas, con el centinela `pm(·)` que el LaTeX pinta `\pm`);
//     ambos completos.
//   • lado-y = (libres de y)·ⁿ√y (raíz de base exacta y) → se ELEVA a la n para
//     invertirla: `x−√y=27` → `y = (x−27)²` (completo). Inverso de la raíz principal.
//   • lado-y = (factores con y)·(factores libres de y) → se dividen los factores libres
//     al otro lado: `tan(y)·(x²+1) = √(x+1)` → `tan(y) = √(x+1)/(x²+1)` (incompleto).
//   • y en un DENOMINADOR → se multiplica por él y se re-despeja lo polinómico:
//     `(y−1)/(y+2) = x` → `y = (2x+1)/(1−x)` (completo).
//   • ecuación AFÍN en y con coeficiente cualquiera → A y B por evaluación:
//     `y − (y+2)eˣ − 1 = 0` → `y = (2eˣ+1)/(1−eˣ)` (completo).
//   • RAÍCES cuadradas repartidas → se aísla una y se eleva al cuadrado, tantas veces como
//     haga falta, arrastrando la guarda de dominio de cada paso: `√(y+1)+√(y−2) = x` →
//     `y = (x⁴+2x²+9)/(4x²)` con su condición (completo, validado numéricamente).
//   • lado-y NO lineal irreducible (y^y, sin y + y²…) → `lado-y = …` sin más (incompleto).


const contieneX = (n: Nodo): boolean => contieneVariable(n, "x");

/** Preserve written denominators containing the eliminated variable. Only a
 * proved redundancy removes a guard; failed proof keeps the original hole.
 * This does not add a solving algorithm or assert completeness of new families. */
function conservarExclusionesDespeje(rhs: string, original: Nodo): string | null {
  const restricciones = restriccionesDe(original.toString());
  if (restricciones === null) return null;
  let guardado = rhs;
  for (const r of restricciones.filter(r => r.tipo === "noCero" && variablesLibresDe(r.expr).includes("y"))
    .sort((a, b) => a.expr.length - b.expr.length)) {
    const sustituida = parse(r.expr).transform(n =>
      (n as unknown as Nodo).type === "SymbolNode" && (n as unknown as Nodo).name === "y"
        ? parse(`(${rhs})`) : n).toString();
    const candidata = `dom(${guardado}, 0/(${sustituida}))`;
    if (!equivalenciaExactaPresentacion(guardado, candidata)) guardado = candidata;
  }
  return guardado;
}

/** Simplificación completa (expande/reduce) de un string a string mathjs canónico; el propio
 *  string si falla. Base de todo el álgebra del despeje cuadrático (mismo pipeline que Simplificar). */
function simpDesp(s: string): string {
  try { const n = simplificarExpr(s); return n ? formatearCanonico(racionalizarFracciones(n)) : s; }
  catch { return s; }
}
/** Simplifica SOLO si la expresión es constante (sin x): limpia los casos numéricos
 *  (`√4`→`2`, `−(−5/2)`→`5/2`) sin distribuir ni reordenar los simbólicos (`−(x²+1)` intacto). */
function simpSiConstante(s: string): string {
  try { return contieneX(parse(s) as unknown as Nodo) ? s : simpDesp(s); } catch { return s; }
}
const sumarStrings = (a: string[]): string => (a.length ? a.map((s) => `(${s})`).join(" + ") : "0");

/** Potencia entera de y (≥1) y su coeficiente (factores libres de y, con el signo del término)
 *  si el término es (libres)·y^k con y SOLO en ese factor y en el numerador; si no (y en el
 *  denominador, `sin(y)`, y repartida en varios factores…), null → la ecuación no es polinómica en y. */
function potenciaYCoef(t: Termino): { power: number; coef: string } | null {
  const fs = factores(t.nodo);
  const conYf = fs.filter((f) => contieneY(f.nodo));
  const libres = fs.filter((f) => !contieneY(f.nodo));
  if (conYf.length !== 1 || conYf[0].exp !== 1) return null;
  const yn = desParen(conYf[0].nodo);
  let power: number;
  if (yn.type === "SymbolNode" && yn.name === "y") power = 1;
  else { const k = exponenteY(yn); if (k === null) return null; power = k; }
  const coef = renderProducto(libres);
  return { power, coef: t.signo === 1 ? coef : `-(${coef})` };
}

// ─────────────────────────────────────────────
// Reducción por RAÍZ IMPAR: (L)^n = R  ⇒  L = ⁿ√R  (n impar)
// ─────────────────────────────────────────────
//
// La familia `(A(x) + y²)^n = B(x)·y^n` con n IMPAR —el corazón `(x²+y²−1)³ = x²y³`— no la
// despeja ninguna estrategia de arriba: y aparece en varios términos y, sin tocar la potencia,
// la ecuación es de grado 6 en y. Pero una potencia IMPAR es INVERTIBLE en todo ℝ (x↦xⁿ es
// biyectiva), así que se puede sacar la raíz n-ésima real de AMBOS lados SIN perder ni añadir
// soluciones —a diferencia de una potencia par, donde ⁿ√(uⁿ)=|u| y haría falta un ±—:
//
//     (x²+y²−1)³ = x²y³   ⇒   x²+y²−1 = ∛(x²y³) = ∛(x²)·y   ⇒   y² − ∛(x²)·y + (x²−1) = 0
//
// y eso ya es una CUADRÁTICA en y, que `despejeCuadratico` resuelve por la fórmula general.
// La clave es que ∛ ENTRA en el producto y libera la y: ∛(x²y³) = ∛(x²)·∛(y³) = ∛(x²)·y,
// porque el exponente de y (3) es múltiplo del índice. `raizImpar` hace justo esa extracción.

/** Base y exponente ENTERO de un factor: `x^2`→(x,2), `y`→(y,1), con el ±1 de num/den. */
function baseYExponente(f: Factor): { base: Nodo; k: number } {
  const nodo = desParen(f.nodo);
  if (nodo.type === "OperatorNode" && nodo.op === "^" && nodo.args.length === 2) {
    const k = exponenteEntero(nodo.args[1]);
    if (k !== null) return { base: desParen(nodo.args[0]), k: k * f.exp };
  }
  return { base: nodo, k: f.exp };
}

/**
 * ⁿ√R con n IMPAR, sacando del radical los factores cuyo exponente es MÚLTIPLO de n:
 * `∛(x²y³)` → `y·∛(x²)`, `∛(x³)` → `x`. Devuelve null si dentro del radical quedaría una `y`
 * (entonces el resultado no sería polinómico en y y no habríamos ganado nada).
 */
function raizImpar(R: Nodo, n: number): string | null {
  const fuera: string[] = [];
  const dentro: string[] = [];
  for (const f of factores(R)) {
    const { base, k } = baseYExponente(f);
    const pot = (e: number) => (e === 1 ? `(${base.toString()})` : `(${base.toString()})^(${e})`);
    if (k % n === 0) fuera.push(pot(k / n));
    else {
      if (contieneY(base)) return null;   // la y quedaría ATRAPADA bajo el radical
      dentro.push(pot(k));
    }
  }
  if (dentro.length === 0) return fuera.length ? fuera.join("*") : "1";
  const radicando = dentro.join("*");
  const raiz = `nthRoot(${radicando}, ${n})`;
  return fuera.length ? `${fuera.join("*")}*${raiz}` : raiz;
}

/**
 * Si un lado de la ecuación es una potencia de exponente IMPAR ≥3, saca la raíz n-ésima real de
 * los dos lados y devuelve la NUEVA diferencia D = L − ⁿ√R (ya simplificada), o null. La
 * equivalencia es exacta en ℝ (potencia impar = biyección), así que no cambia la curva: solo la
 * escribe en una forma donde y sí es despejable.
 */
function reducirRaizImpar(L: Nodo, R: Nodo): Nodo | null {
  const intento = (potencia: Nodo, otro: Nodo): Nodo | null => {
    const p = desParen(potencia);
    if (!(p.type === "OperatorNode" && p.op === "^" && p.args.length === 2)) return null;
    const n = exponenteEntero(p.args[1]);
    if (n === null || n < 3 || n % 2 === 0) return null;   // par: ⁿ√(uⁿ)=|u|, haría falta ±
    const base = desParen(p.args[0]);
    if (!contieneY(base)) return null;                     // la y debe quedar del lado reducido
    const raiz = raizImpar(otro, n);
    if (raiz === null) return null;
    // `simplify` y NO `simplificarExpr`: la reducción deja cancelaciones entre lados
    // (`(x+y)³=x³` → `(x+y) − x`) y `rationalize` NO combina términos semejantes entre
    // variables distintas (deja `x + y - x` tal cual, y el despeje saldría `y = -x + x`).
    // `simplify` sí las cancela. Si a cambio FACTORIZA algo, no importa: la vía cuadrática
    // vuelve a expandir con `simplificarExpr` antes de leer los coeficientes.
    try {
      const D = simplifyAcotado(parse(`(${base.toString()}) - (${raiz})`)) as unknown as Nodo;
      return D && contieneY(D) ? D : null;
    } catch { return null; }
  };
  return intento(L, R) ?? intento(R, L);
}

/**
 * La reducción de arriba necesita que la potencia impar sea un LADO entero de la ecuación, pero
 * la forma natural de escribir una curva implícita es con todo a la izquierda (el corazón como
 * `(x²+y²−1)³ − x²y³`, o una expresión SUELTA ≡ expr=0): ahí la potencia es un TÉRMINO, no un
 * lado, y `reducirRaizImpar` no la veía → la MISMA curva se despejaba con `=` y no sin él.
 * Remedio: reconstruir los dos lados —la potencia a un miembro, el resto de términos al otro con
 * el signo cambiado (`s·P + resto = 0` ⇒ `P = −resto/s`)— y reintentar. La equivalencia es la de
 * pasar términos de miembro, y el resultado se sigue validando contra la ecuación original.
 */
function reducirRaizImparPorTerminos(D: Nodo): Nodo | null {
  const ts = terminos(D);
  if (ts.length < 2) return null;
  for (let i = 0; i < ts.length; i++) {
    const p = desParen(ts[i].nodo);
    if (!(p.type === "OperatorNode" && p.op === "^" && p.args.length === 2)) continue;
    const n = exponenteEntero(p.args[1]);
    if (n === null || n < 3 || n % 2 === 0) continue;      // par: ⁿ√(uⁿ)=|u|, haría falta ±
    const base = desParen(p.args[0]);
    if (!contieneY(base)) continue;
    // `y^n` DESNUDA no es asunto de esta reducción: ya la aísla `despejePotencia`, y en su
    // forma (`y = ∛(9−x³)`, sin paréntesis sobrantes). Aquí solo las bases COMPUESTAS.
    if (base.type === "SymbolNode") continue;
    const resto = ts.filter((_, j) => j !== i);
    const otroLado = ts[i].signo === 1 ? flip(resto) : resto;
    let R: Nodo;
    try { R = parse(renderTerminos(otroLado)) as unknown as Nodo; } catch { continue; }
    const reducido = reducirRaizImpar(p, R);
    if (reducido) return reducido;
  }
  return null;
}

/** `ⁿ√(u)^k` → `ⁿ√(u^k)` con n IMPAR (válido en todo ℝ). Deja `(∛(x²))²` como `∛(x⁴)`, que es
 *  como se escribe el discriminante del corazón a mano. */
function plegarRaicesImpares(n: Nodo): Nodo {
  try {
    return n.transform((nn: Nodo) => {
      if (nn.type !== "OperatorNode" || nn.op !== "^" || nn.args.length !== 2) return nn;
      const base = desParen(nn.args[0]);
      const k = exponenteEntero(nn.args[1]);
      if (k === null || base.type !== "FunctionNode" || base.fn?.name !== "nthRoot") return nn;
      if (base.args.length !== 2) return nn;
      const idx = exponenteEntero(base.args[1]);
      if (idx === null || idx < 3 || idx % 2 === 0) return nn;
      return parse(`nthRoot((${base.args[0].toString()})^(${k}), ${idx})`) as unknown as Nodo;
    });
  } catch { return n; }
}

/**
 * Despeje de y cuando la ecuación, expandida, es CUADRÁTICA en u = y^g (g = mcd de las potencias
 * de y presentes): cuadrática `A·y²+B·y+C=0` (g=1) o bicuadrática `A·y⁴+B·y²+C=0` (g=2, y en
 * general g PAR). Devuelve la(s) rama(s) real(es), o null si no encaja (no polinómica en y,
 * grado ≠2 en u, g impar>1, sin rama real, o la validación numérica falla). Completo siempre.
 * `DVal` es la ecuación contra la que se VALIDA numéricamente (la ORIGINAL, aunque `D0` venga ya
 * reducido por raíz impar): así una reducción errónea no podría colarse.
 */
function despejeCuadratico(D0: Nodo, DVal: Nodo = D0): ResultadoDespeje | null {
  // Expandir: `(x²+y²)²` → términos individuales por potencia de y (defensivo: el panel suele
  // pre-simplificar, pero así funciona también sobre la forma sin expandir).
  let D = D0;
  try { const e = simplificarExpr(D0.toString()); if (e) D = e; } catch { /* usa D0 */ }

  const ts = terminos(D);
  const conY = ts.filter((t) => contieneY(t.nodo));
  const sinY = ts.filter((t) => !contieneY(t.nodo));
  if (conY.length === 0) return null;

  const pcs = conY.map(potenciaYCoef);
  if (pcs.some((p) => p === null)) return null;              // no polinómica en y
  const P = pcs as { power: number; coef: string }[];
  const g = P.map((p) => p.power).reduce(mcdEnteros);
  // g impar > 1 (y⁶+y³…): la vuelta y = ᵍ√u metería el ± dentro de una raíz impar y no aporta
  // forma legible; fuera de alcance. g=1 (cuadrática CON término lineal) y g PAR (bicuadrática)
  // sí se resuelven, cada uno con su fórmula.
  if (g !== 1 && g % 2 !== 0) return null;
  const degs = P.map((p) => p.power / g);
  if (degs.some((d) => d > 2)) return null;

  const A = sumarStrings(P.filter((_, i) => degs[i] === 2).map((p) => p.coef));
  const B = sumarStrings(P.filter((_, i) => degs[i] === 1).map((p) => p.coef));
  const C = sumarStrings(sinY.map((t) => (t.signo === 1 ? t.nodo.toString() : `-(${t.nodo.toString()})`)));

  // Dividing by a leading coefficient that may vanish changes the degree and
  // can omit isolated solutions or an entire vertical component. A finite
  // sample of the proposed roots cannot detect every such loss. Reuse the
  // exact identity/domain checker: principal/principal = 1 certifies both its
  // definedness and nonvanishing. Unsupported/exhausted proof keeps the ORIGINAL
  // relation on the existing implicit route; no conditional-solution syntax or
  // second root solver is introduced here.
  // g=1 without degree 2 is the existing affine route (also used after
  // clearing Möbius denominators); do not narrow that separate admission here.
  const gradoSuperior = degs.includes(2) || g > 1;
  const principal = degs.includes(2) ? A : B;
  if (gradoSuperior && !equivalenciaExactaPresentacion(`(${principal})/(${principal})`, "1"))
    return { ecuacion: `${DVal.toString()} = 0`, completo: false };

  // La validación numérica va SIEMPRE contra la ecuación de entrada del usuario (`DVal`), no
  // contra la reducida: si la reducción por raíz impar fuese incorrecta, la rama no cumpliría la
  // original y se descartaría. Corrección garantizada.
  let evalD: (x: number, y: number) => number;
  try { const c = DVal.compile(); evalD = (x, y) => { try { return c.evaluate({ x, y }); } catch { return NaN; } }; }
  catch { return null; }

  // Sin término de grado 2 en u → la ecuación es LINEAL en u=y^g: A·y^g + C = 0 ⇒ y = ᵍ√(−C/A),
  // con A dependiente de x (si fuera constante lo habría cogido `despejePotencia`). Cubre
  // `x²y²+x²+y²=4` ⇒ `y = ±√((4−x²)/(x²+1))`.
  if (!degs.includes(2)) {
    if (!degs.includes(1)) return null;
    const u = simpDesp(`-(${C})/(${B})`);   // el coeficiente de y^g es B (grado 1 en u)
    if (!ramaReal(u, g, evalD)) return null;
    const raizDeU = g === 1 ? u : g === 2 ? `sqrt(${u})` : `nthRoot(${u}, ${g})`;
    // g par → las DOS ramas (±); g impar → la raíz real es única.
    const cuerpo = simpSiConstante(raizDeU);
    return { ecuacion: `y = ${g % 2 === 0 ? `pm(${cuerpo})` : cuerpo}`, completo: true };
  }

  // g=1 → CUADRÁTICA EN y con término lineal: fórmula general y = (−B ± √(B²−4AC)) / 2A. Es la
  // que resuelve el corazón ya reducido (y² − ∛(x²)·y + x²−1 = 0). Se emite en la forma de menor
  // coste entre la FRACCIÓN ÚNICA —`(−B ± √Δ)/2A`, la del libro— y la SEPARADA —`−B/2A ± √Δ/2A`,
  // que gana cuando se reduce (x²+y²=2xy+4 → `x ± 2`, no `(2x ± 4)/2`).
  if (g === 1) {
    // B² y −4AC se simplifican POR SEPARADO y luego se suman: juntos, `simplify` (que es quien
    // actúa cuando hay una raíz, porque `rationalize` se rinde) deja el `−4·(x²−1)` sin
    // distribuir. Por partes, cada trozo es polinómico y `rationalize` sí lo expande.
    const b2 = plegarRaicesImpares(parse(simpDesp(`(${B})^2`)) as unknown as Nodo).toString();
    const m4ac = simpDesp(`-4*(${A})*(${C})`);
    const disc = simpDesp(`(${b2}) + (${m4ac})`);
    const num = simpDesp(`-(${B})`);
    const den = simpDesp(`2*(${A})`);
    const raiz = simpSiConstante(`sqrt(${disc})`);

    const yMas = `((${num}) + (${raiz}))/(${den})`;
    const yMenos = `((${num}) - (${raiz}))/(${den})`;
    const reales = [yMas, yMenos].filter((u) => ramaReal(u, 1, evalD));
    if (reales.length === 0) return null;
    if (reales.length === 1)
      return { ecuacion: `y = ${simpDesp(reales[0])}`, completo: true };

    const conPm = (cuerpo: string, mas: string) => (mas === "0" ? `pm(${cuerpo})` : `${mas} + pm(${cuerpo})`);
    const unica = den === "1" ? conPm(raiz, num) : `(${conPm(raiz, num)})/(${den})`;
    const separada = conPm(simpDesp(`(${raiz})/(${den})`), simpDesp(`(${num})/(${den})`));
    const barata = [unica, separada]
      .map((s) => ({ s, prof: profundidadFraccion(parse(s) as unknown as Nodo), len: s.length }))
      .sort((a, b) => (a.prof !== b.prof ? a.prof - b.prof : a.len - b.len))[0].s;
    return { ecuacion: `y = ${barata}`, completo: true };
  }

  // g PAR → BICUADRÁTICA. Forma reducida (completar cuadrados): u = −p ± √(p²−q), p=B/2A, q=C/A.
  // p²−q sale POLINÓMICO limpio (sin factorizar el discriminante).
  const p = simpDesp(`(${B})/(2*(${A}))`);
  const disc = simpDesp(`((${B})/(2*(${A})))^2 - (${C})/(${A})`);
  try { if (esSiempreNegativo(parse(disc) as unknown as Nodo)) return null; }
  catch { return null; }

  const uMas = `(-(${p})) + (sqrt(${disc}))`;
  const uMenos = `(-(${p})) - (sqrt(${disc}))`;
  const validas: string[] = [];
  for (const u of [uMas, uMenos]) {
    // Absence from a sample is not proof that a branch has no real points.
    // Reuse the sign analyzer to discard only a proved negative radicand.
    try { if (esSiempreNegativo(parse(simpDesp(u)) as unknown as Nodo)) continue; }
    catch { return null; }
    if (!ramaReal(u, g, evalD, true)) return null;
    validas.push(u);
  }
  if (validas.length === 0) return null;

  if (validas.length === 1) {
    // Una rama física (el caso típico: lemniscata, óvalos): `y = ±√(rama)`, sin ± interior.
    const inner = simpSiConstante(g === 2 ? `sqrt(${validas[0]})` : `nthRoot(${validas[0]},${g})`);
    const doble = ramaDoble(inner, inner);
    return doble === null ? null : { ecuacion: `y = ${doble}`, completo: true };
  }
  // Ambas ramas reales → las cuatro soluciones en forma compacta `y = ±√(±√disc − p)`.
  const raizDisc = simpSiConstante(`sqrt(${disc})`);
  const interna = ramaDoble(raizDisc, `${p} + ${disc}`);
  if (interna === null) return null;
  const u = `${interna} + (${simpDesp(`-(${p})`)})`;
  const raiz = g === 2 ? `sqrt(${u})` : `nthRoot(${u},${g})`;
  const externa = ramaDoble(raiz, raiz);
  return externa === null ? null : { ecuacion: `y = ${externa}`, completo: true };
}

// ─────────────────────────────────────────────
// Lineal en y por EVALUACIÓN: A(x)·y + B(x) = 0 (keystone)
// ─────────────────────────────────────────────
//
// El despeje lineal de arriba lee el coeficiente de la y de la ESTRUCTURA del término, así que
// exige la y como factor desnudo, y la vía cuadrática necesita que `rationalize` expanda —lo que
// solo hace con polinomios—. Entre las dos se cuela cualquier ecuación afín en y cuyo coeficiente
// NO sea polinómico: `y − (y+2)eˣ − 1 = 0`, `y·ln x + y = 3`, `y sin x = y + 1`.
//
// Pero una función afín está determinada por dos valores: A = D|_{y=1} − D|_{y=0} y B = D|_{y=0},
// y esas dos evaluaciones son SUSTITUCIONES, no expansión algebraica —funcionan con cualquier
// coeficiente—. La afinidad, que es lo único que hay que suponer, se comprueba numéricamente
// (una D no afín, `y²−x`, daría A y B igualmente: el filtro es lo que la distingue).

/** La expresión con y sustituida por una constante, simplificada. */
function enY(D: Nodo, valor: number): string {
  try {
    return simpDesp(D.transform((n: Nodo) =>
      n.type === "SymbolNode" && n.name === "y" ? parse(String(valor)) as unknown as Nodo : n
    ).toString());
  } catch { return ""; }
}

/** Ternas de y EQUIESPACIADAS donde se mide la afinidad. A ambos lados del 0 y con varios
 *  espaciados a propósito: `|y|` es perfectamente afín en cualquier terna de y positivos, y con
 *  una muestra así de ingenua `|y| = −3` se "despejaba" a `y = −3`. Los quiebros (`|·|`, raíces,
 *  escalones) solo se delatan si la terna los cruza. */
const TERNAS_Y: ReadonlyArray<readonly [number, number, number]> = [
  [-2.5, -0.5, 1.5], [-1.3, 0.7, 2.7], [-3.1, -1.1, 0.9], [-0.6, 1.9, 4.4],
];

/** ¿`D(x,y)` es AFÍN en y (una recta en y para cada x)? Sobre una malla del plano: en una terna
 *  equiespaciada, la segunda diferencia de una recta es 0. Los puntos donde D no es finita
 *  (dominios parciales) se saltan; se exigen varios para no aceptar por vacuidad. */
function esAfinEnY(D: Nodo): boolean {
  let f: (x: number, y: number) => unknown;
  try { const c = D.compile(); f = (x, y) => { try { return c.evaluate({ x, y }); } catch { return NaN; } }; }
  catch { return false; }
  let comprobados = 0;
  for (const x of [-3.7, -1.3, -0.4, 0.6, 1.9, 4.2]) {
    for (const terna of TERNAS_Y) {
      const [a, b, c2] = terna.map((y) => f(x, y));
      if (![a, b, c2].every((d) => typeof d === "number" && Number.isFinite(d))) continue;
      const [va, vb, vc] = [a as number, b as number, c2 as number];
      if (Math.abs((vc - vb) - (vb - va)) > 1e-7 * (1 + Math.abs(va) + Math.abs(vb) + Math.abs(vc)))
        return false;
      comprobados++;
    }
  }
  return comprobados >= 4;
}

/** Pares de y donde MEDIR la recta. Cualquier par fijo puede caer en una singularidad —`y=1` en
 *  `(y²−1)/(y−1)`, que evalúa 0/0—, y de ahí salían coeficientes `Infinity` que se colaban hasta
 *  la fórmula (`y = ∞x + ∞`). Se prueba el siguiente par hasta dar con uno limpio. */
const PARES_Y: ReadonlyArray<readonly [number, number]> = [[0, 1], [3, 4], [-4, -3], [5, 7]];

/** ¿La expresión evaluó a algo utilizable? Un `Infinity`/`NaN` en el string delata que la
 *  sustitución cayó en un polo: ese par de y no sirve para medir la recta. */
function expresionUtil(s: string): boolean {
  return s !== "" && !noTras(/[a-zA-Z0-9_]/, /(Infinity|NaN)(?![a-zA-Z0-9_])/).test(s);
}

/** Despeje de una ecuación AFÍN en y con coeficientes cualesquiera: `y = −B/A`. null si no es
 *  afín, si el coeficiente A es idénticamente nulo (la y no queda determinada), si ningún par de
 *  y da coeficientes limpios o si la solución NO reproduce la ecuación de partida.
 *
 *  Esa última validación es la que respeta los AGUJEROS: `(y²−4)/(y+2) = x` es afín en y en todo
 *  su dominio y da `y = x+2`, pero la curva no contiene el punto y=−2 (allí la original es 0/0),
 *  o sea que le falta el hueco en x=−4. Como `dom` no sabe expresar un `≠`, la fórmula sería más
 *  laxa que la curva: se descarta y la ecuación se queda como está. */
function denominadorConY(n: Nodo): boolean {
  let hay = false;
  n.traverse((h: Nodo) => { if (h.op === "/" && contieneY(h.args[1])) hay = true; });
  return hay;
}
/** Con pendiente fija en y no se pierde ninguna recta vertical; con una que se anula, sí. */
const pendienteFijaEnY = (evalD: (x: number, y: number) => number): boolean => {
  const ms = [-3.7, -1.3, -0.4, 0.6, 1.9, 4.2].map((x) => (evalD(x, 7.31) - evalD(x, 5.17)) / 2.14).filter(Number.isFinite);
  return ms.length > 3 && ms.every((m) => m !== 0 && Math.abs(m - ms[0]) <= 1e-9 * Math.abs(ms[0]));
};
function despejeCancelando(D: Nodo, original: Nodo): ResultadoDespeje | null {
  const evalD = esAfinEnY(D) ? evaluadorDe(D) : null, ec = evalD && pendienteFijaEnY(evalD) && despejarConAlgebra(`${D.toString()}=0`);
  if (!evalD || !ec) return null;
  const rhs = parse(insertarProductoImplicito(normalizarEntrada(ec.slice(2)))).toString();
  const guardado = conservarExclusionesDespeje(rhs, original);
  return guardado === null || !solucionValida(guardado, evalD) ? null : { ecuacion: `y = ${guardado}`, completo: true };
}

function despejeLinealEnY(D: Nodo): ResultadoDespeje | null {
  if (!contieneY(D) || !esAfinEnY(D)) return null;
  const evalD = evaluadorDe(D);
  if (evalD === null) return null;
  for (const [y0, y1] of PARES_Y) {
    const D0 = enY(D, y0), D1 = enY(D, y1);
    if (!expresionUtil(D0) || !expresionUtil(D1)) continue;
    // Un `(x²−7x+12)/(x²−7x+12)` sin cancelar tenía a mathjs varios segundos con el paso siguiente.
    const A = simpDesp(`((${D1}) - (${D0}))/(${y1 - y0})`).replace(/^\((.+)\) \/ \(\1\)$/, "1");   // pendiente en y
    if (A === "0" || !expresionUtil(A)) continue;
    const B = simpDesp(`(${D0}) - (${y0})*(${A})`);           // D(x,y) = A·y + B
    if (!expresionUtil(B)) continue;
    const rhs = limpiarRHS(`(-(${B}))/(${A})`);
    if (solucionValida(rhs, evalD)) return { ecuacion: `y = ${rhs}`, completo: true };
  }
  return null;
}

// ─────────────────────────────────────────────
// Racionalización de RADICALES: aislar y elevar al cuadrado (keystone)
// ─────────────────────────────────────────────
//
// Una raíz cuadrada suelta ya la invierte `despejeRaiz`/`aislarInversion`, pero con DOS raíces
// —o una raíz más la y fuera— la y no está agrupada y ninguna capa se deja pelar:
// `√(y+1) + √(y−2) = x`, `√(y+1) + y = x`. El método de manual es aislar UNA raíz y elevar al
// cuadrado, repitiendo hasta que no queden; lo que sale es polinómico en y y lo remata la
// maquinaria de siempre (lineal o cuadrática):
//   √(y+1) = x − √(y−2)  ⇒  y+1 = x² − 2x√(y−2) + y−2  ⇒  2x√(y−2) = x²−3
//   4x²(y−2) = (x²−3)²   ⇒  y = (x⁴+2x²+9)/(4x²)
//
// ELEVAR AL CUADRADO NO ES EQUIVALENTE: `A = B` ⟺ `A² = B²` **y** `B ≥ 0` (A es una raíz, luego
// no negativa). Sin esa condición aparece la rama fantasma —arriba, todo x < 0—, así que cada
// elevación APUNTA su guarda `B ≥ 0` y todas viajan al resultado como centinelas `dom`, que es
// la misma pieza con que el motor ya marca el dominio de `√y = R`. Las guardas se escriben en
// función de x sustituyendo hacia atrás lo que cada paso posterior averiguó (el paso 2 dice que
// √(y−2) vale (x²−3)/(2x), y con eso la guarda del paso 1 deja de tener y). Al final, la
// candidata se valida NUMÉRICAMENTE contra la ecuación original dentro de su propio dominio: si
// no la reproduce, se descarta entera.

const MAX_ELEVACIONES = 3; // dos raíces necesitan dos pasadas; una tercera cubre el resto

/** Radicando de una raíz CUADRADA que contiene y, si el factor lo es (exponente +1). */
function radicandoDeY(f: Factor): Nodo | null {
  if (f.exp !== 1) return null;
  const n = desParen(f.nodo);
  return n.type === "FunctionNode" && n.fn?.name === "sqrt" && n.args.length === 1 && contieneY(n)
    ? n.args[0] : null;
}

/** Término partido en `coef · √(rad)`: `rad` null si el término no lleva raíz con y. Con VARIAS
 *  raíces en el mismo término, la primera es la aislada y las demás se quedan en el coeficiente
 *  (elevar al cuadrado las racionaliza igual, solo que en otra pasada). */
function partirRadical(t: Termino): { coef: string; rad: Nodo | null } {
  const fs = factores(t.nodo);
  const i = fs.findIndex((f) => radicandoDeY(f) !== null);
  const rad = i === -1 ? null : radicandoDeY(fs[i]);
  const resto = i === -1 ? fs : fs.filter((_, j) => j !== i);
  const coef = renderProducto(resto);
  return { coef: t.signo === 1 ? coef : `-(${coef})`, rad };
}

/** Cuadrado de una suma de términos, EXPANDIDO a mano: `(Σtᵢ)² = ΣᵢΣⱼ tᵢtⱼ`. mathjs no
 *  desarrolla `(√u − x)²` (deja la potencia intacta) y sin desarrollar no hay términos que
 *  aislar en la siguiente pasada. Al multiplicar dos raíces del MISMO radicando se escribe el
 *  radicando: es justo la cancelación que hace avanzar el método. */
function cuadradoExpandido(ts: Termino[]): string {
  const ps = ts.map(partirRadical);
  const trozos: string[] = [];
  for (let i = 0; i < ps.length; i++) {
    for (let j = 0; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      const raices = a.rad === null ? (b.rad === null ? "1" : `sqrt(${b.rad.toString()})`)
        : b.rad === null ? `sqrt(${a.rad.toString()})`
        : a.rad.toString() === b.rad.toString() ? `(${a.rad.toString()})`
        : `sqrt(${a.rad.toString()})*sqrt(${b.rad.toString()})`;
      trozos.push(`(${a.coef})*(${b.coef})*(${raices})`);
    }
  }
  return trozos.length ? trozos.join(" + ") : "0";
}

/** Una elevación al cuadrado: aísla el primer término con raíz de y (`c·√u = −resto`) y devuelve
 *  la diferencia elevada (`c²u − resto²`) junto con lo que el paso AVERIGUA —`√u = −resto/c`—,
 *  que sirve a la vez de guarda de dominio y de sustitución para las guardas anteriores.
 *  null si ya no queda ninguna raíz con y. */
function elevarAlCuadrado(D: Nodo): { D: Nodo; radical: string; valor: string } | null {
  const ts = terminos(D);
  const i = ts.findIndex((t) => partirRadical(t).rad !== null);
  if (i === -1) return null;
  const { coef, rad } = partirRadical(ts[i]);
  if (rad === null) return null;
  const resto = ts.filter((_, j) => j !== i);
  const valor = `-(${renderTerminos(resto)})/(${coef})`;
  let out: Nodo;
  try {
    out = simplifyAcotado(`(${coef})^2*(${rad.toString()}) - (${cuadradoExpandido(resto)})`) as unknown as Nodo;
  } catch { return null; }
  return { D: out, radical: `sqrt(${rad.toString()})`, valor };
}

/** Sustituye en `expr` cada radical por el valor que un paso posterior le asignó (y, si aun así
 *  queda y, la propia solución) para que la guarda quede en función de x. String simplificado. */
function guardaEnX(expr: string, pasos: Array<{ radical: string; valor: string }>, yFinal: string): string {
  let s = expr;
  for (const p of pasos) s = s.split(p.radical).join(`(${p.valor})`);
  let n: Nodo;
  try { n = parse(s) as unknown as Nodo; } catch { return s; }
  if (contieneY(n)) {
    try {
      n = n.transform((z: Nodo) =>
        z.type === "SymbolNode" && z.name === "y" ? parse(`(${yFinal})`) as unknown as Nodo : z);
    } catch { return s; }
  }
  return simpDesp(n.toString());
}


/** Despeje por elevaciones sucesivas al cuadrado, con las guardas de dominio de cada paso y
 *  validación numérica contra la ecuación original. null si no hay raíces de y, si tras el tope
 *  de pasadas queda alguna, si la ecuación racionalizada no se completa o si la candidata no
 *  reproduce la curva. */
function despejeRadicales(D0: Nodo, DVal: Nodo): ResultadoDespeje | null {
  let D = D0;
  const pasos: Array<{ radical: string; valor: string }> = [];
  for (let i = 0; i < MAX_ELEVACIONES; i++) {
    const paso = elevarAlCuadrado(D);
    if (paso === null) break;
    pasos.push({ radical: paso.radical, valor: paso.valor });
    D = paso.D;
  }
  if (pasos.length === 0) return null;                 // no había radicales de y: otra vía
  if (elevarAlCuadrado(D) !== null) return null;       // quedan raíces: fuera de alcance
  if (!contieneY(D)) return null;                      // la y se canceló: la ecuación no la fija

  // Lo racionalizado suele quedar afín en y con la y repartida entre paréntesis (`x²(4(y−2)+6)`):
  // recolectar el coeficiente por evaluación da la fracción ÚNICA `(x⁴+2x²+9)/(4x²)`, mientras
  // que el despeje estructural iría pelando capa a capa y dejaría fracciones anidadas.
  const rhsCrudo = rhsCompleto(despejeLinealEnY(D) ?? despejarAnidado(`${D.toString()} = 0`));
  if (rhsCrudo === null) return null;

  // Guardas de FUERA hacia dentro: cada una se escribe con lo que los pasos POSTERIORES
  // averiguaron (por eso se recorren al revés y cada guarda solo usa los pasos que la siguen).
  let rhs = rhsCrudo;
  const guardas: string[] = [];
  for (let i = pasos.length - 1; i >= 0; i--) {
    const cond = guardaEnX(pasos[i].valor, pasos.slice(i + 1), rhsCrudo);
    const conG = conDominio(rhs, cond);
    if (conG === null) return null; // guarda imposible por sí sola: no hay curva real
    if (conG !== rhs) guardas.push(cond);  // (si `conDominio` la absorbió, era trivialmente cierta)
    rhs = conG;
  }
  // Guardas INCOMPATIBLES entre sí: cada una puede ser satisfacible y el sistema no. `conDominio`
  // solo mira una cada vez, así que la contradicción se busca resolviendo el sistema entero.
  if (simplificarCondiciones(guardas)?.tipo === "imposible") return null;

  const evalD = evaluadorDe(DVal);
  return evalD !== null && solucionValida(rhs, evalD)
    ? { ecuacion: `y = ${rhs}`, completo: true } : null;
}

// ─────────────────────────────────────────────
// Eliminación de DENOMINADORES con y (keystone)
// ─────────────────────────────────────────────
//
// Con la y en un denominador, ninguna estrategia aditiva la alcanza: `terminos`/`factores` la ven
// en un factor de exponente −1 y `despejeReciproco` solo cubre el caso puro `(libres)/E`. Pero
// multiplicar por los denominadores es el primer paso de cualquier despeje de manual y deja una
// ecuación POLINÓMICA que la maquinaria de siempre ya sabe rematar: `(y−1)/(y+2) = x` pasa a
// `y − 1 − x(y+2) = 0`, lineal en y repartida en dos términos → `y = (2x+1)/(1−x)`.
//
// PERO no es una transformación gratuita: multiplicar por `q` solo conserva la curva donde q≠0, y
// donde q se anula la ecuación original ni siquiera está definida. La ecuación limpia SÍ está
// definida ahí, así que puede traerse soluciones que no existen: `(y²−1)/(y−1) = x` limpia a
// `y²−1 = x(y−1)`, cuyas raíces son `y = x−1` **y** `y = 1`, y esta última no es curva (en y=1 la
// original es 0/0). El despeje se lo creería entero.
//
// La condición `q ≠ 0` no se puede escribir con el centinela `dom` (que expresa `≥ 0`), así que se
// COMPRUEBA en vez de arrastrarse: la candidata se valida rama a rama contra la ecuación ORIGINAL
// —la de antes de multiplicar—, que es la única que sabe de sus propios agujeros. Si alguna rama
// la contradice, se descarta el despeje entero y la ecuación se queda como estaba. Solo se acepta
// si además la re-entrada COMPLETA el despeje.

/** Denominadores DISTINTOS que contienen y (factores de exponente −1 de cualquier término). */
function denominadoresConY(D: Nodo): string[] {
  const dens = new Set<string>();
  for (const t of terminos(D))
    for (const f of factores(t.nodo))
      if (f.exp === -1 && contieneY(f.nodo)) dens.add(f.nodo.toString());
  return [...dens];
}

/** Despeje tras MULTIPLICAR por los denominadores que contienen y. null si no hay ninguno, si la
 *  multiplicación no los cancela (no se ha ganado nada: sin esta guarda la re-entrada sería
 *  circular) o si la ecuación resultante no se completa. */
function despejeSinDenominadores(D: Nodo): ResultadoDespeje | null {
  const dens = denominadoresConY(D);
  if (dens.length === 0) return null;
  let limpio: Nodo;
  try {
    const prod = dens.map((d) => `(${d})`).join("*");
    limpio = simplifyAcotado(`(${D.toString()})*(${prod})`) as unknown as Nodo;
  } catch { return null; }
  if (!contieneY(limpio) || denominadoresConY(limpio).length > 0) return null;
  const rhs = rhsCompleto(despejarAnidado(`${limpio.toString()} = 0`));
  if (rhs === null) return null;
  // Contra la ecuación de ANTES de multiplicar: es la que tiene los agujeros que la limpia perdió.
  const evalD = evaluadorDe(D);
  return evalD !== null && solucionValida(rhs, evalD)
    ? { ecuacion: `y = ${rhs}`, completo: true } : null;
}

// ─────────────────────────────────────────────
// Inversión estructural: la y AGRUPADA bajo una torre invertible (keystone)
// ─────────────────────────────────────────────
//
// Las estrategias de arriba cubren cada una UNA capa concreta alrededor de la y (yⁿ, ⁿ√y,
// T(y) desnuda, 1/y…). Cuando la y va envuelta en una COMPOSICIÓN —o en una función sin
// estrategia propia— ninguna encaja: `log(y)=x`, `e^{y}=x`, `sin(2y)=x`, `(y+1)³=x`, `e^{y³}=x`.
// Aquí se aísla pelando la composición de FUERA hacia dentro: en cada nodo, la inversa EXACTA de
// la operación externa pasa al otro lado y se recurre sobre el hijo que contiene la y.
//
// Lo que se pela es la capa ENTERA, así que la y no tiene por qué aparecer una sola vez: basta
// con que un solo hijo la contenga en cada nivel. Si la torre se ATASCA (la y se reparte entre
// las dos ramas, `ln((y−1)/(y+2)) = x`), lo pelado es una ecuación equivalente y más simple, y
// se re-despeja desde cero. Completo para cualquier torre de operaciones invertibles.
//
// FIDELIDAD AL DOMINIO: solo se aplican inversas EXACTAS. Las INYECTIVAS (log/exp, aˣ,
// hiperbólicas, raíz IMPAR) pasan sin más; donde la ecuación no tiene solución, la inversa da
// NaN/complejo (log de ≤0, atanh fuera de (−1,1)…) → sin rama fantasma, igual que la curva
// original. Las trig llevan su familia periódica (`fam`). Y las de RANGO RESTRINGIDO (√ e ⁿ√
// de índice PAR, potencia PAR, |·|) son exactas SOLO bajo la guarda `R≥0` que ya usan las
// estrategias específicas (`conDominio` → centinela `dom`), más el `±` de las dos ramas cuando
// la capa no es inyectiva: con esas dos piezas se pelan también aquí en vez de rendirse.
// Lo que NO tiene inversa exacta (arcos, y en dos posiciones, exponente no entero) sigue
// devolviendo null: la ecuación se queda como está antes que inventar una rama.

// ── Re-entrada controlada en el despejador ───────────────────────────────────
//
// Varias estrategias TRANSFORMAN la ecuación en otra equivalente y más simple (pelar una capa,
// quitar el denominador, elevar al cuadrado) y necesitan volver a empezar sobre la nueva. Cada
// transformación suele reducir la estructura, pero un rechazo por dominio puede devolver
// el problema a una estrategia anterior. TODAS las reentradas pasan por el mismo tope.

const MAX_ANIDAMIENTO = 6;
let anidamiento = 0;

/** `despejar` re-entrante con tope de profundidad. null al pasarse (la ecuación se queda como
 *  esté en el nivel de arriba, que es la forma parcial de siempre). */
function despejarAnidado(ecuacion: string): ResultadoDespeje | null {
  if (anidamiento >= MAX_ANIDAMIENTO) return null;
  anidamiento++;
  try { return despejar(ecuacion); } finally { anidamiento--; }
}


/** Inversa EXACTA (inyectiva) de una función unaria: dado el objetivo `t` al que iguala la
 *  función, el string al que iguala su argumento. Solo funciones cuya inversa es fiel al
 *  dominio y sobrevive el pipeline (registradas en productoImplicito.FUNCIONES). */
const INVERSA_INYECTIVA: Record<string, (t: string) => string> = {
  exp: (t) => `log(${t}, e)`,               // e^u = t ⇒ u = ln t
  log: (t) => `e^(${t})`,                // ln u = t ⇒ u = e^t (se emite `e^…` → LaTeX `e^{…}`, no `\exp`)
  log10: (t) => `10^(${t})`,             // log u = t ⇒ u = 10^t (el `log` del usuario es decimal)
  log2: (t) => `2^(${t})`,               // log₂ u = t ⇒ u = 2^t
  sinh: (t) => `asinh(${t})`,            // biyección en ℝ
  tanh: (t) => `atanh(${t})`,            // atanh NaN fuera de (−1,1) → sin fantasma
  asinh: (t) => `sinh(${t})`,
  atanh: (t) => `tanh(${t})`,
  cbrt: (t) => `(${t})^3`,               // ∛u = t ⇒ u = t³ (raíz impar, biyección en ℝ)
};

/** Trig periódicas: su inversa es la familia general (fam), fiel al dominio. */
const TRIG_PERIODICA = new Set<string>(["sin", "cos", "tan", "cot", "sec", "csc"]);

/** Nuevo objetivo tras pelar una capa de RANGO RESTRINGIDO: `cuerpo` es la inversa aplicada al
 *  objetivo actual y la guarda es el objetivo mismo (`√u = t ⇒ u = t², válido donde t ≥ 0`).
 *  Delega en `conDominio`, que además absorbe los dos casos degenerados: guarda trivialmente
 *  cierta (`t = x²`) → sin coletilla, y guarda constante negativa (`√u = −3`) → null, sin
 *  solución real, la ecuación se queda como está. */
const objetivoConGuarda = (cuerpo: string, target: string): string | null =>
  conDominio(cuerpo, target);

/** Qué hacer cuando el pelado se ATASCA: la capa externa ya no tiene inversa exacta, o la y se
 *  reparte entre las dos ramas del operador. Lo pelado hasta ahí es una ecuación EQUIVALENTE y
 *  más simple, así que se delega en el despejador completo (ver `despejePorInversion`). */
interface ContextoPelado {
  /** Resuelve `resto = target` y devuelve el RHS de `y = …`, o null si no lo completa. */
  alTope: (resto: Nodo, target: string) => string | null;
  /** Capas ya peladas. En el nivel 0 NO se llama a `alTope`: sería la ecuación de partida
   *  otra vez (recursión infinita). Solo con algo pelado el residuo es un problema nuevo. */
  nivel: number;
}

/** Aísla la y de `nodo` igualándola a `target` (string mathjs), pelando la composición externa
 *  con inversas fieles al dominio. Devuelve el RHS de `y = …` o null si topa con una capa sin
 *  inversa exacta (y `ctx` no rescata el residuo). */
function aislarInversion(nodo: Nodo, target: string, ctx?: ContextoPelado): string | null {
  const n = desParen(nodo);
  const pelado = pelarCapa(n, target, ctx);
  if (pelado !== null) return pelado;
  return ctx && ctx.nivel > 0 && contieneY(n) ? ctx.alTope(n, target) : null;
}

/** Una capa del pelado de `aislarInversion` (misma semántica; null = capa no invertible). */
function pelarCapa(n: Nodo, target: string, ctx?: ContextoPelado): string | null {
  const dentro = ctx && { alTope: ctx.alTope, nivel: ctx.nivel + 1 };
  const aislar = (hijo: Nodo, t: string): string | null => aislarInversion(hijo, t, dentro);
  if (n.type === "SymbolNode" && n.name === "y") return target;

  if (n.type === "OperatorNode") {
    if (n.args.length === 1 && n.op === "-") return aislar(n.args[0], `-(${target})`);
    if (n.args.length === 2) {
      const [a, b] = n.args;
      const enA = contieneY(a), enB = contieneY(b);
      if (enA === enB) return null; // 0 o 2 apariciones en este nivel: no aplicable
      const sa = a.toString(), sb = b.toString();
      switch (n.op) {
        case "+": return enA ? aislar(a, `(${target}) - (${sb})`) : aislar(b, `(${target}) - (${sa})`);
        case "-": return enA ? aislar(a, `(${target}) + (${sb})`) : aislar(b, `(${sa}) - (${target})`);
        case "*": return enA ? aislar(a, `(${target}) / (${sb})`) : aislar(b, `(${target}) / (${sa})`);
        case "/": return enA ? aislar(a, `(${target}) * (${sb})`) : aislar(b, `(${sa}) / (${target})`);
        case "^": {
          if (enA) {
            const k = exponenteEntero(b);
            if (k === null || k < 1) return null; // exponente no entero (o ≤0) → sin inversa exacta aquí
            if (k % 2 === 0) {
              // uᵏ = t con k PAR ⇒ u = ±ᵏ√t donde t ≥ 0 (`e^{y²}=x` ⇒ y = ±√(ln x), ln x ≥ 0).
              const pm = ramaDoble(k === 2 ? `sqrt(${target})` : `nthRoot(${target}, ${k})`, target);
              const conG = pm === null ? null : objetivoConGuarda(pm, target);
              return conG === null ? null : aislar(a, conG);
            }
            const raiz = k === 1 ? target : k === 3 ? `cbrt(${target})` : `nthRoot(${target}, ${k})`;
            return aislar(a, raiz);
          }
          // y en el EXPONENTE (base libre de y): a^y = t ⇒ y = ln t / ln a (e^y ⇒ y = ln t).
          // Solo una base constante positiva distinta de 1 garantiza esta inversa.
          // Una base variable puede tener soluciones con base negativa y exponente
          // entero, o una familia completa en base 1; el logaritmo las perdería.
          if (variablesLibresDe(sa).length > 0) return null;
          const baseExp = compilarExpresion(sa)({});
          if (typeof baseExp !== "number" || !Number.isFinite(baseExp) || baseExp <= 0 || baseExp === 1) return null;
          const div = `log(${target}, ${sa})`;
          return aislar(b, div);
        }
        default: return null;
      }
    }
    return null;
  }

  if (n.type === "FunctionNode") {
    const fn = n.fn?.name ?? "";
    // `log(u, b) = t ⇒ u = b^t`, con la base CONSTANTE (si la base llevara y, invertir así
    // dejaría una y a los dos lados). Es la forma interna del logaritmo —el natural es
    // `log(u, e)`— así que sin esta rama el despeje perdería `ln(y)=x`.
    if (fn === "log" && n.args.length === 2 && !contieneY(n.args[1])) {
      const base = desParen(n.args[1]).toString();
      if (variablesLibresDe(base).length > 0) return null;
      const valorBase = compilarExpresion(base)({});
      if (typeof valorBase !== "number" || !Number.isFinite(valorBase) || valorBase <= 0 || valorBase === 1) return null;
      return aislar(n.args[0], `(${base})^(${target})`);
    }
    if (n.args.length === 1) {
      if (INVERSA_INYECTIVA[fn]) return aislar(n.args[0], INVERSA_INYECTIVA[fn](target));
      if (TRIG_PERIODICA.has(fn)) {
        // cos/sec/sin/csc emiten su propio `pm` (las dos raíces del período); tan/cot no.
        // `inversionTrig` ya aplica el presupuesto de ramas y devuelve null si no cabe.
        const inv = inversionTrig(fn as TrigInvertible, target);
        return inv === null ? null : aislar(n.args[0], inv);
      }
      // √u = t ⇒ u = t² donde t ≥ 0 (`√(tan y+1)=x` ⇒ y = arctan(x²−1)+kπ, x ≥ 0).
      if (fn === "sqrt") {
        const conG = objetivoConGuarda(`(${target})^2`, target);
        return conG === null ? null : aislar(n.args[0], conG);
      }
      // |u| = t ⇒ u = ±t donde t ≥ 0.
      if (fn === "abs") {
        const pm = ramaDoble(target, target);
        const conG = pm === null ? null : objetivoConGuarda(pm, target);
        return conG === null ? null : aislar(n.args[0], conG);
      }
      return null; // acos/asin/… (rango restringido de dos lados, no expresable con `dom`)
    }
    if (fn === "nthRoot" && n.args.length === 2) {
      const k = exponenteEntero(n.args[1]);
      if (k === null || k < 2) return null;
      // Índice PAR: ⁿ√u = t ⇒ u = tⁿ donde t ≥ 0 (la raíz par nunca es negativa). Impar: directo.
      if (k % 2 === 0) {
        const conG = objetivoConGuarda(`(${target})^${k}`, target);
        return conG === null ? null : aislar(n.args[0], conG);
      }
      return aislar(n.args[0], `(${target})^${k}`);
    }
  }
  return null;
}

/** RHS de un despeje COMPLETO (`y = …`) devuelto por la recursión, o null si no completó. */
function rhsCompleto(r: ResultadoDespeje | null): string | null {
  if (!r || !r.completo) return null;
  const m = r.ecuacion.match(/^y\s*=\s*([\s\S]+)$/);
  return m ? m[1] : null;
}

/** Despeje por inversión estructural: toda la y de la ecuación está a UN lado, y ese lado es una
 *  torre de capas invertibles. No hace falta que la y aparezca una sola vez: lo que se pela es la
 *  capa ENTERA, así que basta con que un solo hijo la contenga en cada nivel. Cuando la torre se
 *  atasca —la y se reparte entre las dos ramas (`(y−1)/(y+2)`) o la capa no tiene inversa— lo
 *  pelado ya es una ecuación EQUIVALENTE y más simple, y se re-despeja: `ln((y−1)/(y+2)) = x`
 *  pela el logaritmo y delega `(y−1)/(y+2) = eˣ`, que se resuelve quitando el denominador.
 *  Completo siempre (o null: nunca devuelve una forma a medias). */
function despejePorInversion(L: Nodo, R: Nodo): ResultadoDespeje | null {
  const enL = contieneY(L), enR = contieneY(R);
  if (enL === enR) return null; // y en los DOS lados (o en ninguno): no es una torre
  const conY = enL ? L : R;
  const otro = enL ? R : L;
  const rhs = aislarInversion(conY, `(${otro.toString()})`, {
    nivel: 0,
    alTope: (resto, target) => rhsCompleto(despejarAnidado(`${resto.toString()} = ${target}`)),
  });
  return rhs === null ? null : { ecuacion: `y = ${rhs}`, completo: true };
}

/**
 * Núcleo: despeja y como ECUACIÓN en sintaxis mathjs, o null si no hay `=`, no aparece
 * y, o no se puede parsear. `completo`=true si quedó `y = …`.
 *
 * Se exporta EN CRUDO —sin el LaTeX de `despejarY`, sin el filtro a un solo valor de
 * `despejeExplicito` y sin el embellecido de `despejarEcuaciones`— porque el solucionador de
 * sistemas (`math/ramas.ts`) necesita las dos cosas a la vez: el string re-parseable con sus
 * centinelas intactos (el `±` multivaluado es justamente lo que quiere cruzar rama a rama) y el
 * `completo`, que es lo que decide si la enumeración resultante se puede prometer.
 */
export function despejar(ecuacion: string): ResultadoDespeje | null {
  // Componente paramétrica (`y(t)=…`): su `y` es el NOMBRE de la componente, no la incógnita.
  // Sin esta guarda, `y(t)=5\sin t` se leía como el producto `y·t` y el despeje entregaba una
  // ecuación inventada (`y = (5 sin t)/t`) sobre una curva que no es esa.
  if (componenteParametrica(ecuacion)) return null;
  let partes = ecuacion.split("=");
  const norm = (s: string) => insertarProductoImplicito(convertirPotenciasRacionales(normalizarEntrada(s.trim()), true));
  // Expresión SUELTA con y libre ≡ expr = 0 (la MISMA convención con que construirObjeto
  // la grafica): también se despeja (`tan(y)(x²+1)-√(x+1)` → `tan(y)=√(x+1)/(x²+1)`).
  if (partes.length === 1 && contieneYLibre(norm(partes[0]))) partes = [partes[0], "0"];
  if (partes.length !== 2) return null;
  let D: Nodo;
  let L: Nodo, R: Nodo;
  try {
    L = parse(norm(partes[0])) as unknown as Nodo;
    R = parse(norm(partes[1])) as unknown as Nodo;
    D = parse(`(${norm(partes[0])})-(${norm(partes[1])})`) as unknown as Nodo;
  } catch { return null; }
  if (!contieneY(D)) return null;

  // RAÍZ IMPAR: `(x²+y²−1)³ = x²y³` ⇒ `x²+y²−1 = ∛(x²)·y`. Una potencia impar es invertible en
  // todo ℝ, así que la ecuación reducida es EQUIVALENTE (misma curva) pero con y en grado 2 →
  // pasa a ser despejable. Se conserva la original (`DVal`) para validar el resultado.
  const DVal = D;
  D = reducirRaizImpar(L, R) ?? reducirRaizImparPorTerminos(D) ?? D;

  const ts = terminos(D);
  const conY = ts.filter((t) => contieneY(t.nodo));
  const sinY = ts.filter((t) => !contieneY(t.nodo));
  if (conY.length === 0) return null;
  // Si al cancelar queda una recta en y, lo hace el álgebra exacta: mathjs puede tardar un minuto en
  // `(x²−4y²)/(x−2y) = 3x+1`.
  const cancelada = denominadorConY(D) ? despejeCancelando(D, DVal) : null;
  if (cancelada) return cancelada;

  const derecha = flip(sinY); // los términos sin y pasan al otro lado con signo cambiado

  if (conY.length === 1) {
    const lin = linealEnY(conY[0]);
    if (lin) {
      const coef = renderProducto(lin.libres);
      if (variablesLibresDe(coef).length === 0) {
        const v = compilarExpresion(coef)({});
        // Ni una identidad ni una contradicción determina una función y=f(x).
        if (typeof v !== "number" || !Number.isFinite(v) || v === 0) return null;
      }
      const numerador = lin.signo === 1 ? derecha : flip(derecha); // y = derecha / coef
      // Coeficiente 1 (sin factores libres): forma CANÓNICA directa (`y = -2x + 6`, no
      // `6 - 2x`), sin pasar por la limpieza (que distribuiría/expandiría sin necesidad).
      if (lin.libres.length === 0) {
        const rhs = conservarExclusionesDespeje(renderCanonico(numerador), DVal);
        return rhs === null ? { ecuacion: `${L.toString()} = ${R.toString()}`, completo: false }
          : { ecuacion: `y = ${rhs}`, completo: true };
      }
      // Coeficiente ≠ 1 (incl. fraccionario `y/2`): y = numerador / (producto de libres).
      // El signo va en el numerador; `limpiarRHS` reduce, ordena e invierte el ÷fracción
      // (`y/2=x`→`y=2x`, no `y=x·2`). renderProducto arma bien num/den de los libres.
      const rhs = `(${renderCanonico(numerador)}) / (${renderProducto(lin.libres)})`;
      // A*y=A has every y at any defined zero of A. Keeping A/A rather than
      // cancelling it still loses that vertical component. Only a proved
      // nonzero coefficient authorizes a complete single-function result.
      if (equivalenciaExactaPresentacion(renderCanonico(numerador), coef)) {
        const noCero = esSiempreNegativo(parse(coef) as unknown as Nodo) ||
          esSiempreNegativo(parse(`-(${coef})`) as unknown as Nodo);
        if (!noCero && !equivalenciaExactaPresentacion(rhs, "1"))
          return { ecuacion: `${L.toString()} = ${R.toString()}`, completo: false };
      }
      const limpio = limpiarRHS(rhs);
      // Una cancelación puede perder un hueco o una componente vertical completa
      // (x*y=x² en x=0). El contrato y=f(x) no representa esa condición: conservar
      // la relación original como parcial evita declarar una solución incompleta.
      if (!mismaFuncion(rhs, limpio))
        return { ecuacion: `${L.toString()} = ${R.toString()}`, completo: false };
      const guardado = conservarExclusionesDespeje(limpio, DVal);
      return guardado === null ? { ecuacion: `${L.toString()} = ${R.toString()}`, completo: false }
        : { ecuacion: `y = ${guardado}`, completo: true };
    }
    // (libres)·yⁿ → dividir libres y sacar la raíz n-ésima (impar) o dejar yⁿ = … (par).
    const pot = despejePotencia(conY[0], derecha);
    if (pot) return pot;
    // (libres)·ⁿ√y → dividir libres y ELEVAR a la n (inverso de la raíz). Antes que el
    // multiplicativo, que dejaría `√y = …` incompleto en vez de aislar y.
    const raiz = despejeRaiz(conY[0], derecha);
    if (raiz) return raiz;
    // (libres)·ⁿ√(y^m) → elevar a n y sacar la raíz m-ésima. El astroide `∛(y²)=1−∛(x²)`
    // → `y = ±√((1−∛(x²))³)`. Antes que el multiplicativo (que dejaría `∛(y²)=…` incompleto).
    const raizPot = despejeRaizDePotencia(conY[0], derecha);
    if (raizPot) return raizPot;
    // (libres)·abs(y)^e → aislar |y| y sacar las dos ramas (`y = ±…`). Antes que el
    // multiplicativo, que dejaría `1/|y| = …` incompleto en vez de aislar y.
    const abs = despejeAbsoluto(conY[0], derecha);
    if (abs) return abs;
    // (libres)·T(y) trig periódica → solución GENERAL y = T⁻¹(…) + k·período (familia
    // infinita, centinela `fam`; solver/despejeInverso.ts). Antes que el multiplicativo, que
    // dejaría `tan(y) = …` incompleto en vez de aislar y.
    const trig = despejeTrigInverso(conY[0], derecha);
    if (trig) return trig;
    // `T(u) = 0` con u COMPUESTA (y anidada) → invierte a `u = base + kπ` y recurre.
    const trigCero = despejeTrigCero(conY[0], derecha, despejarAnidado);
    if (trigCero) return trigCero;
    // (libres)·E⁻¹ con y en el DENOMINADOR → invierte el recíproco y recurre para aislar y.
    // Antes que el multiplicativo, que dejaría `1/E = …` (o su forma cruda) sin aislar y.
    const recip = despejeReciproco(conY[0], derecha, despejarAnidado);
    if (recip) return recip;
    // Otros factores libres de y en un producto → se dividen al otro lado.
    const mult = despejeMultiplicativo(conY[0], derecha);
    if (mult) {
      // Si la y quedó ATRAPADA en el numerador de una fracción (la simplificación
      // reúne `x²+…−3x⁻²` en `(x⁴+3x³+x²y²−3)/x²`), `despejeMultiplicativo` solo despeja
      // el denominador y deja un resultado PARCIAL, aunque la ecuación sea perfectamente
      // aislable. Pero el string que produce YA es polinómico (sin fracción): al
      // re-despejarlo, `y²` es un término propio y sale `y = ±√(…)`. La recursión es de
      // un solo nivel (el clearing quita el denominador → no vuelve a esta rama) y solo
      // se acepta si COMPLETA; si no, se conserva el parcial de siempre.
      const limpio = despejarAnidado(mult);
      if (limpio && limpio.completo) return limpio;
      return { ecuacion: mult, completo: false };
    }
  }

  // DENOMINADORES con y: se multiplica por ellos y se re-despeja la ecuación ya polinómica
  // (`(y−1)/(y+2) = x` → `y − 1 − x(y+2) = 0` → lineal repartida). Va antes que la cuadrática,
  // que necesita los términos-y en el numerador para leer sus potencias.
  const sinDen = despejeSinDenominadores(D);
  if (sinDen) return sinDen;

  // Varios términos-y: ¿es CUADRÁTICA en y^g (bicuadrática/cuadrática)? → fórmula reducida.
  // `(x²+y²)²−2(x²−y²)=0` → `y=±√(−(x²+1)+√(4x²+1))`. Validada numéricamente contra la original.
  const cuad = despejeCuadratico(D, DVal);
  if (cuad) return cuad;

  // AFÍN en y con coeficiente no polinómico (`y − (y+2)eˣ − 1 = 0`): A y B por evaluación.
  // Tras la cuadrática, que ya cubre —con mejor tipografía— todo lo polinómico.
  const linEval = despejeLinealEnY(D);
  if (linEval) return linEval;

  // ¿CUADRÁTICA EN cos(y) tras expandir la trig de argumentos compuestos (cos(x±y),
  // cos(2y)…)? → fórmula general en u=cos y e inversión y = ±arccos(u) + 2kπ (familia).
  // También validada contra la original. Tabla y pipeline en solver/despejeInverso.ts.
  const trigCuad = despejeTrigCuadratico(D, DVal);
  if (trigCuad) return trigCuad;

  // INVERSIÓN estructural (keystone): la y aparece UNA sola vez pero anidada o en una función
  // sin estrategia propia (log, e^y, sin(2y), (y+1)³…). Se pela la composición con inversas
  // fieles al dominio. Va al final: solo cuando ninguna estrategia específica la aisló.
  const inv = despejePorInversion(L, R);
  if (inv) return inv;

  // RADICALES repartidos (`√(y+1)+√(y−2)=x`, `√(y+1)+y=x`): elevaciones sucesivas al cuadrado
  // con la guarda de dominio de cada paso. La última de la lista: es la única que introduce
  // condiciones, así que solo se recurre a ella cuando ninguna vía exacta ha servido.
  const rad = despejeRadicales(D, DVal);
  if (rad) return rad;

  // No lineal irreducible o varios términos-y: forma aislada (RHS en orden canónico).
  return { ecuacion: `${renderTerminos(conY)} = ${renderCanonico(derecha)}`, completo: false };
}

// Un decimal largo que el usuario no escribió: el panel lo leería como una fracción exacta de dieciséis cifras.
const DECIMAL_CALCULADO = /\d*\.\d{12,}/;
function despejarConAlgebra(ec: string): string | null {
  try {
    const r = resolver(ec, { letra: "y", conPasos: false }), [z] = r.soluciones;
    return r.estado === "soluciones" && r.soluciones.length === 1 && z.v && !z.periodo && !z.condiciones.length && !r.notas.length ? `y=${z.tex}` : null;
  } catch { return null; }
}
function despejarParaPanel(ec: string): string {
  const salida = embellecerConstantes(despejar(ec)?.ecuacion ?? ec);
  return DECIMAL_CALCULADO.test(salida) && !DECIMAL_CALCULADO.test(ec) ? despejarConAlgebra(ec) ?? ec : salida;
}

/** Despeja y en cada ecuación de un bloque; las que no se pueden se dejan igual.
 *  Devuelve strings re-parseables (para encadenar/comparar transformaciones). */
export function despejarEcuaciones(ecuaciones: readonly string[]): string[] {
  return ecuaciones.map((entrada) =>
    transformarSinRestriccion(entrada, despejarParaPanel)
  );
}


/** LaTeX del bloque con la y despejada (deriva del string por el pipeline del panel). */
export function despejarBloqueLatex(ecuaciones: readonly string[]): string {
  return bloqueALatex(despejarEcuaciones(ecuaciones));
}

/** Despeje de UNA ecuación en LaTeX (+ si quedó completo). null si no aplica. */
export function despejarY(ecuacion: string): { latex: string; completo: boolean } | null {
  const r = despejar(ecuacion);
  return r ? { latex: bloqueALatex([r.ecuacion]), completo: r.completo } : null;
}

const EXPLICITOS = new Map<string, string | null>();

/** Si la ecuación implícita se despeja a una función y = f(x) de UN SOLO VALOR, devuelve `f(x)`
 *  como string mathjs re-parseable; si no, null. Sirve para GRAFICAR la curva por el muestreo
 *  explícito (traza la cola completa hasta el borde) en vez de la continuación implícita (que la
 *  corta a cierta distancia de la vista). Se RECHAZAN las multivaluadas: el ± del doble signo (`pm`/`mp`) y la
 *  familia periódica (`fam`/`famN`) dan varios y por x —no son una función—. La guarda de
 *  dominio `dom` SÍ se admite: es de un solo valor y `crearFuncionReal` la evalúa a NaN fuera del
 *  dominio (media parábola de `x−√y=c`, no la rama fantasma). El RHS debe ser función de x pura
 *  (sin y residual). */
export function despejeExplicito(ecuacion: string): string | null {
  const previo = EXPLICITOS.get(ecuacion);
  if (previo !== undefined) return previo;
  if (EXPLICITOS.size >= 256) EXPLICITOS.clear();
  const f = hallarDespejeExplicito(ecuacion);
  EXPLICITOS.set(ecuacion, f);
  return f;
}

function hallarDespejeExplicito(ecuacion: string): string | null {
  const r = despejar(ecuacion);
  if (!r || !r.completo) return null;
  const m = r.ecuacion.match(/^y\s*=\s*([\s\S]+)$/);
  if (!m) return null;
  const rhs = m[1];
  if (noTras(/[a-zA-Z0-9_]/, /(pm|mp|fam|famN)\s*\(/).test(rhs)) return null;   // multivaluada → no es y=f(x)
  if (noTras(/[a-zA-Z0-9_]/, /y(?![a-zA-Z0-9_])/).test(rhs)) return null;        // y sin aislar del todo
  return rhs;
}
