import { parse } from "mathjs";
import { desParen, type Nodo } from "../../algebra/expr/nodo";
import { compilarExpresion } from "../../algebra/evaluador";
import { normalizarEntrada } from "../../algebra/parser";
import { Anillo, LimitePolinomios, type Poli } from "../../expresiones/polinomios";
import { enAnillo, textoXY } from "../../expresiones/polinomiosXY";
import { restriccionesDe } from "../../math/dominio";
import { ecuacionAPolinomio } from "../../math/extraer";
import { racionalDentroDePresupuesto } from "../../math/limiteExtraccion";
import { raicesReales } from "../../math/polinomio";
import { gradoX, gradoY, sinComponentesDe } from "../../math/polinomio2";
import { CERO, esCero, type Racional } from "../../math/racional";
import { despejeExplicito } from "../../solver/despejar";
import { crearFuncionReal } from "../fields/funcionRealMathjs";
import { insertarProductoImplicito } from "../parsing/productoImplicito";
import { separarRestriccion } from "../parsing/restriccionDominio";
import { noTras } from "../../algebra/patronAislado";

/** Una ecuación `F = 0` partida en las curvas que la forman. */
export interface PartesImplicita {
  readonly verticales: readonly number[];
  readonly horizontales: readonly number[];
  /** Ecuaciones de las demás piezas, ya con la restricción de la original. */
  readonly curvas: readonly string[];
}

const CACHE = new Map<string, PartesImplicita | null>();

const leer = (s: string): Nodo => desParen(parse(insertarProductoImplicito(normalizarEntrada(s))) as unknown as Nodo);
const esNulo = (n: Nodo): boolean => n.type === "ConstantNode" && n.value === 0;

function factoresEscritos(n0: Nodo): Nodo[] {
  const n = desParen(n0);
  if (n.type !== "OperatorNode") return [n];
  if (n.op === "*") return n.args.flatMap(factoresEscritos);
  if (n.op === "-" && n.args.length === 1) return factoresEscritos(n.args[0]);
  if (n.op === "^") {
    const k = desParen(n.args[1]);
    if (k.type === "ConstantNode" && Number.isInteger(k.value) && k.value >= 1) return factoresEscritos(n.args[0]);
  }
  return [n];
}


function raicesDe(p: Poli, i: 0 | 1): number[] {
  const cs: Racional[] = Array.from({ length: Math.max(...p.map((t) => t.e[i])) + 1 }, () => CERO);
  for (const t of p) cs[t.e[i]] = t.c;
  return raicesReales(cs).map((r) => r.valor);
}

/** Variables del plano que aparecen de verdad en una ecuación sin restricción. */
export const variablesDe = (s: string): ("x" | "y")[] => (["x", "y"] as const).filter((v) => noTras(/[a-zA-Z0-9_]/, new RegExp(`${v}(?![a-zA-Z0-9_])`)).test(insertarProductoImplicito(normalizarEntrada(s))));

function valorUnico(pieza: string, variable: "x" | "y"): number | null {
  const enY = variable === "y" ? pieza : insertarProductoImplicito(normalizarEntrada(pieza)).replace(noTras(/[a-zA-Z0-9_]/, /x(?![a-zA-Z0-9_])/g), "y");
  const f = despejeExplicito(enY);
  if (f === null || variablesDe(f).length > 0) return null;
  const v = crearFuncionReal(f).eval(0);
  return Number.isFinite(v) ? v : null;
}

const PUNTOS_SUELTOS = [[0.7318, -1.2743], [-2.4137, 0.3891], [1.9173, 2.6531], [-0.5279, -3.1417]] as const;

/** Vale cero en todos los puntos probados. No demuestra que sea nula, pero basta para no partir por ella. */
function pareceNula(pieza: string): boolean {
  const [a, b] = pieza.split("=").map((l) => compilarExpresion(leer(l).toString()));
  return PUNTOS_SUELTOS.every(([x, y]) => Math.abs(Number(a({ x, y })) - Number(b({ x, y }))) <= 1e-13);
}

