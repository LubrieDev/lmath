import type { EstiloLinea } from "../engine/parsing/estiloLinea";

export type Vec3 = readonly [number, number, number];
export type Rango = readonly [number, number];
export type Caja = readonly [Rango, Rango, Rango];
export type Eje = 0 | 1 | 2;
export type Componentes = readonly [string, string, string];

export const NOMBRES_EJE = ["x", "y", "z"] as const;

interface Comun {
  readonly linea: string;
  readonly estilo: EstiloLinea | null;
  /** Tramo de cada eje al que se limita el objeto (`{x \geq 0}`); infinito si no se escribe. */
  readonly recorte: Caja;
  /** Las demás condiciones, como expresiones en `x`, `y`, `z` que no pueden ser negativas. */
  readonly condiciones: readonly string[];
  /** De dónde sale si se escribió en cilíndricas o en esféricas. */
  readonly coordenadas?: Coordenadas;
}

export const SISTEMAS = ["cilindricas", "esfericas"] as const;
export interface Coordenadas {
  readonly sistema: typeof SISTEMAS[number];
  /** Los dos lados de la ecuación, con `phi` escrita `polar`. */
  readonly lados: readonly [string, string];
}

/** `nombre` es nulo si las coordenadas se escribieron sin declarar el punto. */
export interface Punto3D { readonly nombre: string | null; readonly en: Vec3; readonly escrito: Componentes }

/** Cómo se dio un plano que no viene de su ecuación. */
export type OrigenPlano =
  | { readonly clase: "puntos"; readonly puntos: readonly [Punto3D, Punto3D, Punto3D] }
  | { readonly clase: "normal"; readonly punto: Punto3D; readonly normal: Componentes }
  | { readonly clase: "direcciones"; readonly punto: Punto3D; readonly direcciones: readonly [Componentes, Componentes] };

export const REGULARES = ["tetraedro", "cubo", "octaedro", "dodecaedro", "icosaedro"] as const;
export type Regular = typeof REGULARES[number];
export const SOLIDOS = ["esfera", "cilindro", "cono", "tronco", "prisma", "piramide", "caja", ...REGULARES] as const;
export type NombreSolido = typeof SOLIDOS[number];
/** Las longitudes se guardan escritas, para poder calcular con ellas sin perder exactitud. */
export type Cuerpo3D =
  | { readonly clase: "esfera"; readonly centro: Punto3D; readonly radio: string | null; readonly por: Punto3D | null }
  | { readonly clase: "cilindro" | "cono" | "tronco"; readonly desde: Punto3D; readonly hasta: Punto3D; readonly radios: readonly [string, string]; readonly alto: string | null }
  | { readonly clase: "prisma"; readonly base: readonly Punto3D[]; readonly tapa: readonly Punto3D[]; readonly alto: string | null }
  | { readonly clase: "piramide"; readonly base: readonly Punto3D[]; readonly cima: Punto3D; readonly alto: string | null }
  /** `corte`: a qué parte de la altura de la pirámide queda la base menor. */
  | { readonly clase: "troncoPiramide"; readonly base: readonly Punto3D[]; readonly cima: Punto3D; readonly tapa: readonly Punto3D[]; readonly corte: string }
  | { readonly clase: "regular"; readonly figura: Regular; readonly centro: Punto3D; readonly arista: string }
  | Barrido;

/**
 * Un cuerpo dado por los límites de una integral: cada variable corre entre dos expresiones en las
 * anteriores, y `cambio` lleva las tres a `x`, `y`, `z`.
 */
export interface Barrido {
  readonly clase: "barrido";
  readonly variables: Componentes;
  readonly tramos: readonly (readonly [string, string])[];
  readonly cambio: Componentes;
  readonly calculo: Calculo;
}
export type Calculo =
  /** `cambiado` es el integrando en las variables del cuerpo, sin el jacobiano. */
  | { readonly clase: "integral"; readonly integrando: string; readonly cambiado: string; readonly jacobiano: string; readonly sistema: "cartesianas" | "cilindricas" | "esfericas"; readonly condiciones: readonly Desigualdad[]; readonly dimension: 2 | 3; readonly aproximado: boolean }
  /** El recinto entre dos funciones de `variable`, o entre una y el cero, alrededor de la recta `eje.letra = eje.valor`. */
  | { readonly clase: "revolucion"; readonly funciones: readonly [string, string]; readonly sola: boolean; readonly variable: "x" | "y"; readonly rango: readonly [string, string]; readonly eje: { readonly letra: "x" | "y"; readonly valor: string } };
