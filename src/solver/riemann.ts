import { compilarFuncion } from "../algebra/evaluador";
import type { MetodoRiemann } from "../engine/parsing/directivas";

export const MAX_FRANJAS = 500;

export interface SumaRiemann {
  /** Vértices de cada franja, `x0,y0,x1,y1…`, y el signo de su área. */
  readonly franjas: ReadonlyArray<{ readonly puntos: readonly number[]; readonly positivo: boolean }>;
  /** `null` si f no tiene valor en alguna de las muestras. */
  readonly valor: number | null;
}

export function sumaRiemann(expr: string, variable: string, a: number, b: number, n: number, metodo: MetodoRiemann): SumaRiemann {
  const compilada = compilarFuncion(expr, variable), h = (b - a) / n;
  const f = (x: number): number => { const v = compilada(x); return typeof v === "number" && Number.isFinite(v) ? v : NaN; };
  const franjas: { puntos: number[]; positivo: boolean }[] = [];
  let suma = 0;
  for (let i = 0; i < n; i++) {
    const x0 = a + i * h, x1 = i === n - 1 ? b : a + (i + 1) * h;
    if (metodo === "trapezoid") {
      const y0 = f(x0), y1 = f(x1);
      suma += (y0 + y1) / 2 * h;
      if (Number.isNaN(y0 + y1)) continue;
      if (y0 * y1 < 0) {
        const corte = x0 + (x1 - x0) * y0 / (y0 - y1);
        franjas.push({ puntos: [x0, 0, x0, y0, corte, 0], positivo: y0 > 0 }, { puntos: [corte, 0, x1, y1, x1, 0], positivo: y1 > 0 });
      } else franjas.push({ puntos: [x0, 0, x0, y0, x1, y1, x1, 0], positivo: y0 + y1 >= 0 });
      continue;
    }
    const y = f(metodo === "left" ? x0 : metodo === "right" ? x1 : (x0 + x1) / 2);
    suma += y * h;
    if (!Number.isNaN(y)) franjas.push({ puntos: [x0, 0, x0, y, x1, y, x1, 0], positivo: y >= 0 });
  }
  return { franjas, valor: Number.isNaN(suma) ? null : suma };
}
