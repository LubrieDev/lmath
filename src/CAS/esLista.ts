/** `Array.isArray` sobre una lista de solo lectura la estrecha a `any[]` y apaga los tipos de lo que sigue. */
export const esLista = (x: unknown): boolean => Array.isArray(x);
