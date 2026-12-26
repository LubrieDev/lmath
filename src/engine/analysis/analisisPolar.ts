// Propiedades geométricas de una curva polar r = g(θ)
//
// El panel ⓘ nació para y=f(x) y sus categorías son cartesianas: intersección con Y,
// raíces en x, vértices. Sobre una polar eso no es solo poco útil, es engañoso —"corta
// el eje Y en 1,1" no dice NADA de una rosa—. Este módulo produce, en su lugar, las
// propiedades con las que de verdad se describe una curva polar.
//
// Todo se calcula sobre la MISMA r(θ) compilada que grafica el motor, así que el panel
// no puede contradecir al dibujo. La forma cerrada (periodo) viene del análisis
// simbólico de `periodoPolar`; el resto es numérico sobre un muestreo denso, refinado
// donde la precisión importa (los extremos se pulen con búsqueda ternaria y los pasos
// por el polo con bisección, para que el número que se enseña no sea el de la rejilla).
//
// Tres decisiones que conviene no revisar sin leer esto:
//
//  • ÁREA. Se publica como área BARRIDA, ½∫r²dθ sobre el intervalo que traza la curva,
//    y no como "área encerrada". No es lo mismo: cuando la curva se re-recorre, la
//    integral cuenta dos veces. La rosa r=cos(3θ) sobre [0,2π] da π/2 y el área real de
//    sus tres pétalos es π/4, exactamente el doble, porque cada pétalo se traza dos
//    veces. Llamarla "encerrada" sería un error en la familia de curvas más típica del
//    bloque, así que se dice lo que se calcula.
//
//  • SIMETRÍAS. Los tests clásicos son condiciones SUFICIENTES, no necesarias: una
//    curva puede ser simétrica y fallar el test, porque (r,θ) y (−r,θ+π) son el mismo
//    punto y la prueba depende de la parametrización elegida. Por eso este módulo
//    devuelve las simetrías que ENCUENTRA y nunca afirma que no hay ninguna; el panel
//    debe callar cuando la lista está vacía, no escribir "sin simetrías".
//
//    Y se comprueban sobre el DOMINIO TRAZADO, no sobre ℝ: la espiral r=θ cumple el test
//    de θ=π/2 gracias a puntos con θ<0 que el bloque no dibuja. Detalle en
//    `simetriaValida`, que es donde se paga.
//
//  • r NEGATIVO. El motor pinta (r·cosθ, r·sinθ) sin valor absoluto, así que un r<0
//    refleja el punto por el origen. Cuando r cambia de signo, el intervalo [rMin,rMax]
//    deja de leerse como "distancias al polo": se marca con `cambiaSigno` para que el
//    panel lo advierta en vez de dar un rango que se malinterpreta.

import { compilarFuncion } from "../../algebra/evaluador";
import { picoSinTope } from "../../solver/analisis";
import { dominioPolar, periodoDeR } from "../parsing/periodoPolar";

const DOS_PI = 2 * Math.PI;

/** Muestras del barrido base. Potencia de dos y densa: de aquí salen el rango radial,
 *  los candidatos a extremo y los cruces por el polo, y su coste es una evaluación de
 *  una función ya compilada (el panel se abre una vez, no por fotograma). */
const MUESTRAS = 4096;

/** Tolerancia relativa de los tests de simetría e igualdad de amplitudes. Es holgada a
 *  propósito: compara valores de r evaluados, no coeficientes exactos. */
const TOL_REL = 1e-6;

/** Tope del orden de giro que se busca. */
const MAX_ORDEN = 240;

/** Tope de ángulos listados al pasar por el polo. Más allá, la lista deja de ser
 *  información y pasa a ser ruido (mismo criterio que "demasiadas" en el ⓘ clásico). */
const MAX_ANGULOS_POLO = 12;

/** Simetrías detectables por los tests clásicos. `polo` = respecto al origen;
 *  `ejePolar` = respecto al eje x (θ=0); `vertical` = respecto a la recta θ=π/2. */
