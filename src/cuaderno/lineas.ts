import { leer } from "../expresiones/arbol";

/** En el orden en que se ofrecen. */
export const ACCIONES = [
  "simplificar", "factorizar", "factorizarReales", "factorizarComplejos", "desarrollar", "juntar", "separar", "cuadrado",
  "senosYCosenos", "abrirAngulos", "aSuma", "aProducto", "separarLogaritmos", "juntarLogaritmos", "resolver", "demostrar",
] as const;
export type Accion = typeof ACCIONES[number];
/** Lo que se escribe en la nota, en inglés como en los demás bloques. */
export const PALABRAS: Readonly<Record<Accion, string>> = {
  simplificar: "simplify", factorizar: "factor", factorizarReales: "factor real", factorizarComplejos: "factor complex", desarrollar: "expand",
  juntar: "together", separar: "apart", cuadrado: "square", senosYCosenos: "sincos", abrirAngulos: "trigexpand", aSuma: "tosum", aProducto: "toproduct",
  separarLogaritmos: "logexpand", juntarLogaritmos: "logcombine", resolver: "solve", demostrar: "prove",
};
const POR_PALABRA = new Map(ACCIONES.map((a) => [PALABRAS[a], a] as const));
const CON_LETRA: ReadonlySet<Accion> = new Set(["resolver", "separar", "cuadrado"]);

export interface Linea {
  readonly accion: Accion | null;
  /** La letra como la escribió el usuario: `\theta`. */
  readonly letra: string | null;
  readonly tex: string;
  readonly restricciones: readonly string[];
}
export type FallaLectura = { readonly tipo: "desconocida"; readonly palabra: string } | { readonly tipo: "letra"; readonly palabra: string } | { readonly tipo: "sinExpresion" };

const RELACION = /[<>≤≥≠]|!=|\\(?:leq?|geq?|lt|gt|neq?)(?![a-zA-Z])/;
/** Las comas de fuera de los paréntesis. */
function porComas(s: string): string[] {
  const partes = [""];
  let hondo = 0;
  for (const c of s) {
    if ("({[".includes(c)) hondo++; else if (")}]".includes(c)) hondo--;
    if (c === "," && hondo === 0) partes.push(""); else partes[partes.length - 1] += c;
  }
  return partes;
}
/** El nombre con el que el álgebra conoce una letra escrita: `\theta` es `theta`. */
export function nombreLetra(tex: string): string | null {
  try { const { e } = leer(tex); return e.t === "sim" ? e.s : null; } catch { return null; }
}

const CLAVE = /^\s*([a-zA-Z]{2,})(?:\s+([^:\s]+))?\s*:(.*)$/;
export function leerLinea(texto: string): Linea | FallaLectura {
  const m = CLAVE.exec(texto);
  let accion: Accion | null = null, letra: string | null = null, cuerpo = texto;
  if (m) {
    const palabra = m[1].toLowerCase(), segunda = m[2] ?? null, doble = segunda && POR_PALABRA.get(`${palabra} ${segunda.toLowerCase()}`);
    accion = doble || POR_PALABRA.get(palabra) || null;
    if (!accion) return { tipo: "desconocida", palabra: m[1] };
    if (segunda && !doble) {
      if (!CON_LETRA.has(accion) || nombreLetra(segunda) === null) return { tipo: "letra", palabra: segunda };
      letra = segunda;
    }
    cuerpo = m[3];
  }
  const partes = porComas(cuerpo.trim()), restricciones: string[] = [];
  while (partes.length > 1 && RELACION.test(partes[partes.length - 1])) restricciones.unshift(partes.pop()!.trim());
  const tex = partes.join(",").trim();
  return tex ? { accion, letra, tex, restricciones } : { tipo: "sinExpresion" };
}
export const esFalla = (l: Linea | FallaLectura): l is FallaLectura => "tipo" in l;

export interface Renglon { readonly texto: string; readonly fila: number }
export const renglones = (source: string): readonly Renglon[] =>
  source.split(/\r?\n/).map((l, fila) => ({ texto: l.trim(), fila })).filter((r) => r.texto && !r.texto.startsWith("%"));

/** La misma línea con otra acción. Las que LMath elige solo no se escriben. */
export function conAccion(texto: string, accion: Accion, letra: string | null, implicita: boolean): string {
  const sangria = /^\s*/.exec(texto)![0], m = CLAVE.exec(texto), cuerpo = (m ? m[3] : texto).trim();
  return implicita ? sangria + cuerpo : `${sangria}${PALABRAS[accion]}${letra ? ` ${letra}` : ""}: ${cuerpo}`;
}
export function cambiarFila(source: string, fila: number, nueva: string): string {
  const salto = /\r\n/.test(source) ? "\r\n" : "\n", lineas = source.split(/\r?\n/);
  lineas[fila] = nueva;
  return lineas.join(salto);
}
