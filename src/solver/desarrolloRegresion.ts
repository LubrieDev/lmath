// El paso a paso de un ajuste, como se hace a mano: sumas, coeficientes y R².

import { cifras, sumaLatex, texto, type Punto } from "./ajusteTrazo";
import { media, type Regresion } from "./regresion";

export type PasoRegresion = "logaritmos" | "sumas" | "coeficientes" | "normales" | "deshacer" | "bondad";

const n6 = (v: number): string => texto(cifras(v, 6));
const suma = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0);
/** `aligned` las pegaría a la derecha: aquí no hay un igual común al que alinearlas. */
const enLineas = (...lineas: string[]): string => `\\begin{array}{l}${lineas.join("\\\\[4pt]")}\\end{array}`;
const conSigno = (v: number): string => v < 0 ? `\\left(${n6(v)}\\right)` : n6(v);

export function pasosRegresion(r: Regresion, puntos: readonly Punto[]): { readonly regla: PasoRegresion; readonly tex: string }[] {
  const xs = puntos.map((p) => p[0]), ys = puntos.map((p) => p[1]), n = puntos.length;
  const pasos: { regla: PasoRegresion; tex: string }[] = [];
  const bondad = (tex: string): void => { if (r.r2 !== null) pasos.push({ regla: "bondad", tex }); };

  if (r.recta) {
    const { a, b, r: correlacion } = r.recta, signo = Math.sign(ys[0]);
    const enX = r.modelo === "power" || r.modelo === "logarithmic", enY = r.modelo === "power" || r.modelo === "exponential";
    const X = enX ? "X" : "x", Y = enY ? "Y" : "y";
    const us = enX ? xs.map(Math.log) : xs, vs = enY ? ys.map((y) => Math.log(y * signo)) : ys;
    if (enX || enY) pasos.push({ regla: "logaritmos", tex: enLineas(...[
      enX && enY ? "\\ln y = \\ln a + b \\ln x" : enY ? "\\ln y = \\ln a + x \\ln b" : "y = a + b \\ln x",
      [...(enX ? ["X = \\ln x"] : []), ...(enY ? [signo < 0 ? "Y = \\ln(-y)" : "Y = \\ln y"] : [])].join(",\\quad "),
    ]) });
    const sx = suma(us), sy = suma(vs), sxy = suma(us.map((u, i) => u * vs[i])), sxx = suma(us.map((u) => u * u));
    pasos.push({ regla: "sumas", tex: enLineas(...[
      `n = ${n},\\quad \\sum ${X} = ${n6(sx)}`,
      `\\sum ${Y} = ${n6(sy)},\\quad \\sum ${X}^2 = ${n6(sxx)}`,
      `\\sum ${X}${Y} = ${n6(sxy)}`,
    ]) });
    // m y c para no chocar con la a y la b del modelo, que aquí no siempre son las de la recta.
    pasos.push({ regla: "coeficientes", tex: enLineas(...[
      `m = \\frac{n\\sum ${X}${Y} - \\sum ${X} \\sum ${Y}}{n\\sum ${X}^2 - \\left(\\sum ${X}\\right)^2} = ${n6(b)}`,
      `c = \\bar{${Y}} - m\\,\\bar{${X}}`,
      `\\phantom{c} = ${n6(media(vs))} - ${conSigno(b)} \\cdot ${conSigno(media(us))}`,
      `\\phantom{c} = ${n6(a)}`,
      ...(r.modelo === "logarithmic" ? ["b = m,\\quad a = c"] : []),
    ].map((l) => `\\displaystyle ${l}`)) });
    if (enY) pasos.push({ regla: "deshacer", tex: enLineas(...[
      `a = ${signo < 0 ? "-" : ""}e^{c} = ${n6(r.coeficientes[0])}`, r.modelo === "power" ? `b = m = ${n6(b)}` : `b = e^{m} = ${n6(r.coeficientes[1])}`,
    ]) });
    bondad(enLineas(...[`r = ${n6(correlacion)}`, `R^2 = r^2 = ${n6(correlacion ** 2)}`]));
    return pasos;
  }

  if (r.modelo === "quadratic") {
    const S = (k: number): number => suma(xs.map((x) => x ** k)), T = (k: number): number => suma(xs.map((x, i) => x ** k * ys[i]));
    const fila = (k: number): string => `${sumaLatex([[S(k + 2), "a"], [S(k + 1), "b"], [k === 0 ? n : S(k), "c"]])} &= ${n6(T(k))}`;
    pasos.push({ regla: "normales", tex: `\\begin{aligned}${[2, 1, 0].map(fila).join("\\\\")}\\end{aligned}` });
    pasos.push({ regla: "coeficientes", tex: enLineas(...["a", "b", "c"].map((l, i) => `${l} = ${n6(r.coeficientes[i])}`)) });
  }
  const my = media(ys), sst = suma(ys.map((y) => (y - my) ** 2));
  bondad(enLineas(
    `\\displaystyle R^2 = 1 - \\frac{\\sum (y - \\hat{y})^2}{\\sum (y - \\bar{y})^2}`,
    `\\displaystyle \\phantom{R^2} = 1 - \\frac{${n6(r.sse)}}{${n6(sst)}}`, `\\phantom{R^2} = ${n6(r.r2 ?? 0)}`));
  return pasos;
}
