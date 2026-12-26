import {
  CERO, UNO, aNumero, cociente, desdeDecimal, esCero, iguales, producto, rac, signo, suma, type Racional,
} from "../math/racional";
import { multiploLatex } from "../solver/valorExacto";

/** Suma exacta de términos `c·√r`, con `r` libre de cuadrados y en orden creciente. */
export type Surdo = readonly { readonly r: bigint; readonly c: Racional }[];

/** Un número y, si se conoce, su forma exacta. Solo la exacta demuestra una igualdad. */
export interface Valor { readonly n: number; readonly x: Surdo | null }

const RESTO_MAXIMO = 1_000_000_000n;

function raizEntera(n: bigint): bigint | null {
  if (n < 0n) return null;
  let r = BigInt(Math.floor(Math.sqrt(Number(n))));
  while (r * r > n) r--;
  while ((r + 1n) * (r + 1n) <= n) r++;
  return r * r === n ? r : null;
}

/** `n = fuera²·dentro`. Sin factores hasta 1000, un resto menor que 1000³ es primo, producto de dos o cuadrado. */
function extraerCuadrado(n: bigint): { fuera: bigint; dentro: bigint } | null {
  let fuera = 1n, dentro = 1n, resto = n;
  for (let p = 2n; p <= 1000n && p * p <= resto; p++) {
    let k = 0;
    while (resto % p === 0n) { resto /= p; k++; }
    fuera *= p ** BigInt(k >> 1);
    if (k & 1) dentro *= p;
  }
  const raiz = raizEntera(resto);
  if (raiz !== null) return { fuera: fuera * raiz, dentro };
  return resto < RESTO_MAXIMO ? { fuera, dentro: dentro * resto } : null;
}

const ordenar = (terminos: Map<bigint, Racional>): Surdo =>
  [...terminos].filter(([, c]) => !esCero(c)).map(([r, c]) => ({ r, c })).sort((a, b) => (a.r < b.r ? -1 : 1));

const mcd = (a: bigint, b: bigint): bigint => { while (b) [a, b] = [b, a % b]; return a; };

export const deRacional = (c: Racional): Surdo => esCero(c) ? [] : [{ r: 1n, c }];

export function sumaS(a: Surdo, b: Surdo): Surdo {
  const m = new Map(a.map((t) => [t.r, t.c] as const));
  for (const t of b) m.set(t.r, suma(m.get(t.r) ?? CERO, t.c));
  return ordenar(m);
}

export function productoS(a: Surdo, b: Surdo): Surdo {
  const m = new Map<bigint, Racional>();
  for (const s of a) for (const t of b) {
    const g = mcd(s.r, t.r), r = (s.r / g) * (t.r / g);
    m.set(r, suma(m.get(r) ?? CERO, producto(rac(g), producto(s.c, t.c))));
  }
  return ordenar(m);
}

const escalarS = (a: Surdo, k: Racional): Surdo => esCero(k) ? [] : a.map((t) => ({ r: t.r, c: producto(t.c, k) }));
const MENOS_UNO = rac(-1n);

const TERMINOS_MAXIMOS = 16;
const PRIMOS = Array.from({ length: 999 }, (_, i) => BigInt(i + 2)).filter((n) => { for (let p = 2n; p * p <= n; p++) if (n % p === 0n) return false; return true; });

/** Racionaliza el divisor: cada paso cambia de signo `√p` y elimina ese primo de sus raíces. */
export function cocienteS(a: Surdo, b: Surdo): Surdo | null {
  if (b.length === 0 || b.length > 4 || a.length > TERMINOS_MAXIMOS) return null;
  if (b.length === 1) return escalarS(productoS(a, [{ r: b[0].r, c: UNO }]), cociente(UNO, producto(b[0].c, rac(b[0].r))));
  const divide = (p: bigint): boolean => b.some((t) => t.r % p === 0n) && b.some((t) => t.r % p !== 0n);
  const p = b.length === 2 ? b[1].r : PRIMOS.find(divide);
  if (p === undefined) return null;
  const conjugado = b.map((t) => t.r % p === 0n ? { r: t.r, c: producto(t.c, MENOS_UNO) } : t);
  return cocienteS(productoS(a, conjugado), productoS(b, conjugado));
}

const aproximar = (a: Surdo): number => a.reduce((s, t) => s + aNumero(t.c) * Math.sqrt(Number(t.r)), 0);

/** `√a` exacta, también la de `p + q√r` cuando se deshace en dos raíces simples. */
export function raizS(a: Surdo): Surdo | null {
  if (a.length === 0) return [];
  if (a.length === 1 && a[0].r === 1n) {
    const { n, d } = a[0].c;
    if (n < 0n) return null;
    const e = extraerCuadrado(n * d);
    return e && [{ r: e.dentro, c: rac(e.fuera, d) }];
  }
  if (a.length !== 2 || a[0].r !== 1n || signo(a[0].c) < 0) return null;
  const [{ c: p }, { r, c: q }] = a;
  const disc = raizS(deRacional(suma(producto(p, p), producto(MENOS_UNO, producto(rac(r), producto(q, q))))));
  if (!disc || disc.length > 1 || (disc.length === 1 && disc[0].r !== 1n)) return null;
  const d = disc.length ? disc[0].c : CERO, medio = rac(1n, 2n);
  const u = raizS(deRacional(producto(medio, suma(p, d)))), v = raizS(deRacional(producto(medio, suma(p, producto(MENOS_UNO, d)))));
  return u && v && sumaS(u, signo(q) < 0 ? escalarS(v, MENOS_UNO) : v);
}

