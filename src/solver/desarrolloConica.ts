import { coordenadaLatex, medidaLatex } from "../geometria/medidaLatex";
import { cifra, enLineas } from "../geometria/desarrollo";
import { absoluto, entero, entre, esNulo, mas, menos, por, surdoLatex, type Valor } from "../geometria/surdo";
import type { Coeficientes, Conica, Par, RectaConica } from "./conica";
import { rectaLatex } from "./tangente";

const DOS = entero(2);
const esUno = (v: Valor): boolean => cifra(v) === "1";
const simple = (s: string): boolean => /^\d+(\.\d+)?$/.test(s);

export const puntoLatex = ({ x, y }: Par): string => `\\left(${coordenadaLatex(x)},\\ ${coordenadaLatex(y)}\\right)`;

const cerrado = (v: Valor) => ({ valor: v.n, tex: surdoLatex(v) });

export function rectaConicaLatex({ en, dir }: RectaConica): string {
  if (Math.abs(dir.x.n) < 1e-12) return `x = ${cifra(en.x)}`;
  const m = entre(dir.y, dir.x);
  return `y = ${rectaLatex(cerrado(m), cerrado(menos(en.y, por(m, en.x))))}`;
}

/** `(x - 2)`, o `x` a secas si no hay nada que restar. */
const corrido = (l: string, k: Valor): string => esNulo(k) ? l : `\\left(${l}${k.n > 0 ? "-" : "+"}${cifra(absoluto(k))}\\right)`;
const sobre = (arriba: string, abajo: Valor): string => esUno(abajo) ? arriba : `\\frac{${arriba}}{${cifra(abajo)}}`;
const vertical = (c: Conica): boolean => Math.abs(c.eje.x.n) < 1e-12;
const ejes = (c: Conica): { readonly focal: string; readonly otro: string } => {
  if (c.girada) return { focal: "x'", otro: "y'" };
  const x = corrido("x", c.en.x), y = corrido("y", c.en.y);
  return vertical(c) ? { focal: y, otro: x } : { focal: x, otro: y };
};
const alCuadrado = (s: string): string => s.endsWith("'") ? `${s}^{\\,2}` : `${s}^2`;

/** La ecuación canónica; si la cónica está girada, en los ejes `x'`, `y'` que pasan por su centro. */
export function canonicaLatex(c: Conica): string {
  const { focal, otro } = ejes(c);
  if (c.clase === "circunferencia") return `${alCuadrado(focal)}+${alCuadrado(otro)}=${cifra(c.a2)}`;
  if (c.clase === "parabola") {
    const haciaAtras = !c.girada && c.eje.x.n + c.eje.y.n < 0, k = cifra(c.ladoRecto);
    return `${alCuadrado(otro)}=${haciaAtras ? "-" : ""}${k === "1" ? "" : simple(k) || !/[+-]/.test(k) ? k : `\\left(${k}\\right)`}${focal}`;
  }
  const F = sobre(alCuadrado(focal), c.a2), O = sobre(alCuadrado(otro), c.b2);
  return c.clase === "hiperbola" ? `${F}-${O}=1` : vertical(c) ? `${O}+${F}=1` : `${F}+${O}=1`;
}

/** `3x^2 - 2xy + …`, sin los términos nulos. */
function sumaLatex(terminos: readonly (readonly [Valor, string])[]): string {
  const s = terminos.filter(([k]) => !esNulo(k)).map(([k, cola]) => {
    const n = cifra(absoluto(k));
    return `${k.n < 0 ? "-" : "+"}${cola && n === "1" ? "" : n}${cola}`;
  }).join("");
  return s.replace(/^\+/, "") || "0";
}
export const generalLatex = ([A, B, C, D, E, F]: Coeficientes): string =>
  `${sumaLatex([[A, "x^2"], [B, "xy"], [C, "y^2"], [D, "x"], [E, "y"], [F, ""]])}=0`;

