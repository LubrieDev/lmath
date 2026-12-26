// Ajuste de una tabla de puntos por mínimos cuadrados. La exponencial y la potencial se ajustan
// sobre los logaritmos, como hacen las calculadoras y las hojas de cálculo: con otro criterio el
// resultado sería defendible, pero no coincidiría con el del libro.

import { MODELOS, type Modelo } from "../engine/parsing/datos";
import { lineales, sumaLatex, texto, type Punto } from "./ajusteTrazo";

export type MotivoSinAjuste = "pocos" | "vertical" | "positivos" | "sinForma";

export interface Recta { readonly a: number; readonly b: number; readonly r: number }
export interface Regresion {
  readonly modelo: Modelo;
  /** Los coeficientes en el orden en que se leen en la fórmula. */
  readonly coeficientes: readonly number[];
  readonly f: (x: number) => number;
  /** El lado derecho con las cifras que hacen falta para que la curva no se mueva de su sitio. */
  readonly latex: string;
  /** `null` si todos los puntos tienen la misma altura. */
  readonly r2: number | null;
  /** La recta de la que sale el modelo: la propia o la de los logaritmos. */
  readonly recta: Recta | null;
  /** Suma de cuadrados de las distancias en vertical. */
  readonly sse: number;
}

export const PARAMETROS: Readonly<Record<Modelo, number>> = {
  linear: 2, quadratic: 3, cubic: 4, quartic: 5, exponential: 2, logarithmic: 2, power: 2, logistic: 3, sine: 4,
};
const GRADO: Partial<Record<Modelo, number>> = { linear: 1, quadratic: 2, cubic: 3, quartic: 4 };

const suma = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0);
export const media = (v: readonly number[]): number => suma(v) / v.length;

function recta(xs: readonly number[], ys: readonly number[]): Recta | null {
  const mx = media(xs), my = media(ys);
  const sxx = suma(xs.map((x) => (x - mx) ** 2)), syy = suma(ys.map((y) => (y - my) ** 2)), sxy = suma(xs.map((x, i) => (x - mx) * (ys[i] - my)));
  if (!(sxx > 0)) return null;
  return { a: my - (sxy / sxx) * mx, b: sxy / sxx, r: syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN };
}

/** Se resuelve en `u = (x − m)/s`: con años por abscisa, las potencias de x son casi proporcionales. */
function polinomio(xs: readonly number[], ys: readonly number[], grado: number): number[] | null {
  const m = media(xs), s = Math.max(...xs.map((x) => Math.abs(x - m))) || 1, us = xs.map((x) => (x - m) / s);
  const c = lineales(Array.from({ length: grado + 1 }, (_, k) => us.map((u) => u ** k)), ys, []);
  if (!c) return null;
  let enX = [0];
  for (let k = grado; k >= 0; k--) {
    const por = new Array<number>(enX.length + 1).fill(0);
    enX.forEach((v, i) => { por[i + 1] += v / s; por[i] -= (v * m) / s; });
    por[0] += c[k];
    enX = por;
  }
  return enX.slice(0, grado + 1).reverse();
}

interface Prueba { readonly t: readonly number[]; readonly c: readonly number[]; readonly sse: number }
type Base = (x: number, t: readonly number[]) => number[];

function probar(base: Base, xs: readonly number[], ys: readonly number[], t: readonly number[]): Prueba | null {
  const filas = xs.map((x) => base(x, t));
  if (!filas.every((f) => f.every(Number.isFinite))) return null;
  const c = lineales(filas[0].map((_, i) => filas.map((f) => f[i])), ys, []);
  return c && { t, c, sse: suma(filas.map((f, k) => (suma(f.map((v, i) => v * c[i])) - ys[k]) ** 2)) };
}

function afinar(base: Base, xs: readonly number[], ys: readonly number[], inicio: Prueba, pasos: readonly number[]): Prueba {
  let mejor = inicio;
  const paso = [...pasos];
  for (let vuelta = 0; vuelta < 400 && paso.some((p, i) => p > 1e-13 * (Math.abs(mejor.t[i]) || 1)); vuelta++) {
    let mejora = false;
    for (let i = 0; i < paso.length; i++) for (const signo of [1, -1]) {
      const s = probar(base, xs, ys, mejor.t.map((v, k) => k === i ? v + signo * paso[i] : v));
      if (s && s.sse < mejor.sse) { mejor = s; mejora = true; break; }
    }
    if (!mejora) for (let i = 0; i < paso.length; i++) paso[i] *= 0.5;
  }
  return mejor;
}

const LOGISTICA: Base = (x, [m, k]) => [1 / (1 + Math.exp(-k * (x - m)))];
const ONDA: Base = (x, [w]) => [Math.sin(w * x), Math.cos(w * x), 1];

