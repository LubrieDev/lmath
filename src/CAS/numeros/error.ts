/** Un proveedor exacto agotó su capacidad. No es un resultado aproximado ni una
 * prueba de que la operación sea indefinida. Los consumidores pueden conservar
 * la expresión; los errores de programación y entradas inválidas se propagan. */
export class LimiteExacto extends Error {
  constructor(readonly operacion: string) {
    super(`No se pudo completar el cálculo exacto: ${operacion}`);
    this.name = "LimiteExacto";
  }
}
