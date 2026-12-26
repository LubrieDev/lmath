// Ecuaciones en x e y que se cumplen en una zona entera, como |x| = x. Con el signo fijo de lo que hay dentro de
// cada valor absoluto la expresión es analítica: o vale cero en todo ese trozo del plano o solo en una curva.

import { type E, clave, leer, letrasDe, menos, neg, NoLegible, recorrer } from "../../expresiones/arbol";
import { type Condicion, condicionesDe, hechosDe } from "../../expresiones/condicionesEscritas";
import { Cuerpo, type Hechos } from "../../expresiones/cuerpo";
import { evaluar } from "../../expresiones/evaluar";
import { intentar } from "../../expresiones/formas";
import { separarRestriccion } from "../parsing/restriccionDominio";
import type { Predicado } from "../scene/region";

export interface ZonaEcuacion {
  readonly cumple: Predicado;
  /** Vale cero en el borde de la zona y es positiva dentro. */
  readonly borde: string;
}

const MAXIMO = 6, MINIMO = 3;
const MUESTRA: readonly (readonly [number, number])[] = Array.from({ length: 900 }, (_, k) => {
  const r = 10 ** (-2 + 3.5 * ((k * 0.7548776662466927) % 1)), a = 2.399963229728653 * k + 0.317;
  return [r * Math.cos(a), r * Math.sin(a)];
});
const CACHE = new Map<string, ZonaEcuacion | null>();

const deXY = (e: E): boolean => letrasDe(e).some((l) => l === "x" || l === "y");
const texto = (e: E): string => e.t === "num" ? `(${e.v.n}/${e.v.d})` : e.t === "sim" ? e.s
  : e.t === "pot" ? `(${texto(e.b)})^(${texto(e.e)})` : e.t === "fun" ? `${e.f}(${e.xs.map(texto).join(",")})`
  : `(${e.xs.map(texto).join(e.t === "sum" ? "+" : "*")})`;
const vale = (c: Condicion, v: number): boolean => c.tipo === "noNulo" ? v !== 0 && !Number.isNaN(v) : c.tipo === "positivo" ? v > 0 : v >= 0;

function roturas(e: E): E[] {
  const salen: E[] = [];
  const abiertas = [false, true].flatMap((abrir) => intentar(() => { const { C, fs: [f] } = Cuerpo.de([e], hechosDe(condicionesDe(e)), { abrir }); return [C.arbolPoli(f.n)]; }) ?? []);
  for (const y of [e, ...abiertas]) recorrer(y, (x) => { if (x.t === "fun" && x.f === "abs") salen.push(x.xs[0]); });
  return [...new Map(salen.filter(deXY).map((g) => [clave(g), g])).values()];
}

function calcular(ecuacion: string): ZonaEcuacion | null {
  const { expr, restriccion, ilegible } = separarRestriccion(ecuacion), lados = expr.split("=");
  if (ilegible || lados.length !== 2) return null;
  const [a, b] = lados.map((l) => leer(l).e), e = menos(a, b), cs = condicionesDe(e), gs = roturas(e);
  if (gs.length > MAXIMO || letrasDe(e).some((l) => l !== "x" && l !== "y") || cs.some((c) => c.tipo === "entero")) return null;
  const en = (g: E, x: number, y: number): number => evaluar(g, { x, y });
  const trozo = (x: number, y: number): string => gs.map((g) => { const v = en(g, x, y); return v > 0 ? "+" : v < 0 ? "-" : "0"; }).join("");
  const trozos = new Map<string, (readonly [number, number])[]>(), limitan = cs.filter((c) => deXY(c.e) && MUESTRA.some(([x, y]) => !vale(c, en(c.e, x, y))));
  for (const [x, y] of MUESTRA) {
    if (!cs.every((c) => vale(c, en(c.e, x, y)))) continue;
    const s = trozo(x, y);
    if (s.includes("0")) continue;
    trozos.set(s, [...trozos.get(s) ?? [], [x, y]]);
  }
  const llenos = [...trozos].filter(([s, ps]) => {
    if (ps.length < MINIMO || !ps.slice(0, 8).every(([x, y]) => Math.abs(en(e, x, y)) <= 1e-9 * Math.max(1, Math.abs(en(a, x, y))))) return false;
    const hechos: Hechos = hechosDe([...cs, ...gs.map((g, i): Condicion => ({ tipo: "positivo", e: s[i] === "+" ? g : neg(g) }))]);
    return [false, true].some((abrir) => intentar(() => Cuerpo.de([e], hechos, { abrir }).fs[0].n.length === 0) ?? false);
  }).map(([s]) => s);
  // En todo el plano no hay borde: de eso avisa el velo.
  if (!llenos.length || llenos.length === trozos.size && !limitan.length) return null;
  const buenos = new Set(llenos);
  const dentroDe = (x: number, y: number): boolean => {
    if (restriccion) { const v = restriccion.variable === "y" ? y : x; if (v < restriccion.min || v > restriccion.max) return false; }
    if (!cs.every((c) => vale(c, en(c.e, x, y)))) return false;
    const s = trozo(x, y);
    return buenos.has(s) || (s.includes("0") && llenos.some((l) => [...s].every((c, i) => c === "0" || c === l[i])));
  };
  const exigidas = limitan.filter((c) => c.tipo !== "noNulo").map((c) => texto(c.e));
  const anidar = (f: string, xs: readonly string[]): string => xs.reduce((u, v) => `${f}(${u},${v})`);
  // Un signo que da igual no es borde: los trozos que solo difieren en él se juntan.
  const juntos = simplificar(llenos);
  const partes = juntos.map((s) => [...[...s].flatMap((c, i) => c === "*" ? [] : [c === "+" ? texto(gs[i]) : `(-1)*(${texto(gs[i])})`]), ...exigidas]).filter((xs) => xs.length > 0);
  if (!partes.length) return null;
  const borde = anidar("max", partes.map((xs) => anidar("min", xs)));
  return { cumple: dentroDe, borde: `${borde}=0${restriccion ? ` ${restriccion.texto}` : ""}` };
}

function simplificar(trozos: readonly string[]): string[] {
  let ahora = [...trozos];
  for (;;) {
    const usados = new Set<string>(), nuevos = new Set<string>();
    for (const a of ahora) for (const b of ahora) {
      const d = [...a].flatMap((c, i) => c === b[i] ? [] : [i]);
      if (a < b && d.length === 1 && a[d[0]] !== "*" && b[d[0]] !== "*") { usados.add(a); usados.add(b); nuevos.add(`${a.slice(0, d[0])}*${a.slice(d[0] + 1)}`); }
    }
    if (!nuevos.size) return ahora;
    ahora = [...ahora.filter((s) => !usados.has(s)), ...nuevos];
  }
}

export function zonaDeEcuacion(ecuacion: string): ZonaEcuacion | null {
  const guardada = CACHE.get(ecuacion);
  if (guardada !== undefined) return guardada;
  let sale: ZonaEcuacion | null = null;
  try { sale = calcular(ecuacion); } catch (x) { if (!(x instanceof NoLegible)) throw x; }
  if (CACHE.size >= 128) CACHE.clear();
  CACHE.set(ecuacion, sale);
  return sale;
}
