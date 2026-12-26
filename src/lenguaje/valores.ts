import { type E, CER, clave, div, esNum, letrasDe, menos, neg, num, pot, prod, raiz, recorrer, sum } from "../expresiones/arbol";
import { signoDe, valorFino } from "../expresiones/fino";
import { DivisionPorCero, NoReal, SIN_HECHOS } from "../expresiones/cuerpo";
import { vale } from "../expresiones/formas";
import { simplificarLeida } from "../expresiones/simplificar";
import { type Racional, absoluto, cociente, comparar, esCero, esEntero, potencia, rac } from "../math/racional";
import { Falla } from "./fallas";

export interface Numero {
  readonly t: "num";
  readonly re: E;
  readonly im: E | null;
  /** Se redondeó por el camino: se enseña con `≈`. */
  readonly aprox: boolean;
  /** Lo que se pidió para que valga, al simplificar una expresión con letras. */
  readonly condiciones?: readonly string[];
}
export type Valor =
  | Numero
  | { readonly t: "texto"; readonly v: string }
  /** `null`: no se ha podido decidir. */
  | { readonly t: "logico"; readonly v: boolean | null }
  | { readonly t: "lista"; readonly xs: readonly Valor[] }
  | { readonly t: "vacio" };

const BITS_ENTERO = 12000, BITS_FRACCION = 2000, BITS_APROX = 400, NODOS = 60, CIFRAS = 40;
const bits = (n: bigint): number => (n < 0n ? -n : n).toString(16).length * 4;
const talla = (v: Racional): number => Math.max(bits(v.n), bits(v.d));

/** Las `cifras` primeras cifras significativas, bien redondeadas: `v ≈ mantisa · 10^exponente`. */
export function mantisa(v: Racional, cifras: number): { m: bigint; e: number } {
  if (esCero(v)) return { m: 0n, e: 0 };
  const { n, d } = absoluto(v);
  let e = n.toString().length - d.toString().length;
  for (;;) {
    const k = cifras - 1 - e, [a, b] = k >= 0 ? [n * 10n ** BigInt(k), d] : [n, d * 10n ** BigInt(-k)], m = (2n * a + b) / (2n * b), largo = m.toString().length;
    if (largo === cifras) return { m: v.n < 0n ? -m : m, e: e - cifras + 1 };
    e += largo > cifras ? 1 : -1;
    if (largo > cifras && m === 10n ** BigInt(cifras)) return { m: (v.n < 0n ? -m : m) / 10n, e: e - cifras + 1 };
  }
}
export function redondeado(v: Racional, cifras = CIFRAS): Racional {
  const { m, e } = mantisa(v, cifras);
  return e >= 0 ? rac(m * 10n ** BigInt(e)) : rac(m, 10n ** BigInt(-e));
}

const nodos = (e: E): number => { let n = 0; recorrer(e, () => { n++; }); return n; };
const esExacta = (e: E): boolean => { let si = true; recorrer(e, (x) => { if (x.t === "num" && bits(x.v.n) + bits(x.v.d) > BITS_FRACCION) si = false; }); return si; };

/** El número en decimales, o una falla si no existe. */
export function enDecimal(e: E): Racional {
  if (e.t === "num") return e.v;
  const v = valorFino(e);
  if (!v) throw new Falla("noExiste");
  return v;
}
function reducir(e: E): { e: E; aprox: boolean } {
  if (e.t === "num") return { e, aprox: false };
  if (letrasDe(e).length) return { e, aprox: false };
  if (!esExacta(e)) return { e: num(redondeado(enDecimal(e))), aprox: true };
  try {
    const s = simplificarLeida({ e, noNegativos: [] });
    if (s.vacia) throw new Falla("noExiste");
    if (nodos(s.e) > NODOS) return { e: num(redondeado(enDecimal(s.e))), aprox: true };
    if (s.e.t !== "num" && signoDe(s.e) === null) throw new Falla("noExiste");
    return { e: s.e, aprox: false };
  } catch (x) {
    if (x instanceof DivisionPorCero) throw new Falla("division");
    if (x instanceof NoReal) throw new Falla("noExiste");
    throw x;
  }
}
export function numero(re: E, im: E | null = null, aprox = false): Numero {
  const parte = (e: E): { e: E; aprox: boolean } => {
    if (aprox && !letrasDe(e).length) { const v = enDecimal(e); return { e: num(talla(v) > BITS_APROX ? redondeado(v) : v), aprox: true }; }
    if (e.t === "num" && talla(e.v) > (esEntero(e.v) ? BITS_ENTERO : BITS_FRACCION)) return { e: num(redondeado(e.v)), aprox: true };
    return reducir(e);
  };
  const a = parte(re), b = im && parte(im);
  return { t: "num", re: a.e, im: b && !esNum(b.e, 0) ? b.e : null, aprox: aprox || a.aprox || !!b?.aprox };
}
export const deRacional = (v: Racional, aprox = false): Numero => numero(num(v), null, aprox);
export const entero = (n: number | bigint): Numero => deRacional(rac(BigInt(n)));
export const logico = (v: boolean | null): Valor => ({ t: "logico", v });

