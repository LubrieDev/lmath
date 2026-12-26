import { aNumero, producto, rac, resta, suma, type Racional } from "../math/racional";
import {
  absoluto, deRacional, entero, entre, esNulo, mas, menos, por, productoS, raiz, seguroIguales, valor, type Surdo, type Valor,
} from "../geometria/surdo";

/** Grados del argumento principal, en (−180, 180]. Con `exacto`, demostrados. */
export interface Angulo { readonly grados: number; readonly exacto: Racional | null }

export interface Complejo {
  readonly re: Valor;
  readonly im: Valor;
  readonly mod: Valor;
  /** El cero no tiene argumento. */
  readonly arg: Angulo | null;
  /** El módulo escrito como radical cuando no es una suma de raíces cuadradas: `\sqrt[3]{2}`. */
  readonly modTex?: string;
}

const RAD = Math.PI / 180;
const CERO = entero(0), UNO = entero(1);
const EXPONENTE_EXACTO = 64;
const INDICE_MAXIMO = 24;

const racional = (n: number, d = 1): Racional => rac(BigInt(n), BigInt(d));
const surdo = (...t: readonly (readonly [r: number, n: number, d: number])[]): Surdo => t.map(([r, n, d]) => ({ r: BigInt(r), c: racional(n, d) }));
/** Cosenos de 0°, 15°, …, 90°. */
const COSENOS: readonly Surdo[] = [
  surdo([1, 1, 1]), surdo([2, 1, 4], [6, 1, 4]), surdo([3, 1, 2]), surdo([2, 1, 2]), surdo([1, 1, 2]), surdo([2, -1, 4], [6, 1, 4]), [],
];
const cosenoNotable = (k: number): Valor => {
  const m = ((k % 24) + 24) % 24, q = m > 12 ? 24 - m : m;
  const v = valor(0, COSENOS[q > 6 ? 12 - q : q]);
  return q > 6 ? menos(CERO, v) : v;
};

export const anguloExacto = (g: Racional): Angulo => {
  let e = g;
  const vueltas = Math.ceil((aNumero(g) - 180) / 360);
  if (vueltas) e = resta(g, racional(360 * vueltas));
  return { grados: aNumero(e), exacto: e };
};
export const anguloDe = (grados: number): Angulo => ({ grados: grados - 360 * Math.ceil((grados - 180) / 360), exacto: null });
const girar = (a: Angulo, b: Angulo, s: 1 | -1 = 1): Angulo =>
  a.exacto && b.exacto ? anguloExacto((s > 0 ? suma : resta)(a.exacto, b.exacto)) : anguloDe(a.grados + s * b.grados);
const multiplicar = (a: Angulo, k: Racional): Angulo => a.exacto ? anguloExacto(producto(a.exacto, k)) : anguloDe(a.grados * aNumero(k));
const deQuince = (a: Angulo): number | null => a.exacto && (a.exacto.n % (15n * a.exacto.d)) === 0n ? Number(a.exacto.n / a.exacto.d) / 15 : null;

export const cosenoDe = (a: Angulo): Valor => { const k = deQuince(a); return k === null ? valor(Math.cos(a.grados * RAD)) : cosenoNotable(k); };
export const senoDe = (a: Angulo): Valor => { const k = deQuince(a); return k === null ? valor(Math.sin(a.grados * RAD)) : cosenoNotable(k - 6); };

/** El polvo de la coma flotante junto a una parte mucho mayor no es una parte. */
const limpiar = (v: Valor, otra: Valor): Valor => v.x === null && Math.abs(v.n) < 1e-13 * Math.abs(otra.n) ? valor(0) : v;

export function deBinomica(a: Valor, b: Valor, sabido?: Angulo | null, modulo?: Valor): Complejo {
  const re = limpiar(a, b), im = limpiar(b, a);
  if (re.n === 0 && im.n === 0) return { re, im, mod: CERO, arg: null };
  const mod = modulo?.x ? modulo : im.n === 0 ? absoluto(re) : re.n === 0 ? absoluto(im) : raiz(mas(por(re, re), por(im, im)));
  if (sabido) return { re, im, mod, arg: sabido };
  const grados = Math.atan2(im.n, re.n) / RAD, k = Math.round(grados / 15);
  const notable = Math.abs(grados - 15 * k) < 1e-6 && seguroIguales(por(re, cosenoNotable(k - 6)), por(im, cosenoNotable(k)));
  return { re, im, mod, arg: notable ? anguloExacto(racional(15 * k)) : { grados, exacto: null } };
}

export function dePolar(r: Valor, a: Angulo, modTex?: string): Complejo {
  if (r.n === 0) return deBinomica(CERO, CERO);
  if (r.n < 0) return dePolar(absoluto(r), girar(a, anguloExacto(racional(180))), modTex);
  const re = por(r, cosenoDe(a)), im = por(r, senoDe(a));
  return { re: limpiar(re, r), im: limpiar(im, r), mod: r, arg: a, ...(modTex && !r.x ? { modTex } : {}) };
}

export const deReal = (v: Valor): Complejo => deBinomica(v, CERO);
export const I = deBinomica(CERO, UNO);
export const NULO = deReal(CERO);
export const UNIDAD = deReal(UNO);

