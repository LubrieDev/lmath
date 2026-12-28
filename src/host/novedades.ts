/** La última versión que tiene algo que contar: al subirla, la ventana se abre una vez. */
export const VERSION_NOVEDADES = "3.0.1";
/** Desde esta, lo único nuevo son los arreglos. */
const VERSION_CON_FUNCIONES = "3.0.0";

const partes = (v: string): number[] => v.split(".").map((p) => Number.parseInt(p, 10) || 0);
/** `vistas`: hasta qué versión se han enseñado; vacío en los ajustes de antes de que existiera la ventana. */
export function hayNovedades(vistas: string, version = VERSION_NOVEDADES): boolean {
  const a = partes(vistas), b = partes(version), i = b.findIndex((n, k) => n !== (a[k] ?? 0));
  return i >= 0 && b[i] > (a[i] ?? 0);
}

/** Quien ya vio las funciones nuevas solo tiene que ver los arreglos. */
export const soloArreglos = (vistas: string): boolean => hayNovedades(vistas) && !hayNovedades(vistas, VERSION_CON_FUNCIONES);
