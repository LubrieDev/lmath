// Números "bonitos" para el panel ⓘ (entero, múltiplo de π, decimal)
//
// Tres defectos distintos de imprimir con un número fijo de decimales, y solo uno es de formato:
//
//   1. RELLENO: un valor exacto se escribe con ceros muertos (`1` → "1.0000").
//   2. RUIDO: los puntos notables salen de un cálculo NUMÉRICO (bisección, ajuste parabólico),
//      así que la última cifra suele ser basura: un vértice real en 3 aterriza en 2.99994.
//   3. SIMBÓLICO: el máximo de sin(x) está en π/2 y se leía "1.5708"; quien mira una
//      trigonométrica quiere π.
//
// La herramienta es la misma para los tres: la forma CERRADA más simple que explique el valor
// dentro de una tolerancia (entero → múltiplo racional de π → decimal), o el decimal.
//
// El número viaja con su PROCEDENCIA porque cuántas cifras son de fiar no es una propiedad del
// formato sino de cómo se obtuvo: una raíz bisecada tiene ruido en su cuarta cifra, pero `f(0)`
// se calcula con toda la precisión de un `double`, y redondearlo como estimado le quitaba
// información y le dejaba saltar a una forma cerrada a una distancia enorme para un número exacto.

/** Cómo se obtuvo el número, que es lo que decide cuántas de sus cifras significan algo. */
export type Origen =
  /** Calculado exactamente (evaluar `f(0)`, leer una coordenada del viewport). Todas sus cifras
   *  son buenas hasta la precisión de la máquina. */
  | "evaluado"
  /** Estimado por un método numérico (bisección, ajuste parabólico, cuadratura). Sus últimas
   *  cifras son ruido del método. */
  | "medido";

/** Cifras SIGNIFICATIVAS de cada procedencia. Las de `evaluado` conservan lo que el cálculo de
 *  verdad sabe sin llegar a enseñar el ruido de la coma flotante. */
const CIFRAS: Readonly<Record<Origen, number>> = { evaluado: 6, medido: 4 };

/** Ajuste máximo que se permite para reconocer una forma cerrada, POR PROCEDENCIA.
 *
 *  Para un valor medido es del orden del error real del estimador y de la última cifra visible:
 *  solo mueve la cifra que ya era ruido, y los falsos positivos (un valor sin relación cerca de
 *  p·π/q) son improbables e invisibles. Para uno evaluado sería falsificarlo: ahí solo se acepta
 *  la forma cerrada cuando coincide salvo el redondeo de unas pocas operaciones. */
const TOL_SNAP_POR_ORIGEN: Readonly<Record<Origen, number>> = { evaluado: 1e-12, medido: 1e-4 };

/** Ajuste máximo por defecto (valores medidos). */
const TOL_SNAP = TOL_SNAP_POR_ORIGEN.medido;

/** Junto a un múltiplo de π caen muchos números que no lo son (`(3+√5)/2` está a 4e-5 de `5π/6`). */
const TOL_PI = 1e-6;

/** Denominador máximo al buscar v = p·π/q: cubre los ángulos que de verdad aparecen (π/2, π/3,
 *  π/4, π/6, π/8, π/12…) sin abrir la puerta a coincidencias fortuitas con denominadores grandes. */
const DEN_MAX_PI = 16;

/** Múltiplo máximo de π: más allá el símbolo deja de ayudar a leer. */
const NUM_MAX_PI = 64;

/** Decimales del último recurso, cuando no hay forma cerrada. */
const DECIMALES = 4;

/** Fracción p/q ya reducida. */
interface Fraccion { p: number; q: number }

/**
 * Forma cerrada reconocida en un número. `decimal` es el caso "no hay nada mejor";
 * los otros dos llevan el valor exacto que se ha decidido que el número representa.
 */
