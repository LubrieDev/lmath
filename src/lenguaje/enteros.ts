import { rac } from "../math/racional";
import { Falla } from "./fallas";
import { type Numero, type Valor, deRacional, entero, exigeRacional, exigeNumero, logico } from "./valores";

const valorAbsoluto = (n: bigint): bigint => n < 0n ? -n : n;
export const mcd = (a: bigint, b: bigint): bigint => { let x = valorAbsoluto(a), y = valorAbsoluto(b); while (y) [x, y] = [y, x % y]; return x; };
const resto = (a: bigint, m: bigint): bigint => { const r = a % m; return r < 0n ? r + m : r; };
function potencia(a: bigint, n: bigint, m: bigint): bigint {
  let r = resto(1n, m);
  for (let b = resto(a, m), k = n; k > 0n; k >>= 1n, b = b * b % m) if (k & 1n) r = r * b % m;
  return r;
}
/** `[g, s, t]` con `a·s + b·t = g`. */
export function bezout(a: bigint, b: bigint): readonly [bigint, bigint, bigint] {
  let [r, q, s, u, t, v] = [a, b, 1n, 0n, 0n, 1n];
  while (q) { const c = r / q; [r, q, s, u, t, v] = [q, r - c * q, u, s - c * u, v, t - c * v]; }
  return r < 0n ? [-r, -s, -t] : [r, s, t];
}

const TESTIGOS = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n];
/** Por debajo de esta cota, pasar la prueba con esos trece testigos demuestra que es primo (Sorenson y Webster). */
const COTA_DEMOSTRADA = 3317044064679887385961981n, CIFRAS_MAXIMAS = 1000;
export function esPrimo(n: bigint): boolean {
  if (n < 2n) return false;
  for (const p of TESTIGOS) if (n % p === 0n) return n === p;
  if (n < 1849n) return true;
  if (String(n).length > CIFRAS_MAXIMAS) throw new Falla("limite");
  let d = n - 1n, s = 0;
  while (!(d & 1n)) { d >>= 1n; s++; }
  for (const a of TESTIGOS) {
    let x = potencia(a, d, n), pasa = x === 1n || x === n - 1n;
    for (let i = 1; i < s && !pasa; i++) { x = x * x % n; pasa = x === n - 1n; }
    if (!pasa) return false;
  }
  if (n >= COTA_DEMOSTRADA) throw new Falla("sinDecidir");
  return true;
}

const PRUEBA_DIVISION = 2000n, PASOS_RHO = 3_000_000, LOTE = 128;
function divisorDe(n: bigint, gasto: { pasos: number }): bigint {
  for (let c = 1n; ; c++) {
    const f = (x: bigint): bigint => (x * x + c) % n;
    let x = 2n, y = 2n, g = 1n, xPrevio = x, yPrevio = y;
    while (g === 1n) {
      if ((gasto.pasos += LOTE) > PASOS_RHO) throw new Falla("limite", String(n));
      let q = 1n;
      [xPrevio, yPrevio] = [x, y];
      for (let i = 0; i < LOTE; i++) { x = f(x); y = f(f(y)); q = q * valorAbsoluto(x - y) % n; }
      g = mcd(q, n);
    }
    if (g === n) { g = 1n; x = xPrevio; y = yPrevio; while (g === 1n) { x = f(x); y = f(f(y)); g = mcd(x - y, n); } }
    if (g !== n) return g;
  }
}
/** Los primos de `|n|` de menor a mayor, con su exponente. */
export function factores(n: bigint): readonly (readonly [bigint, number])[] {
  let m = valorAbsoluto(n);
  if (m === 0n) throw new Falla("noExiste");
  const cuenta = new Map<bigint, number>(), suma = (p: bigint): void => { cuenta.set(p, (cuenta.get(p) ?? 0) + 1); };
  for (let p = 2n; p < PRUEBA_DIVISION && p * p <= m; p += p === 2n ? 1n : 2n) while (m % p === 0n) { suma(p); m /= p; }
  const gasto = { pasos: 0 }, separar = (k: bigint): void => { if (k === 1n) return; if (esPrimo(k)) suma(k); else { const d = divisorDe(k, gasto); separar(d); separar(k / d); } };
  separar(m);
  return [...cuenta].sort(([a], [b]) => a < b ? -1 : 1);
}