/** De la ecuación general a la canónica completando cuadrados; vacío si ya venía completa. */
function completar(c: Conica): string[] {
  const [A, , C, D, E, F] = c.coeficientes, cero = entero(0);
  const mitad = (K: Valor, L: Valor): Valor => entre(L, por(DOS, K));
  const grupo = (K: Valor, L: Valor, l: string, extra: boolean): readonly (readonly [Valor, string])[] => {
    if (esNulo(K)) return esNulo(L) ? [] : [[L, l]];
    if (esNulo(L)) return [[K, `${l}^2`]];
    const h = mitad(K, L);
    return [[K, `\\left(${sumaLatex([[entero(1), `${l}^2`], [entre(L, K), l], ...(extra ? [[por(h, h), ""] as const] : [])])}\\right)`]];
  };
  const cuadradoDe = (K: Valor, L: Valor, l: string): readonly (readonly [Valor, string])[] =>
    esNulo(K) ? esNulo(L) ? [] : [[L, l]] : [[K, `${corrido(l, menos(cero, mitad(K, L)))}^2`]];
  const anadido = (K: Valor, L: Valor): Valor => esNulo(K) ? cero : por(K, por(mitad(K, L), mitad(K, L)));
  const derecha = menos(cero, F), extras = [anadido(A, D), anadido(C, E)].filter((v) => !esNulo(v));
  if (extras.length === 0) return [];
  const total = extras.reduce(mas, derecha);
  const lados = extras.map((v) => `${v.n < 0 ? "-" : "+"}${cifra(absoluto(v))}`).join("");
  const larga = !esNulo(A) && !esNulo(C) && !esNulo(D) && !esNulo(E);
  const igualada = (izq: string, der: string): string => larga ? `&${izq}\\\\&\\quad=${der}` : `${izq}&=${der}`;
  return [
    `${sumaLatex([...grupo(A, D, "x", false), ...grupo(C, E, "y", false)])}§${cifra(derecha)}`,
    `${sumaLatex([...grupo(A, D, "x", true), ...grupo(C, E, "y", true)])}§${esNulo(derecha) ? lados.replace(/^\+/, "") : cifra(derecha) + lados}`,
    `${sumaLatex([...cuadradoDe(A, D, "x"), ...cuadradoDe(C, E, "y")])}§${cifra(total)}`,
  ].map((l) => { const [izq, der] = l.split("§"); return igualada(izq, der); });
}

export const anguloDeGiro = ({ eje }: Conica): number => Math.atan2(eje.y.n, eje.x.n) * 180 / Math.PI;

export type ReglaConica = "cuadrados" | "giro" | "focos";
export interface PasoConica { readonly regla: ReglaConica; readonly tex: string }

export function pasosConica(c: Conica): readonly PasoConica[] {
  const pasos: PasoConica[] = [], [A, B, C] = c.coeficientes;
  if (c.girada) {
    const cot = entre(menos(A, C), B), grados = Number((((Math.atan2(B.n, A.n - C.n) * 90 / Math.PI) % 90 + 90) % 90).toFixed(4));
    pasos.push({ regla: "giro", tex: enLineas(
      `\\cot 2\\theta&=\\frac{A-C}{B}=${cifra(cot)}`,
      `\\theta&${Number.isInteger(grados) ? "=" : "\\approx "}${grados}^\\circ`) });
  } else {
    const lineas = completar(c), final = canonicaLatex(c);
    if (lineas.length) pasos.push({ regla: "cuadrados", tex: enLineas(...new Set([...lineas, lineas[0].startsWith("&") ? `&${final}` : final.replace("=", "&=")])) });
  }
  if (c.clase === "parabola") pasos.push({ regla: "focos", tex: enLineas(`4p&=${cifra(c.ladoRecto)}`, `p&=${cifra(c.c)}`) });
  else if (c.clase !== "circunferencia") {
    const signo = c.clase === "hiperbola" ? "+" : "-", c2 = c.clase === "hiperbola" ? mas(c.a2, c.b2) : menos(c.a2, c.b2);
    const igual = (v: Valor): string => { const s = medidaLatex(v); return s.startsWith("\\approx") ? s : `=${s}`; };
    const corta = [c.a2, c.b2].every((v) => simple(cifra(v)) || /^\\frac\{\d+\}\{\d+\}$/.test(cifra(v)));
    pasos.push({ regla: "focos", tex: enLineas(
      corta ? `c^2&=a^2${signo}b^2=${cifra(c.a2)}${signo}${cifra(c.b2)}${igual(c2)}` : `c^2&=a^2${signo}b^2${igual(c2)}`,
      `c&${igual(c.c)}`, `e&=\\frac{c}{a}${igual(c.e)}`) });
  }
  return pasos;
}
