import { racionales } from "../CAS/api";
import { productoEscalarRacional2D } from "./aritmeticaVector";
type Racional = racionales.Racional;
const { rac, suma, resta, producto, cociente, absoluto, aNumero } = racionales;
// Lo que se DEDUCE de un bloque _vector (PURO)
//
// El lector resuelve las combinaciones que el autor escribe, como `w = u+v`.
// Este módulo deduce PROPIEDADES de los objetos ya escritos y resueltos,
// que es exactamente lo que cabe en el panel ⓘ y no en la tarjeta: el módulo de un
// vector, su dirección, el ángulo entre dos, la distancia entre dos puntos.
//
// La frontera importa y es fina: aquí NO nace ningún vector nuevo. Un panel que dijera `u+v`
// estaría escribiendo en la nota algo que el autor no escribió, y esa es justo la línea que el
// bloque no cruza. Todo lo de aquí es una PROPIEDAD de lo que ya hay dibujado.
//
// ── La regla de exactitud ─────────────────────────────────────────────────────────────────
// Las componentes racionales conservan su expresión escrita desde el parser: los
// módulos, distancias, productos y áreas se calculan con fracciones exactas. Por ejemplo,
// (0.5,1.3) tiene módulo √194/10. Una componente sin procedencia racional no se reconstruye
// a partir de su aproximación; los dibujos externos de coordenadas enteras siguen admitidos.
//
// Los ÁNGULOS son la excepción, y salen de aquí en radianes crudos a propósito: quien los
// escribe es `textoAngulo`, la misma función con la que _trig rotula los suyos, porque sigue
// la unidad que el usuario eligió en los ajustes y ya sabe cuándo un ángulo tiene forma exacta.
// Una tabla de notables propia en este módulo daría dos verdades para el mismo número —el error
// que el círculo ya cometió una vez, con `114.6°` en un sitio y `114.59°` a un centímetro—.
//
// Nada de esto se traduce ni se formatea para pantalla: aquí salen números y, cuando la hay, la
// forma exacta en texto plano. Los rótulos y el idioma son del host.

import { posicionDe, type PosicionAngular } from "../trig/modeloTrig";
import type { DibujoVector, Flecha, Marca } from "./bloqueVector";

const DOS_PI = 2 * Math.PI;
const textoRacional = (r: Racional): string => r.d === 1n ? String(r.n) : `${r.n}/${r.d}`;
const parEntero = (p: readonly [number, number]): readonly [Racional, Racional] | undefined =>
  p.every(Number.isSafeInteger) ? [rac(BigInt(p[0])), rac(BigInt(p[1]))] : undefined;
function raizRacionalTexto(r: Racional): string | null {
  if (r.n < 0n || r.n * r.d > 1000000000n) return null;
  const texto = raizTexto(Number(r.n * r.d));
  if (texto === null || r.d === 1n) return texto;
  if (/^\d+$/.test(texto)) return textoRacional(rac(BigInt(texto), r.d));
  const m = /^(\d*)√(\d+)$/.exec(texto);
  if (!m) return null;
  const coef = rac(BigInt(m[1] || '1'), r.d);
  return `${coef.n === 1n ? '' : coef.n}√${m[2]}${coef.d === 1n ? '' : '/' + coef.d}`;
}
const normaExacta = (p: readonly [Racional, Racional] | undefined): string | null =>
  p ? raizRacionalTexto(productoEscalarRacional2D(p, p)) : null;

/**
 * Tolerancia RELATIVA con la que se decide que un producto es cero (perpendicularidad,
 * paralelismo). Relativa y no absoluta porque el producto escalar de dos vectores de módulo
 * 1000 acumula error a otra escala que el de dos de módulo 1: un umbral fijo llamaría
 * perpendiculares a dos vectores grandes que no lo son.
 */
const EPS_REL = 1e-12;

/** Un número y, si de verdad la tiene, su forma exacta en TEXTO PLANO (`√13`, `2√3`, `3/2`). */
export interface Medida {
  readonly valor: number;
  readonly exacto: string | null;
}

const entero = (v: number): boolean => Number.isFinite(v) && Number.isInteger(v);