export const igualesS = (a: Surdo, b: Surdo): boolean =>
  a.length === b.length && a.every((t, i) => t.r === b[i].r && iguales(t.c, b[i].c));

export const valor = (n: number, x: Surdo | null = null): Valor => ({ n: x ? aproximar(x) : n, x });
export const entero = (n: number): Valor => valor(n, deRacional(rac(BigInt(n))));
const operar = (f: (a: Surdo, b: Surdo) => Surdo | null, g: (a: number, b: number) => number) =>
  (a: Valor, b: Valor): Valor => valor(g(a.n, b.n), a.x && b.x && f(a.x, b.x));

export const mas = operar(sumaS, (a, b) => a + b);
export const menos = operar((a, b) => sumaS(a, escalarS(b, MENOS_UNO)), (a, b) => a - b);
const producir = operar(productoS, (a, b) => a * b);
export const por = (a: Valor, b: Valor): Valor => esNulo(a) || esNulo(b) ? entero(0) : producir(a, b);
export const entre = operar(cocienteS, (a, b) => a / b);
export const raiz = (a: Valor): Valor => valor(Math.sqrt(a.n), a.x && raizS(a.x));
export const absoluto = (a: Valor): Valor => a.n < 0 ? menos(entero(0), a) : a;
export const esNulo = (a: Valor): boolean => a.x !== null && a.x.length === 0;
export const seguroIguales = (a: Valor, b: Valor): boolean => a.x !== null && b.x !== null && igualesS(a.x, b.x);

/** Lee una constante ya normalizada (`(3)/(2)*sqrt(5)`); `null` si no es una suma de raíces cuadradas. */
export function leerSurdo(texto: string): Surdo | null {
  const fichas = texto.replace(/\s+/g, "").match(/\d+(?:\.\d+)?|\.\d+|sqrt|[-+*/^()]|./g) ?? [];
  let i = 0;
  const expresion = (): Surdo | null => {
    let a = termino();
    while (a && (fichas[i] === "+" || fichas[i] === "-")) {
      const resta = fichas[i++] === "-", b = termino();
      a = b && sumaS(a, resta ? escalarS(b, MENOS_UNO) : b);
    }
    return a;
  };
  const termino = (): Surdo | null => {
    let a = signado();
    while (a && (fichas[i] === "*" || fichas[i] === "/")) {
      const divide = fichas[i++] === "/", b = signado();
      a = b && (divide ? cocienteS(a, b) : productoS(a, b));
    }
    return a;
  };
  const signado = (): Surdo | null => {
    if (fichas[i] === "-") { i++; const a = signado(); return a && escalarS(a, MENOS_UNO); }
    if (fichas[i] === "+") { i++; return signado(); }
    return potencia();
  };
  const potencia = (): Surdo | null => {
    const base = atomo();
    if (!base || fichas[i] !== "^") return base;
    i++;
    const e = signado(), k = e && e.length <= 1 && (e.length === 0 || (e[0].r === 1n && e[0].c.d === 1n)) ? Number(e[0]?.c.n ?? 0n) : null;
    if (k === null || Math.abs(k) > 8) return null;
    let p: Surdo = deRacional(UNO);
    for (let j = 0; j < Math.abs(k); j++) p = productoS(p, base);
    return k < 0 ? cocienteS(deRacional(UNO), p) : p;
  };
  const atomo = (): Surdo | null => {
    const f = fichas[i++];
    if (f === "(") { const a = expresion(); return fichas[i++] === ")" ? a : null; }
    if (f === "sqrt" && fichas[i] === "(") { const a = atomo(); return a && raizS(a); }
    const c = f !== undefined && /^[\d.]/.test(f) ? desdeDecimal(f) : null;
    return c && deRacional(c);
  };
  const s = expresion();
  return i === fichas.length ? s : null;
}

const corto = (n: bigint, cifras: number): boolean => String(n < 0n ? -n : n).length <= cifras;

/** La forma exacta en LaTeX, multiplicada por π si se pide; `null` si no la hay o no cabe en un renglón. */
export function surdoLatex({ x }: Valor, conPi = false): string | null {
  if (!x || x.length > 3 || x.some((t) => !corto(t.c.n, 5) || !corto(t.c.d, 4) || !corto(t.r, 5))) return null;
  if (x.length === 0) return "0";
  const pi = conPi ? "\\pi" : "";
  const escribir = (sufijo: string): string => x.map(({ r, c }) => {
    const cola = `${r === 1n ? "" : `\\sqrt{${r}}`}${sufijo}`;
    return cola ? multiploLatex(c, cola) : c.d === 1n ? String(c.n) : `${c.n < 0n ? "-" : ""}\\frac{${c.n < 0n ? -c.n : c.n}}{${c.d}}`;
  }).join("+").replace(/\+-/g, "-");
  return x.length === 1 ? escribir(pi) : conPi ? `\\left(${escribir("")}\\right)${pi}` : escribir("");
}