export function exigeNumero(v: Valor): Numero {
  if (v.t === "num") return v;
  if (v.t === "vacio") return entero(0);
  if (v.t === "logico" && v.v === null) throw new Falla("sinDecidir");
  throw new Falla("tipo", v.t === "texto" ? v.v : "");
}
export function exigeReal(v: Valor): Numero {
  const n = exigeNumero(v);
  if (n.im) throw new Falla("noExiste");
  return n;
}
export function exigeRacional(v: Valor): Racional {
  const n = exigeReal(v);
  if (n.re.t !== "num") throw new Falla("tipo", "");
  return n.re.v;
}
export function exigeEntero(v: Valor, minimo = -Infinity, maximo = Infinity): number {
  const r = exigeRacional(v), n = Number(r.n);
  if (!esEntero(r)) throw new Falla("tipo", `${r.n}/${r.d}`);
  if (n < minimo || n > maximo) throw new Falla("limite", String(r.n));
  return n;
}
export function exigeLogico(v: Valor): boolean {
  if (v.t !== "logico") throw new Falla("tipo", "");
  if (v.v === null) throw new Falla("sinDecidir");
  return v.v;
}

const conLetras = (...es: readonly (E | null)[]): boolean => es.some((e) => e !== null && letrasDe(e).length > 0);
export function signo(e: E): -1 | 0 | 1 {
  if (conLetras(e)) throw new Falla("sinDecidir");
  const s = signoDe(e);
  if (s === null) throw new Falla("noExiste");
  return s;
}

export const mas = (a: Numero, b: Numero): Numero => numero(sum(a.re, b.re), a.im || b.im ? sum(a.im ?? CER, b.im ?? CER) : null, a.aprox || b.aprox);
export const opuesto = (a: Numero): Numero => ({ ...a, re: neg(a.re), im: a.im && neg(a.im) });
export function por(a: Numero, b: Numero): Numero {
  const x = a.aprox || b.aprox;
  if (!a.im && !b.im) return numero(prod(a.re, b.re), null, x);
  const ai = a.im ?? CER, bi = b.im ?? CER;
  return numero(menos(prod(a.re, b.re), prod(ai, bi)), sum(prod(a.re, bi), prod(ai, b.re)), x);
}
export function entre(a: Numero, b: Numero): Numero {
  const x = a.aprox || b.aprox;
  if (!b.im) {
    if (!conLetras(b.re) && signo(b.re) === 0) throw new Falla("division");
    const d = (e: E): E => e.t === "num" && b.re.t === "num" ? num(cociente(e.v, b.re.v)) : div(e, b.re);
    return numero(d(a.re), a.im && d(a.im), x);
  }
  const m = sum(pot(b.re, num(2)), pot(b.im, num(2)));
  return entre(por(a, { ...b, im: neg(b.im) }), numero(m, null, b.aprox));
}
export function raizCuadrada(a: Numero): Numero {
  if (a.im) {
    const r = modulo(a), mitad = (s: E): E => raiz(prod(num(1, 2), s)), im = mitad(menos(r.re, a.re));
    return numero(mitad(sum(r.re, a.re)), signo(a.im) < 0 ? neg(im) : im, a.aprox);
  }
  if (conLetras(a.re) || signo(a.re) >= 0) return numero(raiz(a.re), null, a.aprox);
  return numero(CER, raiz(neg(a.re)), a.aprox);
}
export const modulo = (a: Numero): Numero => a.im ? numero(raiz(sum(pot(a.re, num(2)), pot(a.im, num(2)))), null, a.aprox)
  : conLetras(a.re) ? numero({ t: "fun", f: "abs", xs: [a.re] }, null, a.aprox) : signo(a.re) < 0 ? opuesto(a) : a;