const mcd = (a: number, b: number): number => (b === 0 ? (a || 1) : mcd(b, a % b));

/**
 * `√n` con el mayor cuadrado sacado del radicando: 12 → `2√3`, 16 → `4`, 13 → `√13`, 0 → `0`.
 *
 * Sacar el factor no es cosmética: `√12` y `2√3` son el mismo número, pero solo el segundo dice
 * de un vistazo que vale algo más de 3. Es la misma simplificación que ya hace el despeje al
 * escribir sus condiciones (`solver/condiciones.ts`), aquí sobre un entero suelto.
 */
export function raizTexto(n: number): string | null {
  if (!entero(n) || n < 0) return null;
  if (n === 0) return "0";
  let fuera = 1, dentro = n;
  for (let k = 2; k * k <= dentro; k++) {
    while (dentro % (k * k) === 0) { dentro /= k * k; fuera *= k; }
  }
  if (dentro === 1) return String(fuera);
  return fuera === 1 ? `√${dentro}` : `${fuera}√${dentro}`;
}

/** `num/den` reducido, o el entero cuando la división es exacta (`4/2` → `2`). */
export function racionalTexto(num: number, den: number): string | null {
  if (!entero(num) || !entero(den) || den === 0) return null;
  const g = mcd(Math.abs(num), Math.abs(den));
  const n = num / g, d = den / g;
  return d === 1 ? String(n) : `${n}/${d}`;
}

/** Lo que se puede decir de UN vector dibujado. */
export interface AnalisisFlecha {
  readonly componentesExactas?: readonly [Racional, Racional];
  /** Índice de su línea en el bloque: con él el host recupera el nombre y el color. */
  readonly rol: number;
  /** El vector en sí. Para una flecha entre dos puntos, `B − A`. */
  readonly componentes: readonly [number, number];
  readonly modulo: Medida;
  /** Dirección desde el semieje X positivo, en radianes [0, 2π). `null` en el vector nulo. */
  readonly direccion: number | null;
  /** Cuadrante o semieje, con el mismo vocabulario que el círculo. `null` en el vector nulo. */
  readonly posicion: PosicionAngular | null;
  /** El unitario, o `null` en el vector nulo: no hay dirección que normalizar. */
  readonly unitario: readonly [number, number] | null;
}

/** El vector que representa una flecha: para `AB`, la diferencia; para `v`, el par mismo. */
function componentesDe(f: Flecha): readonly [number, number] {
  if (f.componentesExactas) return [aNumero(f.componentesExactas[0]), aNumero(f.componentesExactas[1])];
  return [f.hasta[0] - f.desde[0], f.hasta[1] - f.desde[1]];
}

/** Scale before normalizing: a finite nonzero pair can have a rounded or
 * unrepresentable norm. Its direction/unit vector still have finite values. */
function unitarioFinito(x: number, y: number): readonly [number, number] | null {
  const escala = Math.max(Math.abs(x), Math.abs(y));
  if (!(escala > 0) || !Number.isFinite(escala)) return null;
  const u = x / escala, v = y / escala, n = Math.hypot(u, v);
  return [u / n, v / n];
}

function analizarFlecha(f: Flecha): AnalisisFlecha {
  const [x, y] = componentesDe(f);
  const componentesExactas = f.componentesExactas ?? (f.procedenciaAproximada ? undefined : parEntero([x,y]));
  const valor = Math.hypot(x, y);
  const modulo: Medida = {
    valor,
    exacto: normaExacta(componentesExactas),
  };
  // El vector NULO no tiene dirección, y eso no es un caso que esconder: es lo que lo hace
  // distinto de todos los demás. Se dice su módulo (0) y se calla el resto, en vez de inventar
  // un ángulo de 0° que sugeriría que apunta al este.
  const unitario = unitarioFinito(x, y);
  if (!unitario) {
    return {
      rol: f.rol, componentes: [x, y], componentesExactas, modulo,
      direccion: null, posicion: null, unitario: null,
    };
  }
  const direccion = (Math.atan2(y, x) + DOS_PI) % DOS_PI;
  return {
    rol: f.rol,
    componentes: [x, y],
    componentesExactas,
    modulo,
    direccion,
    posicion: posicionDe(direccion),
    unitario,
  };
}

