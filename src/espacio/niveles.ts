import { compilar3D, type Funcion3 } from "./compilar";
import { NOMBRES_EJE, type Objeto3D } from "./contratos";
import { EJES_DE } from "./mallas";

export type Superficie = Extract<Objeto3D, { tipo: "superficie" }>;
export type ConNivel = Extract<Objeto3D, { tipo: "superficie" | "implicita" }>;
export const conNivel = (o: Objeto3D): o is ConNivel => o.tipo === "superficie" || o.tipo === "implicita";

export const funcionDe = (expr: string): Funcion3 => compilar3D(expr, NOMBRES_EJE)!;

export function alturaDe(o: Superficie): (a: number, b: number) => number {
  const f = funcionDe(o.expr);
  return o.eje === 2 ? (a, b) => f(a, b, 0) : o.eje === 1 ? (a, b) => f(a, 0, b) : (a, b) => f(0, a, b);
}

/** La superficie como `F = 0`; una despejada crece hacia su eje. */
export function nivel(o: ConNivel): Funcion3 {
  if (o.tipo === "implicita") return funcionDe(o.expr);
  const f = alturaDe(o), [a, b] = EJES_DE[o.eje];
  return (x, y, z) => { const p = [x, y, z]; return p[o.eje] - f(p[a], p[b]); };
}
