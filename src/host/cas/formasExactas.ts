// Las raíces, los extremos y las soluciones de los paneles, en forma exacta cuando el álgebra la encuentra.

import { DOMINIO_X, type ResultadoBloque, type Solucion, derivarExpr } from "../../CAS/api-legado";
import { construirObjeto } from "../../engine/parsing/construirObjeto";
import { separarRestriccion } from "../../engine/parsing/restriccionDominio";
import { formatearNumero } from "../../engine/rendering/overlay/Overlay";
import { type E, NoLegible, contiene, leer, letrasDe, num, poner, prod, sum } from "../../expresiones/arbol";
import { simple } from "../../expresiones/ceros";
import { describir } from "../../expresiones/condiciones";
import { condicionesDe } from "../../expresiones/condicionesEscritas";
import { type Resuelta, type Solucion as Raiz, resolver } from "../../expresiones/ecuacion";
import { latex } from "../../expresiones/escribir";
import { evaluar } from "../../expresiones/evaluar";
import { RANGO_X } from "../../solver/analisis";
import type { PuntoExacto, RaicesExactas } from "./contrato";

const MAXIMO = 64, MAXIMO_VUELTAS = 512, CERCA = 1e-6, RUIDO = 4e-15;
const cerca = (a: number, b: number, tol = CERCA): boolean => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

function intentar<T>(f: () => T): T | null {
  try { return f(); } catch (x) { if (x instanceof NoLegible) return null; throw x; }
}
/** `null` si no se entiende, si quedan otras letras o si puede faltar alguna solución. */
function resolverEntera(ecuacion: string, letra: "x" | "y"): Resuelta | null {
  const r = resolverConocida(ecuacion, letra);
  return r && estanTodas(r) ? r : null;
}
const estanTodas = (r: Resuelta): boolean => !r.ventana && !r.notas.includes("puedeFaltar");
function resolverConocida(ecuacion: string, letra: "x" | "y"): Resuelta | null {
  return intentar(() => {
    const r = resolver(ecuacion, { letra, conPasos: false }), { a, b } = r.ecuacion;
    const ajena = [...letrasDe(a), ...letrasDe(b)].some((l) => l !== letra);
    return ajena || !["soluciones", "ninguna", "vacia"].includes(r.estado) ? null : r;
  });
}

const conCondiciones = (z: Raiz): string => z.condiciones.length ? `${z.tex}\\ \\left(${z.condiciones.join(",\\ ")}\\right)` : z.tex;

/** Lo que cumple una ecuación de una letra cuando hay intervalos enteros: `x \\in [0, +\\infty)`. */
export function conjuntoExacto(ecuacion: string, letra: "x" | "y"): string | null {
  return intentar(() => {
    const r = resolver(ecuacion, { letra, conPasos: false }), { a, b } = r.ecuacion;
    if ([...letrasDe(a), ...letrasDe(b)].some((l) => l !== letra) || !estanTodas(r)) return null;
    if (r.estado === "todas" && !r.condiciones.length) return `${letra}\\in\\mathbb{R}`;
    const suyos = r.conjuntos.length ? r.conjuntos.map((c) => c.condiciones.length ? `${c.tex}\\ \\left(${c.condiciones.join(",\\ ")}\\right)` : c.tex) : r.estado === "todas" ? r.condiciones : [];
    return suyos.length ? suyos.join(",\\ ") : null;
  });
}

export function raicesExactas(expr: string): RaicesExactas | null {
  const conjunto = conjuntoExacto(`${expr}=0`, "x");
  if (conjunto) return { valores: [], aproximadas: [], periodos: [], conjunto };
  const r = resolverEntera(`${expr}=0`, "x");
  return r && { valores: r.soluciones.map(conCondiciones), aproximadas: r.soluciones.map((z) => z.n), periodos: r.soluciones.map((z) => z.periodo ? Math.abs(evaluar(z.periodo)) : 0) };
}

/** `f(v)` escrito sin decimales; `null` si no existe ahí. */
function imagen(f: E, letra: string, v: E): E | null {
  const y = poner(f, letra, v);
  return describir(condicionesDe(y)).vacia ? null : simple(y);
}

/** `f(0)` sin decimales. */
export function valorEnCero(expr: string): string | null {
  return intentar(() => { const y = imagen(leer(expr).e, "x", num(0)); return y && latex(y); });
}

