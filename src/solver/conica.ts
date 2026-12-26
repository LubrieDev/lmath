import { absoluto, deRacional, entero, entre, esNulo, mas, menos, por, raiz, seguroIguales, valor, type Valor } from "../geometria/surdo";
import { ecuacionAPolinomio } from "../math/extraer";
import { gradoX, gradoY } from "../math/polinomio2";
import { aNumero, CERO } from "../math/racional";
import { compilarCampo } from "../algebra/evaluador";
import { normalizarEntrada } from "../algebra/parser";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { expresionPolar } from "../engine/parsing/construirObjeto";
import { cartesianaDePolar } from "./conicaPolar";
import { racionalCercano } from "./valorExacto";

export type ClaseConica = "circunferencia" | "elipse" | "parabola" | "hiperbola";
/** Lo que queda cuando el plano corta al cono por su vértice, o no lo corta. */
export type ClaseDegenerada = "punto" | "vacia" | "secantes" | "paralelas" | "doble";

export interface Par { readonly x: Valor; readonly y: Valor }
export interface RectaConica { readonly en: Par; readonly dir: Par }
/** `Ax² + Bxy + Cy² + Dx + Ey + F = 0`. */
export type Coeficientes = readonly [A: Valor, B: Valor, C: Valor, D: Valor, E: Valor, F: Valor];

export interface Conica {
  readonly clase: ClaseConica;
  readonly coeficientes: Coeficientes;
  /** El centro o, en una parábola, el vértice. */
  readonly en: Par;
  /** Unitario, a lo largo del eje focal; en una parábola, hacia el foco. */
  readonly eje: Par;
  readonly girada: boolean;
  readonly a2: Valor;
  readonly b2: Valor;
  readonly a: Valor;
  readonly b: Valor;
  /** Del centro (o del vértice) a cada foco. */
  readonly c: Valor;
  readonly e: Valor;
  readonly ladoRecto: Valor;
  readonly vertices: readonly Par[];
  readonly covertices: readonly Par[];
  readonly focos: readonly Par[];
  readonly directrices: readonly RectaConica[];
  readonly asintotas: readonly RectaConica[];
}
export interface ConicaDegenerada { readonly clase: ClaseDegenerada; readonly coeficientes: Coeficientes }

const CERO_V = entero(0), UNO_V = entero(1), DOS = entero(2), CUATRO = entero(4);
const opuesto = (v: Valor): Valor => menos(CERO_V, v);
const avanzar = (p: Par, u: Par, k: Valor): Par => ({ x: mas(p.x, por(u.x, k)), y: mas(p.y, por(u.y, k)) });
export const perpendicular = (u: Par): Par => ({ x: opuesto(u.y), y: u.x });
const signo = (v: Valor): number => esNulo(v) ? 0 : Math.sign(v.n);

function unitario(x: Valor, y: Valor): Par {
  const largo = raiz(mas(por(x, x), por(y, y)));
  return { x: entre(x, largo), y: entre(y, largo) };
}

export function esDegenerada(c: Conica | ConicaDegenerada): c is ConicaDegenerada {
  return !("en" in c);
}

/** `v` como entero, fracción o raíz de una fracción, si lo es. */
function reconocerRaiz(v: number): Valor {
  if (Math.abs(v) < 1e-12) return CERO_V;
  const r = racionalCercano(v), r2 = r ? null : racionalCercano(v * v);
  if (r) return valor(v, deRacional(r));
  const exacta = r2 ? raiz(valor(v * v, deRacional(r2))) : valor(Math.abs(v));
  return v < 0 ? opuesto(exacta) : exacta;
}

const PRUEBAS = [[1.37, -0.83], [-2.19, 3.41], [4.63, 2.27], [-0.71, -5.13]] as const;