/** `a ≤ b ≤ c` partida en sus lados, ya normalizados, y el sentido de cada signo. */
export interface Desigualdad { readonly lados: readonly string[]; readonly signos: readonly ("le" | "ge")[] }

export type Objeto3D =
  | Comun & { readonly tipo: "superficie"; readonly eje: Eje; readonly expr: string }
  | Comun & { readonly tipo: "implicita"; readonly expr: string; readonly plano?: OrigenPlano; readonly nombre?: string | null }
  /** Las condiciones de todas las líneas de un bloque se cumplen a la vez: juntas encierran un solo cuerpo. */
  | Comun & { readonly tipo: "region" }
  | Comun & { readonly tipo: "cuerpo"; readonly cuerpo: Cuerpo3D }
  /** `en + s·direccion` con `s` en `tramo`, que puede ser infinito. */
  | Comun & { readonly tipo: "recta"; readonly nombre: string | null; readonly en: Vec3; readonly direccion: Vec3; readonly tramo: Rango; readonly escrito: readonly [Componentes, Componentes]; readonly extremos: readonly [Punto3D, Punto3D] | null }
  /** Un rango infinito se cierra con la caja del dibujo. */
  | Comun & { readonly tipo: "parametrica"; readonly componentes: Componentes; readonly parametros: readonly [string, string]; readonly rangos: readonly [Rango, Rango] }
  | Comun & { readonly tipo: "curva"; readonly componentes: Componentes; readonly parametro: string; readonly rango: Rango }
  | Comun & { readonly tipo: "campo"; readonly nombre: string | null; readonly componentes: Componentes }
  | Comun & { readonly tipo: "punto"; readonly nombre: string | null; readonly en: Vec3; readonly escrito: Componentes }
  | Comun & { readonly tipo: "vector"; readonly nombre: string | null; readonly desde: Vec3; readonly hasta: Vec3; readonly escrito: readonly [Componentes, Componentes] };

export const ASPECTOS = ["height", "contours", "floor", "intersections"] as const;
/** Lo que piden `show:` y `hide:`: color por altura, curvas de nivel en la superficie y en el suelo, y dónde se cortan los objetos. */
export type Aspecto = typeof ASPECTOS[number];

/** `tangent: a, b` toca la superficie en todos los puntos que estén sobre `(a, b)`; con tres números, en ese. `normal:` pide solo la recta. */
export interface Tangente3D { readonly en: readonly number[]; readonly escrito: readonly string[]; readonly estilo: EstiloLinea | null; readonly normal?: true }

/** `gradient: a, b` en el punto de la superficie sobre `(a, b)`; `direccion`, si se pide también la derivada hacia ella. */
export interface Gradiente3D { readonly en: readonly [number, number]; readonly escrito: readonly [string, string]; readonly direccion: { readonly en: readonly [number, number]; readonly escrito: readonly [string, string] } | null; readonly estilo: EstiloLinea | null }
/** `constraint: g = c`: los extremos de la superficie sobre esa curva. `expr` es `g - c`. */
export interface Ligadura3D { readonly expr: string; readonly lados: readonly [string, string]; readonly estilo: EstiloLinea | null }
/** `frame: t`: los tres vectores que acompañan a la curva en ese punto. */
export interface Triedro3D { readonly en: number; readonly escrito: string; readonly estilo: EstiloLinea | null }

/** `distance A, r`: los lugares de los dos objetos en la escena. */
export interface Distancia3D { readonly entre: readonly [number, number]; readonly estilo: EstiloLinea | null }

export const MOTIVOS = ["punto", "plano", "medida", "nombre", "limites", "vacia", "eje", "superficie", "curva"] as const;
/**
 * Por qué no vale una orden bien escrita: usa un punto o un nombre sin declarar, sus puntos no forman la figura, una medida no es positiva,
 * no hay forma de poner los límites de su región, sus condiciones no encierran nada, el eje de giro la atraviesa, o le falta la superficie o la curva de la que habla.
 */
export type Motivo3D = typeof MOTIVOS[number];

export interface Escena3D {
  readonly objetos: readonly Objeto3D[];
  readonly tangentes: readonly Tangente3D[];
  readonly distancias: readonly Distancia3D[];
  readonly gradientes: readonly Gradiente3D[];
  readonly ligaduras: readonly Ligadura3D[];
  readonly triedros: readonly Triedro3D[];
  readonly aspecto: ReadonlySet<Aspecto>;
  readonly ilegible: string | null;
  readonly motivo: Motivo3D | null;
}

export interface Malla {
  readonly posiciones: Float32Array;
  readonly normales: Float32Array;
  readonly uv: Float32Array;
  readonly indices: Uint32Array;
}
