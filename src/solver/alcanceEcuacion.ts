// Ecuaciones en x e y que no dibujan una curva: las que cumple todo el plano y las que no cumple nadie.

import { parse, type MathNode } from "mathjs";
import { compilarExpresion } from "../algebra/evaluador";
import { leerEntradaSimbolica, verificarIgualdadReal } from "../CAS/api";
import { normalizarEntrada } from "../algebra/parser";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { Anillo, LimitePolinomios } from "../expresiones/polinomios";
import { enAnillo, textoXY } from "../expresiones/polinomiosXY";
import { ecuacionAPolinomio } from "../math/extraer";
import { esNulo2, gradoX, gradoY, sinComponentesDe } from "../math/polinomio2";
import { rac } from "../math/racional";
import { resolverBloque } from "../math/resolverSistema";
import { reconocerValor } from "./valorExacto";

export interface AlcanceEcuacion {
  readonly clase: "todo" | "ninguno";
  /** Con `false` se cumple en todos los puntos probados, y nada más. */
  readonly demostrado: boolean;
}

/** Con más, resolver el sistema puede llevar varios segundos y esto se pregunta al pintar. */
const GRADO_VACIA = 4, TERMINOS_VACIA = 5;
const EPS = Number.EPSILON;
/** Primer filtro, holgado: lo que lo pasa se compara después con el redondeo que puede acumular. */
const CASI = 1e-9;
/** Puntos repartidos por escalas, sin enteros ni simetrías: ahí coinciden cosas que no son iguales. */
const MUESTRA: readonly (readonly [number, number])[] = Array.from({ length: 240 }, (_, k) => {
  const r = 10 ** (-2 + 3.5 * ((k * 0.7548776662466927) % 1)), a = 2.399963229728653 * k + 0.317;
  return [r * Math.cos(a), r * Math.sin(a)];
});

function vaciaPolinomica(ecuacion: string): boolean {
  const q = ecuacionAPolinomio(ecuacion);
  if (!q) return false;
  try {
    const A = new Anillo(2), p = enAnillo(A, q.p);
    if (p.reduce((g, t) => Math.max(g, t.e[0] + t.e[1]), 0) > GRADO_VACIA || p.length > TERMINOS_VACIA) return false;
    // Si la curva tuviera puntos, el más cercano a (2, 1) cumpliría esta otra ecuación.
    const cercano = A.resta(
      A.producto(A.resta(A.variable(0), A.constante(rac(2n))), A.derivada(p, 1)),
      A.producto(A.resta(A.variable(1), A.constante(rac(1n))), A.derivada(p, 0)));
    const r = resolverBloque([`${textoXY(p)} = 0`, `${textoXY(cercano)} = 0`]);
    return r.tipo === "puntos" && r.puntos.length === 0 && !r.parcial && !r.aproximado;
  } catch (e) {
    if (e instanceof LimitePolinomios) return false;
    throw e;
  }
}

function iguales(izq: string, der: string): boolean {
  const a = leerEntradaSimbolica(izq, "lmath"), b = leerEntradaSimbolica(der, "lmath");
  return a !== null && b !== null && verificarIgualdadReal(a.expresion, b.expresion, { uso: "evaluar", variable: "x", supuestos: [] });
}

/** El valor de `n` y cuánto puede desviarlo el redondeo, nodo a nodo. */
function conRedondeo(n: MathNode, p: Readonly<Record<string, number>>): readonly [number, number] {
  const hijos: MathNode[] = [];
  n.forEach((h) => { hijos.push(h); });
  const operandos = n.type === "FunctionNode" ? hijos.slice(-(n as unknown as { args: readonly unknown[] }).args.length) : hijos;
  if (operandos.length === 0) {
    const v = compilarExpresion(n.toString())(p);
    return typeof v === "number" ? [v, 0] : [NaN, NaN];
  }
  const partes = operandos.map((h) => conRedondeo(h, p)), nombres = partes.map((_, i) => `redondeo_${i}`);
  const nuevo = n.map((h) => { const i = operandos.indexOf(h); return i < 0 ? h : parse(nombres[i]); });
  const evaluar = compilarExpresion(nuevo.toString()), con = (vs: readonly number[]): number => {
    const v = evaluar(Object.fromEntries(vs.map((q, i) => [nombres[i], q])));
    return typeof v === "number" ? v : NaN;
  };
  const valores = partes.map(([v]) => v), v = con(valores);
  const arrastrado = partes.reduce((s, [q, e], i) => s + (e === 0 ? 0 : Math.abs(con(valores.map((o, j) => (j === i ? q + e : o))) - v)), 0);
  return [v, arrastrado + 2 * EPS * Math.abs(v)];
}

/** Si `izq - der` vale siempre `c`, descontando el redondeo. */
function difierenEn(izq: string, der: string, c: number): boolean {
  const n = parse(`(${izq}) - (${der})`);
  return MUESTRA.slice(0, 40).every(([x, y]) => {
    const [d, error] = conRedondeo(n, { x, y });
    return Number.isNaN(d) || (!Number.isNaN(error) && Math.abs(d - c) <= 4 * error + 2 * EPS * Math.abs(c));
  });
}

/** `null` si la ecuación dibuja una curva, o si no se sabe. Sin intervalos escritos entre llaves. */
export function alcanceDe(ecuacion: string): AlcanceEcuacion | null {
  const lados = ecuacion.split("=");
  if (lados.length !== 2) return null;
  const [izq, der] = lados.map((s) => insertarProductoImplicito(normalizarEntrada(s.trim())));
  const f = compilarExpresion(izq), g = compilarExpresion(der);
  const q = lados.every((l) => l.trim()) ? ecuacionAPolinomio(ecuacion) : null;
  if (q) {
    const p = sinComponentesDe(q.p, q.denominador);
    if (esNulo2(p)) return { clase: "todo", demostrado: true };
    // En (x²−y²)/(x−y) = 2x solo quedaría x = y, y ahí la fracción no existe.
    if (gradoX(p) <= 0 && gradoY(p) <= 0) return { clase: "ninguno", demostrado: true };
  }
  const valores: { d: number; escala: number }[] = [];
  for (const [x, y] of MUESTRA) {
    const a: unknown = f({ x, y }), b: unknown = g({ x, y });
    if (typeof a === "number" && typeof b === "number" && Number.isFinite(a) && Number.isFinite(b))
      valores.push({ d: a - b, escala: Math.max(1, Math.abs(a), Math.abs(b)) });
  }
  if (valores.length < 12) return null;
  if (valores.every(({ d, escala }) => Math.abs(d) <= CASI * escala) && difierenEn(izq, der, 0))
    return { clase: "todo", demostrado: iguales(izq, der) };
  const d0 = valores.reduce((m, v) => (v.escala < m.escala ? v : m)).d;
  if (d0 !== 0 && valores.every(({ d, escala }) => Math.abs(d - d0) <= CASI * escala)) {
    const candidatos = [d0, Number(d0.toPrecision(12))].map((v) => reconocerValor(v)), hallado = candidatos.find((c) => difierenEn(izq, der, c.valor));
    const tex = hallado?.tex ?? null;
    if (hallado)
      return { clase: "ninguno", demostrado: tex !== null && iguales(izq, `(${der}) + (${insertarProductoImplicito(normalizarEntrada(tex))})`) };
  }
  const signo = Math.sign(d0);
  return signo !== 0 && valores.every(({ d }) => Math.sign(d) === signo) && vaciaPolinomica(ecuacion) ? { clase: "ninguno", demostrado: true } : null;
}