/**
 * `null` si la ecuación no se parte o si no se puede asegurar que las piezas juntas sean exactamente
 * la curva escrita: con un factor de dominio parcial (`x·ln y = 0`) la recta `x = 0` no llega a todo el plano.
 * También con un factor que vale cero en todas partes: ahí la ecuación se cumple en el plano entero.
 */
export function partirImplicita(fuente: string): PartesImplicita | null {
  const guardado = CACHE.get(fuente);
  if (guardado !== undefined) return guardado;
  let sale: PartesImplicita | null = null;
  try { sale = calcular(fuente); } catch (e) { if (!(e instanceof LimitePolinomios) && !(e instanceof SyntaxError)) sale = null; }
  if (CACHE.size >= 128) CACHE.clear();
  CACHE.set(fuente, sale);
  return sale;
}

function calcular(fuente: string): PartesImplicita | null {
  const { expr, restriccion, ilegible } = separarRestriccion(fuente);
  if (ilegible) return null;
  const lados = expr.split("=");
  if (lados.length !== 2) return null;
  const [a, b] = lados.map(leer), cola = restriccion ? ` ${restriccion.texto}` : "";
  const escritos = esNulo(b) ? factoresEscritos(a) : esNulo(a) ? factoresEscritos(b) : null;
  const conDominio = escritos !== null && escritos.length > 1 && escritos.some((n) => (restriccionesDe(n.toString())?.length ?? 1) > 0);
  if (conDominio && ![a, b].every(racionalDentroDePresupuesto)) return null;
  // `tan(xy)·cos(xy) = 0` no se cumple donde el coseno es cero.
  if (escritos !== null && escritos.length > 1 && /tan|cot|sec|csc/.test(expr)) return null;
  const piezas = escritos && escritos.length > 1 && !conDominio ? escritos.map((n) => `${n.toString()}=0`) : [expr];

  const verticales = new Set<number>(), horizontales = new Set<number>(), curvas = new Set<string>();
  let partida = piezas.length > 1;
  if ([a, b].every(racionalDentroDePresupuesto) && ecuacionAPolinomio(expr)?.p.every((c) => c.every(esCero))) return { verticales: [], horizontales: [], curvas: [] };
  if (piezas.some(pareceNula)) return null;
  for (const pieza of piezas) {
    const n = pieza.split("=").map(leer);
    const q = n.every(racionalDentroDePresupuesto) ? ecuacionAPolinomio(pieza) : null;
    const limpia = q && sinComponentesDe(q.p, q.denominador);
    if (!q || !limpia) {
      if (conDominio) return null;
      const vs = variablesDe(pieza);
      if (vs.length === 0 && partida) continue;
      const recta = vs.length === 1 ? valorUnico(pieza, vs[0]) : null;
      if (recta !== null) { (vs[0] === "x" ? verticales : horizontales).add(recta); partida = true; continue; }
      if (!partida) return null;
      curvas.add(`${pieza}${cola}`);
      continue;
    }
    const A = new Anillo(2), f = A.factorizar(enAnillo(A, limpia));
    // Sin el denominador, el trazado no tropieza con los puntos en los que la ecuación escrita divide entre cero.
    if (gradoX(q.denominador) > 0 || gradoY(q.denominador) > 0) partida = true;
    if (!f.factores.length && partida && piezas.length > 1) continue;
    if (f.factores.length > 1 || f.factores.some((g) => g.k > 1)) partida = true;
    for (const { p } of f.factores) {
      const x = A.grado(p, 0) > 0, y = A.grado(p, 1) > 0;
      if (x && y) { curvas.add(`${textoXY(p)}=0${cola}`); continue; }
      partida = true;
      for (const r of raicesDe(p, x ? 0 : 1)) (x ? verticales : horizontales).add(r);
    }
  }
  if (!partida) return null;
  const orden = (s: Set<number>): number[] => [...s].sort((u, v) => u - v);
  return { verticales: orden(verticales), horizontales: orden(horizontales), curvas: [...curvas] };
}

