type Tinta = readonly [number, number, number, number];
type Lab = readonly [number, number, number];

const aLineal = (v: number): number => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const deLineal = (v: number): number => v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;

function aOklab([r, g, b]: Tinta): Lab {
  const [R, G, B] = [r, g, b].map(aLineal);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function deOklab([L, a, b]: Lab, alfa: number): Tinta {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const canal = (v: number): number => Math.max(0, Math.min(1, deLineal(Math.max(0, v))));
  return [
    canal(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), canal(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    canal(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s), alfa,
  ];
}

/** El mismo tono con otra luz (`0..1`), otra viveza (en veces) y, si se pide, un giro del tono en radianes. */
export function matizar(t: Tinta, luz: number, viveza: number, giro = 0): Tinta {
  const [, a, b] = aOklab(t), c = Math.cos(giro), s = Math.sin(giro);
  return deOklab([luz, viveza * (c * a - s * b), viveza * (s * a + c * b)], t[3]);
}

export const luzDe = (t: Tinta): number => aOklab(t)[0];

/** Del fondo de los valles a las cimas: la luz crece siempre, así que también se ordena sin color. */
export const RAMPA_ALTURA: readonly Tinta[] = ([
  [0.40, 0.030, -0.110], [0.52, -0.035, -0.105], [0.64, -0.075, -0.025], [0.75, -0.060, 0.060], [0.84, 0.012, 0.105], [0.90, 0.045, 0.085],
] as const).map((c) => deOklab(c, 1));

export function tintaDeAltura(u: number): Tinta {
  const h = Math.max(0, Math.min(1, u)) * (RAMPA_ALTURA.length - 1), i = Math.min(RAMPA_ALTURA.length - 2, Math.floor(h)), k = h - i;
  const [a, b] = [RAMPA_ALTURA[i], RAMPA_ALTURA[i + 1]], v = (n: 0 | 1 | 2): number => a[n] + (b[n] - a[n]) * k;
  return [v(0), v(1), v(2), 1];
}
