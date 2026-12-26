// Lo rellena la herramienta de compilación; sin ella (pruebas) la escena se calcula en el hilo de la interfaz.
declare const __LMATH_WORKER_3D__: string;
export const codigoWorker3D = (): string | null => typeof __LMATH_WORKER_3D__ === "string" ? __LMATH_WORKER_3D__ : null;
