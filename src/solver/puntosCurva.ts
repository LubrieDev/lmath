import { compilarFuncion } from "../algebra/evaluador";
import { analizarFuncion, RANGO_X, tieneTrigonometria, type Vertice } from "./analisis";
import { derivarExpr } from "./derivar";

export interface CurvaExplicita {
  readonly expr: string;
  /** NaN fuera del dominio. */
  readonly f: (x: number) => number;
  readonly derivada: ((x: number) => number) | null;
  /** En una función a trozos, las abscisas donde cambia de expresión. */
  readonly cortes?: readonly number[];
  readonly puntos?: (dom: readonly [number, number]) => PuntosCurva;
}

export interface PuntosCurva { readonly raices: readonly number[]; readonly extremos: readonly Vertice[] }

function compilar(expr: string): (x: number) => number {
  const f = compilarFuncion(expr, "x");
  return (x) => { const v = f(x); return typeof v === "number" ? v : NaN; };
}

/** `null` si la expresión no se evalúa como una sola función de x. */
export function curvaExplicita(expr: string, dominio: { readonly min: number; readonly max: number } | null): CurvaExplicita | null {
  if (/\b(?:pm|mp)\s*\(|[±∓]/.test(expr)) return null;
  try {
    const libre = compilar(expr), df = derivarExpr(expr);
    const f = dominio ? (x: number) => x >= dominio.min && x <= dominio.max ? libre(x) : NaN : libre;
    return { expr, f, derivada: df === null ? null : compilar(df) };
  } catch { return null; }
}

const limpiar = (v: number, escala: number): number => Math.abs(v) < 1e-12 * escala ? 0 : Number(v.toPrecision(14));

export function afinarExtremo({ f, derivada }: CurvaExplicita, v: Vertice, radio: number, escala: number): Vertice {
  let a = v.x - radio, b = v.x + radio;
  if (derivada && derivada(a) * derivada(b) < 0) {
    const signo = Math.sign(derivada(a));
    for (let i = 0; i < 60; i++) {
      const m = (a + b) / 2, d = derivada(m);
      if (d === 0) { a = b = m; break; }
      if (Math.sign(d) === signo) a = m; else b = m;
    }
  } else {
    const mejor = (p: number, q: number) => v.tipo === "min" ? f(p) < f(q) : f(p) > f(q);
    for (let i = 0; i < 80; i++) {
      const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3;
      if (mejor(m1, m2)) b = m2; else a = m1;
    }
  }
  const x = limpiar((a + b) / 2, escala), y = f(x);
  return Number.isFinite(y) ? { ...v, x, y: Math.abs(y) < 1e-14 ? 0 : y } : v;
}

/** Raíces y extremos locales con la x en `[x0, x1]`. */
export function puntosDeCurva(curva: CurvaExplicita, [x0, x1]: readonly [number, number]): PuntosCurva {
  if (curva.puntos) return curva.puntos([x0, x1]);
  const ancho = x1 - x0;
  // Desplazada, la rejilla no reparte por igual a los dos lados de un extremo simétrico, donde dos
  // muestras idénticas lo esconderían.
  const ventana = { min: x0 - 0.0137 * ancho, max: x1 + 0.0211 * ancho };
  const { raices, vertices } = analizarFuncion(curva.f, ventana);
  const dentro = (x: number) => x >= x0 && x <= x1;
  const radio = (ventana.max - ventana.min) / 1000;
  const extremos = vertices.map((v) => afinarExtremo(curva, v, radio, ancho)).filter((v) => dentro(v.x));
  const todas = raices.map((x) => limpiar(x, ancho));
  // Donde la curva solo toca el eje no hay cambio de signo que la delate.
  for (const { x, y } of extremos)
    if (Math.abs(y) < 1e-12 && !todas.some((r) => Math.abs(r - x) < radio)) todas.push(x);
  return { raices: todas.filter(dentro).sort((p, q) => p - q), extremos };
}

/** Los extremos de `y = expr` que caen fuera del tramo que muestrea `analizarFuncion`, hasta 10⁹. */
export function extremosLejanos(expr: string, cercanos: readonly Vertice[]): Vertice[] {
  const curva = tieneTrigonometria(expr) ? null : curvaExplicita(expr, null), salen: Vertice[] = [];
  if (!curva) return salen;
  const { f, derivada } = curva, paso = (RANGO_X.max - RANGO_X.min) / RANGO_X.pasos;
  // El redondeo de una resta de números enormes también sube y baja: tiene que notarse.
  const deVerdad = ({ x, y, tipo }: Vertice): boolean => {
    const h = 1e-3 * Math.abs(x), a = x - h, b = x + h, s = tipo === "min" ? 1 : -1;
    if (![a, b].every((t) => s * (f(t) - y) > 1e-9 * Math.abs(y))) return false;
    return !derivada || (s * derivada(a) < 0 && s * derivada(b) > 0);
  };
  for (let radio = 100; radio <= 1e9; radio *= 10)
    for (const v of puntosDeCurva(curva, [-radio, radio]).extremos)
      if (Math.abs(v.x) > RANGO_X.max - paso && ![...cercanos, ...salen].some((w) => Math.abs(w.x - v.x) <= Math.max(paso, 1e-3 * Math.abs(v.x) * Number(radio > 100 && w.tipo === v.tipo))) && deVerdad(v)) salen.push(v);
  return salen.sort((p, q) => p.x - q.x);
}
