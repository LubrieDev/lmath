// ¿Es `A = B` siempre? Se demuestra, se rechaza con un valor donde falla, o se dice que no se sabe.
// Coincidir en muchos puntos solo sirve para rechazar.

import { type E, PI, clave, leer, letrasDe, num, poner, prod } from "./arbol";
import { simple } from "./ceros";
import { describir } from "./condiciones";
import { type Condicion, condicionesDe, hechosDe } from "./condicionesEscritas";
import { Cuerpo } from "./cuerpo";
import { latex, simboloLatex } from "./escribir";
import { evaluar } from "./evaluar";
import { contexto, costo, intentar, mejorForma } from "./formas";
import { type PasoE, type ReglaAlgebra, hay, pasosHasta } from "./pasos";
import { alAzar } from "./simplificar";

export interface Ejemplo { readonly valores: string; readonly izquierda: string; readonly derecha: string }
export interface Identidad {
  readonly a: E; readonly b: E;
  readonly estado: "demostrada" | "falsa" | "sinDemostrar" | "vacia";
  /** Desde `a` hasta `b`. */
  readonly pasos: readonly PasoE[];
  readonly condiciones: readonly string[];
  /** Los dos lados no existen para los mismos valores. */
  readonly dominiosDistintos: boolean;
  readonly ejemplo: Ejemplo | null;
}

const REDONDOS: readonly E[] = [num(1), num(2), num(-1), num(3), num(0), num(-2), num(1, 2), num(4), num(5)];
const ANGULOS: readonly E[] = [prod(num(1, 2), PI), prod(num(1, 6), PI), prod(num(1, 3), PI), prod(num(1, 4), PI), PI, num(0), prod(num(-1, 4), PI)];
const distintos = (x: number, y: number): boolean => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) > 1e-7 * Math.max(1, Math.abs(x), Math.abs(y));

function ejemploDe(a: E, b: E, enteras: ReadonlySet<string>): Ejemplo | null {
  const letras = [...new Set([...letrasDe(a), ...letrasDe(b)])].sort(), trig = [a, b].some((e) => hay(e, (x) => x.t === "fun" && ["sin", "cos", "tan", "cot", "sec", "csc"].includes(x.f)));
  const valores = trig ? [...ANGULOS, ...REDONDOS] : REDONDOS, pega = (e: E, vs: readonly E[]): E => letras.reduce((x, l, i) => poner(x, l, vs[i]), e);
  const da = (vs: readonly E[]): Ejemplo | null => {
    // Primero en lo escrito: al sustituir se simplifica, y un valor excluido podría dejar de verse.
    const en = Object.fromEntries(letras.map((l, i) => [l, evaluar(vs[i])]));
    if (!distintos(evaluar(a, en), evaluar(b, en))) return null;
    const [x, y] = [pega(a, vs), pega(b, vs)];
    return { valores: letras.map((l, i) => `${simboloLatex(l)}=${latex(vs[i])}`).join(",\\;"), izquierda: latex(simple(x)), derecha: latex(simple(y)) };
  };
  if (!letras.length) return da([]);
  for (let k = 0; k < valores.length ** Math.min(2, letras.length); k++) {
    const vs = letras.map((_, i) => valores[(i === 0 ? k : Math.floor(k / valores.length) + k + i) % valores.length]);
    if (letras.some((l, i) => enteras.has(l) && !(vs[i].t === "num" && (vs[i] as E & { t: "num" }).v.d === 1n))) continue;
    const r = da(vs);
    if (r) return r;
  }
  for (const en of alAzar(letras, enteras, 40)) {
    const r = da(letras.map((l) => num(Math.round(en[l] * 4), 4)));
    if (r) return r;
  }
  return null;
}

/** Lo que al derecho es desarrollar, al revés es factorizar. */
const alReves = (r: ReglaAlgebra): ReglaAlgebra => (r === "reducirTerminos" || r === "distributiva" || r === "binomio" ? "factores" : r);

export function comprobarIdentidad(izquierda: string, derecha: string): Identidad {
  const l = leer(izquierda), m = leer(derecha), ca = condicionesDe(l.e, l.noNegativos), cb = condicionesDe(m.e, m.noNegativos), cs = [...ca, ...cb];
  const d = describir(cs), de = (xs: readonly Condicion[]): string => { const y = describir(xs); return y.vacia ? "∅" : [...y.tex].sort().join(); };
  const base = { a: l.e, b: m.e, condiciones: d.tex, dominiosDistintos: de(ca) !== de(cb), pasos: [], ejemplo: null };
  if (d.vacia) return { ...base, estado: "vacia" };
  const hechos = hechosDe(cs), igual = [false, true].some((abrir) => intentar(() => { const { C, fs } = Cuerpo.de([l.e, m.e], hechos, { abrir }); return C.igual(fs[0], fs[1]); }));
  const ejemplo = ejemploDe(l.e, m.e, new Set(cs.filter((c) => c.tipo === "entero").flatMap((c) => letrasDe(c.e))));
  if (ejemplo) return { ...base, estado: "falsa", ejemplo };
  if (!igual) return { ...base, estado: "sinDemostrar" };
  const x = contexto(hechos), a = mejorForma(l.e, x), b = mejorForma(m.e, x), meta = costo(b) < costo(a) ? b : a;
  const ida = pasosHasta(l.e, meta, x), vuelta = pasosHasta(m.e, meta, x);
  const pasos: PasoE[] = [...ida];
  for (let i = vuelta.length - 2; i >= -1; i--) pasos.push({ e: i < 0 ? m.e : vuelta[i].e, regla: alReves(vuelta[i + 1].regla) });
  return { ...base, estado: "demostrada", pasos: pasos.filter((p, i) => latex(p.e) !== latex(i ? pasos[i - 1].e : l.e) && (i > 0 || clave(p.e) !== clave(l.e))) };
}