export type FormaNumero =
  | { tipo: "entero"; n: number }
  | { tipo: "pi"; f: Fraccion }   // valor = (p/q)·π
  | { tipo: "decimal"; v: number };

const mcd = (a: number, b: number): number => (b === 0 ? a : mcd(b, a % b));

/** ¿`v` está a menos de la tolerancia de `objetivo`? Escala con la magnitud para que
 *  la tolerancia siga siendo "el último dígito visible" también en valores grandes. */
function cerca(v: number, objetivo: number, tol: number = TOL_SNAP): boolean {
  return Math.abs(v - objetivo) <= tol * Math.max(1, Math.abs(objetivo));
}

/**
 * La forma cerrada más simple que explica `v`, o `decimal` si no hay ninguna.
 * No lanza: un valor no finito sale como decimal y el llamador decide qué hacer.
 */
export function formaDe(v: number, origen: Origen = "medido"): FormaNumero {
  if (!Number.isFinite(v)) return { tipo: "decimal", v };
  const tol = TOL_SNAP_POR_ORIGEN[origen];

  // Cero y enteros primero: son la forma más simple y hacen de guarda para el resto
  // (sin esto, 0 entraría en la búsqueda de π con p=0 y saldría un "0·π" absurdo).
  const n = Math.round(v);
  if (cerca(v, n, tol)) return { tipo: "entero", n: n === 0 ? 0 : n }; // evita el -0

  // Múltiplo racional de π. Se prueba q creciente y se acepta el PRIMERO que encaje,
  // que por construcción es el de denominador más pequeño (π/2 antes que 2π/4).
  const ratio = v / Math.PI;
  for (let q = 1; q <= DEN_MAX_PI; q++) {
    const p = Math.round(ratio * q);
    if (p === 0 || Math.abs(p) > NUM_MAX_PI) continue;
    if (mcd(Math.abs(p), q) !== 1) continue;       // no reducida: ya se probó con q menor
    if (cerca(v, (p * Math.PI) / q, Math.min(tol, TOL_PI))) return { tipo: "pi", f: { p, q } };
  }

  return { tipo: "decimal", v };
}

// ─────────────────────────────────────────────
// El decimal, según de dónde venga el número
// ─────────────────────────────────────────────

/** Por debajo de esto un decimal en notación fija sería una fila de ceros: se pasa a
 *  exponencial, que a esa escala se lee mejor y no pierde ninguna cifra. */
const MINIMO_FIJO = 1e-4;
/** Por encima de esto la notación fija deja de caber en una etiqueta. */
const MAXIMO_FIJO = 1e6;

/**
 * El número como DECIMAL para una lectura, con tantas cifras significativas como su procedencia
 * permita afirmar, y **conservando los ceros finales**: así `1.49050` y `1.48990` se distinguen y
 * tienen la misma anchura, en vez de leerse los dos `1.49`.
 *
 * Dentro del rango [MINIMO_FIJO, MAXIMO_FIJO) no hay notación exponencial: un readout de posición
 * se lee, no se compara, y `1234.50` dice más que `1.2e+3`.
 */
export function formatearLectura(v: number, origen: Origen = "evaluado"): string {
  if (!Number.isFinite(v)) return v > 0 ? "∞" : "-∞";
  if (v === 0) return "0";                          // cubre también el −0
  const cifras = CIFRAS[origen];
  const abs = Math.abs(v);
  if (abs < MINIMO_FIJO || abs >= MAXIMO_FIJO) return v.toExponential(cifras - 1);
  // `toPrecision` da notación fija en toda esta banda. La única excepción es el valor que al
  // redondear cruza la década de arriba (999999.7 → 1.00000e+6); sigue siendo correcto y con las
  // mismas cifras, así que no se fuerza nada para evitarlo.
  return v.toPrecision(cifras);
}

/** Decimal compacto, SIN ceros de relleno (1.5 no "1.5000"). Para los valores MEDIDOS —donde
 *  enseñar más cifras sería enseñar el ruido del estimador— y lo que no declare procedencia. */
