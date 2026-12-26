import type { LimitesVista, Viewport } from "../engine/contracts";
import { derivar } from "../expresiones/derivar";
import { evaluar } from "../expresiones/evaluar";
import { contiene } from "../expresiones/arbol";
import type { VistaEdo } from "./contratos";
import { type Edo, type Grupo, type Metodo, autonoma, inicial, simple } from "./lectura";
import { type Campo, type Punto, type Trayecto, ESTABLE_HASTA, campoDe, porPasos, trayecto, valorEn } from "./numerico";

export interface Corrida { readonly metodo: Metodo; readonly puntos: readonly Punto[]; /** Lo que valen los mismos puntos sin el error del método. */ readonly buenos: readonly (Punto | null)[]; /** El mayor paso que no hace crecer el error, si se puede saber. */ readonly tope: number | null }
export interface Escena {
  readonly d: Edo;
  readonly F: Campo;
  /** Hay plano de fases. */
  readonly conFase: boolean;
  readonly salidas: readonly (Punto | null)[];
  readonly corridas: readonly Corrida[];
  readonly equilibrios: VistaEdo["equilibrios"];
}
export function escenaDe(d: Edo, v: VistaEdo | null): Escena {
  const F = campoDe(d), salidas = d.grupos.map((g, i) => inicial(g) ?? salidaDe(g, v?.particulares[i]?.pendiente ?? null)), desde = salidas.find((s) => s !== null), l = ritmoFijo(d);
  const corridas = desde ? d.metodos.map((metodo): Corrida => {
    const puntos = porPasos(F, metodo.nombre, desde, metodo.h, metodo.n);
    return { metodo, puntos, buenos: puntos.map((p) => { const u = valorEn(F, desde, p.x); return u && { x: p.x, u }; }), tope: l !== null && l * Math.sign(metodo.h) < 0 && Number.isFinite(ESTABLE_HASTA[metodo.nombre]) ? ESTABLE_HASTA[metodo.nombre] / Math.abs(l) : null };
  }) : [];
  return { d, F, conFase: autonoma(d) && (d.orden === 2 || d.funciones.length > 1), salidas, corridas, equilibrios: v?.equilibrios ?? [] };
}
const salidaDe = (g: Grupo, pendiente: number | null): Punto | null => pendiente === null ? null : { x: g.datos[0].x, u: [g.datos[0].v, pendiente] };
/** `λ` cuando la ecuación es `y' = λy + g(x)`. */
function ritmoFijo(d: Edo): number | null {
  if (d.orden === 2 || d.funciones.length > 1) return null;
  const q = derivar(d.f[0], d.funciones[0]), s = q && simple(q);
  return s && !contiene(s, d.funciones[0]) && !contiene(s, d.libre) ? evaluar(s) : null;
}

const LEJOS = 6;
/** La curva solución entera dentro de `vp`, de izquierda a derecha. */
export function curva({ F, d }: Escena, desde: Punto, vp: Pick<Viewport, "domX" | "domY">): { readonly puntos: readonly Punto[]; readonly corta: readonly [boolean, boolean] } {
  const alto = vp.domY[1] - vp.domY[0], n = d.funciones.length, fuera = (u: readonly number[]): boolean => u.slice(0, n).every((v) => v > vp.domY[1] + LEJOS * alto || v < vp.domY[0] - LEJOS * alto);
  const hacia = (x: number, avanza: boolean): Trayecto => (avanza ? x > desde.x : x < desde.x) ? trayecto(F, desde, x, { tol: 1e-7, fuera }) : { puntos: [desde], corta: false };
  const a = hacia(vp.domX[0], false), b = hacia(vp.domX[1], true);
  return { puntos: [...[...a.puntos].reverse(), ...b.puntos.slice(1)], corta: [a.corta, b.corta] };
}
/** Lo rápido que cambian las cosas cerca de `u`: sirve para saber cuánto tiempo merece verse. */
function ritmo({ F, d, equilibrios }: Escena, p: Punto): number {
  const en = equilibrios[0]?.en ?? p.u, u = p.u.map((_, i) => en[i] ?? 0), f = F(p.x, u), J = u.map((_, j) => { const h = 1e-5 * Math.max(1, Math.abs(u[j])), g = F(p.x, u.map((v, i) => (i === j ? v + h : v))); return g.map((v, i) => (v - f[i]) / h); });
  const r = d.orden === 1 && d.funciones.length === 1 ? Math.abs(J[0][0]) : Math.sqrt(Math.abs(J[0][0] * J[1][1] - J[0][1] * J[1][0]));
  return Number.isFinite(r) && r > 1e-3 ? Math.min(1e3, r) : 1;
}
const VUELTAS = 90;
export function orbita(e: Escena, desde: Punto, vp: Pick<Viewport, "domX" | "domY">): { readonly puntos: readonly Punto[]; readonly inicio: number } {
  const w = vp.domX[1] - vp.domX[0], h = vp.domY[1] - vp.domY[0], fuera = ([x, y]: readonly number[]): boolean => x < vp.domX[0] - w || x > vp.domX[1] + w || y < vp.domY[0] - h || y > vp.domY[1] + h;
  const T = VUELTAS / ritmo(e, desde), hacia = (s: number): readonly Punto[] => trayecto(e.F, desde, desde.x + s * T, { tol: 1e-7, fuera }).puntos, atras = [...hacia(-1)].reverse();
  return { puntos: [...atras, ...hacia(1).slice(1)], inicio: atras.length - 1 };
}