export type SimetriaPolar = "polo" | "ejePolar" | "vertical";

/** Familia clásica reconocida. Solo se emite cuando la curva ES una de ellas: una
 *  circunferencia rizada como 1+0,1·sin(8θ) no tiene nombre y devuelve `null`. */
export type PatronPolar =
  | { tipo: "circunferenciaCentrada" }
  | { tipo: "circunferenciaPorPolo" }
  | { tipo: "rosa"; petalos: number }
  | { tipo: "cardioide" }
  | { tipo: "limaconLazo" }
  | { tipo: "limaconHoyuelo" }
  | { tipo: "limaconConvexo" };

export interface AnalisisPolar {
  /** Periodo de r(θ) como función escalar (π/4 en 1+0,1·sin(8θ)); `null` si no tiene. */
  periodoR: number | null;
  /** 2π/periodoR cuando es un entero ≥2: el orden de la simetría rotacional. */
  ordenRotacional: number | null;
  simetrias: SimetriaPolar[];
  rMin: number;
  rMax: number;
  /** Un representante del ángulo donde se alcanza cada extremo (el menor θ ≥ 0). */
  thetaRMin: number;
  thetaRMax: number;
  /** ¿r toma valores de los dos signos? Ver la nota de cabecera. */
  cambiaSigno: boolean;
  /** Ángulos con r=0 (la curva pasa por el origen); `null` si hay demasiados. */
  angulosPolo: number[] | null;
  /** ½∫r²dθ sobre `intervaloArea`. `null` si r no es finita en todo el intervalo. */
  areaBarrida: number | null;
  intervaloArea: number;
  patron: PatronPolar | null;
}

/** Búsqueda ternaria del extremo de una función unimodal en [a,b]. 80 iteraciones
 *  reducen el intervalo por 1,5^80: el resultado es exacto a precisión de máquina, así
 *  que el ángulo que se muestra es el del extremo real y no el de la rejilla. */
function refinarExtremo(
  g: (t: number) => number, a: number, b: number, buscarMaximo: boolean
): { t: number; v: number } {
  let lo = a, hi = b;
  for (let i = 0; i < 80; i++) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    const v1 = g(m1), v2 = g(m2);
    // Un NaN en un sondeo no debe secuestrar la búsqueda: se descarta ese lado.
    const peor1 = !Number.isFinite(v1);
    const peor2 = !Number.isFinite(v2);
    if (peor1 && peor2) break;
    const mejor2 = peor1 || (!peor2 && (buscarMaximo ? v2 > v1 : v2 < v1));
    if (mejor2) lo = m1; else hi = m2;
  }
  const t = (lo + hi) / 2;
  return { t, v: g(t) };
}

/** Raíz de r en [a,b] con cambio de signo, por bisección; `null` si lo que hay es una asíntota. */
function refinarCero(g: (t: number) => number, a: number, b: number): number | null {
  let lo = a, hi = b;
  const fLo = g(lo);
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    const fm = g(m);
    if (!Number.isFinite(fm)) break;
    if (fm === 0) return m;
    if (fLo * fm < 0) hi = m; else lo = m;
  }
  const t = (lo + hi) / 2;
  return Math.abs(g(t)) <= Math.min(Math.abs(fLo), Math.abs(g(b))) ? t : null;
}

/** Dónde deja de existir r entre un ángulo en el que existe y otro en el que no. */
function bordeDominio(g: (t: number) => number, dentro: number, fuera: number): number {
  for (let i = 0; i < 60; i++) { const m = (dentro + fuera) / 2; if (Number.isFinite(g(m))) dentro = m; else fuera = m; }
  return dentro;
}

