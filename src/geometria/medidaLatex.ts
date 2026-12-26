import { desdeDecimal } from "../math/racional";
import { decimalLatex, racionalLatex } from "../solver/valorExacto";
import type { ConPi } from "./circulos";
import { esNulo, surdoLatex, type Valor } from "./surdo";

export const gradosLatex = (g: number): string => `${Number(g.toFixed(2))}^\\circ`;

/** Una medida: `5\sqrt{3} ≈ 8.66025`, `\frac{13}{2} = 6.5`, o solo el decimal. */
export function medidaLatex(v: Valor, conPi = false): string {
  const n = conPi ? v.n * Math.PI : v.n, tex = surdoLatex(v, conPi), decimal = decimalLatex(n);
  if (tex === null) return `\\approx ${decimal}`;
  if (/^-?\d+$/.test(tex)) return tex;
  if (conPi || !v.x || v.x.length !== 1 || v.x[0].r !== 1n) return `${tex} \\approx ${decimal}`;
  const { c } = v.x[0], leido = decimal.includes("cdot") ? null : desdeDecimal(decimal.replace("-", ""));
  const finito = leido !== null && leido.d === c.d && leido.n === (c.n < 0n ? -c.n : c.n);
  if (!finito) return `${tex} \\approx ${decimal}`;
  return c.d > 12n ? decimal : `${tex} = ${decimal}`;
}

export function conPiLatex({ pi, resto }: ConPi): string {
  if (resto.n === 0 || esNulo(resto)) return medidaLatex(pi, true);
  const a = surdoLatex(pi, true), b = surdoLatex(resto), decimal = decimalLatex(pi.n * Math.PI + resto.n);
  return a === null || b === null ? `\\approx ${decimal}` : `${a}${b.startsWith("-") ? "" : "+"}${b} \\approx ${decimal}`;
}

/** Una coordenada: el decimal si es corto, y si no su forma exacta. */
export function coordenadaLatex(v: Valor): string {
  const decimal = decimalLatex(v.n), unico = v.x && v.x.length === 1 && v.x[0].r === 1n ? v.x[0].c : null;
  if (unico && /^-?\d+(\.\d{1,4})?$/.test(decimal)) {
    const leido = desdeDecimal(decimal.replace("-", ""));
    if (leido && leido.d === unico.d) return decimal;
  }
  return unico && unico.d <= 99n ? racionalLatex(unico) : surdoLatex(v) ?? decimal;
}
