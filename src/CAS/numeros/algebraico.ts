// Algebraicos reales: (polinomio, intervalo aislante) (PURO)
//
// La planta que le faltaba a la torre. Hasta ahora una cantidad exacta era un racional o, como
// mucho, un `a + b√d`; todo lo demás salía como decimal. `y = x³ − 2 ∩ y = 0` imprimía
// `1.2599210498948732` en vez de `∛2`, y no porque el motor no supiera calcularlo —lo calcula
// exacto, con Sturm— sino porque **no había ningún tipo en el que ∛2 pudiera viajar de vuelta**.
//
// ── La representación, y por qué es ESTA ─────────────────────────────────────────────────
// Un número algebraico real es la raíz de un polinomio de coeficientes racionales, y queda
// determinado sin ambigüedad por ese polinomio MÁS un intervalo que lo separe de las demás
// raíces. Nada de radicales anidados, nada de árboles de expresiones: un polinomio y un
// intervalo.
//
// La ventaja no es la elegancia, es que **la igualdad se puede decidir**. Con un árbol de
// radicales, «¿son iguales √(3+2√2) y 1+√2?» es una pregunta abierta; aquí es un cálculo con
// respuesta (ver `igualesA`). Un tipo cuya igualdad no se sabe decidir no sirve para deduplicar
// soluciones, ni para simplificar, ni para nada de lo que un CAS necesita hacer con un número.
//
// ── Lo que se REUTILIZA, que es casi todo ────────────────────────────────────────────────
// Este archivo no trae ni un algoritmo nuevo. Todo lo que hace ya estaba en el motor:
//
//   • `raicesReales` (polinomio.ts) YA devuelve intervalos aislantes por Sturm. Un `Algebraico`
//     es literalmente lo que ese algoritmo produce, dejado de ser un `double`.
//   • `raicesEnIntervalo` (Sturm) cuenta raíces en un intervalo, exacto. Con eso se refina y se
//     decide la igualdad.
//   • `mcdPol` da el máximo común divisor de dos polinomios, que es lo que convierte la igualdad
//     en una comprobación y no en una comparación de decimales.
//   • `resultanteY` (polinomio2.ts) es lo que permite SUMAR y MULTIPLICAR algebraicos: la suma
//     de dos algebraicos es raíz de `Res_y(P(y), Q(x−y))`, y el producto de `Res_y(P(y), yᵐQ(x/y))`.
//
// ── Dónde está la honestidad ─────────────────────────────────────────────────────────────
// Ni una operación pasa por coma flotante. Los intervalos tienen extremos RACIONALES exactos, el
// aislamiento cuenta raíces con Sturm y la elección de cuál de las raíces del resultante es la
// buena se hace por INCLUSIÓN de intervalos exactos, no por proximidad de decimales —que es por
// donde se cuela el error en las implementaciones ingenuas: dos raíces más juntas que un `double`
// harían elegir la equivocada, con toda la confianza del mundo—.

import {
  type Polinomio, type RaizReal,
  cotaCauchy, derivada, esNulo, evaluar, grado, libreDeCuadrados, mcdPol, normalizar,
  raicesEnIntervalo, raicesReales,
} from "../../math/polinomio";
import {
  type Polinomio2, NULO2, X2, Y2, constante2, potencia2, producto2, resta2, resultanteY, suma2,
} from "../../math/polinomio2";
import {
  type Racional, CERO, UNO, aNumero, comparar as compararRac, cociente, esCero,
  iguales as igualesRac, negado, producto, rac, resta, suma,
} from "../../math/racional";
import { LimiteExacto } from "./error";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";

/**
 * Un número algebraico real: la ÚNICA raíz de `polinomio` dentro de `(a, b]`.
 *
 * `polinomio` no tiene por qué ser el polinomio mínimo —factorizar sobre ℚ es caro y no hace
 * falta—: basta con que sea libre de cuadrados y que el intervalo aísle. Todas las operaciones
 * de aquí están escritas para no depender de la irreducibilidad, que es lo que permite no
 * pagarla.
 */
export interface Algebraico {
  readonly polinomio: Polinomio;
  readonly a: Racional;
  readonly b: Racional;
}

const DOS = rac(2n);
const medio = (a: Racional, b: Racional): Racional => cociente(suma(a, b), DOS);
const ancho = (v: Algebraico): Racional => resta(v.b, v.a);

// ─────────────────────────────────────────────
// Construcción
// ─────────────────────────────────────────────