/** Los puntos de tangente horizontal de `y = expr` dentro del tramo que analiza el resumen. */
export function estacionariosExactos(expr: string): readonly PuntoExacto[] {
  const df = derivarExpr(expr), r = df === null ? null : resolverEntera(`${df}=0`, "x");
  if (!r) return [];
  return intentar(() => {
    const f = leer(expr).e, salen: PuntoExacto[] = [];
    for (const z of r.soluciones) {
      if (!z.v) continue;
      const p = z.periodo ? evaluar(z.periodo) : 0;
      const [a, b] = z.periodo ? [Math.ceil((RANGO_X.min - z.n) / p), Math.floor((RANGO_X.max - z.n) / p)] : [0, 0];
      for (let k = a; k <= b && salen.length < MAXIMO; k++) {
        const v = z.periodo ? simple(sum(z.v, prod(num(k), z.periodo))) : z.v, y = imagen(f, "x", v);
        if (y) salen.push({ x: evaluar(v), latex: [latex(v), latex(y)] });
      }
    }
    return salen;
  }) ?? [];
}

/** Los cortes de una curva con los ejes cuando contienen intervalos enteros o se repiten sin fin. */
export function conjuntosEnEjes(ecuacion: string): { conjuntoX?: string; conjuntoY?: string } {
  const ls = lados(ecuacion), en = (cero: "x" | "y", letra: "x" | "y"): string | null => ls && conjuntoExacto(ls.map((l) => latex(poner(l, cero, num(0)))).join("="), letra);
  const familia = (cero: "x" | "y", letra: "x" | "y"): string | null => {
    const r = ls && resolverEntera(ls.map((l) => latex(poner(l, cero, num(0)))).join("="), letra);
    return r && r.soluciones.length <= 4 && r.soluciones.some((z) => z.periodo) ? r.soluciones.map(conCondiciones).join(",\\ ") : null;
  };
  const x = en("y", "x") ?? familia("y", "x"), y = en("x", "y") ?? familia("x", "y");
  return { ...(x ? { conjuntoX: x } : {}), ...(y ? { conjuntoY: y } : {}) };
}

/** `(x−1)^y = 1` pasa por `(0, 0)`: con `x = 0` la base es negativa y ahí no se busca, pero `(−1)^0` vale 1. */
export function conOrigen(ecuacion: string, r: ResultadoBloque): ResultadoBloque {
  if (r.tipo !== "puntos" || r.puntos.length || separarRestriccion(ecuacion).restriccion || !cumpleEnOrigen(ecuacion)) return r;
  return { ...r, puntos: [{ x: 0, y: 0, exactoX: null, exactoY: null, presentacionAlgebraica: { latex: ["0", "0"], texto: ["0", "0"] } }] };
}
function cumpleEnOrigen(ecuacion: string): boolean {
  const o = construirObjeto(ecuacion, "origen");
  return "F" in o && o.F.eval(0, 0) === 0;
}

const lados = (ecuacion: string): readonly [E, E] | null => {
  const [a, b, ...resto] = ecuacion.split("=");
  return b === undefined || resto.length ? null : intentar(() => [leer(a).e, leer(b).e] as const);
};
const esLetra = (e: E, l: string): boolean => e.t === "sim" && e.s === l;

/** Una de las dos ecuaciones da `y` con la otra letra, o al revés; se sustituye en la otra. */
function sustituida(ecuaciones: readonly string[]): { letra: "x" | "y"; otra: E; ecuacion: string } | null {
  if (ecuaciones.length !== 2) return null;
  const leidas = ecuaciones.map(lados);
  if (!leidas[0] || !leidas[1]) return null;
  for (const [despejada, letra] of [["y", "x"], ["x", "y"]] as const)
    for (const i of [0, 1]) for (const [a, b] of [leidas[i]!, [leidas[i]![1], leidas[i]![0]] as const]) {
      if (!esLetra(a, despejada) || contiene(b, despejada)) continue;
      const [l, m] = leidas[1 - i]!;
      return { letra, otra: b, ecuacion: `${latex(poner(l, despejada, b))}=${latex(poner(m, despejada, b))}` };
    }
  return null;
}

const decimal = (v: number): string => formatearNumero(v);
function puntoDe(z: Raiz, letra: "x" | "y", otra: E): Solucion | null {
  const w = z.v && imagen(otra, letra, z.v), n = w ? evaluar(w) : z.v ? NaN : evaluar(otra, { [letra]: z.n });
  if (!Number.isFinite(n)) return null;
  const [x, y] = letra === "x" ? [z.n, n] : [n, z.n], base = { x, y, exactoX: null, exactoY: null };
  if (!z.v || !w) return base;
  const suya = latex(z.v), ajena = latex(w);
  return { ...base, presentacionAlgebraica: { latex: letra === "x" ? [suya, ajena] : [ajena, suya], texto: [decimal(x), decimal(y)] } };
}

