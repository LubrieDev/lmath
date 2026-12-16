import { racionales } from "../CAS/api";

/** Existing rational 2D dot product, shared by geometry and bounded requests.
 * A resource session supplies these same operations when accounting is needed. */
export function productoEscalarRacional2D(
  a: readonly [racionales.Racional, racionales.Racional],
  b: readonly [racionales.Racional, racionales.Racional],
  operaciones: Pick<typeof racionales, "suma" | "producto"> = racionales
): racionales.Racional {
  return operaciones.suma(operaciones.producto(a[0], b[0]), operaciones.producto(a[1], b[1]));
}
