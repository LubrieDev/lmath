import type { CampoEscalar, Rama } from "../contracts";
import type { Recorte, Sobra } from "../providers/ProveedorRecortado";
import type { RestriccionDominio } from "../parsing/restriccionDominio";
import type { Predicado } from "../scene/region";

const VECINOS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const, MARGEN = 1e-9, NULO = 1e-6, MUESTRAS = 24;

/** En una solución, el valor es mucho menor que a unos píxeles; en un polo es mayor, aunque también cambie de signo. */
const noVale = (F: CampoEscalar, radio: number, parte: number): Sobra => (x, y, dx, dy) => {
  const mx = MARGEN * Math.max(1, Math.abs(x)), my = MARGEN * Math.max(1, Math.abs(y));
  // Sobre el borde del dominio, el redondeo puede dejar el punto fuera.
  const aqui = Math.min(...[[0, 0], ...VECINOS].map(([a, b]) => Math.abs(F.eval(x + a * mx, y + b * my))).filter((v) => !Number.isNaN(v)));
  if (aqui <= 1e-12) return false;
  if (!Number.isFinite(aqui)) return true;
  const lejos = VECINOS.map(([a, b]) => Math.abs(F.eval(x + a * radio * dx, y + b * radio * dy))).filter((v) => !Number.isNaN(v));
  return lejos.length > 0 && aqui > parte * Math.max(...lejos);
};

/**
 * Entre dos vecinos con distinto signo hay un cero o un polo: partiendo el tramo, el valor baja hasta cero o crece sin fin.
 */
export const enUnPolo = (F: CampoEscalar, radio: number): Sobra => (x, y, dx, dy) => {
  let polo = false;
  for (const [a, b] of [[radio * dx, 0], [0, radio * dy]]) {
    let p = -1, q = 1, fp = F.eval(x - a, y - b), fq = F.eval(x + a, y + b);
    if (!(fp * fq < 0)) continue;
    const alto = Math.max(Math.abs(fp), Math.abs(fq)), bajo = Math.min(Math.abs(fp), Math.abs(fq));
    for (let k = 0; k < 40; k++) {
      const m = (p + q) / 2, v = F.eval(x + m * a, y + m * b);
      if (Math.abs(v) <= bajo * 1e-2) return false;
      if (!(Math.abs(v) <= alto * 50)) break;
      if (v * fp > 0) { p = m; fp = v; } else { q = m; fq = v; }
    }
    polo = true;
  }
  return polo;
};

/** Una pieza de la ecuación, recortada a donde la ecuación escrita se cumple. */
export const contraLaEscrita = (F: CampoEscalar, nulos: readonly ((x: number, y: number) => number)[]): Recorte => ({
  sobra: noVale(F, 1, 0.1),
  sobraRama: (r) => nulos.some((nulo) => enTodaLaRama(r, (x, y) => Math.abs(nulo(x, y)) < NULO)),
  fino: true,
});

export const fueraDeZona = (enZona: Predicado): Recorte => ({
  sobra: (x, y, dx, dy) => enZona(x, y) || VECINOS.some(([a, b]) => enZona(x + a * dx, y + b * dy)),
  fino: true,
});

/** `x = 0` con `x > 0`: la recta entera es el borde que no entra. */
export function bordeExcluido(r: RestriccionDominio | null): Recorte | null {
  if (!r || (r.variable !== "x" && r.variable !== "y")) return null;
  const eje = r.variable === "x" ? 0 : 1, cotas = r.estrictas.filter(Number.isFinite);
  if (!cotas.length) return null;
  return { sobraRama: (rama) => cotas.some((c) => enTodaLaRama(rama, (x, y) => Math.abs((eje ? y : x) - c) <= 1e-9 * Math.max(1, Math.abs(c)))) };
}

function enTodaLaRama(r: Rama, cumple: Predicado): boolean {
  const n = r.puntos.length / 2, paso = Math.max(1, Math.floor(n / MUESTRAS));
  for (let i = 0; i < n; i += paso) if (!cumple(r.puntos[2 * i], r.puntos[2 * i + 1])) return false;
  return n > 0;
}