/** Los coeficientes de una ecuación con `√3` o `π` dentro, deducidos de lo que vale en unos pocos puntos. */
function muestrearCoeficientes(ecuacion: string): Coeficientes | null {
  const lados = ecuacion.split("=");
  if (lados.length !== 2) return null;
  try {
    const [izq, der] = lados.map((l) => compilarCampo(insertarProductoImplicito(normalizarEntrada(l.trim()))));
    const f = (x: number, y: number): number => Number(izq(x, y)) - Number(der(x, y));
    const F = f(0, 0), [px, mx, py, my] = [f(1, 0), f(-1, 0), f(0, 1), f(0, -1)];
    const A = (px + mx) / 2 - F, C = (py + my) / 2 - F, D = (px - mx) / 2, E = (py - my) / 2, B = f(1, 1) - A - C - D - E - F;
    const v = [A, B, C, D, E, F], tamano = Math.max(...v.map(Math.abs));
    if (!Number.isFinite(tamano) || tamano === 0) return null;
    for (const [x, y] of PRUEBAS)
      if (!(Math.abs(f(x, y) - (A * x * x + B * x * y + C * y * y + D * x + E * y + F)) <= 1e-9 * tamano * 40)) return null;
    return v.map((k) => reconocerRaiz(Math.abs(k) < 1e-12 * tamano ? 0 : k)) as unknown as Coeficientes;
  } catch { return null; }
}

function polinomicos(ecuacion: string): readonly Valor[] | null {
  const leida = ecuacionAPolinomio(ecuacion);
  if (!leida) return muestrearCoeficientes(ecuacion);
  if (gradoX(leida.p) > 2 || gradoY(leida.p) > 2) return null;
  const c = (i: number, j: number) => leida.p[j]?.[i] ?? CERO;
  if ([c(2, 1), c(1, 2), c(2, 2)].some((k) => k.n !== 0n)) return null;
  return [c(2, 0), c(1, 1), c(0, 2), c(1, 0), c(0, 1), c(0, 0)].map((k) => valor(aNumero(k), deRacional(k)));
}

function leerCoeficientes(ecuacion: string): Coeficientes | null {
  const v = polinomicos(ecuacion);
  if (!v) return null;
  if (v.slice(0, 3).every(esNulo) || v.some((k) => !Number.isFinite(k.n))) return null;
  const primero = v.slice(0, 3).find((k) => !esNulo(k))!;
  return (primero.n < 0 ? v.map(opuesto) : v) as unknown as Coeficientes;
}

/** Los elementos de la cónica que describe una ecuación en `x` e `y` o en polares, o `null` si no es de segundo grado. */
export function leerConica(ecuacion: string): Conica | ConicaDegenerada | null {
  if (expresionPolar(ecuacion) === null) return leerCartesiana(ecuacion);
  const cartesiana = cartesianaDePolar(ecuacion), conica = cartesiana && leerCartesiana(cartesiana);
  // Una degenerada sale de un factor común, y la curva polar no tiene por qué recorrer sus dos rectas.
  return conica && !esDegenerada(conica) ? conica : null;
}

function leerCartesiana(ecuacion: string): Conica | ConicaDegenerada | null {
  const coeficientes = leerCoeficientes(ecuacion);
  if (!coeficientes) return null;
  const [A, B, C] = coeficientes, disc = menos(por(B, B), por(CUATRO, por(A, C)));
  const conica = esNulo(disc) ? sinCentro(coeficientes) : conCentro(coeficientes, disc);
  // Al quitar denominadores, `y = (x²-1)/(x-1)` gana una recta que la curva no tiene.
  return esDegenerada(conica) && ecuacionAPolinomio(ecuacion)?.denominador.some((fila, j) => fila.some((k, i) => i + j > 0 && k.n !== 0n)) ? null : conica;
}

