import { type E, recorrer } from "../expresiones/arbol";
import { evaluar } from "../expresiones/evaluar";
import { raizEntera } from "../expresiones/fino";
import { type Racional, cociente, desdeNumero, resta, esCero, esEntero, producto, rac, suma } from "../math/racional";
import type { Escrito } from "./escribir";
import { Falla } from "./fallas";
import { type Numero, type Valor, deRacional, enDecimal, exigeEntero, exigeRacional, exigeReal } from "./valores";

export const TERMINOS_MAXIMOS = 200;
const TERMINOS_ESCRITOS = 60, TERMINOS_DECIMALES = 10;

/** `periodo`: cuántos de los últimos términos se repiten sin fin. `sigue`: quedan términos sin escribir. */
export interface Continua { readonly terminos: readonly bigint[]; readonly periodo: number; readonly sigue: boolean }

const suelo = (n: bigint, d: bigint): bigint => { const [a, b] = d < 0n ? [-n, -d] : [n, d], c = a / b; return a % b < 0n ? c - 1n : c; };
function deFraccion({ n, d }: Racional, tope: number): Continua {
  const terminos: bigint[] = [];
  for (let a = n, b = d; b; ) {
    if (terminos.length === tope) return { terminos, periodo: 0, sigue: true };
    const c = suelo(a, b);
    terminos.push(c);
    [a, b] = [b, a - c * b];
  }
  return { terminos, periodo: 0, sigue: false };
}

/** `p + q·√d`, con `d` entero que no es un cuadrado, o `q = 0`. */
interface Cuadratico { readonly p: Racional; readonly q: Racional; readonly d: bigint }
const NADA = rac(0n), racional = (p: Racional): Cuadratico => ({ p, q: NADA, d: 1n });
const raizExacta = (n: bigint): bigint | null => { const r = raizEntera(n, 2n); return r * r === n ? r : null; };
/** `b` escrito con el radical de `a`, si es posible: √8 es 2√2. */
function alRadicalDe(a: Cuadratico, b: Cuadratico): Cuadratico | null {
  if (esCero(b.q)) return { ...b, d: a.d };
  const r = raizExacta(a.d * b.d);
  return r === null ? null : { p: b.p, q: producto(b.q, rac(r, a.d)), d: a.d };
}
function operar(a: Cuadratico, b: Cuadratico, f: (x: Cuadratico, y: Cuadratico) => Cuadratico): Cuadratico | null {
  const [x, y] = esCero(a.q) ? [alRadicalDe(b, a), b] : [a, alRadicalDe(a, b)];
  return x && y && f(x, y);
}
const sumados = (a: Cuadratico, b: Cuadratico): Cuadratico => ({ p: suma(a.p, b.p), q: suma(a.q, b.q), d: a.d });
const multiplicados = (a: Cuadratico, b: Cuadratico): Cuadratico => ({ p: suma(producto(a.p, b.p), producto(producto(a.q, b.q), rac(a.d))), q: suma(producto(a.p, b.q), producto(a.q, b.p)), d: a.d });
const EXPONENTE_MAXIMO = 64n;
function cuadratico(e: E): Cuadratico | null {
  const junta = (xs: readonly E[], cero: Racional, f: typeof sumados): Cuadratico | null => xs.reduce<Cuadratico | null>((s, x) => { const v = s && cuadratico(x); return s && v && operar(s, v, f); }, racional(cero));
  switch (e.t) {
    case "num": return racional(e.v);
    case "sum": return junta(e.xs, NADA, sumados);
    case "prod": return junta(e.xs, rac(1n), multiplicados);
    case "pot": {
      if (e.e.t !== "num" || e.e.v.d > 2n) return null;
      const { n, d } = e.e.v, k = n < 0n ? -n : n;
      let b = cuadratico(e.b);
      if (!b || k > EXPONENTE_MAXIMO) return null;
      if (d === 2n) {
        if (!esCero(b.q) || b.p.n <= 0n) return null;
        const radicando = b.p.n * b.p.d, r = raizExacta(radicando);
        b = r === null ? { p: NADA, q: rac(1n, b.p.d), d: radicando } : racional(rac(r, b.p.d));
      }
      let r = racional(rac(1n));
      for (let i = 0n; i < k; i++) r = operar(r, b, multiplicados)!;
      if (n >= 0n) return r;
      const norma = resta(producto(r.p, r.p), producto(producto(r.q, r.q), rac(r.d)));
      return esCero(norma) ? null : { p: cociente(r.p, norma), q: cociente(producto(rac(-1n), r.q), norma), d: r.d };
    }
    default: return null;
  }
}
/** Los términos de `(P + √N)/Q` se repiten en cuanto vuelve a salir el mismo par `P, Q`. */
function deCuadratico({ p, q, d }: Cuadratico, tope: number, conPeriodo: boolean): Continua {
  const signo = q.n < 0n ? -1n : 1n, B = signo * q.n * p.d;
  let P = signo * p.n * q.d, Q = signo * p.d * q.d, N = B * B * d;
  if ((N - P * P) % Q) { const k = Q < 0n ? -Q : Q; P *= k; N *= k * k; Q *= k; }
  const raiz = raizEntera(N, 2n), terminos: bigint[] = [], vistos = new Map<string, number>();
  for (;;) {
    const clave = `${P},${Q}`, antes = vistos.get(clave);
    if (conPeriodo && antes !== undefined) {
      if (antes > 0) return { terminos, periodo: terminos.length - antes, sigue: false };
      // `[1; 1, 1, …]` se escribe con la parte entera aparte, aunque también se repita.
      return { terminos: [...terminos, terminos[0]], periodo: terminos.length, sigue: false };
    }
    if (terminos.length === tope) return { terminos, periodo: 0, sigue: true };
    vistos.set(clave, terminos.length);
    const a = suelo(P + raiz + (Q < 0n ? 1n : 0n), Q);
    terminos.push(a);
    P = a * Q - P;
    Q = (N - P * P) / Q;
  }
}