/**
 * Las raíces reales de `p` como algebraicos, en orden creciente. Es el punto de entrada normal:
 * quien tenga un polinomio y quiera sus raíces exactas, las pide aquí.
 */
export function raicesAlgebraicas(p: Polinomio): Algebraico[] {
  const libre = libreDeCuadrados(p);
  if (grado(libre) < 1) return [];
  return raicesReales(libre).map((r: RaizReal) =>
    // Cuando `raicesReales` ya ha demostrado que la raíz es RACIONAL —lo hace por el teorema de
    // la raíz racional, exacto—, se guarda con su polinomio mínimo `x − q` en vez de con el
    // polinomio entero. Así el número se reconoce como racional aguas abajo (`racionalDe`) y
    // `x⁴ = 16` sale como `2` y no como `⁴√16`, que es el mismo número dicho peor.
    r.exacto !== null ? desdeRacional(r.exacto) : { polinomio: libre, a: r.a, b: r.b }
  );
}

/** El algebraico que representa un racional: raíz de `x − q`, en un intervalo que lo encierra. */
export function desdeRacional(q: Racional): Algebraico {
  return { polinomio: [negado(q), UNO], a: resta(q, UNO), b: q };
}

/** Reconstrucción racional certificada, sin factorizar ni enumerar divisores.
 * El denominador de una raíz racional divide al coeficiente principal después
 * de limpiar denominadores. Un intervalo de ancho < 1/(2 B²) permite recuperarla
 * entre los convergentes del punto medio. La evaluación exacta la certifica.
 * `null` demuestra irracionalidad; agotar el refinamiento lanza LimiteExacto. */
/** Optional bounded arithmetic/refinement supplied by certified consumers.
 * The historical one-argument contract and its 400-step limit are unchanged. */
export interface ControlReconstruccionRacional {
  readonly polinomios: PolinomiosExactos;
  readonly refinar: (v: Algebraico, tolerancia: Racional) => Algebraico;
}
export function racionalDe(v: Algebraico, control?: ControlReconstruccionRacional): Racional | null {
  const recursos=control?.polinomios.r;
  const paso=()=>recursos?.paso();
  const fraccion=(n:bigint,d=1n)=>recursos?recursos.racional(n,d):rac(n,d);
  const multiplicar=(a:bigint,b:bigint)=>recursos?recursos.multiplicarEnteros(a,b):a*b;
  const sumar=(a:Racional,b:Racional)=>recursos?recursos.suma(a,b):suma(a,b);
  const dividir=(a:Racional,b:Racional)=>recursos?recursos.cociente(a,b):cociente(a,b);
  const comparar=(a:Racional,b:Racional)=>recursos?recursos.comparar(a,b):compararRac(a,b);
  const evalua=(q:Racional)=>control?control.polinomios.evaluar(v.polinomio,q):evaluar(v.polinomio,q);
  paso();
  if (grado(v.polinomio) === 1) {
    const p = normalizar(v.polinomio);
    return dividir(negado(p[0]), p[1]);
  }
  if (esCero(evalua(v.b))) return v.b;
  const p = normalizar(v.polinomio);
  if (p.length < 2) throw new RangeError("algebraico sin polinomio no constante");
  let denominador = 1n;
  for (const c of p) {paso();denominador=multiplicar(denominador/mcdEntero(denominador,c.d,paso),c.d);}
  const enteros = p.map(c => multiplicar(c.n,denominador/c.d));
  const contenido = enteros.reduce((a,b)=>mcdEntero(a,b,paso),0n);
  const principal = enteros[enteros.length - 1] / contenido;
  const B = principal < 0n ? -principal : principal;
  const limite = fraccion(1n,multiplicar(2n,multiplicar(B,B)));
  let r = v;
  const anchoDe=(v:Algebraico)=>sumar(v.b,negado(v.a));
  for (let i = 0; comparar(anchoDe(r), limite) >= 0; i++) {
    paso();
    if (i >= 400) throw new LimiteExacto("reducción racional de algebraico");
    // The optional refiner reuses the existing certified root refinement, with
    // the same resources. It may reach the requested width in a single call.
    r = control ? control.refinar(r,dividir(limite,fraccion(2n))) : refinar(r);
    if (esCero(evalua(r.b))) return r.b;
  }
  const centro = dividir(sumar(r.a,r.b),fraccion(2n));
  let n = centro.n, d = centro.d;
  let h0 = 0n, h1 = 1n, k0 = 1n, k1 = 0n;
  while (d !== 0n) {
    paso();
    const a = n / d - (n < 0n && n % d !== 0n ? 1n : 0n);
    const h = multiplicar(a,h1)+h0, k = multiplicar(a,k1)+k0;
    if(recursos){recursos.comprobarBits((h<0n?-h:h).toString(2).length);recursos.comprobarBits(k.toString(2).length);}
    if (k > B) break;
    const candidato = fraccion(h,k);
    if (comparar(r.a,candidato)<0 && comparar(candidato,r.b)<=0 && esCero(evalua(candidato))) return candidato;
    [h0, h1, k0, k1] = [h1, h, k1, k];
    [n, d] = [d, n - multiplicar(a,d)];
  }
  return null;
}

