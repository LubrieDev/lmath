import { type E, CER, NUM_E, UN, contiene, div, esNum, fun, menos, neg, num, poner, pot, prod, raiz, sim, sum } from "../expresiones/arbol";
import { derivar } from "../expresiones/derivar";
import { latex } from "../expresiones/escribir";
import { evaluar } from "../expresiones/evaluar";
import { type Racional, UNO } from "../math/racional";
import { type Hallada, C1, C2, absoluto, cumple, esNula, integrar, masCorta, paso } from "./comun";
import type { NotaEdo, PasoEdo, TipoEdo } from "./contratos";
import { type Dato, type Edo, D1, simple } from "./lectura";
import { enCuasi, particularCuasi } from "./cuasi";

const L = latex;
export interface Lineal2 extends Hallada { /** `parte + C₁·u + C₂·v`. */ readonly piezas: { readonly parte: E; readonly u: E; readonly v: E } | null }
const sin = (tipo: TipoEdo, notas: readonly NotaEdo[], pasos: readonly PasoEdo[] = []): Lineal2 => ({ tipo, explicitas: [], implicita: null, singulares: [], pasos, notas, piezas: null });

/** Las dos soluciones de `r² + p·r + q = 0` hechas funciones: `e^{rx}`, o `x^r` con la ecuación de Euler. */
export function baseDe(p: E, q: E, x: E, euler: boolean): { readonly u: E; readonly v: E; readonly raices: string } {
  const disc = simple(menos(prod(p, p), prod(num(4), q))), medio = simple(prod(num(-1, 2), p)), d = esNula(disc) ? 0 : Math.sign(evaluar(disc));
  const ln = fun("ln", absoluto(x)), elevada = (r: E): E => esNum(r, 0) ? UN : euler ? pot(r.t === "num" && r.v.d === 1n ? x : absoluto(x), r) : pot(NUM_E, prod(r, x));
  if (d === 0) { const e = elevada(medio); return { u: e, v: prod(euler ? ln : x, e), raices: `r=${L(medio)}` }; }
  const ancho = simple(prod(num(1, 2), raiz(d > 0 ? disc : neg(disc))));
  if (d > 0) {
    const [a, b] = [simple(sum(medio, ancho)), simple(menos(medio, ancho))];
    return { u: elevada(a), v: elevada(b), raices: `r_{1}=${L(a)},\\quad r_{2}=${L(b)}` };
  }
  const e = elevada(medio), angulo = simple(prod(ancho, euler ? ln : x));
  return { u: prod(e, fun("cos", angulo)), v: prod(e, fun("sin", angulo)), raices: `r=${esNum(medio, 0) ? "" : L(medio)}\\pm ${esNum(ancho, 1) ? "" : L(ancho)}\\,i` };
}

