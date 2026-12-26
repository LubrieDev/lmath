import { crearFuncionReal } from "../fields/funcionRealMathjs";
import type { FuncionReal } from "../contracts/oraculos";
import type { PuntoSuelto } from "../contracts";
import { enTramo, trozoEn, type FuncionATrozos, type TramoX, type Trozo } from "../parsing/trozos";

const escala = (c: number): number => Math.max(1, Math.abs(c));

/** `expr` en un solo tramo, sin los extremos que no entran. */
export function funcionEnTramo(expr: string, t: TramoX): FuncionReal {
  const f = crearFuncionReal(expr), borde = (c: number, cierra: boolean, hacia: number) => Number.isFinite(c) ? [cierra ? c : c + hacia * 1e-9 * escala(c)] : [];
  const interes = [...(f.puntosDeInteres ?? []), ...borde(t.min, t.cierraMin, 1), ...borde(t.max, t.cierraMax, -1), ...(Number.isFinite(t.max - t.min) ? [(t.min + t.max) / 2] : [])];
  return {
    ...(f.denominadores ? { denominadores: f.denominadores } : {}),
    puntosDeInteres: [...new Set(interes)].filter((x) => enTramo(t, x)),
    eval: (x) => enTramo(t, x) ? f.eval(x) : NaN,
  };
}

export function funcionDeTrozos(F: FuncionATrozos): FuncionReal {
  const fs = F.trozos.map(({ expr }) => crearFuncionReal(expr));
  return { puntosDeInteres: F.cortes, eval: (x) => { const t = trozoEn(F, x); return t ? fs[F.trozos.indexOf(t)].eval(x) : NaN; } };
}

/** El límite de `expr` en `c` por un lado: finito, ±∞ o NaN si no se decide. */
export function limiteLateral(expr: string, c: number, lado: -1 | 1): number {
  const { eval: f } = crearFuncionReal(expr), e = escala(c), cerca = (h: number) => f(c + lado * h * e), en = f(c);
  const lejos = Math.abs(en - cerca(1e-6)), junto = Math.abs(en - cerca(1e-10));
  if (Number.isFinite(en) && (junto <= 1e-13 * Math.max(1, Math.abs(en)) || junto <= 0.6 * lejos)) return en;
  const [a, b, d] = [cerca(1e-4), cerca(1e-7), cerca(1e-10)];
  if (Math.abs(d) > 5 && Math.sign(a) === Math.sign(d) && Math.abs(d) > Math.abs(b) && Math.abs(b) > Math.abs(a) && Math.abs(d - b) >= 0.9 * Math.abs(b - a)) return Math.sign(d) * Infinity;
  const v = cerca(1e-7);
  return Math.abs(v - cerca(3e-6)) < 1e-4 * Math.max(1, Math.abs(v)) ? Number((Math.abs(v) < 1e-6 ? 0 : v).toPrecision(6)) : NaN;
}

export interface Corte {
  readonly x: number;
  /** `f(x)`, o `null` si ningún trozo la define ahí. */
  readonly valor: number | null;
  /** El trozo que llega por cada lado y su límite; `null` si por ahí no hay función. */
  readonly izquierda: { readonly trozo: Trozo; readonly limite: number } | null;
  readonly derecha: { readonly trozo: Trozo; readonly limite: number } | null;
}

export const iguales = (a: number, b: number): boolean => a === b || Number.isFinite(a - b) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

export function corteEn(F: FuncionATrozos, x: number): Corte {
  const lado = (s: -1 | 1) => {
    const trozo = F.trozos.find(({ tramos }) => tramos.some((t) => t.min < t.max && (s < 0 ? t.max === x || (t.min < x && x < t.max) : t.min === x || (t.min < x && x < t.max))));
    return trozo ? { trozo, limite: limiteLateral(trozo.expr, x, s) } : null;
  };
  const suyo = trozoEn(F, x), v = suyo ? crearFuncionReal(suyo.expr).eval(x) : NaN;
  return { x, valor: Number.isFinite(v) ? v : null, izquierda: lado(-1), derecha: lado(1) };
}

export const esContinua = ({ valor, izquierda, derecha }: Corte): boolean =>
  valor !== null && [izquierda, derecha].every((l) => l === null || iguales(l.limite, valor));

/** El punto lleno donde vale la función y el hueco donde un trozo llega sin alcanzarlo. */
export function puntosDeCorte(F: FuncionATrozos): PuntoSuelto[] {
  return F.cortes.flatMap((x) => {
    const c = corteEn(F, x), { valor, izquierda, derecha } = c;
    if (esContinua(c) && izquierda && derecha) return [];
    const limites = [izquierda, derecha].flatMap((l) => l && Number.isFinite(l.limite) && (valor === null || !iguales(l.limite, valor)) ? [l.limite] : []);
    const huecos = limites.filter((y, i) => limites.findIndex((z) => iguales(y, z)) === i).map((y) => ({ punto: { x, y }, hueco: true }));
    return [...huecos, ...(valor === null ? [] : [{ punto: { x, y: valor }, hueco: false }])];
  });
}
