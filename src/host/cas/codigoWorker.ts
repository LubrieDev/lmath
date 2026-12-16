// Replaced by the build tool. Tests that bundle main.ts directly leave it unset.
declare const __LMATH_WORKER__: string;
export function codigoWorkerCASHost(): string | null {
  return typeof __LMATH_WORKER__ === "string" ? __LMATH_WORKER__ : null;
}
