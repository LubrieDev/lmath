// El envoltorio de build.cjs: la función que contiene todo main.js. Sin él (pruebas) no hay worker.
declare const codigoLmath: ((...args: unknown[]) => void) | undefined;

/** main.js se pasa a sí mismo al worker: incrustar una segunda copia del CAS lo llevaba a más de 5 MB.
 * El del 3D sí va incrustado: es pequeño y leer todo main.js retrasaba 400 ms el primer dibujo. */
export const codigoWorkerCAS = (): string | null =>
  typeof codigoLmath === "function" ? `(${String(codigoLmath)})("cas",{},{})` : null;