const estaExacto = (p: Solucion): boolean => p.exactoX !== null && p.exactoY !== null;

/** Cerca de `t` los dos lados se confunden en el redondeo (`e^x` y `e^x+1`, o `e^{-x²}` y 0): no se ve un cruce. */
function sinCruceVisible({ a, b }: Resuelta["ecuacion"], letra: string, t: number): boolean {
  const paso = 0.005 * Math.max(1, Math.abs(t));
  return [t - paso, t, t + paso].every((s) => {
    const [l, m] = [a, b].map((e) => evaluar(e, { [letra]: s }));
    return Math.abs(l - m) <= RUIDO * Math.max(Math.abs(l), Math.abs(m));
  });
}

/** Las vueltas de una familia periódica que caben en la ventana de los paneles, si la búsqueda numérica no las vio todas. */
function conVueltas(q: Resuelta, s: { letra: "x" | "y"; otra: E }, r: ResultadoBloque): ResultadoBloque {
  const puntos: Solucion[] = [];
  for (const z of q.soluciones) {
    if (!z.v) return r;
    const p = z.periodo ? Math.abs(evaluar(z.periodo)) : 0, [a, b] = p ? [Math.ceil((DOMINIO_X[0] - z.n) / p), Math.floor((DOMINIO_X[1] - z.n) / p)] : [0, 0];
    if (puntos.length + b - a > MAXIMO_VUELTAS) return r;
    for (let k = a; k <= b; k++) {
      const v = z.periodo ? simple(sum(z.v, prod(num(p === evaluar(z.periodo) ? k : -k), z.periodo))) : z.v, u = puntoDe({ ...z, v, n: evaluar(v) }, s.letra, s.otra);
      if (!u) return r;
      puntos.push(u);
    }
  }
  if (r.tipo === "puntos" && r.puntos.length >= puntos.length) return r;
  return { tipo: "puntos", puntos: puntos.sort((u, v) => u.x - v.x || u.y - v.y), aproximado: true, parcial: !estanTodas(q), exploradas: [s.letra] };
}

/** Las soluciones con sus coordenadas exactas. Se deja `r` como está si las dos cuentas no coinciden. */
export function conCoordenadasExactas(ecuaciones: readonly string[], r: ResultadoBloque): ResultadoBloque {
  const probado = r.tipo === "puntos" && !r.aproximado && !r.parcial;
  if (r.tipo === "solape" || r.interrupciones?.length || (probado && r.puntos.every(estaExacto))) return r;
  const s = sustituida(ecuaciones);
  if (s && conjuntoExacto(s.ecuacion, s.letra)) return { tipo: "solape", puntos: [], aproximado: false, parcial: false, exploradas: [] };
  const q = s && resolverConocida(s.ecuacion, s.letra);
  if (!s || !q || q.soluciones.length > MAXIMO) return r;
  if (q.soluciones.some((z) => z.periodo)) return conVueltas(q, s, r);
  const puntos = q.soluciones.map((z) => puntoDe(z, s.letra, s.otra));
  if (puntos.some((p) => p === null)) return r;
  const suyos = puntos as Solucion[], junto = (u: Solucion, p: Solucion): boolean => cerca(u.x, p.x) && cerca(u.y, p.y);
  const sueltos = r.puntos.filter((p) => !suyos.some((u) => junto(u, p)) && !sinCruceVisible(q.ecuacion, s.letra, p[s.letra]));
  const lejos = (u: Solucion, p: Solucion): number => Math.hypot(u.x - p.x, u.y - p.y);
  const listos = suyos.map((p) => r.puntos.find((u) => estaExacto(u) && junto(u, p) && suyos.every((o) => lejos(u, p) <= lejos(u, o))) ?? p);
  if (!estanTodas(q)) return probado || r.tipo !== "puntos" ? r : { ...r, exploradas: r.exploradas.length ? [s.letra] : r.exploradas, puntos: [...listos, ...sueltos].sort((u, v) => u.x - v.x || u.y - v.y) };
  if (sueltos.length || (probado && r.puntos.length !== suyos.length)) return r;
  return { tipo: "puntos", puntos: listos, aproximado: listos.some((p) => !estaExacto(p) && !p.presentacionAlgebraica), parcial: false, exploradas: [] };
}
