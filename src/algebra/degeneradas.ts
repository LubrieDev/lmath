// Clasificación de funciones degeneradas (no graficables)

import { restriccionesDe, fueraDeDominio, puntosDeQuiebre, condicionesVioladas } from "../math/dominio";
import { diagnosticarConstantes } from "./expr/diagnosticoConstante";

export interface FuncionDegenerada { etiqueta: string; detalle: string }

/**
 * Detecta funciones que NO son graficables en ℝ porque no toman ningún valor
 * real, y las clasifica formalmente. Muestrea un rango amplio (para no marcar
 * por error una función definida sólo lejos del origen, p.ej. sqrt(x-500)) más
 * un tramo fino central. Si aparece algún valor real → es graficable (null).
 *
 * Sin valores reales, se distingue por qué:
 *   - algún ±∞ (división por cero, p.ej. log en base 1: ln(x)/ln(1)) → Indefinida
 *   - algún valor complejo (p.ej. sqrt(-1))                          → No definida en ℝ
 *   - índice de raíz constantemente cero (si se dispone del AST)   → Indefinida
 *   - sólo NaN sin ese diagnóstico (p.ej. 0/0)                     → Indeterminada
 *
 * Bonus: evita el motor de curva en estos casos, que de otro modo dibujaba
 * asíntotas falsas (las transiciones a ±∞ de log en base 1 se tomaban por polos).
 */
export function clasificarDegenerada(
  evaluar: (x: number) => unknown,
  exprNorm?: string,
): FuncionDegenerada | null {
  let reales = 0, infinitos = 0, complejos = 0; // (los NaN son el resto)

  const muestra = (x: number) => {
    const v = evaluar(x);
    if (typeof v === "number") {
      if (Number.isFinite(v)) reales++;
      else if (v === Infinity || v === -Infinity) infinitos++;
      // NaN: no se cuenta (es el caso por defecto)
    } else if (v && typeof v === "object" && typeof (v as { im?: unknown }).im === "number") {
      complejos++;
    }
  };

  muestra(1);
  if (reales > 0) return null;
  for (let i = 0; i <= 500; i++) {
    muestra(-1000 + (2000 * i) / 500);
    if (reales > 0) return null;
  }
  for (let i = 0; i <= 200; i++) {
    muestra(-10 + (20 * i) / 200);
    if (reales > 0) return null;
  }

  if (reales > 0) return null; // graficable

  // NaN representa varios fallos numéricos. Una raíz de índice cero viola
  // la definición del operador; no es una forma indeterminada. Conservar NaN
  // en el evaluador impide que su recíproco se convierta en un cero dibujable.
  if (exprNorm !== undefined) {
    const diagnostico = diagnosticarConstantes(exprNorm);
    if (diagnostico) return diagnostico;
  }

  if (infinitos > 0)
    return {
      etiqueta: "Indefinida",
      detalle: "La expresión no está definida en ℝ.",
    };
  if (complejos > 0)
    return {
      etiqueta: "No definida en ℝ",
      detalle: "La expresión produce valores complejos y no puede representarse en el plano real.",
    };
  return {
    etiqueta: "Indeterminada",
    detalle: "La expresión produce una forma indeterminada.",
  };
}

