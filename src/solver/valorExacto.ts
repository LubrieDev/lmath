import { type Racional, rac } from "../math/racional";

/** Forma cerrada de un valor calculado: `p/q` por una constante conocida, o solo su decimal. */
export interface ValorCerrado { readonly valor: number; readonly tex: string | null }

const CONSTANTES: ReadonlyArray<readonly [number, string]> = [
  [Math.PI, "\\pi"], [Math.PI ** 2, "\\pi^{2}"], [Math.PI ** 3, "\\pi^{3}"], [Math.PI ** 4, "\\pi^{4}"], [Math.E, "e"], [Math.E ** 2, "e^{2}"],
  [Math.LN2, "\\ln 2"], [Math.log(3), "\\ln 3"], [Math.log(5), "\\ln 5"],
  [Math.SQRT2, "\\sqrt{2}"], [Math.sqrt(3), "\\sqrt{3}"], [Math.sqrt(5), "\\sqrt{5}"],
  [Math.sqrt(Math.PI), "\\sqrt{\\pi}"],
];
const INVERSAS: ReadonlyArray<readonly [number, string]> = [
  [1 / Math.PI, "\\pi"], [1 / Math.E, "e"], [Math.exp(-2), "e^{2}"], [Math.exp(-0.5), "\\sqrt{e}"], [1 / Math.LN2, "\\ln 2"],
];

const TOLERANCIA = 2e-13;

/** `p/q` con q ≤ `maximo` si `v` lo es salvo redondeo. */
export function racionalCercano(v: number, maximo = 1000): Racional | null {
  if (!Number.isFinite(v) || Math.abs(v) > 1e12) return null;
  let h = [1, Math.floor(v)], k = [0, 1], x = v;
  for (let i = 0; i < 24; i++) {
    const p = h[1], q = k[1];
    if (q > maximo) return null;
    if (Math.abs(v - p / q) <= TOLERANCIA * Math.max(Math.abs(v), v === 0 ? 1 : 0)) return rac(BigInt(p), BigInt(q));
    const resto = x - Math.floor(x);
    if (resto === 0) return null;
    x = 1 / resto;
    const a = Math.floor(x);
    h = [h[1], a * h[1] + h[0]]; k = [k[1], a * k[1] + k[0]];
    if (!Number.isSafeInteger(h[1]) || !Number.isSafeInteger(k[1])) return null;
  }
  return null;
}

export function racionalLatex({ n, d }: Racional): string {
  if (d === 1n) return String(n);
  return `${n < 0n ? "-" : ""}\\frac{${n < 0n ? -n : n}}{${d}}`;
}

/** `(p/q)·c`, o `(p/q)/c` si `abajo`. */
export function multiploLatex({ n, d }: Racional, c: string, abajo = false): string {
  const signo = n < 0n ? "-" : "", m = n < 0n ? -n : n;
  const separar = c.startsWith("\\ln") || c.startsWith("\\zeta") ? "\\," : "";
  const uno = abajo ? "1" : c;
  const arriba = abajo ? String(m) : m === 1n ? uno : `${m}${separar}${c}`;
  const debajo = abajo ? (d === 1n ? c : `${d}${separar}${c}`) : d === 1n ? "" : String(d);
  return debajo === "" ? `${signo}${arriba}` : `${signo}\\frac{${arriba}}{${debajo}}`;
}

export function reconocerValor(v: number): ValorCerrado {
  const r = racionalCercano(v);
  if (r) return { valor: v, tex: racionalLatex(r) };
  for (const [c, tex] of CONSTANTES) {
    const m = racionalCercano(v / c);
    if (m) return { valor: v, tex: multiploLatex(m, tex) };
  }
  for (const [c, tex] of INVERSAS) {
    const m = racionalCercano(v / c);
    if (m) return { valor: v, tex: multiploLatex(m, tex, true) };
  }
  return { valor: v, tex: null };
}

/** Decimal de seis cifras significativas, con las potencias de diez escritas como tales. */
export function decimalLatex(v: number): string {
  if (!Number.isFinite(v)) return v > 0 ? "\\infty" : "-\\infty";
  const [mantisa, exponente] = String(Number(v.toPrecision(6))).split("e");
  return exponente ? `${mantisa}\\cdot 10^{${Number(exponente)}}` : mantisa;
}

/** `= π/4 ≈ 0.785398`: la forma cerrada si la hay, y el decimal cuando dice algo más. */
export function igualdadLatex({ valor, tex }: ValorCerrado): string {
  if (tex === null) return `\\approx ${decimalLatex(valor)}`;
  return /^-?\d+$|^-?\\frac\{\d+\}\{\d+\}$/.test(tex) ? `= ${tex}` : `= ${tex} \\approx ${decimalLatex(valor)}`;
}

export const valorLatex = ({ valor, tex }: ValorCerrado): string => tex ?? decimalLatex(valor);