/**
 * ¿La reflexión θ ↦ `reflejar(θ)`, con el radio multiplicado por `signo`, deja invariante
 * la curva DIBUJADA? Es la prueba clásica de simetría, con una precisión que no es un
 * detalle: se comprueba sobre el dominio que el motor traza, [0, P], y no sobre ℝ.
 *
 * La diferencia solo se nota en las curvas NO periódicas, y ahí lo cambia todo. La
 * espiral de Arquímedes r=θ cumple r(−θ) = −r(θ), así que por el test clásico "es
 * simétrica respecto a θ=π/2" — y lo es de verdad, la espiral COMPLETA sobre θ∈ℝ: el
 * espejo del punto de θ=π/4 está en θ=−π/4, con radio negativo. Pero el bloque dibuja
 * [0, 2π], donde ese espejo no existe, así que la curva que se ve NO es simétrica y
 * anunciarlo sería describir otra curva. El ángulo reflejado tiene que caer dentro de lo
 * que se pinta.
 *
 * Cuando la curva SÍ se repite con el periodo del dominio, un ángulo reflejado que se
 * sale se reduce módulo P y sigue siendo el mismo punto dibujado: ahí la reducción es
 * legítima y se aplica. Nótese que `periodica` se mide numéricamente en vez de leerse de
 * `periodoDeR`, porque una r CONSTANTE (r=2) no tiene periodo simbólico y aun así se
 * repite trivialmente — sin esto, la circunferencia perdería sus tres simetrías.
 *
 * Los θ donde algún lado no es finito se saltan (un polo no invalida una simetría) salvo
 * que sean varios (la curva existe a un lado y no al otro), y
 * se exige un mínimo de comprobaciones REALES para no dar por buena una simetría
 * "verificada" en los dos únicos puntos donde la función existía.
 */
function simetriaValida(
  g: (t: number) => number,
  P: number,
  periodica: boolean,
  reflejar: (t: number) => number,
  signo: 1 | -1,
  escala: number
): boolean {
  let comprobadas = 0, sueltas = 0;
  for (let i = 0; i < 64; i++) {
    const th = (i + 0.5) * (P / 64);
    let espejo = reflejar(th);
    if (periodica) espejo = ((espejo % P) + P) % P;
    else if (espejo < 0 || espejo > P) return false; // su reflejo no se dibuja

    const a = signo * g(th), b = g(espejo);
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      if (Number.isFinite(a) !== Number.isFinite(b) && ++sueltas > 4) return false;
      continue;
    }
    if (Math.abs(a - b) > TOL_REL * Math.max(escala, Math.abs(a), Math.abs(b))) return false;
    comprobadas++;
  }
  return comprobadas >= 16;
}

/**
 * Familia clásica de la curva por ANÁLISIS ARMÓNICO de r(θ). En vez de casar la
 * expresión escrita (frágil: `1+cos θ`, `cos θ+1` y `2cos²(θ/2)` son la misma
 * cardioide), se proyecta r sobre la base de Fourier y se clasifica por sus
 * coeficientes, que es lo que define la familia:
 *
 *   r = a₀                    → circunferencia centrada en el polo
 *   r = A·cos(n(θ−φ))         → rosa (n pétalos si n es impar, 2n si es par),
 *                               salvo n=1, que es una circunferencia que pasa por el polo
 *   r = a₀ + A·cos(θ−φ)       → limaçon; |a₀|=A cardioide, |a₀|<A con lazo interior,
 *                               A<|a₀|<2A con hoyuelo, |a₀|≥2A convexo
 *
 * Si queda residuo apreciable fuera de esos términos la curva no es de ninguna familia
 * y se devuelve `null` — que es la respuesta correcta para, por ejemplo, 1+0,1·sin(8θ):
 * una circunferencia rizada no tiene nombre clásico, y decir "figura de 8 lóbulos" solo
 * repetiría la simetría rotacional que el panel ya muestra.
 */