function mcdEntero(a: bigint, b: bigint, paso:()=>void=()=>{}): bigint {
  let x = a < 0n ? -a : a, y = b < 0n ? -b : b;
  while (y !== 0n) { paso();[x, y] = [y, x % y]; }
  return x;
}

// ─────────────────────────────────────────────
// Refinamiento
// ─────────────────────────────────────────────

/**
 * Estrecha el intervalo a la mitad, quedándose con la mitad donde vive la raíz. La decisión la
 * toma Sturm contando raíces, no el signo de una evaluación: un signo puede mentir cerca de una
 * raíz doble, y el conteo no.
 */
export function refinar(v: Algebraico): Algebraico {
  const m = medio(v.a, v.b);
  if (igualesRac(m, v.a) || igualesRac(m, v.b)) return v;      // ya no se puede partir más
  return raicesEnIntervalo(v.polinomio, v.a, m) === 1
    ? { polinomio: v.polinomio, a: v.a, b: m }
    : { polinomio: v.polinomio, a: m, b: v.b };
}

/** Refina hasta que el intervalo sea más estrecho que `eps`, o hasta agotar el presupuesto. */
export function refinarHasta(v: Algebraico, eps: Racional, maximo = 200): Algebraico {
  let r = v;
  for (let i = 0; i < maximo && compararRac(ancho(r), eps) > 0; i++) r = refinar(r);
  return r;
}

/** LA FRONTERA: el valor en coma flotante. Refina hasta el límite de un `double` y devuelve el
 *  centro. Es el único sitio de este archivo donde se pierde exactitud. */
export function aproximarA(v: Algebraico): number {
  // Reconocer un racional es una MEJORA de la frontera, no una condición: si la reducción agota
  // su presupuesto (coeficientes enormes), se aproxima por refinamiento como siempre. Esta
  // función es total; quien pinta o formatea no espera una excepción de aquí.
  let racional: Racional | null = null;
  try { racional = racionalDe(v); } catch (e) { if (!(e instanceof LimiteExacto)) throw e; }
  if (racional !== null) return aNumero(racional);
  const escala = Math.max(1, Math.abs(aNumero(v.a)), Math.abs(aNumero(v.b)));
  if (!Number.isFinite(escala)) {
    // Intervalos enormes pueden cruzar cero; no inferir infinito de un solo
    // extremo. El punto medio sigue siendo una aproximación explícita.
    const r = refinarHasta(v, UNO);
    return aNumero(medio(r.a, r.b));
  }
  const eps = cociente(rac(BigInt(Math.ceil(escala))), rac(10n ** 18n));
  const r = refinarHasta(v, eps);
  return aNumero(medio(r.a, r.b));
}

// ─────────────────────────────────────────────
// Igualdad y orden
// ─────────────────────────────────────────────

/** La intersección de los dos intervalos, o `null` si no se solapan. */
function interseccion(u: Algebraico, v: Algebraico): { a: Racional; b: Racional } | null {
  const a = compararRac(u.a, v.a) >= 0 ? u.a : v.a;
  const b = compararRac(u.b, v.b) <= 0 ? u.b : v.b;
  return compararRac(a, b) < 0 ? { a, b } : null;
}

/**
 * ¿Son el mismo número? EXACTO, sin refinar y sin comparar decimales.
 *
 * El argumento cabe en tres líneas y es lo que hace que este tipo sirva para algo:
 *
 *   • sea `g = mcd(P, Q)`. Cualquier raíz común de P y Q es raíz de g, y al revés.
 *   • si g tiene una raíz r en la INTERSECCIÓN de los dos intervalos: como `g | P` y el intervalo
 *     de u aísla a u entre las raíces de P, esa r **es** u. Por lo mismo, r es v. Luego u = v.
 *   • y si u = v, ese valor común es raíz de g y está en los dos intervalos, luego en la
 *     intersección.
 *
 * Es una equivalencia, así que contar las raíces de g en la intersección —que Sturm hace exacto—
 * decide la pregunta. No hay tolerancia, no hay épsilon y no hay ningún caso en el que haya que
 * rendirse.
 */
