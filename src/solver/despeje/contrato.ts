// El contrato que devuelve cada estrategia
//
// Toda estrategia del despejador responde lo mismo: la ecuación resultante y si el despeje
// quedó COMPLETO (aislado del todo) o solo parcial; o `null` si esa estrategia no aplica.
export interface ResultadoDespeje {
  /** La ecuación ya transformada, como string mathjs re-parseable. */
  ecuacion: string;
  /** ¿Quedó `y` aislada del todo? `false` = se avanzó, pero sigue habiendo `y` a la derecha. */
  completo: boolean;
}