function clasificarPatron(g: (t: number) => number): PatronPolar | null {
  const N = 512;
  const KMAX = 24;
  const rs: number[] = new Array<number>(N);
  for (let i = 0; i < N; i++) {
    const v = g((i * DOS_PI) / N);
    if (!Number.isFinite(v)) return null; // con polos no hay familia clásica que valga
    rs[i] = v;
  }

  const a0 = rs.reduce((s, v) => s + v, 0) / N;
  let energia = rs.reduce((s, v) => s + (v - a0) * (v - a0), 0) / N;

  // Armónico dominante.
  let mejorK = 0, mejorAmp = 0;
  for (let k = 1; k <= KMAX; k++) {
    let A = 0, B = 0;
    for (let i = 0; i < N; i++) {
      const th = (i * DOS_PI) / N;
      A += rs[i] * Math.cos(k * th);
      B += rs[i] * Math.sin(k * th);
    }
    const amp = (2 / N) * Math.hypot(A, B);
    if (amp > mejorAmp) { mejorAmp = amp; mejorK = k; }
  }

  const escala = Math.max(Math.abs(a0), mejorAmp);
  if (escala < 1e-9) return null; // r ≡ 0: no hay curva que clasificar

  // Residuo tras quitar el término constante y el armónico dominante.
  energia -= mejorAmp * mejorAmp / 2;
  const residuo = Math.sqrt(Math.max(0, energia)) / escala;
  if (residuo > TOL_REL) return null; // hay más armónicos: no es una familia clásica

  const casiCero = (v: number) => Math.abs(v) < TOL_REL * escala;
  if (casiCero(mejorAmp)) return { tipo: "circunferenciaCentrada" };

  if (casiCero(a0)) {
    if (mejorK === 1) return { tipo: "circunferenciaPorPolo" };
    return { tipo: "rosa", petalos: mejorK % 2 === 1 ? mejorK : 2 * mejorK };
  }

  // Con término constante Y armónico, solo el primer armónico da familia con nombre.
  if (mejorK !== 1) return null;
  const a = Math.abs(a0);
  if (Math.abs(a - mejorAmp) < TOL_REL * escala) return { tipo: "cardioide" };
  if (a < mejorAmp) return { tipo: "limaconLazo" };
  if (a < 2 * mejorAmp - TOL_REL * escala) return { tipo: "limaconHoyuelo" };
  return { tipo: "limaconConvexo" };
}

/**
 * Analiza r=g(θ). `exprR` YA normalizada en la variable `theta` (tal como la construye
 * `construirObjeto`). Devuelve `null` si la expresión no compila o no es evaluable —el
 * llamador simplemente no monta el panel, nunca aborta el render del plano—.
 */