function conCentro(coeficientes: Coeficientes, disc: Valor): Conica | ConicaDegenerada {
  const [A, B, C, D, E, F] = coeficientes, girada = !esNulo(B);
  const en: Par = {
    x: entre(menos(por(DOS, por(C, D)), por(B, E)), disc),
    y: entre(menos(por(DOS, por(A, E)), por(B, D)), disc),
  };
  const N = opuesto(mas(F, entre(mas(por(D, en.x), por(E, en.y)), DOS)));
  const R = raiz(mas(por(menos(A, C), menos(A, C)), por(B, B))), suma = mas(A, C);
  const l1 = girada ? entre(mas(suma, R), DOS) : A, l2 = girada ? entre(menos(suma, R), DOS) : C;
  const n1 = girada ? unitario(entre(B, DOS), menos(l1, A)) : { x: UNO_V, y: CERO_V };
  if (esNulo(N)) return { clase: disc.n < 0 ? "punto" : "secantes", coeficientes };
  const s1 = entre(N, l1), s2 = entre(N, l2), n2 = perpendicular(n1);
  if (s1.n < 0 && s2.n < 0) return { clase: "vacia", coeficientes };

  const hiperbola = disc.n > 0, primero = hiperbola ? s1.n > 0 : s1.n >= s2.n;
  const haciaDelante = (u: Par): Par => u.x.n < -1e-12 || (Math.abs(u.x.n) <= 1e-12 && u.y.n < 0) ? { x: opuesto(u.x), y: opuesto(u.y) } : u;
  const eje = haciaDelante(primero ? n1 : n2), otro = perpendicular(eje);
  const a2 = primero ? s1 : s2, b2 = absoluto(primero ? s2 : s1), a = raiz(a2), b = raiz(b2);
  const circulo = seguroIguales(a2, b2) && !hiperbola;
  const c2 = hiperbola ? mas(a2, b2) : menos(a2, b2), c = circulo ? CERO_V : raiz(c2);
  const lados = (u: Par, k: Valor): Par[] => [avanzar(en, u, opuesto(k)), avanzar(en, u, k)];
  return {
    clase: circulo ? "circunferencia" : hiperbola ? "hiperbola" : "elipse", coeficientes, en, eje, girada,
    a2, b2, a, b, c, e: entre(c, a), ladoRecto: entre(por(DOS, b2), a),
    vertices: circulo ? [] : lados(eje, a), covertices: circulo ? [] : lados(otro, b), focos: circulo ? [] : lados(eje, c),
    directrices: circulo ? [] : lados(eje, entre(a2, c)).map((p) => ({ en: p, dir: otro })),
    asintotas: !hiperbola ? [] : [b, opuesto(b)].map((k) => ({
      en, dir: { x: mas(por(eje.x, a), por(otro.x, k)), y: mas(por(eje.y, a), por(otro.y, k)) },
    })),
  };
}

function sinCentro(coeficientes: Coeficientes): Conica | ConicaDegenerada {
  const [A, B, C, D, E, F] = coeficientes, girada = !esNulo(B), l = mas(A, C);
  const n = girada ? unitario(entre(B, DOS), C) : esNulo(A) ? { x: CERO_V, y: UNO_V } : { x: UNO_V, y: CERO_V };
  const m = perpendicular(n);
  const d = mas(por(D, n.x), por(E, n.y)), e = mas(por(D, m.x), por(E, m.y));
  const resto = menos(entre(por(d, d), por(CUATRO, l)), F);
  // `D·m` se anula justo cuando la parte lineal va en la dirección del cuadrado, y esa prueba no lleva raíces.
  const lineal = girada ? menos(por(D, C), entre(por(E, B), DOS)) : e;
  if (esNulo(lineal)) return { clase: signo(resto) === 0 ? "doble" : resto.n * l.n > 0 ? "paralelas" : "vacia", coeficientes };
  const u0 = entre(opuesto(d), por(DOS, l)), v0 = entre(resto, e);
  const en = avanzar({ x: por(n.x, u0), y: por(n.y, u0) }, m, v0);
  const p4 = entre(opuesto(e), l), p = entre(absoluto(p4), CUATRO), eje = p4.n > 0 ? m : { x: opuesto(m.x), y: opuesto(m.y) };
  return {
    clase: "parabola", coeficientes, en, eje, girada, a2: CERO_V, b2: CERO_V, a: CERO_V, b: CERO_V, c: p, e: UNO_V, ladoRecto: por(CUATRO, p),
    vertices: [en], covertices: [], focos: [avanzar(en, eje, p)],
    directrices: [{ en: avanzar(en, eje, opuesto(p)), dir: n }], asintotas: [],
  };
}