// ── El agujero que no es un polo (BUG-001) ──────────────────────────────────────────────────
//
// El muestreo de arriba ve funciones que no existen EN NINGUNA parte. Se le escapaba la otra
// familia: la que existe en TODAS menos en un punto, donde la sustitución de un parámetro
// fabricó una forma rota. `Ax^{A-1}` con `A = 0` es `0·x^{-1}` —cero en todo su dominio, y
// sin dominio en x=0—: la muestra da valores reales (ceros) y la función se da por graficable.
// Lo mismo `Ax^{A}` con `A = 0`: `0·x^0`, la forma indeterminada 0^0 pisando el origen.
//
// La pregunta que esta función responde es: ¿es la expresión UNA CONSTANTE sobre su dominio,
// con el dominio roto en algún punto suelto? Esa curva SE DIBUJA conservando cada hueco como
// el punto donde la muestra no da valor: `0/x` es la recta y=0 con el origen fuera, y lo
// mismo vale para un exponente funcional que el lector de dominio no pliega (`0·x^{floor(-1)}`),
// porque el trazado simplemente deja fuera los puntos sin valor. Velar esa constante —lo que
// hacía la versión anterior— convertía el punto {0} en un "intervalo" de indefinición: la
// curva entera desaparecía y cada valor del dominio (x=0.1, x=0.5, x=0.99, todos 0) quedaba
// marcado como inexistente.
//
// El ÚNICO velo que queda en esta familia es el 0^0 con la constante en cero (BUG-001):
// `0·x^0` en el origen es de verdad 0^0, y simplificar a 0 fabricaría el valor que la
// expresión no afirma. `c·u^0` con c≠0 (`Ax^{A-1}` con A=1 → x^0 → 1) se dibuja: es
// algebraicamente la función c.
//
// Lo que se conserva a propósito:
//   · `1/x`, `tan x`, `A/(x−A)`: el punto roto es un POLO (la curva se va a ±∞) → hay dibujo.
//     Se distingue sondeando a los dos lados del punto: si algo se dispara, es asíntota.
//   · `(x²−1)/(x−1)`: agujero removable y la función NO es constante (vale x+1) → dibujo.
//   · `sqrt(x)`, `asin(x)`: su dominio se corta en un INTERVALO y en la frontera la función
//     SÍ existe → ninguna condición se incumple en los puntos de quiebre → dibujo.
//   · `0·x^{floor(-1)}` (exponente funcional que el lector de dominio NO pliega, el caso de
//     `Ax^{floor(A-1)}` / `Ax^{ceil(A-1)}` con A=0): la condición no se lee, pero la MUESTRA
//     sí ve el agujero (`0·0^{-1}` es NaN en x=0 con vecinos finitos) → la constante con
//     agujero se dibuja igual que `0·x^{-1}`, con el origen fuera en el trazado. No se
//     confunde con la frontera de un dominio en intervalo (`0·sqrt(1−x²)`): esa vale NaN en
//     un TRAMO, no en un punto suelto, y se dibuja recortada.

/** Cuán lejos se deja estar un sondeo antes de llamarlo polo. */
const UMBRAL_POLO = 1e8;
/** Distancias del sondeo a los dos lados del punto roto. */
const SONDEOS = [1e-3, 1e-6, 1e-9];
/** Tolerancia (relativa) con la que dos valores finitos cuentan como la misma constante. */
const EPS_CONSTANTE = 1e-9;

