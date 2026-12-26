import { normalizar } from "../engine/parsing/operadorCalculo";
import { type E, MENOS, NUM_E, NoLegible, UN, clave, conHijos, contiene, esNum, fun, igualE, inv, leerNormalizada, letrasDe, num, poner, pot, prod, sim, sum } from "../expresiones/arbol";
import { anula, recta } from "../expresiones/ceros";
import { derivar } from "../expresiones/derivar";
import { latex } from "../expresiones/escribir";
import { evaluar } from "../expresiones/evaluar";
import { alAzar } from "../expresiones/simplificar";
import { expandirLeida } from "../expresiones/transformar";
import { type Racional, UNO, esCero, producto, suma } from "../math/racional";
import { integrarExpr } from "../solver/integrar";
import { integrarCuasi } from "./cuasi";
import type { NotaEdo, PasoEdo, ReglaEdo, TipoEdo } from "./contratos";
import { simple } from "./lectura";

export const C = sim("C"), C1 = sim("C_1"), C2 = sim("C_2");
export const expandir = (e: E): E => expandirLeida({ e, noNegativos: [] }).e;
export const esNula = (e: E): boolean => esNum(e, 0) || anula(e);
export const largo = (e: E): number => latex(e).length;
const peso = (e: E): number => { const t = latex(e); return t.length + 6 * (t.match(/-/g)?.length ?? 0); };
/** La que mejor se lee: corta y con pocos signos menos. */
export const masCorta = (...es: readonly E[]): E => es.map((e) => ({ e, p: peso(e) })).reduce((a, b) => (b.p < a.p ? b : a)).e;
/** `C` es cualquiera, así que cambiarle el signo no cambia la familia. */
export const conC = (e: E): E => masCorta(e, simple(poner(e, "C", prod(MENOS, C))));

export interface Hallada {
  readonly tipo: TipoEdo;
  /** Cada rama, como función de la variable y de `C`. */
  readonly explicitas: readonly E[];
  /** `u = C`, cuando no se despeja. */
  readonly implicita: E | null;
  readonly singulares: readonly E[];
  readonly pasos: readonly PasoEdo[];
  readonly notas: readonly NotaEdo[];
}
export const paso = (regla: ReglaEdo, tex: string): PasoEdo => ({ regla, tex });

const separada = (e: E, x: string): { fuera: E; dentro: E } => {
  const xs = e.t === "prod" ? e.xs : [e];
  return { fuera: prod(...xs.filter((y) => !contiene(y, x))), dentro: prod(...xs.filter((y) => contiene(y, x))) };
};
/** `(ax + b)ʳ`. Un exponente de fuera con denominador impar se junta con el de dentro sin cambiar el valor. */
function potencia(e: E, x: string): E | null {
  if (e.t !== "pot" || e.e.t !== "num") return null;
  if (e.b.t === "pot" && e.b.e.t === "num" && e.e.v.d % 2n === 1n) return potencia(pot(e.b.b, num(producto(e.b.e.v, e.e.v))), x);
  const l = recta(e.b, x), r = suma(e.e.v, UNO);
  return !l || esCero(r) ? null : prod(pot(e.b, num(r)), inv(prod(num(r), l.a)));
}
/** Una primitiva de `e` en `x`; las demás letras se tratan como constantes. `null` si no la hay elemental o no se encuentra. */
export function integrar(e: E, x: string, hondo = 0): E | null {
  if (!contiene(e, x)) return prod(e, sim(x));
  const { fuera, dentro } = separada(e, x);
  if (!esNum(fuera, 1)) { const p = integrar(dentro, x, hondo); return p && prod(fuera, p); }
  const facil = integrarCuasi(dentro, x) ?? potencia(dentro, x);
  if (facil) return facil;
  if (letrasDe(dentro).every((l) => l === x)) {
    try {
      const p = integrarExpr(normalizar(latex(poner(dentro, x, sim("x")))));
      if (p !== null) return poner(leerNormalizada(p).e, "x", sim(x));
    } catch (q) { if (!(q instanceof NoLegible)) throw q; }
  }
  for (const otra of hondo ? [] : [dentro, simple(dentro), expandir(dentro)]) {
    if (otra.t === "sum") { const ps = otra.xs.map((y) => integrar(y, x, 1)); if (!ps.includes(null)) return sum(...ps as E[]); }
    else if (!igualE(otra, dentro)) { const p = integrar(otra, x, 1); if (p) return p; }
  }
  return null;
}