/** Lo que se puede decir de DOS vectores a la vez. */
export interface AnalisisPar {
  readonly rolA: number;
  readonly rolB: number;
  readonly escalar: Medida;
  readonly determinante: Medida;
  /** Ángulo entre ellos, en radianes [0, π]. `null` si alguno es el vector nulo. */
  readonly angulo: number | null;
  /** Área del paralelogramo que forman (|det|) y la del triángulo (la mitad). */
  readonly areaParalelogramo: Medida;
  readonly areaTriangulo: Medida;
  /**
   * La relación que salta a la vista, si la hay. `null` cuando no son ni una cosa ni la otra —y
   * también cuando alguno es el vector nulo, que es ortogonal y paralelo a todo a la vez: decir
   * cualquiera de las dos cosas ahí sería cierto y engañoso.
   */
  readonly relacion: "perpendicular" | "paralelo" | null;
}

function analizarPar(a: AnalisisFlecha, b: AnalisisFlecha): AnalisisPar {
  const [ax, ay] = a.componentes;
  const [bx, by] = b.componentes;
  const ae = a.componentesExactas, be = b.componentesExactas;
  const escalarExacto = ae && be ? productoEscalarRacional2D(ae, be) : null;
  const detExacto = ae && be ? resta(producto(ae[0],be[1]),producto(ae[1],be[0])) : null;

  // Reuse the shared correctly rounded rational projection, including finite
  // cancellation after overflowing products. Never round operands first.
  const escalarV = escalarExacto ? aNumero(escalarExacto) : ax * bx + ay * by;
  const detV = detExacto ? aNumero(detExacto) : ax * by - ay * bx;
  const trianguloExacto = detExacto ? cociente(absoluto(detExacto),rac(2n)) : null;
  const u = a.unitario, v = b.unitario;
  const escalarNormal = u && v ? (escalarExacto?.n === 0n ? 0 : u[0]*v[0]+u[1]*v[1]) : 0;
  const detNormal = u && v ? (detExacto?.n === 0n ? 0 : u[0]*v[1]-u[1]*v[0]) : 0;

  // El ángulo sale de `atan2(|det|, escalar)` y NO de `acos(escalar/(|u|·|v|))`, que es la
  // fórmula del libro. Cerca de 0 y de π la derivada del arcocoseno es infinita, así que el
  // error de redondeo del cociente se amplifica sin remedio: `u=(1,2)` y `v=(2,4)`, que son
  // paralelos de manual, daban un coseno de 0.9999999999999998 y con él un ángulo de 2·10⁻⁸ rad
  // —lo bastante lejos de 0 para que la tabla de notables ya no lo reconociera, y el panel
  // acababa dando un decimal para un ángulo nulo—. Con `atan2` el caso paralelo es
  // `atan2(0, +)` = 0 exacto y el perpendicular `atan2(+, 0)` = π/2 exacto, y los dos vuelven a
  // caer en la rejilla de 15°. Como `|det| ≥ 0`, el resultado ya está en [0, π].
  // Independent positive scaling of each vector leaves atan2(|det|,dot)
  // invariant and avoids multiplying their original magnitudes.
  const angulo = u && v ? Math.atan2(Math.abs(detNormal), escalarNormal) : null;
  const escalaNormal = u && v ? Math.hypot(...u)*Math.hypot(...v) : 0;

  return {
    rolA: a.rol,
    rolB: b.rol,
    escalar: { valor: escalarV, exacto: escalarExacto ? textoRacional(escalarExacto) : null },
    determinante: { valor: detV, exacto: detExacto ? textoRacional(detExacto) : null },
    angulo,
    areaParalelogramo: {
      valor: Math.abs(detV),
      exacto: detExacto ? textoRacional(absoluto(detExacto)) : null,
    },
    areaTriangulo: {
      valor: trianguloExacto ? aNumero(trianguloExacto) : Math.abs(detV) / 2,
      exacto: trianguloExacto ? textoRacional(trianguloExacto) : null,
    },
    relacion:
      !u || !v ? null
        : escalarExacto && detExacto
          ? escalarExacto.n === 0n ? "perpendicular" : detExacto.n === 0n ? "paralelo" : null
          : Math.abs(escalarNormal) <= EPS_REL * escalaNormal ? "perpendicular"
          : Math.abs(detNormal) <= EPS_REL * escalaNormal ? "paralelo" : null,
  };
}