export function elevar(a: Numero, b: Numero): Numero {
  if (b.im) throw new Falla("noExiste");
  const x = a.aprox || b.aprox, k = b.re.t === "num" ? b.re.v : null;
  const nula = !a.im && !conLetras(a.re) && signo(a.re) === 0;
  if (nula && !conLetras(b.re)) {
    const s = signo(b.re);
    if (s <= 0) throw new Falla(s < 0 ? "division" : "noExiste");
    return entero(0);
  }
  if (k && esEntero(k)) {
    const n = Number(k.n);
    if (a.im) {
      if (Math.abs(n) > 512) throw new Falla("limite", String(k.n));
      let r = entero(1);
      for (let i = 0; i < Math.abs(n); i++) r = por(r, a);
      return n < 0 ? entre(entero(1), r) : r;
    }
    if (a.re.t === "num") {
      if (talla(a.re.v) * Math.abs(n) <= BITS_ENTERO) return numero(num(potencia(n < 0 ? cociente(rac(1n), a.re.v) : a.re.v, Math.abs(n))), null, x);
      return enormePotencia(a.re.v, k);
    }
  }
  if (k && k.d === 2n && (a.im || (!conLetras(a.re) && signo(a.re) < 0))) return elevar(raizCuadrada(a), deRacional(rac(k.n)));
  if (a.im) throw new Falla("noExiste");
  if (!conLetras(a.re, b.re) && signo(a.re) < 0 && !(k && k.d % 2n === 1n)) throw new Falla("noExiste");
  return numero(pot(a.re, b.re), null, x);
}
/** Demasiadas cifras para guardarlas todas: se eleva por cuadrados quedándose con las primeras. */
function enormePotencia(base: Racional, k: Racional): Numero {
  let n = k.n < 0n ? -k.n : k.n, b = redondeado(k.n < 0n ? cociente(rac(1n), base) : base, 60), r = rac(1n);
  if (iguala(b, 1n)) return entero(1);
  if (iguala(b, -1n)) return entero(n % 2n === 0n ? 1 : -1);
  if (bits(n) > 40) throw new Falla("limite", String(k.n));
  const mejor = (v: Racional): Racional => { const s = redondeado(v, 60); if (talla(s) > 400000) throw new Falla("limite", ""); return s; };
  for (; n > 0n; n >>= 1n) { if (n & 1n) r = mejor(rac(r.n * b.n, r.d * b.d)); if (n > 1n) b = mejor(rac(b.n * b.n, b.d * b.d)); }
  return { t: "num", re: num(redondeado(r)), im: null, aprox: true };
}
const iguala = (v: Racional, n: bigint): boolean => v.d === 1n && v.n === n;

/** `null` si coinciden en todas las cifras calculadas y no se ha demostrado que sean iguales. */
export function iguales(a: Numero, b: Numero): boolean | null {
  const parte = (x: E, y: E): boolean | null => {
    if (clave(x) === clave(y)) return true;
    if (x.t === "num" && y.t === "num") return a.aprox || b.aprox ? cercanos(x.v, y.v) : false;
    if (conLetras(x, y)) return vale(x, y, SIN_HECHOS) ? true : null;
    if (a.aprox || b.aprox) return cercanos(enDecimal(x), enDecimal(y));
    if (signo(menos(x, y)) !== 0) return false;
    return vale(x, y, SIN_HECHOS) ? true : null;
  };
  const re = parte(a.re, b.re), im = parte(a.im ?? CER, b.im ?? CER);
  return re === false || im === false ? false : re && im ? true : null;
}
/** Entre números redondeados solo se puede demostrar que son distintos. */
function cercanos(x: Racional, y: Racional): false | null {
  const r = absoluto(rac(x.n * y.d - y.n * x.d, x.d * y.d)), t = [absoluto(x), absoluto(y), rac(1n)].reduce((p, q) => (comparar(p, q) > 0 ? p : q));
  return comparar(r, rac(t.n, t.d * 10n ** 30n)) > 0 ? false : null;
}
export function comparados(a: Numero, b: Numero): -1 | 0 | 1 | null {
  if (a.im || b.im) throw new Falla("noExiste");
  const e = iguales(a, b);
  return e ? 0 : e === null ? null : signo(menos(a.re, b.re));
}

function entrePotencias(v: Racional): bigint { return v.n >= 0n ? v.n / v.d : -((-v.n + v.d - 1n) / v.d); }
/** El mayor entero que no pasa de `e`, comprobado con el signo y no con el decimal. */
export function suelo(a: Numero): Numero {
  if (a.im) throw new Falla("noExiste");
  if (conLetras(a.re)) throw new Falla("tipo", "");
  let n = entrePotencias(enDecimal(a.re));
  if (a.re.t !== "num") { if (signo(menos(a.re, num(n + 1n))) >= 0) n++; else if (signo(menos(a.re, num(n))) < 0) n--; }
  return { t: "num", re: num(n), im: null, aprox: false };
}
