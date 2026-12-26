import {
  agrupar, cifra, conCoeficiente, deFraccion, entero, entre, exactoLatex, menos, por, raiz, seAnula, seEscribe, soloFraccion, sumandos, sumarTodos, type Numero,
} from "./numero";

export type Terna = readonly [Numero, Numero, Numero];
export const terna = (f: (i: 0 | 1 | 2) => Numero): Terna => [f(0), f(1), f(2)];
export const deEnteros = (a: number, b: number, c: number): Terna => [entero(a), entero(b), entero(c)];
export const ORIGEN = deEnteros(0, 0, 0);

export const restaV = (a: Terna, b: Terna): Terna => terna((i) => menos(a[i], b[i]));
export const escalarV = (a: Terna, k: Numero): Terna => terna((i) => por(a[i], k));
export const productoEscalar = (a: Terna, b: Terna): Numero => sumarTodos(a.map((v, i) => por(v, b[i])));
export const productoCruz = (a: Terna, b: Terna): Terna => terna((i) => {
  const j = (i + 1) % 3, k = (i + 2) % 3;
  return menos(por(a[j], b[k]), por(a[k], b[j]));
});
export const modulo = (a: Terna): Numero => raiz(productoEscalar(a, a));
export const esNuloV = (a: Terna): boolean => a.every(seAnula);

const mcd = (a: bigint, b: bigint): bigint => b === 0n ? (a < 0n ? -a : a) : mcd(b, a % b);
/** La misma dirección con enteros sin factor común; si no es racional, con un 1 en su primera componente. */
export function direccionSimple(a: Terna): Terna {
  const f = a.map((v) => v.x && soloFraccion(v.x)), primero = a.find((v) => !seAnula(v));
  if (!primero) return a;
  if (f.some((r) => !r)) { const s = terna((i) => entre(a[i], primero)); return s.every((v) => v.x) ? s : a; }
  const m = f.reduce((k, r) => k / mcd(k, r!.d) * r!.d, 1n), g = f.reduce((k, r) => mcd(k, r!.n * (m / r!.d)), 0n) * (primero.n < 0 ? -1n : 1n);
  return terna((i) => { const r = f[i]!, x = deFraccion({ n: r.n * (m / r.d) / g, d: 1n }); return { n: Number(r.n * (m / r.d) / g), x }; });
}

const entreParentesis = (s: string): string => s.startsWith("-") || /[+-]/.test(s.replace(/\{[^{}]*\}/g, "")) ? `\\left(${s}\\right)` : s;
/** `2\cdot 1+(-1)\cdot 2+2\cdot 3`. */
export const escalarDesarrollado = (a: Terna, b: Terna): string => a.map((v, i) => `${entreParentesis(cifra(v))}\\cdot ${entreParentesis(cifra(b[i]))}`).join("+");
/** `\sqrt{1^2+(-2)^2+3^2}`. */
export const moduloDesarrollado = (a: Terna): string => `\\sqrt{${a.map((v) => { const s = cifra(v); return `${/^(\d+|\\pi )$/.test(s) ? s : `\\left(${s}\\right)`}^{2}`; }).join("+")}}`;
export const determinanteLatex = (a: Terna, b: Terna): string =>
  `\\begin{vmatrix}\\mathbf{i}&\\mathbf{j}&\\mathbf{k}\\\\ ${a.map(cifra).join("&")}\\\\ ${b.map(cifra).join("&")}\\end{vmatrix}`;

/** `x=1+2t,\ y=3`. */
export const rectaLatex = (p: Terna, d: Terna): string => {
  const aprox = [...p, ...d].every(seEscribe) ? "=" : "\\approx ";
  return ["x", "y", "z"].map((v, i) => `${v}${aprox}${sumandos([...(seAnula(p[i]) ? [] : [cifra(p[i])]), ...(seAnula(d[i]) ? [] : [conCoeficiente(d[i], "t")])])}`).join(",\\;");
};
/** `x-1` como base de una potencia; `x` si no se desplaza. */
export const desplazada = (v: string, h: Numero): string => seAnula(h) ? v : agrupar(sumandos([v, cifra(menos(entero(0), h))]));
export const escribible = (a: Terna): boolean => a.every((v) => exactoLatex(v.x) !== null);