/** Lo que se puede decir de DOS puntos declarados. */
export interface AnalisisPuntos {
  readonly rolA: number;
  readonly rolB: number;
  readonly distancia: Medida;
  readonly medio: readonly [number, number];
  /** El punto medio en forma exacta (`3/2`), cuando los dos puntos tienen coordenadas racionales. */
  readonly medioExacto: readonly [string, string] | null;
}

function analizarPuntos(a: Marca, b: Marca): AnalisisPuntos {
  const [ax, ay] = a.en;
  const [bx, by] = b.en;
  const ae = a.coordenadasExactas ?? (a.procedenciaAproximada ? undefined : parEntero(a.en));
  const be = b.coordenadasExactas ?? (b.procedenciaAproximada ? undefined : parEntero(b.en));
  const diferencia = ae && be ? [resta(be[0],ae[0]),resta(be[1],ae[1])] as const : undefined;
  const dx = diferencia ? aNumero(diferencia[0]) : bx - ax, dy = diferencia ? aNumero(diferencia[1]) : by - ay;
  const medio = ae && be ? [cociente(suma(ae[0],be[0]),rac(2n)), cociente(suma(ae[1],be[1]),rac(2n))] as const : null;
  const medioExacto = medio ? [textoRacional(medio[0]), textoRacional(medio[1])] as const : null;
  return {
    rolA: a.rol,
    rolB: b.rol,
    distancia: {
      valor: Math.hypot(dx, dy),
      exacto: normaExacta(diferencia),
    },
    // Preserve subnormal rounding on the ordinary path; divide first only
    // when the sum overflows although both coordinates are finite.
    medio: medio ? [aNumero(medio[0]), aNumero(medio[1])] : [mediaFinita(ax, bx), mediaFinita(ay, by)],
    medioExacto,
  };
}

function mediaFinita(a: number, b: number): number {
  const suma = a + b;
  return Number.isFinite(suma) ? suma / 2 : a / 2 + b / 2;
}

/** Todo lo que el panel ⓘ puede decir de un bloque. */
export interface AnalisisVector {
  readonly vectores: readonly AnalisisFlecha[];
  /** Solo con EXACTAMENTE dos vectores; ver `analizarDibujo`. */
  readonly par: AnalisisPar | null;
  /** Solo con EXACTAMENTE dos puntos. */
  readonly puntos: AnalisisPuntos | null;
}

/**
 * El análisis de lo que hay dibujado, o `null` si no hay nada (y entonces tampoco hay panel:
 * un bloque que solo escribe notación no tiene nada que deducir).
 *
 * Las secciones de PAREJA existen solo con exactamente dos vectores, y la de puntos solo con
 * exactamente dos puntos. No es una limitación técnica —los pares se calculan igual de bien—,
 * es que con cinco vectores hay diez parejas y el panel se convierte en una matriz que nadie
 * lee. Con dos, la pregunta "¿qué relación hay entre estos dos?" tiene UNA respuesta y merece
 * su sitio; con más, el bloque no puede saber cuáles dos te interesan y no se inventa una.
 */
export function analizarDibujo(dibujo: DibujoVector): AnalisisVector | null {
  if (dibujo.flechas.length === 0 && dibujo.marcas.length === 0) return null;
  const vectores = dibujo.flechas.map(analizarFlecha);
  const [v0, v1] = vectores;
  const [m0, m1] = dibujo.marcas;
  return {
    vectores,
    par: vectores.length === 2 && v0 && v1 ? analizarPar(v0, v1) : null,
    puntos: dibujo.marcas.length === 2 && m0 && m1 ? analizarPuntos(m0, m1) : null,
  };
}
