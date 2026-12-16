// Shared exact scalar arithmetic. Both AST readers use these same algorithms.
import { type Racional, esCero, potenciaConProducto, producto, rac, signo } from "../racional";

const GRADO_MAXIMO = 64;
const ENTERO_MAXIMO = 1n << 256n;

/** Integer root, accepted only after exact reconstruction. Optional shared
 * resource accounting never changes the legacy caller's mathematical contract. */
export function raizEnteraK(n: bigint, k: number, paso: () => void = () => {}, comprobar?: (base: bigint, k: number) => void): bigint | null {
  if (n < 0n || !Number.isSafeInteger(k) || k < 1) return null;
  if (n < 2n) return n;
  const elevar = (base: bigint): bigint => { paso(); comprobar?.(base, k); return base ** BigInt(k); };
  let lo = 1n, hi = 2n;
  while (elevar(hi) <= n) hi *= 2n;
  while (lo < hi) {
    const medio = (lo + hi + 1n) / 2n;
    if (elevar(medio) <= n) lo = medio; else hi = medio - 1n;
  }
  return elevar(lo) === n ? lo : null;
}

export function raizRacional(v: Racional, k: number, paso?: () => void, comprobar?: (base: bigint, k: number) => void): Racional | null {
  if (!Number.isSafeInteger(k) || k < 1 || k > GRADO_MAXIMO) return null;
  const negativo = signo(v) < 0;
  if (negativo && k % 2 === 0) return null;
  const n = negativo ? -v.n : v.n;
  if (n > ENTERO_MAXIMO || v.d > ENTERO_MAXIMO) return null;
  const rn = raizEnteraK(n, k, paso, comprobar), rd = raizEnteraK(v.d, k, paso, comprobar);
  return rn === null || rd === null ? null : rac(negativo ? -rn : rn, rd);
}

export function potenciaRacionalExacta(base: Racional, e: Racional, paso?: () => void,
  control?: { readonly comprobar?: (base: bigint, k: number) => void; readonly producto?: (a: Racional, b: Racional) => Racional }): Racional | null {
  if (e.d > BigInt(GRADO_MAXIMO) || e.n > BigInt(GRADO_MAXIMO) || e.n < -BigInt(GRADO_MAXIMO)) return null;
  const raiz = e.d === 1n ? base : raizRacional(base, Number(e.d), paso, control?.comprobar);
  if (raiz === null || e.n <= 0n && esCero(raiz)) return null;
  paso?.();
  return e.n < 0n ? potenciaConProducto(rac(raiz.d, raiz.n), Number(-e.n), control?.producto ?? producto)
    : potenciaConProducto(raiz, Number(e.n), control?.producto ?? producto);
}
