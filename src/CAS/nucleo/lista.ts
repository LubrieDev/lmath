/** Array.isArray narrows readonly arrays to any[]. Keep the declared element
 * type at checked CAS boundaries, with exactly the same runtime array check.
 * Unknown input remains unknown until its elements have been validated. */
export function esLista<T>(valor: readonly T[]): valor is readonly T[];
export function esLista(valor: unknown): valor is readonly unknown[];
export function esLista(valor: unknown): boolean { return Array.isArray(valor); }
