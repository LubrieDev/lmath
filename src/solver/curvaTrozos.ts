import { corteEn, esContinua, funcionDeTrozos, iguales } from "../engine/analysis/trozosCurva";
import { crearFuncionReal } from "../engine/fields/funcionRealMathjs";
import { enTramo, trozoEn, type FuncionATrozos } from "../engine/parsing/trozos";
import { RANGO_X, type Vertice } from "./analisis";
import { curvaExplicita, puntosDeCurva, type CurvaExplicita, type PuntosCurva } from "./puntosCurva";
import { tangenteEn } from "./tangente";

function puntosDeTrozos(F: FuncionATrozos, f: (x: number) => number, [x0, x1]: readonly [number, number]): PuntosCurva {
  const raices: number[] = [], extremos: Vertice[] = [];
  for (const { expr, tramos } of F.trozos) for (const t of tramos) {
    if (t.min === t.max) { if (t.min >= x0 && t.min <= x1 && f(t.min) === 0) raices.push(t.min); continue; }
    const a = Math.max(t.min, x0), b = Math.min(t.max, x1), curva = a < b ? curvaExplicita(expr, null) : null;
    if (!curva) continue;
    // Un trozo que vale cero en todo su tramo no tiene raíces sueltas que listar.
    if ([0.13, 0.37, 0.71, 0.93].every((u) => curva.f(a + u * (b - a)) === 0)) continue;
    const suyos = puntosDeCurva(curva, [a, b]);
    raices.push(...suyos.raices.map((r) => F.cortes.find((c) => Math.abs(c - r) < 1e-9 * Math.max(1, Math.abs(c))) ?? r).filter((r) => enTramo(t, r)));
    extremos.push(...suyos.extremos.filter((v) => v.x > t.min + 1e-7 && v.x < t.max - 1e-7));
  }
  for (const x of F.cortes) {
    if (x < x0 || x > x1) continue;
    const y = f(x), e = Math.max(1, Math.abs(x)), lados = [1e-4, 1e-5, 1e-6].flatMap((h) => [f(x - h * e), f(x + h * e)]);
    if (!Number.isFinite(y) || !lados.every(Number.isFinite)) continue;
    if (lados.every((v) => v < y)) extremos.push({ x, y, tipo: "max" });
    else if (lados.every((v) => v > y)) extremos.push({ x, y, tipo: "min" });
  }
  return { raices: [...new Set(raices)].sort((p, q) => p - q), extremos: extremos.sort((p, q) => p.x - q.x) };
}

/** La curva de una función a trozos, con lo que se pregunta de cualquier otra. */
export function curvaDeTrozos(F: FuncionATrozos): CurvaExplicita {
  const { eval: f } = funcionDeTrozos(F);
  return { expr: "", f, derivada: null, cortes: F.cortes, puntos: (dom) => puntosDeTrozos(F, f, dom) };
}

/** Las pendientes a los dos lados de un corte donde la función es continua, o `null` si no hay dos. */
export function pendientesEn(F: FuncionATrozos, x: number): readonly [number, number] | null {
  const c = corteEn(F, x);
  if (!c.izquierda || !c.derecha || !esContinua(c)) return null;
  const pendiente = (expr: string, lado: -1 | 1): number => {
    const T = tangenteEn(expr, x);
    if (T) return T.pendiente;
    const { eval: f } = crearFuncionReal(expr), m = (h: number) => (f(x + lado * h) - f(x)) / (lado * h), [p, q] = [m(1e-4), m(1e-7)];
    return Math.abs(p - q) < 1e-2 * Math.max(1, Math.abs(q)) ? Number(q.toPrecision(5)) : Math.abs(q) > 1.5 * Math.abs(p) ? Math.sign(q) * Infinity : NaN;
  };
  return [pendiente(c.izquierda.trozo.expr, -1), pendiente(c.derecha.trozo.expr, 1)];
}

/** La expresión que tiene la misma tangente que la función en `x`, o `""` si ahí no es derivable. */
export function exprDerivableEn(F: FuncionATrozos, x: number): string {
  if (!F.cortes.includes(x)) return trozoEn(F, x)?.expr ?? "";
  const p = pendientesEn(F, x);
  return p && Number.isFinite(p[0]) && iguales(p[0], p[1]) ? corteEn(F, x).derecha!.trozo.expr : "";
}

export const DOMINIO_ANALISIS: readonly [number, number] = [RANGO_X.min, RANGO_X.max];