export const esCero = (z: Complejo): boolean => z.re.n === 0 && z.im.n === 0;
export const esReal = (z: Complejo): boolean => z.im.n === 0;
export const esImaginario = (z: Complejo): boolean => z.re.n === 0;
export const esFinito = (z: Complejo): boolean => [z.re.n, z.im.n, z.mod.n].every(Number.isFinite);
export const igualesC = (a: Complejo, b: Complejo): boolean => seguroIguales(a.re, b.re) && seguroIguales(a.im, b.im);

export const sumar = (a: Complejo, b: Complejo): Complejo => deBinomica(mas(a.re, b.re), mas(a.im, b.im));
export const opuesto = (a: Complejo): Complejo => deBinomica(menos(CERO, a.re), menos(CERO, a.im), a.arg && girar(a.arg, anguloExacto(racional(180))));
export const restar = (a: Complejo, b: Complejo): Complejo => deBinomica(menos(a.re, b.re), menos(a.im, b.im));
export const conjugar = (a: Complejo): Complejo => ({ ...a, im: menos(CERO, a.im), arg: a.arg && multiplicar(a.arg, racional(-1)) });

/** Con las dos partes exactas manda la aritmética; si no, la forma polar, que no acumula error en el ángulo. */
export function multiplicarC(a: Complejo, b: Complejo): Complejo {
  if (esCero(a) || esCero(b)) return NULO;
  const arg = girar(a.arg!, b.arg!), re = menos(por(a.re, b.re), por(a.im, b.im)), im = mas(por(a.re, b.im), por(a.im, b.re));
  return deBinomica(re, im, arg.exacto ? arg : null, por(a.mod, b.mod));
}

export function dividir(a: Complejo, b: Complejo): Complejo | null {
  if (esCero(b)) return null;
  if (esCero(a)) return NULO;
  const d = mas(por(b.re, b.re), por(b.im, b.im)), arg = girar(a.arg!, b.arg!, -1);
  const re = entre(mas(por(a.re, b.re), por(a.im, b.im)), d), im = entre(menos(por(a.im, b.re), por(a.re, b.im)), d);
  return deBinomica(re, im, arg.exacto ? arg : null, entre(a.mod, b.mod));
}

const potenciaReal = (v: Valor, n: number): Valor => {
  if (!v.x || n > EXPONENTE_EXACTO) return valor(v.n ** n);
  let p = UNO;
  for (let k = 0; k < n; k++) p = por(p, v);
  return p;
};

export function potencia(a: Complejo, n: number): Complejo | null {
  if (n < 0) { const p = potencia(a, -n); return p && dividir(UNIDAD, p); }
  if (n === 0) return UNIDAD;
  if (esCero(a)) return NULO;
  if (n <= EXPONENTE_EXACTO && a.re.x && a.im.x) {
    let p = UNIDAD, base = a;
    for (let k = n; k; k >>= 1) { if (k & 1) p = multiplicarC(p, base); if (k > 1) base = multiplicarC(base, base); }
    return p;
  }
  return dePolar(potenciaReal(a.mod, n), multiplicar(a.arg!, racional(n)));
}

function raizEntera(n: bigint, k: number): bigint | null {
  const r = BigInt(Math.round(Number(n) ** (1 / k)));
  for (const c of [r - 1n, r, r + 1n]) if (c >= 0n && c ** BigInt(k) === n) return c;
  return null;
}

/** `ᵏ√v` de un número no negativo; exacta si `v²` es una potencia k-ésima de un racional. */
export function raizIndice(v: Valor, k: number): Valor {
  if (k === 2) return raiz(v);
  if (v.x && v.x.length <= 1) {
    if (v.x.length === 0) return CERO;
    const [{ c }] = productoS(v.x, v.x), n = raizEntera(c.n, k), d = raizEntera(c.d, k);
    if (n !== null && d !== null) return raiz(valor(0, deRacional(rac(n, d))));
  }
  return valor(v.n ** (1 / k));
}

/** Las `n` raíces n-ésimas, en orden: la primera es la principal y las demás giran 360°/n. */
export function raices(a: Complejo, n: number, modTex?: (n: number) => string | null): readonly Complejo[] {
  if (esCero(a)) return [NULO];
  const r = raizIndice(a.mod, n), tex = r.x ? null : modTex?.(n) ?? null;
  if (n === 2 && deQuince(multiplicar(a.arg!, racional(1, 2))) === null) {
    const dos = entero(2), x = raiz(entre(mas(a.mod, a.re), dos)), y = raiz(entre(menos(a.mod, a.re), dos));
    const w = deBinomica(x, a.im.n < 0 ? menos(CERO, y) : y, a.arg!.exacto ? multiplicar(a.arg!, racional(1, 2)) : null);
    const w0 = w.mod.x || !tex ? w : { ...w, modTex: tex };
    return [w0, { ...opuesto(w0), ...(w0.modTex ? { modTex: w0.modTex } : {}) }];
  }
  return Array.from({ length: Math.min(n, INDICE_MAXIMO) }, (_, k) => {
    const giro = racional(360 * k, n), base = multiplicar(a.arg!, racional(1, n));
    return dePolar(r, girar(base, anguloExacto(giro)), tex ?? undefined);
  });
}

export function exponencial(z: Complejo, grados: Racional | null): Complejo {
  return dePolar(esNulo(z.re) ? UNO : valor(Math.exp(z.re.n)), grados ? anguloExacto(grados) : anguloDe(z.im.n / RAD));
}