export function degeneradaPorSingularidad(
  exprNorm: string,
  evaluar: (x: number) => unknown
): FuncionDegenerada | null {
  // `null` del lector quiere decir que ni siquiera se puede leer el árbol: nadie afirma nada
  // y la curva se dibuja. Un ARRAY VACÍO es distinto —la expresión se leyó y no pidió
  // condiciones—: no dice que no haya agujeros (el lector es deliberadamente ciego a un
  // exponente que no pliega, `x^{floor(-1)}`), así que ahí decide abajo la muestra.
  const condiciones = restriccionesDe(exprNorm);
  if (condiciones === null) return null;

  // Los puntos donde el dominio puede estar roto, y solo los que de verdad lo están: en la
  // frontera de una raíz o un arco la función existe, y ahí no hay nada que decir.
  const rotos = puntosDeQuiebre(exprNorm, "x").filter((q) =>
    fueraDeDominio(exprNorm, { x: q })
  );

  // Un polo manda: donde la curva se va a ±∞ hay asíntota y dibujo, no velo. Se sondea a los
  // dos lados de CADA punto roto; basta uno que se dispare para que la expresión entera se
  // grafique (la alternativa —velar una expresión con asíntotas— escondía curvas de verdad).
  const esPolo = (q: number): boolean =>
    SONDEOS.some((d) =>
      [q + d, q - d].some((p) => {
        const v = evaluar(p);
        return typeof v === "number" && (!Number.isFinite(v) || Math.abs(v) > UMBRAL_POLO);
      })
    );
  if (rotos.some(esPolo)) return null;

  // ¿Constante sobre su dominio? Se muestrea como `clasificarDegenerada` y se comparan los
  // valores FINITOS entre sí: los NaN son justo los agujeros, no pruebas de variación. De paso
  // se ANOTAN los puntos de muestra no finitos: son los agujeros que el muestreo PISA, y es lo
  // que permite CONFIRMAR las roturas simbólicas (un agujero 0^0 con explicación simbólica se
  // vela; un hueco sin condición que lo explique —una potencia cuyo exponente no pliega,
  // `x^{floor((0)-1)}`— se dibuja igual, el trazado deja el punto fuera). La anotación también
  // deja constancia de que la constante no atraviesa su singularidad: en `0/x` hay un punto
  // sin valor.
  let valor: number | null = null;
  const noFin = new Set<number>();
  const constante = (): boolean => {
    const chequear = (x: number): boolean => {
      const v = evaluar(x);
      if (typeof v !== "number" || !Number.isFinite(v)) { noFin.add(x); return true; }
      if (valor === null) { valor = v; return true; }
      return Math.abs(v - valor) <= EPS_CONSTANTE * (1 + Math.abs(valor));
    };
    for (let i = 0; i <= 500; i++) if (!chequear(-1000 + (2000 * i) / 500)) return false;
    for (let i = 0; i <= 200; i++) if (!chequear(-10 + (20 * i) / 200)) return false;
    return valor !== null;
  };
  if (!constante()) return null;

  // Agujeros AISLADOS: un punto de muestra no finito con vecinos finitos a los dos lados. Es la
  // firma de la singularidad suelta (`0·x^{-1}`, `0·x^{floor(-1)}` en 0). Un no finito con
  // TRAMOS no es un agujero sino la frontera LEGÍTIMA de un dominio cortado (`0·sqrt(1−x²)`
  // fuera de [−1,1] vale NaN en un intervalo, no en un punto): esa curva se dibuja recortada,
  // exactamente como `sqrt(1−x²)` sola.
  const finito = (x: number): boolean => {
    const v = evaluar(x);
    return typeof v === "number" && Number.isFinite(v);
  };
  const huecos = [...noFin].filter((p) => finito(p + 0.1) && finito(p - 0.1));

  // La etiqueta la pone la condición rota, no el número: la forma indeterminada 0^0 es
  // «Indeterminada». El resto de formas rotas (cociente anulado, exponente negativo) NO se
  // velan: una constante con agujeros aislados se dibuja conservando cada hueco.
  const formas = new Set(
    rotos.flatMap((q) =>
      condicionesVioladas(exprNorm, { x: q }).flatMap((r) => (r.forma ? [r.forma] : []))
    )
  );
  // Un agujero 0^0 REMOVIBLE no es velo: `c·u^0` con c ≠ 0 vale la constante c en TODO su
  // dominio, y su único punto roto (u = 0) es la forma 0^0 cuya extensión continua es c·1 = c
  // —la expresión ES algebraicamente la función c, no un agujero que la sustitución fabricó—.
  // Es la familia del reporte (`Ax^{A-1}` con A = 1 → x^0 → 1: se grafica y=1). El ÚNICO velo
  // de la familia es el del BUG-001: `0·u^0` en el origen es de verdad 0^0, y extender a 0
  // FABRICARÍA el valor que la expresión no afirma. Y para velar hace falta que el hueco que
  // ve la muestra tenga explicación SIMBÓLICA: un 0^0 cuya condición no se lee (un exponente
  // funcional que no pliega) no se extiende —si no se puede decir por qué la extensión es
  // continua, se conserva la rotura dibujándola con el punto fuera—.
  const todosExplicados =
    huecos.length === 0 || huecos.every((h) => rotos.some((r) => Math.abs(r - h) < 1e-9));
  const soloPotenciaCero = formas.size > 0 && [...formas].every((f) => f === "potenciaCero");
  const zeroCeroUnos = soloPotenciaCero && valor === 0 && todosExplicados;
  if (zeroCeroUnos) {
    return {
      etiqueta: "Indeterminada",
      detalle: "La expresión produce una forma indeterminada.",
    };
  }

  // TODO LO DEMÁS se dibuja. En particular, la constante con agujeros aislados no se vela:
  // `0/x`, `0·x^{-1}` (el cociente anulado / exponente negativo) y la potencia de exponente
  // funcional (`x^{floor((0)-1)}`) son la función 0 en todo su dominio, sin valor en puntos
  // sueltos —el trazado las dibuja y deja fuera exactamente esos puntos—. Velarlas (lo que
  // hacía la versión anterior) convertía el punto {0} en un "intervalo" de indefinición: la
  // curva entera desaparecía. Una Verdadera CONSTANTE (`0·sin(x)`, `x−x`, `5`, o la frontera
  // de `0·sqrt(1−x²)` fuera de su intervalo) cae aquí también: sin rotos ni huecos, se dibuja.
  return null;
}
