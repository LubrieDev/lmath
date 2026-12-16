import { desdeDecimal, type Racional } from "../math/racional";

/** Solo fracciones de enteros escritas, nunca aproximar exponentes decimales. */
interface NodoExponente { type?: string; content?: NodoExponente; value?: unknown; fn?: unknown; args?: NodoExponente[] }
const desenvolver = (n: NodoExponente): NodoExponente => n.type === "ParenthesisNode" ? desenvolver(n.content!) : n;
const entero = (n: NodoExponente): number | null => {
  n = desenvolver(n);
  if (n.type === "ConstantNode" && typeof n.value === "number" && Number.isSafeInteger(n.value)) return n.value;
  if (n.type === "OperatorNode" && n.args?.length === 1 && (n.fn === "unaryMinus" || n.fn === "unaryPlus")) {
    const v = entero(n.args[0]);
    return v === null ? null : n.fn === "unaryMinus" ? -v : v;
  }
  return null;
};
export function exponenteRacional(nodo: unknown): readonly [number, number] | null {
  const n = desenvolver(nodo as NodoExponente);
  if (n.type !== "OperatorNode" || n.fn !== "divide" || n.args?.length !== 2) return null;
  let p = entero(n.args[0]), q = entero(n.args[1]);
  if (p === null || q === null) return null;
  if (q === 0) return [p, 0];
  if (q < 0) { p = -p; q = -q; }
  let a = Math.abs(p), b = q;
  while (b) { const resto = a % b; a = b; b = resto; }
  return [p / a, q / a];
}

export function potenciaRacional(base: unknown, p: number, q: number): number {
  if (typeof base !== "number" || q === 0 || (base === 0 && p === 0)) return NaN;
  if (base < 0) return q % 2 === 1 ? (Math.abs(p % 2) === 1 ? -1 : 1) * Math.pow(-base, p / q) : NaN;
  return Math.pow(base, p / q);
}

/** Cifras de un literal decimal (incluida notación científica) y su fracción
 * exacta, reducida por el MCD de math/racional. No adivina periódicos. */
export function analizarDecimal(texto: string): { cifras: number; fraccion: Racional } | null {
  const m = /^[+-]?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(texto);
  if (!m || (!m[1] && !m[2]) || (!texto.includes(".") && !/[eE]/.test(texto))) return null;
  const fraccion = desdeDecimal(texto);
  return fraccion ? { cifras: Math.max(0, (m[2]?.length ?? 0) - Number(m[3] ?? 0)), fraccion } : null;
}

/** Presupuesto visual de un radical después de reducir y extraer la parte
 * entera: índice de una cifra hasta 8 y potencia interior hasta 5. */
export function radicalLegible(p: number, q: number): boolean {
  return Number.isSafeInteger(p) && Number.isSafeInteger(q) &&
    q >= 2 && q <= 8 && p >= 1 && p < q && p <= 5;
}

/** La conversión de un decimal debe mantener el dominio real y acotar
 * el tamaño visual estimado. Se cuentan símbolos visibles, no comandos TeX.
 * Ver docs/modules/algebra.md para el presupuesto y sus límites. */
export function radicalDecimalViable(r: Racional, base: string, decimal: string): boolean {
  // La semántica decimal actual no admite bases negativas. Un índice impar
  // añadiría esa rama; no se permite ni siquiera por una aproximación numérica.
  if (r.d % 2n !== 0n || r.d > 8n) return false;
  const p = r.n < 0n ? -r.n : r.n, k = p / r.d, resto = p % r.d;
  if (!radicalLegible(Number(resto), Number(r.d))) return false;
  const tamBase = base.replace(/\s/g, "").length;
  const tamOriginal = tamBase + 1 + decimal.replace(/\s/g, "").length;
  const tamRadical = tamBase * (k > 0n ? 2 : 1) + 1 + (r.d === 2n ? 0 : 1) +
    (resto === 1n ? 0 : 1 + String(resto).length) +
    (k === 0n ? 0 : 1 + (k === 1n ? 0 : 1 + String(k).length)) + (r.n < 0n ? 2 : 0);
  // Margen de un grupo corto para conservar formas como x²·raíz_4(x³)
  // (2.75). No permite duplicar una base larga solo por extraer un entero.
  return tamRadical <= tamOriginal + 3;
}
