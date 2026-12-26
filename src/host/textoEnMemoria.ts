/** Un texto que no es una nota, pero donde los bloques escriben igual: los ejemplos de la guía. */
export interface TextoEnMemoria { leer(): string; escribir(texto: string): void }
const enMemoria = new Map<string, TextoEnMemoria>();
export const esTextoEnMemoria = (ruta: string): boolean => enMemoria.has(ruta);
export function abrirTextoEnMemoria(ruta: string, texto: TextoEnMemoria): () => void {
  enMemoria.set(ruta, texto);
  return () => { if (enMemoria.get(ruta) === texto) enMemoria.delete(ruta); };
}

export const textoEnMemoria = (ruta: string): TextoEnMemoria | undefined => enMemoria.get(ruta);