export function analizarPolar(exprR: string): AnalisisPolar | null {
  let g: (t: number) => number;
  try {
    const crudo = compilarFuncion(exprR, "theta");
    g = (t) => { const v = crudo(t); return typeof v === "number" ? v : NaN; };
  } catch { return null; }

  // El intervalo de trabajo es el que TRAZA el motor: así el panel describe la curva
  // que se está viendo, no una porción distinta de ella.
  const [, periodoCurva] = dominioPolar(exprR);
  let periodoR = periodoDeR(exprR);

  const mitad = periodoR === null ? NaN : periodoR / 2;
  if (periodoR !== null && Array.from({ length: 24 }, (_, i) => (i + 0.37) * (DOS_PI / 24)).every((t) => { const a = g(t), b = g(t + mitad); return Number.isFinite(a) ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)) : !Number.isFinite(b); })) periodoR = mitad;

  const paso = periodoCurva / MUESTRAS;
  const ths: number[] = new Array<number>(MUESTRAS + 1);
  const rs: number[] = new Array<number>(MUESTRAS + 1);
  let finitas = 0;
  for (let i = 0; i <= MUESTRAS; i++) {
    ths[i] = i * paso;
    rs[i] = g(ths[i]);
    if (Number.isFinite(rs[i])) finitas++;
  }
  if (finitas < 8) return null; // no hay curva evaluable: nada que contar

  // ── Rango radial y extremos ──────────────────────────────────────────────
  // Se localiza la mejor MUESTRA y se refina sobre sus vecinas: el extremo real cae
  // dentro de ese intervalo, y sin refinar el ángulo publicado sería el de la rejilla
  // (que además impediría reconocerlo como π/16 y compañía).
  let iMin = -1, iMax = -1;
  for (let i = 0; i <= MUESTRAS; i++) {
    if (!Number.isFinite(rs[i])) continue;
    if (iMin < 0 || rs[i] < rs[iMin]) iMin = i;
    if (iMax < 0 || rs[i] > rs[iMax]) iMax = i;
  }
  const vecindad = (i: number): [number, number] => [
    ths[Math.max(0, i - 1)], ths[Math.min(MUESTRAS, i + 1)],
  ];
  const [aMin, bMin] = vecindad(iMin);
  const [aMax, bMax] = vecindad(iMax);
  const extMin = refinarExtremo(g, aMin, bMin, false);
  const extMax = refinarExtremo(g, aMax, bMax, true);
  // El refinado solo se acepta si mejora: en un extremo que cae en el borde del
  // intervalo la ternaria no tiene nada que buscar y podría devolver algo peor.
  const mejoraMin = Number.isFinite(extMin.v) && extMin.v < rs[iMin];
  const rMin = mejoraMin ? extMin.v : rs[iMin];
  const thetaRMin = mejoraMin ? extMin.t : ths[iMin];
  const mejoraMax = Number.isFinite(extMax.v) && extMax.v > rs[iMax];
  const rMax = mejoraMax ? extMax.v : rs[iMax];
  const thetaRMax = mejoraMax ? extMax.t : ths[iMax];

  // ── Ángulos en los que la curva se va al infinito ────────────────────────
  // Se reconocen porque |r| no deja de crecer al acercarse; el mayor valor muestreado no es un máximo.
  let haciaMas = false, haciaMenos = false;
  for (let i = 0; i <= MUESTRAS; i++) {
    const v = Math.abs(rs[i]);
    if (!Number.isFinite(v) || !(v >= Math.abs(rs[i - 1] ?? 0) || !Number.isFinite(rs[i - 1])) || !(v >= Math.abs(rs[i + 1] ?? 0) || !Number.isFinite(rs[i + 1]))) continue;
    const [a, b] = vecindad(i), alto = refinarExtremo((t) => Math.abs(g(t)), a, b, true);
    if (!picoSinTope(g, a, b)) continue;
    for (const s of [alto.t - paso / 8, alto.t + paso / 8].filter((t) => t >= 0 && t <= periodoCurva).map(g).filter(Number.isFinite)) if (s > 0) haciaMas = true; else haciaMenos = true;
  }
  const acotada = !haciaMas && !haciaMenos;

  // La mediana, y no el máximo: junto a una asíntota el máximo haría cierta cualquier comparación.
  const ordenados = rs.filter(Number.isFinite).map(Math.abs).sort((p, q) => p - q);
  const escala = acotada ? Math.max(Math.abs(rMin), Math.abs(rMax)) : ordenados[ordenados.length >> 1];

  // ── Pasos por el polo (r=0) ──────────────────────────────────────────────
  // El análogo polar de las "raíces": dice si la curva toca el origen y dónde, que es
  // lo que distingue una rosa (pasa por el polo entre pétalo y pétalo) de un anillo.
  const cerosPolo: number[] = [];
  let demasiadosCeros = false;
  for (let i = 0; i < MUESTRAS && !demasiadosCeros; i++) {
    const a = rs[i], b = rs[i + 1];
    if (!Number.isFinite(a) && !Number.isFinite(b)) continue;
    let raiz: number | null = null;
    if (a === 0) raiz = ths[i];
    else if (!Number.isFinite(a) || !Number.isFinite(b)) {
      const t = Number.isFinite(a) ? bordeDominio(g, ths[i], ths[i + 1]) : bordeDominio(g, ths[i + 1], ths[i]);
      if (Math.abs(g(t)) <= 1e-6 * escala) raiz = t;
    } else if (a * b < 0) raiz = refinarCero(g, ths[i], ths[i + 1]);
    else if (i > 0 && Math.abs(a) <= Math.abs(rs[i - 1]) && Math.abs(a) <= Math.abs(b)) {
      const bajo = refinarExtremo((t) => Math.abs(g(t)), ths[i - 1], ths[i + 1], false);
      if (bajo.v <= 1e-12 * escala) raiz = bajo.t;
    }
    if (raiz === null) continue;
    const suya = raiz;
    // Dedupe: el mismo ángulo puede llegar por dos vías (muestra exacta y cambio de
    // signo contiguo) y, si r se repite, por varios periodos.
    const repetido = cerosPolo.some(
      (t) => Math.abs(t - suya) < paso || (periodoR !== null &&
        Math.abs(suya - t - periodoR * Math.round((suya - t) / periodoR)) < paso)
    );
    if (!repetido) cerosPolo.push(suya);
    if (cerosPolo.length > MAX_ANGULOS_POLO) demasiadosCeros = true;
  }
  const angulosPolo: number[] | null = demasiadosCeros ? null : cerosPolo;

  // ── Simetrías (tests clásicos, cada uno con su alternativo) ──────────────
  // ¿La curva se repite con el periodo del intervalo trazado? Decide si un ángulo
  // reflejado que se sale del dominio puede reducirse (mismo punto dibujado) o si
  // sencillamente no está dibujado. Ver `simetriaValida`.
  let periodicaEnDominio = true;
  for (let i = 0; i < 16 && periodicaEnDominio; i++) {
    const th = (i + 0.5) * (periodoCurva / 16);
    const a = g(th), b = g(th + periodoCurva);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (Math.abs(a - b) > TOL_REL * Math.max(escala, Math.abs(a), Math.abs(b))) periodicaEnDominio = false;
  }

  // El punto reflejado admite varias representaciones polares, (r,θ+2kπ) y (−r,θ+(2k+1)π), y
  // basta que pase una. En una curva que tarda varias vueltas en cerrarse, como cos(θ/2),
  // hay que mirarlas todas.
  const vueltas = Math.max(1, Math.round(periodoCurva / DOS_PI));
  const sim = (reflejar: (t: number) => number): boolean => {
    for (let k = 0; k < 2 * vueltas; k++)
      if (simetriaValida(g, periodoCurva, periodicaEnDominio, (t) => reflejar(t) + k * Math.PI, k % 2 ? -1 : 1, escala)) return true;
    return false;
  };

  const simetrias: SimetriaPolar[] = [];
  if (sim((t) => t + Math.PI)) simetrias.push("polo");
  if (sim((t) => -t)) simetrias.push("ejePolar");
  if (sim((t) => Math.PI - t)) simetrias.push("vertical");

  // ── Área barrida: ½∫r²dθ por Simpson sobre el intervalo trazado ──────────
  let areaBarrida: number | null = null;
  if (acotada && finitas === MUESTRAS + 1) {
    let suma = rs[0] * rs[0] + rs[MUESTRAS] * rs[MUESTRAS];
    for (let i = 1; i < MUESTRAS; i++) suma += (i % 2 === 1 ? 4 : 2) * rs[i] * rs[i];
    const integral = (suma * paso) / 3;
    if (Number.isFinite(integral)) areaBarrida = integral / 2;
  }

  // Orden rotacional: el mayor giro que deja la figura igual. No basta con 2π/periodo: sin(2θ) se
  // repite cada π y su rosa de cuatro pétalos coincide consigo misma cada π/2, con el radio negativo.
  let ordenRotacional: number | null = null;
  if (periodoR !== null && periodoR > 0 && Math.abs(rMax - rMin) > TOL_REL * escala) {
    const tope = Math.min(MAX_ORDEN, Math.max(4, Math.ceil((4 * DOS_PI) / periodoR)));
    for (let n = tope; n >= 2 && ordenRotacional === null; n--) if (sim((t) => t + DOS_PI / n)) ordenRotacional = n;
  }

  return {
    periodoR,
    ordenRotacional,
    simetrias,
    rMin: haciaMenos ? -Infinity : rMin, rMax: haciaMas ? Infinity : rMax, thetaRMin, thetaRMax,
    cambiaSigno: rMin < 0 && rMax > 0,
    angulosPolo,
    areaBarrida,
    intervaloArea: periodoCurva,
    patron: clasificarPatron(g),
  };
}