function logistica(xs: readonly number[], ys: readonly number[]): number[] | null {
  const x0 = Math.min(...xs), W = Math.max(...xs) - x0;
  const semillas = Array.from({ length: 13 }, (_, i) => x0 + W * (i - 2) / 8).flatMap((m) => [1, 2, 4, 8, 16, 32].flatMap((k) => [[m, k / W], [m, -k / W]]));
  const mejores = semillas.map((t) => probar(LOGISTICA, xs, ys, t)).filter((p): p is Prueba => p !== null).sort((a, b) => a.sse - b.sse).slice(0, 4);
  const s = mejores.map((p) => afinar(LOGISTICA, xs, ys, p, [W / 10, Math.abs(p.t[1]) / 3])).sort((a, b) => a.sse - b.sse)[0];
  if (!s) return null;
  const [m, k] = s.t, alto = Math.max(...ys.map(Math.abs));
  // Un techo a cien veces los datos no es un techo: la curva es una exponencial.
  return Math.abs(s.c[0]) > 100 * alto || Math.abs(k * W) < 0.2 ? null : [s.c[0], Math.exp(k * m), k];
}

function seno(xs: readonly number[], ys: readonly number[]): number[] | null {
  const orden = [...new Set(xs)].sort((a, b) => a - b), W = orden[orden.length - 1] - orden[0];
  const huecos = orden.slice(1).map((x, i) => x - orden[i]).sort((a, b) => a - b), hueco = huecos[huecos.length >> 1];
  const tope = Math.PI / hueco, desde = Math.PI / (2 * W), n = Math.min(600, Math.ceil((tope - desde) / (0.15 / W)));
  if (!(n > 1)) return null;
  const barrido = Array.from({ length: n + 1 }, (_, i) => probar(ONDA, xs, ys, [desde + (tope - desde) * i / n]));
  const valles = barrido.filter((p, i): p is Prueba => p !== null && p.sse <= (barrido[i - 1]?.sse ?? Infinity) && p.sse <= (barrido[i + 1]?.sse ?? Infinity))
    .sort((a, b) => a.sse - b.sse).slice(0, 6).map((p) => afinar(ONDA, xs, ys, p, [(tope - desde) / n]));
  if (!valles.length) return null;
  const my = media(ys), total = suma(ys.map((y) => (y - my) ** 2)), mejor = Math.min(...valles.map((p) => p.sse));
  // Entre ondas que explican casi lo mismo gana la más lenta: las rápidas solo aprovechan los huecos.
  const s = valles.filter((p) => p.sse <= mejor + 0.01 * total && p.t[0] > 0).sort((a, b) => a.t[0] - b.t[0])[0];
  if (!s) return null;
  const [p, q, d] = s.c, a = Math.hypot(p, q);
  if (!(a > 1e-9 * (Math.abs(d) + 1)) || a > 20 * (Math.max(...ys) - Math.min(...ys))) return null;
  return [a, s.t[0], Math.atan2(q, p), d];
}

// Los coeficientes llegan ya abreviados: volver a redondearlos aquí movería la curva dibujada.
const escrito = (v: number): string => texto(v, 15);
const sumaEscrita = (terminos: readonly (readonly [number, string])[]): string => sumaLatex(terminos, 15);
const factor = (v: number): string => v === 1 ? "" : v === -1 ? "-" : `${escrito(v)} \\cdot `;
const potencia = (n: number): string => n === 0 ? "" : n === 1 ? "x" : `x^{${n}}`;

function formula(modelo: Modelo, c: readonly number[]): { readonly latex: string; readonly f: (x: number) => number } {
  switch (modelo) {
    case "exponential": return { latex: `${factor(c[0])}${escrito(c[1])}^{x}`, f: (x) => c[0] * c[1] ** x };
    case "power": return { latex: `${factor(c[0])}x^{${escrito(c[1])}}`, f: (x) => c[0] * x ** c[1] };
    case "logarithmic": return { latex: sumaEscrita([[c[0], ""], [c[1], "\\ln x"]]), f: (x) => c[0] + c[1] * Math.log(x) };
    case "logistic": return {
      latex: `\\frac{${escrito(c[0])}}{1 + ${factor(c[1])}e^{${sumaEscrita([[-c[2], "x"]])}}}`,
      f: (x) => c[0] / (1 + c[1] * Math.exp(-c[2] * x)),
    };
    case "sine": return {
      latex: sumaEscrita([[c[0], `\\sin\\left(${sumaEscrita([[c[1], "x"], [c[2], ""]])}\\right)`], [c[3], ""]]),
      f: (x) => c[0] * Math.sin(c[1] * x + c[2]) + c[3],
    };
    default: {
      const g = c.length - 1;
      return { latex: sumaEscrita(c.map((v, i) => [v, potencia(g - i)] as const)), f: (x) => c.reduce((s, v) => s * x + v, 0) };
    }
  }
}