/** Por debajo de las cifras buenas de `valorFino` y de las que guarda un número redondeado. */
const CIFRAS_SEGURAS = 45n, CIFRAS_REDONDEADAS = 36n;
/** Los términos en que coinciden los dos extremos de un intervalo son también los de cualquier número de dentro. */
function deDecimal(x: Numero, tope: number): Continua {
  const v = enDecimal(x.re);
  let talla = 1;
  recorrer(x.re, (e) => { const k = Math.abs(evaluar(e)); if (Number.isFinite(k)) talla = Math.max(talla, k); });
  const margen = producto(desdeNumero(Math.ceil(talla)), rac(1n, 10n ** (x.aprox ? CIFRAS_REDONDEADAS : CIFRAS_SEGURAS)));
  const [a, b] = [resta(v, margen), suma(v, margen)].map((k) => deFraccion(k, tope).terminos);
  let iguales = 0;
  while (iguales < a.length && iguales < b.length && a[iguales] === b[iguales]) iguales++;
  if (!iguales) throw new Falla("sinDecidir");
  return { terminos: a.slice(0, iguales), periodo: 0, sigue: true };
}

export function continuaDe(v: Valor, pedidos?: Valor): Continua {
  const x = exigeReal(v), n = pedidos && exigeEntero(pedidos, 1, TERMINOS_MAXIMOS);
  if (!x.aprox) {
    const c = cuadratico(x.re);
    if (c) return esCero(c.q) ? deFraccion(c.p, n ?? TERMINOS_ESCRITOS) : deCuadratico(c, n ?? TERMINOS_ESCRITOS, n === undefined);
  }
  return deDecimal(x, n ?? TERMINOS_DECIMALES);
}
/** Las fracciones que salen de cortar la fracción continua en cada término. */
export function reducidas(terminos: readonly bigint[]): Racional[] {
  let [p, q, pp, qq] = [1n, 0n, 0n, 1n];
  return terminos.map((a) => { [p, q, pp, qq] = [a * p + pp, a * q + qq, p, q]; return rac(p, q); });
}
function convergentesDe(v: Valor, pedidos?: Valor): { fracciones: Racional[]; sigue: boolean } {
  const n = pedidos ? exigeEntero(pedidos, 1, TERMINOS_MAXIMOS) : TERMINOS_DECIMALES, c = continuaDe(v, deRacional(rac(BigInt(n))));
  return { fracciones: reducidas(c.terminos), sigue: c.sigue };
}
const plana = (xs: readonly Valor[]): Valor[] => xs.flatMap((x) => x.t === "lista" ? plana(x.xs) : [x]);
function valorDe(xs: readonly Valor[]): Valor {
  const ns = plana(xs).map(exigeRacional);
  if (!ns.length || ns.length > TERMINOS_MAXIMOS) throw new Falla("limite", String(ns.length));
  const malo = ns.find((n, i) => !esEntero(n) || (i > 0 && n.n <= 0n));
  if (malo) throw new Falla("tipo", malo.d === 1n ? String(malo.n) : `${malo.n}/${malo.d}`);
  return deRacional(reducidas(ns.map((n) => n.n))[ns.length - 1]);
}
const lista = (ns: readonly Racional[]): Valor => ({ t: "lista", xs: ns.map((n) => deRacional(n)) });

export const DE_CONTINUAS = {
  cfrac: { min: 1, max: 2, f: ([x, n]: readonly Valor[]): Valor => lista(continuaDe(x, n).terminos.map((a) => rac(a))) },
  convergents: { min: 1, max: 2, f: ([x, n]: readonly Valor[]): Valor => lista(convergentesDe(x, n).fracciones) },
  fromcfrac: { min: 1, max: Infinity, f: valorDe },
};

/** Una lista suelta no diría dónde acaba la parte entera, qué se repite ni si queda más. */
export function escribirContinua(f: string, [x, n]: readonly Valor[]): Escrito | null {
  if (f === "convergents") {
    const { fracciones, sigue } = convergentesDe(x, n), t = ({ n: a, d }: Racional): string => d === 1n ? String(a) : `${a}/${d}`;
    const tex = ({ n: a, d }: Racional): string => d === 1n ? String(a) : `${a < 0n ? "-" : ""}\\frac{${a < 0n ? -a : a}}{${d}}`;
    return { tex: [...fracciones.map(tex), ...(sigue ? ["\\dots"] : [])].join(",\\; "), texto: [...fracciones.map(t), ...(sigue ? ["..."] : [])].join(", ") };
  }
  if (f !== "cfrac") return null;
  const { terminos: [entera, ...demas], periodo, sigue } = continuaDe(x, n), corte = demas.length - periodo, fijos = demas.slice(0, corte).map(String), ciclo = demas.slice(corte);
  const armar = (coma: string, puntoYComa: string, repite: (s: string) => string, puntos: string): string => {
    const cola = [...fijos, ...(ciclo.length ? [repite(ciclo.join(coma))] : []), ...(sigue ? [puntos] : [])];
    return `${entera}${cola.length ? puntoYComa + cola.join(coma) : ""}`;
  };
  return { tex: `\\left[${armar(",\\,", ";\\,", (s) => `\\overline{${s}}`, "\\dots")}\\right]`, texto: `[${armar(", ", "; ", (s) => `(${s})`, "...")}]` };
}
