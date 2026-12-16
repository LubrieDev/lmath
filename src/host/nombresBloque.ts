// Por qué el guion bajo: el identificador de un bloque es una clave GLOBAL compartida por todos
// los plugins instalados, y `graph` a secas es fácil que ya lo tenga otro; quien pierde el sorteo
// deja de renderizar sin avisar. `graph*` no sirve porque Obsidian no conserva el asterisco de la
// cadena de información del cercado. El registro va además en un try/catch (`registrarBloque` en
// main.ts): si otro plugin toma uno de estos nombres, se pierde ese nombre y no el plugin entero.
//
// El escáner y el reescritor que convertían notas `obs-*` ya no forman parte del plugin: llamaban a
// `vault.getMarkdownFiles()`, que la revisión estática de Obsidian marca como Vault Enumeration
// aunque la llamada sea inalcanzable. Esta tabla no lee el vault y es lo que main.ts necesita.

/** Un bloque y sus nombres. `motor` es el identificador interno; el renombrado fue solo de cara al usuario. */
export interface RenombreBloque {
  readonly viejo: string;
  readonly nuevo: string;
  readonly motor: string;
}

export const RENOMBRES: readonly RenombreBloque[] = [
  { viejo: "obs-graph", nuevo: "_graph", motor: "graph" },
  { viejo: "obs-system", nuevo: "_system", motor: "system" },
  { viejo: "obs-derivate", nuevo: "_derivate", motor: "derivate" },
  { viejo: "obs-integral", nuevo: "_integral", motor: "integral" },
  { viejo: "obs-trig", nuevo: "_trig", motor: "trig" },
  { viejo: "obs-vector", nuevo: "_vector", motor: "vector" },
];

/**
 * Los nombres bajo los que responde un bloque: solo el nuevo, `obs-*` ya no se registra.
 * Devuelve una lista porque `registrarBloque` la recorre: admitir un alias es tocar solo esto.
 * El nombre viejo sigue en la tabla para poder reconocer una nota antigua.
 */
export function nombresDe(viejo: string): readonly string[] {
  const fila = RENOMBRES.find((r) => r.viejo === viejo);
  return fila ? [fila.nuevo] : [viejo];
}