/** Lo que solo es ruido de coma flotante frente a los demás términos se queda en cero. */
function limpiar(modelo: Modelo, c: readonly number[], xs: readonly number[], ys: readonly number[]): number[] {
  if (GRADO[modelo] === undefined) return modelo === "sine" && Math.abs(c[3]) < 1e-9 * c[0] ? [c[0], c[1], c[2], 0] : [...c];
  const g = c.length - 1, X = Math.max(...xs.map(Math.abs)), escala = Math.max(...ys.map(Math.abs)) || 1;
  return c.map((v, i) => Math.abs(v) * X ** (g - i) < 1e-9 * escala ? 0 : v);
}

/** El primer número de cifras con el que la fórmula escrita pasa por donde la calculada. */
function abreviar(modelo: Modelo, exactos: readonly number[], xs: readonly number[], ys: readonly number[]): number[] {
  const { f } = formula(modelo, exactos), a = Math.min(...xs), b = Math.max(...xs);
  const alto = (Math.max(...ys) - Math.min(...ys)) || Math.abs(ys[0]) || 1;
  const muestras = [...xs, ...Array.from({ length: 41 }, (_, i) => a + (b - a) * i / 40)];
  for (let n = 4; n < 15; n++) {
    const c = exactos.map((v) => Number(v.toPrecision(n))), g = formula(modelo, c).f;
    if (muestras.every((x) => !(Math.abs(g(x) - f(x)) > 5e-4 * alto))) return c;
  }
  return [...exactos];
}

export function ajustarModelo(puntos: readonly Punto[], modelo: Modelo): Regresion | MotivoSinAjuste {
  const xs = puntos.map((p) => p[0]), ys = puntos.map((p) => p[1]), distintas = new Set(xs).size;
  if (distintas === 1 && puntos.length > 1) return "vertical";
  if (distintas < PARAMETROS[modelo]) return "pocos";
  const enLogX = modelo === "power" || modelo === "logarithmic", enLogY = modelo === "power" || modelo === "exponential";
  const signo = Math.sign(ys[0]);
  if ((enLogX && xs.some((x) => x <= 0)) || (enLogY && (signo === 0 || ys.some((y) => Math.sign(y) !== signo)))) return "positivos";

  let c: number[] | null, base: Recta | null = null;
  if (enLogX || enLogY || modelo === "linear") {
    base = recta(enLogX ? xs.map(Math.log) : xs, enLogY ? ys.map((y) => Math.log(y * signo)) : ys);
    c = base && (modelo === "linear" ? [base.b, base.a] : modelo === "logarithmic" ? [base.a, base.b]
      : [signo * Math.exp(base.a), modelo === "power" ? base.b : Math.exp(base.b)]);
  } else c = modelo === "logistic" ? logistica(xs, ys) : modelo === "sine" ? seno(xs, ys) : polinomio(xs, ys, GRADO[modelo]!);
  if (!c || !c.every(Number.isFinite)) return "sinForma";
  c = limpiar(modelo, c, xs, ys);

  const { f } = formula(modelo, c), my = media(ys);
  const sse = suma(ys.map((y, i) => (y - f(xs[i])) ** 2)), sst = suma(ys.map((y) => (y - my) ** 2));
  const r2 = !(sst > 0) ? null : base ? base.r ** 2 : Math.max(0, 1 - sse / sst);
  return { modelo, coeficientes: c, f, latex: formula(modelo, abreviar(modelo, c, xs, ys)).latex, r2, recta: base, sse };
}

const abarca = (puntos: readonly Punto[]): number => Math.max(...puntos.map((p) => p[0])) - Math.min(...puntos.map((p) => p[0]));

/**
 * Los modelos que admiten los puntos, del que mejor los explica al que peor. Un parámetro más tiene
 * que ganarse el sitio (criterio de Akaike corregido): si no, siempre ganaría el polinomio mayor.
 */
export function compararModelos(puntos: readonly Punto[]): readonly Regresion[] {
  const n = puntos.length, ys = puntos.map((p) => p[1]), alto = (Math.max(...ys) - Math.min(...ys)) || 1;
  const nota = (r: Regresion): number => {
    const k = PARAMETROS[r.modelo] + 1;
    return n * Math.log(r.sse / n + (5e-3 * alto) ** 2) + 2 * k + (2 * k * (k + 1)) / (n - k - 1);
  };
  const probados = MODELOS.filter((m) => m !== "quartic").map((m) => ajustarModelo(puntos, m)).filter((r): r is Regresion => typeof r !== "string")
    // Un trozo de onda se parece a cualquier curva suave: sin un periodo a la vista no se propone.
    .filter((r) => r.modelo !== "sine" || r.coeficientes[1] * abarca(puntos) > 1.6 * Math.PI);
  const holgados = probados.filter((r) => n > PARAMETROS[r.modelo] + 2);
  if (holgados.length) return holgados.sort((a, b) => nota(a) - nota(b));
  return probados.sort((a, b) => PARAMETROS[a.modelo] - PARAMETROS[b.modelo] || a.sse - b.sse);
}