const minmax = (xs: readonly number[]): [number, number] => [Math.min(...xs), Math.max(...xs)];
const conAire = ([a, b]: [number, number], minimo: number): [number, number] => { const falta = Math.max(0, minimo - (b - a)) / 2, aire = 0.08 * Math.max(b - a, minimo); return [a - falta - aire, b + falta + aire]; };
/** Lo que conviene ver al abrir: las condiciones, los equilibrios y lo que hacen las curvas, sin que una que explota lo aplaste. */
export function recuadro(e: Escena, fase: boolean, ancho: number, alto: number): LimitesVista {
  const { d, salidas, equilibrios, corridas } = e, puestas = salidas.filter((s): s is Punto => s !== null), n = d.funciones.length;
  const cota = 3 * Math.max(1, ...puestas.flatMap((p) => p.u.map(Math.abs)), ...equilibrios.flatMap((q) => q.en.map(Math.abs))), dentro = (v: number): boolean => Number.isFinite(v) && Math.abs(v) <= cota;
  const gran = { domX: [-cota, cota], domY: [-cota, cota] } as const;
  if (fase) {
    const ps = [...puestas.flatMap((p) => orbita(e, p, gran).puntos.map((q) => q.u)), ...equilibrios.filter((q) => Math.hypot(...q.en) < 8).map((q) => q.en), ...corridas.flatMap((c) => c.puntos.map((p) => p.u))].filter((u) => u.every(dentro));
    const pocos = puestas.length ? 1 : 6;
    let x = conAire(ps.length ? minmax(ps.map((u) => u[0])) : [-3, 3], pocos), y = conAire(ps.length ? minmax(ps.map((u) => u[1])) : [-3, 3], pocos);
    const px = (x[1] - x[0]) / ancho, py = (y[1] - y[0]) / alto, abrir = ([a, b]: [number, number], k: number): [number, number] => [(a + b) / 2 - k * (b - a) / 2, (a + b) / 2 + k * (b - a) / 2];
    // Con escalas parecidas se igualan, para que un círculo se vea círculo.
    if (Math.max(px / py, py / px) < 4) { if (px < py) x = abrir(x, py / px); else y = abrir(y, px / py); }
    return { domX: x, domY: y };
  }
  const x0 = puestas.length ? puestas.map((p) => p.x) : [0], r = ritmo(e, puestas[0] ?? { x: 0, u: d.orden === 2 || n > 1 ? [1, 0] : [1] }), largo = (d.orden === 2 || n > 1 ? 14 : 5) / r, ultimos = corridas.flatMap((c) => c.puntos.length ? [c.puntos[0].x + c.metodo.h * c.metodo.n] : []), sabidos = d.grupos.flatMap((g) => g.datos.map((k) => k.x));
  const domX = corridas.length ? conAire(minmax([...x0, ...ultimos]), 0.5) : d.libre === "t" ? [Math.min(...x0) - 0.08 * largo, Math.max(...x0) + largo] as const : conAire(minmax([...x0.flatMap((x) => [x - Math.max(3, largo / 2), x + Math.max(3, largo / 2)]), ...sabidos]), 1);
  const ys = [...puestas.flatMap((p) => curva(e, p, { domX, domY: gran.domY }).puntos.flatMap((q) => q.u.slice(0, n))), ...d.grupos.flatMap((g) => g.datos.filter((k) => n > 1 || k.cual === 0).map((k) => k.v)), ...(n === 1 ? equilibrios.map((q) => q.en[0]) : []), ...corridas.flatMap((c) => c.puntos.flatMap((p) => p.u.slice(0, n)))].filter(dentro);
  const domY = conAire(minmax(ys.length ? [0, ...ys] : [-3, 3]), 2);
  return { domX: [domX[0], domX[1]], domY };
}
/** De dónde salen las curvas tenues cuando no hay ninguna condición escrita. */
export function muestras({ d }: Escena, fase: boolean, vp: Viewport): Punto[] {
  const en = ([a, b]: readonly [number, number], k: number): number => a + k * (b - a), x = en(vp.domX, 0.5);
  if (fase) return [0.12, 0.37, 0.63, 0.88].flatMap((i) => [0.15, 0.5, 0.85].map((k) => ({ x: 0, u: [en(vp.domX, i), en(vp.domY, k)] })));
  if (d.funciones.length > 1) return [{ x, u: [en(vp.domY, 0.7), en(vp.domY, 0.4)] }];
  return [0.08, 0.22, 0.36, 0.5, 0.64, 0.78, 0.92].map((k) => ({ x, u: d.orden === 2 ? [en(vp.domY, k), 0] : [en(vp.domY, k)] }));
}
