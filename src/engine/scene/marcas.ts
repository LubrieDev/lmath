/** Figuras en coordenadas del mundo que un bloque pone sobre el plano, además de sus curvas. */
export type Marca =
  | { readonly tipo: "vertical"; readonly x: number; readonly rol: number; readonly guiones?: readonly number[] }
  /** Una línea por varios puntos `x0,y0,x1,y1…`. */
  | { readonly tipo: "trazo"; readonly puntos: readonly number[]; readonly rol: number; readonly guiones: readonly number[] }
  | { readonly tipo: "horizontal"; readonly y: number; readonly rol: number }
  | { readonly tipo: "recta"; readonly x: number; readonly y: number; readonly pendiente: number;
      readonly rol: number; readonly grosorPx: number; readonly guiones: readonly number[]; readonly redondeado: boolean }
  | { readonly tipo: "punto"; readonly x: number; readonly y: number; readonly hueco: boolean; readonly rol: number }
  /** Un punto de una tabla: en el color del texto, para que no parezca de ninguna curva. */
  | { readonly tipo: "dato"; readonly x: number; readonly y: number }
  /** Un valor escrito sobre el plano; con `punto`, junto al punto que nombra. */
  | { readonly tipo: "etiqueta"; readonly x: number; readonly y: number; readonly texto: string;
      readonly lado: "arriba" | "abajo" | "centro" | "derecha"; readonly punto: boolean }
  | { readonly tipo: "tallo"; readonly x: number; readonly y: number; readonly rol: number }
  /** Vértices `x0,y0,x1,y1…`, con el tinte del signo de lo que mide. */
  | { readonly tipo: "poligono"; readonly puntos: readonly number[]; readonly positivo: boolean };