const DIVISORES_MAXIMOS = 2000, SALTO_MAXIMO = 20000, FIBONACCI_MAXIMO = 5000n;
function divisores(n: bigint): bigint[] {
  const fs = factores(n);
  if (fs.reduce((c, [, k]) => c * (k + 1), 1) > DIVISORES_MAXIMOS) throw new Falla("limite", String(n));
  return fs.reduce<bigint[]>((ds, [p, k]) => ds.flatMap((d) => Array.from({ length: k + 1 }, (_, i) => d * p ** BigInt(i))), [1n]).sort((a, b) => a < b ? -1 : 1);
}
function vecino(n: bigint, paso: 1n | -1n): bigint {
  if (paso < 0n && n <= 2n) throw new Falla("noExiste");
  if (n < 2n) return 2n;
  for (let k = n + paso, i = 0; i < SALTO_MAXIMO; k += paso, i++) if (esPrimo(k)) return k;
  throw new Falla("limite");
}
function inverso(a: bigint, m: bigint): bigint {
  const [g, s] = bezout(resto(a, m), m);
  if (g !== 1n) throw new Falla("noExiste");
  return resto(s, m);
}
/** La solución común de `x ≡ rᵢ (mod mᵢ)` y su módulo; los módulos no tienen por qué ser primos entre sí. */
export function congruencias(xs: readonly bigint[]): readonly [bigint, bigint] {
  if (xs.length % 2) throw new Falla("argumentos", "crt");
  let x = 0n, m = 1n;
  for (let i = 0; i < xs.length; i += 2) {
    const r = xs[i], n = positivo(xs[i + 1]), [g, s] = bezout(m, n);
    if ((r - x) % g) throw new Falla("noExiste");
    const comun = m / g * n;
    x = resto(x + m * ((r - x) / g * s), comun);
    m = comun;
  }
  return [x, m];
}
function fibonacci(n: bigint): bigint {
  let a = 0n, b = 1n;
  for (let i = 0n; i < n; i++) [a, b] = [b, a + b];
  return a;
}
function jacobi(a: bigint, n: bigint): number {
  if (n <= 0n || !(n & 1n)) throw new Falla("noExiste");
  let x = resto(a, n), y = n, s = 1;
  while (x) {
    while (!(x & 1n)) { x >>= 1n; if (y % 8n === 3n || y % 8n === 5n) s = -s; }
    [x, y] = [y, x];
    if (x % 4n === 3n && y % 4n === 3n) s = -s;
    x %= y;
  }
  return y === 1n ? s : 0;
}

const positivo = (n: bigint): bigint => { if (n <= 0n) throw new Falla("noExiste"); return n; };
export const exacto = (v: Valor): bigint => { const r = exigeRacional(exigeNumero(v)); if (r.d !== 1n) throw new Falla("tipo", `${r.n}/${r.d}`); return r.n; };
const deEntero = (n: bigint): Numero => deRacional(rac(n));
const lista = (ns: readonly bigint[]): Valor => ({ t: "lista", xs: ns.map(deEntero) });
const de = (cuantos: number, f: (...xs: bigint[]) => Valor): { min: number; max: number; f: (xs: readonly Valor[]) => Valor } => ({ min: cuantos, max: cuantos, f: (xs) => f(...xs.map(exacto)) });

export const DE_ENTEROS = {
  isprime: de(1, (n) => logico(esPrimo(n))), nextprime: de(1, (n) => deEntero(vecino(n, 1n))), prevprime: de(1, (n) => deEntero(vecino(n, -1n))),
  divisors: de(1, (n) => lista(divisores(n))),
  totient: de(1, (n) => deEntero(factores(positivo(n)).reduce((r, [p]) => r / p * (p - 1n), n))),
  mobius: de(1, (n) => { const fs = factores(positivo(n)); return entero(fs.some(([, k]) => k > 1) ? 0 : fs.length % 2 ? -1 : 1); }),
  egcd: de(2, (a, b) => lista(bezout(a, b))),
  modinv: de(2, (a, m) => deEntero(inverso(a, positivo(m)))),
  powmod: de(3, (a, n, m) => deEntero(n < 0n ? potencia(inverso(a, positivo(m)), -n, m) : potencia(a, n, positivo(m)))),
  crt: { min: 2, max: Infinity, f: (xs: readonly Valor[]): Valor => deEntero(congruencias(xs.map(exacto))[0]) },
  jacobi: de(2, (a, n) => entero(jacobi(a, n))),
  fibonacci: de(1, (n) => { if (n < 0n || n > FIBONACCI_MAXIMO) throw new Falla("limite", String(n)); return deEntero(fibonacci(n)); }),
};