const sinAbs = (e: E): E => e.t === "fun" && e.f === "abs" ? sinAbs(e.xs[0]) : conHijos(e, sinAbs);
export interface Logaritmo { readonly k: Racional; readonly u: E }
/** `e` partida en `Σ k·ln|u|` y lo que no es un logaritmo. */
export function logaritmos(e: E): { readonly logs: readonly Logaritmo[]; readonly resto: E } {
  const logs: Logaritmo[] = [], resto: E[] = [];
  for (const s of e.t === "sum" ? e.xs : [e]) {
    const xs = s.t === "prod" ? s.xs : [s], ln = xs.filter((y) => y.t === "fun" && (y.f === "ln" || (y.f === "log" && clave(y.xs[1]) === clave(NUM_E)))), otros = xs.filter((y) => !ln.includes(y));
    if (ln.length === 1 && otros.every((y) => y.t === "num")) { const k = prod(...otros); if (k.t === "num") { logs.push({ k: k.v, u: sinAbs((ln[0] as E & { t: "fun" }).xs[0]) }); continue; } }
    resto.push(s);
  }
  return { logs, resto: sum(...resto) };
}
/** `e^{F}`, con los logaritmos deshechos. Quitar el valor absoluto cambia el signo como mucho, y eso lo absorbe la constante. */
export function exponencial(F: E): E {
  const { logs, resto } = logaritmos(expandir(F).t === "sum" || F.t !== "sum" ? masLogs(F) : F);
  return simple(prod(...logs.map(({ k, u }) => pot(u, num(k))), esNum(resto, 0) ? UN : pot(NUM_E, resto)));
}
/** Abre `½(ln a + x)` sin tocar lo de dentro de los logaritmos. */
export function masLogs(e: E): E {
  if (e.t === "sum") return sum(...e.xs.map(masLogs));
  if (e.t !== "prod") return e;
  const i = e.xs.findIndex((y) => y.t === "sum");
  return i < 0 || !e.xs.every((y, j) => j === i || y.t === "num") ? e : sum(...(e.xs[i] as E & { t: "sum" }).xs.map((y) => masLogs(prod(...e.xs.filter((_, j) => j !== i), y))));
}

/** `y(x)` cumple `y' = f(x, y)` en puntos al azar; hacen falta varios donde existan las dos cosas. */
export function cumple(y: E, f: E, x: string, letraY: string, orden: 1 | 2 = 1, d1 = "D_1"): boolean {
  const p = derivar(y, x), q = orden === 2 && p ? derivar(p, x) : p;
  if (!p || !q) return false;
  let g = poner(f, letraY, y);
  if (orden === 2) g = poner(g, d1, p);
  let vistos = 0;
  for (const en of alAzar([...new Set([...letrasDe(y), ...letrasDe(g), x])], new Set(), 80)) {
    const a = evaluar(q, en), b = evaluar(g, en);
    if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 1e8) continue;
    if (Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(a), Math.abs(b), Math.abs(evaluar(y, en)))) return false;
    vistos++;
  }
  return vistos >= 6;
}
/** Si dos expresiones coinciden en puntos al azar. Solo sirve para descartar pronto: que coincidan no lo demuestra. */
export function parecen(a: E, b: E): boolean {
  let vistos = 0;
  for (const en of alAzar([...new Set([...letrasDe(a), ...letrasDe(b)])], new Set(), 24)) {
    const u = evaluar(a, en), v = evaluar(b, en);
    if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
    if (Math.abs(u - v) > 1e-7 * Math.max(1, Math.abs(u), Math.abs(v))) return false;
    vistos++;
  }
  return vistos > 0;
}
export const absoluto = (e: E): E => fun("abs", e);