function decimalCompacto(v: number): string {
  if (!Number.isFinite(v)) return v > 0 ? "∞" : "-∞";
  const r = parseFloat(v.toFixed(DECIMALES));
  return Object.is(r, -0) ? "0" : String(r);
}

/**
 * Quita los ceros de relleno del final: `0.500000` → `0.5`, `1.23400e-5` → `1.234e-5`. Sobre un
 * exponencial recorta la MANTISA y deja el exponente en paz.
 */
function sinCerosFinales(s: string): string {
  const [mantisa, exponente] = s.split("e");
  const limpia = mantisa.includes(".")
    ? mantisa.replace(/0+$/, "").replace(/\.$/, "")
    : mantisa;
  return exponente === undefined ? limpia : `${limpia}e${exponente}`;
}

/**
 * El decimal que le toca a cada procedencia: el compacto si es medido, la lectura si es evaluado.
 *
 * El panel SÍ recorta los ceros y el crosshair NO: en el crosshair el número cambia al mover el
 * cursor y el ancho fijo es lo que distingue dos alturas cercanas. En un panel el número es
 * estático y los ceros solo estorban (una pendiente de 0,05 se leía `0.0500000`), y recortarlos no
 * pierde ninguna cifra significativa. Cuántas cifras son de fiar lo decide la PROCEDENCIA; cómo se
 * escriben, el SITIO donde se leen.
 */
const decimalDe = (v: number, origen: Origen): string =>
  origen === "evaluado" ? sinCerosFinales(formatearLectura(v, "evaluado")) : decimalCompacto(v);

/**
 * Texto plano del número, para las líneas del panel que no pasan por KaTeX.
 * Usa el símbolo π literal (la fuente del panel lo tiene) en vez de `\pi`.
 */
export function numeroATexto(v: number, origen: Origen = "medido"): string {
  const f = formaDe(v, origen);
  if (f.tipo === "entero") return String(f.n);
  if (f.tipo === "decimal") return decimalDe(f.v, origen);

  const { p, q } = f.f;
  const signo = p < 0 ? "-" : "";
  const mag = Math.abs(p);
  const numerador = mag === 1 ? "π" : `${mag}π`;
  return q === 1 ? `${signo}${numerador}` : `${signo}${numerador}/${q}`;
}

/**
 * LaTeX del número, para las líneas que sí se renderizan con KaTeX. El signo va
 * FUERA de la fracción (`-\frac{\pi}{4}`, no `\frac{-\pi}{4}`): es como se escribe a
 * mano y como lo compone KaTeX en el resto del plugin.
 */
export function numeroALatex(v: number, origen: Origen = "medido"): string {
  const f = formaDe(v, origen);
  if (f.tipo === "entero") return String(f.n);
  if (f.tipo === "decimal") {
    if (!Number.isFinite(f.v)) return f.v > 0 ? "\\infty" : "-\\infty";
    return decimalDe(f.v, origen);
  }

  const { p, q } = f.f;
  const signo = p < 0 ? "-" : "";
  const mag = Math.abs(p);
  const numerador = mag === 1 ? "\\pi" : `${mag}\\pi`;
  return q === 1 ? `${signo}${numerador}` : `${signo}\\frac{${numerador}}{${q}}`;
}

/** Lo que un estimador puede errar sin que la cifra escrita deje de ser la suya. */
const RUIDO_ESTIMADOR = 1e-7;

/** Si lo que se escribe no es el número calculado, sino uno cercano: `1.3333`, o `π` por 3.14155. */
function seRedondea(v: number, origen: Origen): boolean {
  if (!Number.isFinite(v)) return false;
  const f = formaDe(v, origen);
  const escrito = f.tipo === "entero" ? f.n : f.tipo === "pi" ? (f.f.p * Math.PI) / f.f.q : Number(decimalDe(v, origen));
  return Math.abs(escrito - v) > (f.tipo === "decimal" ? RUIDO_ESTIMADOR / 100 : RUIDO_ESTIMADOR) * Math.max(1, Math.abs(v));
}