export function igualesA(u: Algebraico, v: Algebraico): boolean {
  const inter = interseccion(u, v);
  if (inter === null) return false;
  const g = mcdPol(u.polinomio, v.polinomio);
  if (grado(g) < 1) return false;
  return raicesEnIntervalo(g, inter.a, inter.b) >= 1;
}

/**
 * Orden total sobre los algebraicos: −1, 0 o 1.
 *
 * Si no son iguales, se refinan hasta separarse. La separación existe, pero no
 * tiene por qué alcanzarse dentro de 400 pasos: entonces lanza LimiteExacto,
 * sin inventar una comparación. La relación es total; su cálculo está acotado.
 */
export function compararA(u: Algebraico, v: Algebraico): -1 | 0 | 1 {
  if (igualesA(u, v)) return 0;
  let p = u, q = v;
  for (let i = 0; i < 400; i++) {
    if (compararRac(p.b, q.a) <= 0) return -1;
    if (compararRac(q.b, p.a) <= 0) return 1;
    p = refinar(p); q = refinar(q);
  }
  throw new LimiteExacto("comparación algebraica");
}

// ─────────────────────────────────────────────
// Aritmética por resultantes
// ─────────────────────────────────────────────
//
// La suma y el producto de dos algebraicos son algebraicos, y el polinomio que los anula sale de
// una resultante. La parte delicada no es esa —es un teorema— sino ELEGIR cuál de las raíces del
// resultante es la que buscamos, porque el resultante tiene muchas más. Se hace con aritmética de
// intervalos EXACTOS: se calcula un intervalo que contiene con certeza al resultado, y se refinan
// los operandos hasta que ese intervalo contenga UNA sola raíz del resultante. Nunca se compara
// un decimal con otro.

/** `p(y)` visto como polinomio en (x, y): los coeficientes en x son constantes. */
const enY = (p: Polinomio): Polinomio2 => normalizar(p).map((c) => (esCero(c) ? [] : [c]));

/** `p(x − y)`, como polinomio en (x, y). */
function enXmenosY(p: Polinomio): Polinomio2 {
  const base = resta2(X2, Y2);
  let acc: Polinomio2 = NULO2;
  normalizar(p).forEach((c, k) => {
    if (esCero(c)) return;
    acc = suma2(acc, producto2(constante2(c), potencia2(base, k)));
  });
  return acc;
}

/** `yᵐ · p(x/y)` con m = grado(p), como polinomio en (x, y). Es `p` «homogeneizado», y es lo que
 *  convierte el producto de raíces en una resultante. */
function homogeneo(p: Polinomio): Polinomio2 {
  const q = normalizar(p);
  const m = q.length - 1;
  let acc: Polinomio2 = NULO2;
  q.forEach((c, k) => {
    if (esCero(c)) return;
    // término c·x^k·y^(m−k)
    acc = suma2(acc, producto2(constante2(c), producto2(potencia2(X2, k), potencia2(Y2, m - k))));
  });
  return acc;
}

/** Los cuatro productos de los extremos, para acotar un producto de intervalos. */
function intervaloProducto(u: Algebraico, v: Algebraico): { a: Racional; b: Racional } {
  const ps = [producto(u.a, v.a), producto(u.a, v.b), producto(u.b, v.a), producto(u.b, v.b)];
  let min = ps[0], max = ps[0];
  for (const p of ps) {
    if (compararRac(p, min) < 0) min = p;
    if (compararRac(p, max) > 0) max = p;
  }
  return { a: min, b: max };
}

/**
 * El algebraico que vive en `intervalo` y es raíz de `R`, refinando los operandos hasta que el
 * intervalo aísle una sola raíz. `null` si `R` es nulo o no se consigue aislar.
 */
function aislarEn(
  R: Polinomio, u: Algebraico, v: Algebraico,
  intervaloDe: (u: Algebraico, v: Algebraico) => { a: Racional; b: Racional }
): Algebraico | null {
  if (esNulo(R) || grado(R) < 1) return null;
  const libre = libreDeCuadrados(R);
  let p = u, q = v;
  for (let i = 0; i < 200; i++) {
    const iv = intervaloDe(p, q);
    // El margen debe tender a cero con los intervalos. Un epsilon fijo impide
    // aislar resultados próximos a otra raíz, por mucho que se refine.
    const margen = suma(ancho(p), ancho(q));
    const a = resta(iv.a, margen);
    if (raicesEnIntervalo(libre, a, iv.b) === 1) return { polinomio: libre, a, b: iv.b };
    p = refinar(p); q = refinar(q);
  }
  return null;
}

