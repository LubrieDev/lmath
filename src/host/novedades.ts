/** La última versión que tiene algo que contar. Una versión de arreglos la deja como está y no abre la ventana. */
export const VERSION_NOVEDADES = "3.0.0";

const partes = (v: string): number[] => v.split(".").map((p) => Number.parseInt(p, 10) || 0);
/** `vistas`: hasta qué versión se han enseñado; vacío en los ajustes de antes de que existiera la ventana. */
export function hayNovedades(vistas: string): boolean {
  const a = partes(vistas), b = partes(VERSION_NOVEDADES), i = b.findIndex((n, k) => n !== (a[k] ?? 0));
  return i >= 0 && b[i] > (a[i] ?? 0);
}
