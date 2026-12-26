/**
 * Por qué diverge una integral, cuando el host lo ha demostrado. Sustituyen el detalle de
 * `ETIQUETA_DIVERGENTE`, y fuera del español `localizarVelo` los reconoce por este texto para
 * poner su traducción: sin ella el velo volvía al detalle genérico, que no siempre es cierto.
 *
 * Aparte de `areaBajoRama` porque los textos se cargan al arrancar Obsidian: importarlos desde
 * allí metía el CAS y mathjs enteros en la activación del plugin.
 */
export const MOTIVOS_DIVERGENCIA = {
  primitivaPeriodica: "La primitiva periódica no tiene límite en el extremo infinito de la integral ordinaria.",
  primitivaSinLimite: "La primitiva no tiene un límite finito en el extremo infinito de la integral ordinaria.",
  poloInterior: "Un polo real en el intervalo impide la convergencia de la integral ordinaria.",
  racionalLenta: "La función racional no decrece lo suficiente en un extremo infinito.",
  poloValorAbsoluto: "Un polo racional bajo valor absoluto impide la convergencia de la integral ordinaria.",
  poloTrigInterior: "Un polo trigonométrico exacto en el intervalo impide la convergencia de la integral ordinaria.",
  poloExtremo: "Un polo en un extremo impide la convergencia de la integral ordinaria.",
  poloTrigExtremo: "Un polo trigonométrico exacto en un extremo impide la convergencia de la integral ordinaria.",
} as const;
export type MotivoDivergencia = keyof typeof MOTIVOS_DIVERGENCIA;