/** `u + v`, exacto. `null` si no se consigue aislar en 200 pasos, incluso con entradas válidas. */
export function sumaA(u: Algebraico, v: Algebraico): Algebraico | null {
  const R = resultanteY(enY(u.polinomio), enXmenosY(v.polinomio));
  return aislarEn(R, u, v, (p, q) => ({ a: suma(p.a, q.a), b: suma(p.b, q.b) }));
}

/** `u · v`, exacto. */
export function productoA(u: Algebraico, v: Algebraico): Algebraico | null {
  const R = resultanteY(enY(u.polinomio), homogeneo(v.polinomio));
  return aislarEn(R, u, v, intervaloProducto);
}

/** `−u`, exacto y sin resultantes: si `p(x)` anula a u, `p(−x)` anula a −u. */
export function negadoA(u: Algebraico): Algebraico {
  const p = normalizar(u.polinomio).map((c, k) => (k % 2 === 0 ? c : negado(c)));
  // -(a,b] = [-b,-a): si b es la raíz, no podemos excluirla al cambiar
  // mecánicamente los extremos. En ese caso la raíz es racional demostrada.
  if (esCero(evaluar(u.polinomio, u.b))) return desdeRacional(negado(u.b));
  let r = u;
  // Si a era otra raíz EXCLUIDA, -a no puede convertirse en raíz incluida.
  for (let i = 0; esCero(evaluar(r.polinomio, r.a)); i++) {
    if (i >= 400) throw new LimiteExacto("negación algebraica");
    r = refinar(r);
    if (esCero(evaluar(r.polinomio, r.b))) return desdeRacional(negado(r.b));
  }
  return { polinomio: p, a: negado(r.b), b: negado(r.a) };
}

/** El signo del número: −1, 0 o 1, decidido con el intervalo y con Sturm, sin decimales. */
export function signoA(u: Algebraico): -1 | 0 | 1 {
  if (compararRac(u.a, CERO) >= 0) return 1;
  if (compararRac(u.b, CERO) < 0) return -1;
  if (esCero(evaluar(u.polinomio, CERO))) return 0;
  return raicesEnIntervalo(u.polinomio, u.a, CERO) === 1 ? -1 : 1;
}

// ─────────────────────────────────────────────
// Forma cerrada
// ─────────────────────────────────────────────

/**
 * Si el algebraico es una raíz n-ésima de un racional (`∛2`, `√5`, `⁵√7`), devuelve el par
 * (radicando, índice) y el signo. `null` si su polinomio no es de la forma `xⁿ − c`.
 *
 * No es un caso especial disfrazado: es la familia entera de los polinomios binomios, que es
 * exactamente la que tiene forma cerrada con un solo radical. Lo que quede fuera se queda sin
 * forma cerrada, y eso es una respuesta —el número sigue siendo exacto y operable, solo que se
 * escribe como lo que es: la raíz de un polinomio—.
 */
export function comoRadical(v: Algebraico): { radicando: Racional; indice: number; signo: -1 | 1 } | null {
  const p = normalizar(v.polinomio);
  const n = p.length - 1;
  if (n < 2) return null;
  for (let i = 1; i < n; i++) if (!esCero(p[i])) return null;
  if (esCero(p[n]) || esCero(p[0])) return null;
  const c = cociente(negado(p[0]), p[n]);
  // El signo viaja separado: para índice impar y c<0, -root(|c|,n).
  const radicando = c.n < 0n ? negado(c) : c;
  const signo = signoA(v);
  if (signo === 0) return null;
  return { radicando, indice: n, signo };
}

/** Cota superior del valor absoluto, útil para quien tenga que reservar espacio o decidir si un
 *  número es «enorme» sin evaluarlo. */
export const cotaDe = (v: Algebraico): Racional => cotaCauchy(v.polinomio);

/** Verificación interna: ¿el intervalo aísla de verdad UNA raíz? Lo usan las pruebas para
 *  comprobar que ninguna operación devuelve un algebraico mal formado. */
export const bienFormado = (v: Algebraico): boolean =>
  compararRac(v.a, v.b) < 0 &&
  grado(v.polinomio) >= 1 &&
  raicesEnIntervalo(v.polinomio, v.a, v.b) === 1 &&
  !esNulo(derivada(v.polinomio));