export function hallarSegundo(d: Edo): Lineal2 {
  const [y] = d.funciones, x = d.libre, X = sim(x), f = simple(d.f[0]), dp = derivar(f, D1), dy = derivar(f, y);
  if (!dp || !dy) return sin("segundo", ["sinMetodo"]);
  const a = simple(neg(dp)), b = simple(neg(dy)), g = simple(poner(poner(f, D1, CER), y, CER));
  if ([a, b].some((e) => contiene(e, y) || contiene(e, D1))) return sin("segundo", ["sinMetodo"]);
  const A = simple(prod(X, a)), B = simple(prod(X, X, b)), constantes = !contiene(a, x) && !contiene(b, x), euler = !constantes && !contiene(A, x) && !contiene(B, x);
  if (!constantes && !euler) return sin("segundo", ["sinMetodo"]);
  const tipo: TipoEdo = euler ? "euler" : "constantes", p = euler ? simple(menos(A, UN)) : a, q = euler ? B : b, { u, v, raices } = baseDe(p, q, X, euler);
  const pasos: PasoEdo[] = [paso("caracteristica", `${polinomio(p, q)}=0,\\quad ${raices}`), paso("homogenea", `${y}_{h}=${L(sum(prod(C1, u), prod(C2, v)))}`)];
  let parte: E | null = CER;
  if (!esNum(g, 0)) {
    const cs = a.t === "num" && b.t === "num" ? enCuasi(g, x) : null;
    if (cs) {
      parte = sum(...cs.map((c) => particularCuasi([(b as E & { v: Racional }).v, (a as E & { v: Racional }).v, UNO], c, x).e));
      parte = masCorta(simple(parte), parte);
      pasos.push(paso("particular", `${y}_{p}=${L(parte)}`));
    } else {
      const W = simple(menos(prod(u, derivar(v, x)!), prod(v, derivar(u, x)!))), i = [prod(v, g), prod(u, g)].map((e) => simple(div(e, W))), [I, J] = i.map((e) => integrar(e, x));
      pasos.push(paso("variacion", `${y}_{p}=-${suelta(u)}\\int ${suelta(i[0])}\\,d${x}+${suelta(v)}\\int ${suelta(i[1])}\\,d${x}`));
      if (!I || !J) return sin(tipo, ["sinPrimitiva"], pasos);
      parte = simple(sum(neg(prod(u, I)), prod(v, J)));
      pasos.push(paso("particular", `${y}_{p}=${L(parte)}`));
    }
  }
  const s = sum(parte, prod(C1, u), prod(C2, v));
  if (!cumple(s, f, x, y, 2, D1)) return sin(tipo, ["sinMetodo"]);
  return { tipo, explicitas: [s], implicita: null, singulares: [], notas: [], pasos: [...pasos, paso("general", `${y}=${L(s)}`)], piezas: { parte, u, v } };
}
const suelta = (e: E): string => e.t === "sum" ? `\\left(${L(e)}\\right)` : L(e);
export const polinomio = (p: E, q: E): string => L(sum(pot(sim("r"), num(2)), prod(p, sim("r")), q));

/** `a·C₁ + b·C₂ = c`, dos veces. */
export function dosPorDos([a, b, c]: readonly E[], [d, e, f]: readonly E[]): { readonly c1: E; readonly c2: E } | "sinSolucion" | "infinitas" {
  const det = simple(menos(prod(a, e), prod(b, d)));
  if (!esNula(det)) return { c1: simple(div(menos(prod(c, e), prod(b, f)), det)), c2: simple(div(menos(prod(a, f), prod(c, d)), det)) };
  const compatibles = esNula(menos(prod(a, f), prod(c, d))) && esNula(menos(prod(b, f), prod(c, e))), vacia = (r: readonly E[]): boolean => esNula(r[0]) && esNula(r[1]) && !esNula(r[2]);
  return compatibles && !vacia([a, b, c]) && !vacia([d, e, f]) ? "infinitas" : "sinSolucion";
}
export type Pasa2 = { readonly e: E; readonly tex: string } | NotaEdo;
export function conCondiciones({ piezas }: Lineal2, d: Edo, datos: readonly Dato[]): Pasa2 {
  if (!piezas) return "soloNumerica";
  const { parte, u, v } = piezas, x = d.libre, en = (e: E, k: Dato): E => simple(poner(k.cual ? derivar(e, x)! : e, x, k.en));
  const filas = datos.map((k) => [en(u, k), en(v, k), simple(menos(k.vale, en(parte, k)))]);
  if (filas.flat().some((e) => !Number.isFinite(evaluar(e)))) return "fueraDominio";
  const r = dosPorDos(filas[0], filas[1]);
  if (typeof r === "string") return r;
  const bruta = sum(parte, prod(r.c1, u), prod(r.c2, v)), e = masCorta(simple(bruta), bruta);
  const bien = datos.every((k) => Math.abs(evaluar(k.cual ? derivar(e, x)! : e, { [x]: k.x }) - k.v) <= 1e-7 * Math.max(1, Math.abs(k.v)));
  return bien ? { e, tex: `C_{1}=${L(r.c1)},\\quad C_{2}=${L(r.c2)}` } : "soloNumerica";
}