/** Como `numeroALatex`, con `≈` delante cuando lo escrito es un redondeo. */
export function medidaALatex(v: number, origen: Origen = "medido"): string {
  const s = numeroALatex(v, origen);
  return seRedondea(v, origen) ? `{\\approx}${s.replace(/^-.*$/, "{$&}")}` : s;
}

export const listaMedidaALatex = (vs: readonly number[], origen: Origen = "medido"): string =>
  vs.map((v) => medidaALatex(v, origen)).join(",\\ ");

export const puntoMedidoALatex = (x: number, y: number, origen: Origen = "medido"): string =>
  `${seRedondea(x, origen) || seRedondea(y, origen) ? "\\approx " : ""}${puntoALatex(x, y, origen)}`;

export const intervaloMedidoALatex = (a: number, b: number): string => `${seRedondea(a, "medido") || seRedondea(b, "medido") ? "\\approx " : ""}${intervaloALatex(a, b)}`;

/** `x = {≈}1.33` se lee `x ≈ 1.33`. */
export const fundirAproximados = (linea: string): string => linea.replace(/= ?\{\\approx\}/g, "\\approx ");

// ─────────────────────────────────────────────
// Piezas compuestas, en LaTeX
// ─────────────────────────────────────────────
//
// Un par y un intervalo son UNA expresión, no dos números con puntuación en medio: sus
// paréntesis crecen con ella (`\left(…\right)`) y su coma es un separador, no un decimal. Se
// componen aquí enteros para que todos los cuadros escriban el mismo par de la misma manera.

/** Par ordenado en LaTeX, con paréntesis que crecen: `\left(0,\ \frac{\pi}{2}\right)`.
 *
 *  `origen` vale para las DOS coordenadas, que es lo que se necesita: un punto notable tiene sus
 *  dos coordenadas estimadas (vértice) o las dos calculadas (la intersección con el eje Y, cuyo
 *  `x` es el 0 exacto y cuyo `y` es `f(0)`). */
export function puntoALatex(x: number, y: number, origen: Origen = "medido"): string {
  return `\\left(${numeroALatex(x, origen)},\\ ${numeroALatex(y, origen)}\\right)`;
}

/** Intervalo ABIERTO en LaTeX, con ∞ donde toca: `\left(-\infty,\ -1\right)`. */
export function intervaloALatex(a: number, b: number, origen: Origen = "medido"): string {
  const fin = `${b === Infinity ? "+" : ""}${numeroALatex(b, origen)}`;
  // Tras `\ `, TeX separa el signo como si fuera una resta.
  return `\\left(${numeroALatex(a, origen)},\\ ${/^[+-]/.test(fin) ? `{${fin}}` : fin}\\right)`;
}

/** Varios números como UN fragmento matemático: `\frac{\pi}{4},\ \frac{3\pi}{4}`.
 *
 *  El `map` lleva la lambda explícita y no `numeroALatex` a secas: pasada por referencia, `map`
 *  le daría el ÍNDICE como segundo argumento y el índice acabaría de procedencia. */
export function listaALatex(vs: readonly number[], origen: Origen = "medido"): string {
  return vs.map((v) => numeroALatex(v, origen)).join(",\\ ");
}

/** `(1, −2)` para rotular un punto sobre el plano. */
export const puntoATexto = (x: number, y: number): string =>
  `(${numeroATexto(x)}, ${numeroATexto(y)})`.replace(/-/g, "−");

/** `= 2` si el número tiene forma cerrada y `≈ 1.333` si solo se enseña su decimal. */
export const valorATexto = (v: number): string =>
  `${formaDe(v).tipo === "decimal" ? "≈" : "="} ${numeroATexto(v)}`;
