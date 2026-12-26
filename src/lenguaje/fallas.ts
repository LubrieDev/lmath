export const CODIGOS_FALLA = [
  "sintaxis", "incompleta", "nombre", "funcion", "argumentos", "noExiste", "division", "limite", "tipo", "ciclo", "indice", "sinDecidir", "formaExacta", "reservado", "infinitas", "ocupada", "diverge",
] as const;
export type CodigoFalla = typeof CODIGOS_FALLA[number];

/** Lo que se escribió no se puede leer o calcular. `dato` es el trozo del que se habla. */
export class Falla extends Error {
  constructor(readonly codigo: CodigoFalla, readonly dato = "") { super(`${codigo} ${dato}`); }
}
