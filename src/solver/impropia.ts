import { compilarFuncion } from "../algebra/evaluador";
import { normalizarEntrada } from "../algebra/parser";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { parse } from "mathjs";
import type { Nodo } from "../algebra/expr/nodo";
import { cerradaDe, cerradaLatex, restarCerradas, valorCerrado, type Cerrada } from "../math/simbolico/constanteCerrada";
import { integrarExpr } from "./integrar";
import { limiteLateral } from "./limite";
import { dependeDe, sinParentesis } from "../desarrollo/escritura";
import { polinomioDe, productoDe } from "../desarrollo/producto";
import { grado } from "../math/polinomio";
import { signo } from "../math/racional";

export type Impropia = { readonly tipo: "valor"; readonly valor: number; readonly cuerpo: string } | { readonly tipo: "diverge" };

const leer = (s: string): Nodo => parse(insertarProductoImplicito(normalizarEntrada(s))) as unknown as Nodo;
const numero = (s: string): number => {
  if (/\\infty|∞|Infinity/.test(s)) return /^\s*-/.test(s) ? -Infinity : Infinity;
  const v = compilarFuncion(leer(s).toString(), "x")(0);
  return typeof v === "number" ? v : NaN;
};
const real = (f: (x: number) => unknown) => (x: number): number => { const v = f(x); return typeof v === "number" ? v : NaN; };

/** Ningún salto ni polo en medio: `F` crece lo mismo que el área en un tramo interior. */
function continua(F: (x: number) => number, f: (x: number) => number, a: number, b: number): boolean {
  const desde = Number.isFinite(a) ? a : Number.isFinite(b) ? b - 20 : -20, hasta = Number.isFinite(b) ? b : Number.isFinite(a) ? a + 20 : 20;
  const p = Number.isFinite(a) ? desde + (hasta - desde) * 0.01 : desde, q = Number.isFinite(b) ? hasta - (hasta - desde) * 0.01 : hasta, n = 4000, h = (q - p) / n;
  let s = 0;
  for (let i = 0; i <= n; i++) { const v = f(p + i * h); if (!Number.isFinite(v)) return false; s += v * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2); }
  s *= h / 3;
  return Math.abs(F(q) - F(p) - s) <= 1e-5 * (1 + Math.abs(s));
}

const acotado = (n: Nodo): boolean => {
  const m = sinParentesis(n);
  if (!dependeDe(m)) return true;
  if (m.type === "FunctionNode") return ["sin", "cos", "atan"].includes(m.fn.name);
  return m.type === "OperatorNode" && ["+", "-", "*"].includes(m.op) && m.args.every(acotado);
};
/** `e^{-x}·sen x` se anula en el infinito aunque el seno no tenga límite allí. */
function seAnula(F: Nodo, v: number): boolean {
  const fs = [...productoDe(F).fs.values()];
  const baja = fs.find(({ base, exp }) => {
    const p = base.type === "OperatorNode" && base.op === "^" && base.args[0].name === "e" ? polinomioDe(base.args[1]) : null;
    return p && grado(p) === 1 && signo(p[1]) * signo(exp) * Math.sign(v) < 0;
  });
  return !Number.isFinite(v) && baja !== undefined && fs.every((f) => f === baja || f.exp.d === 1n && f.exp.n > 0n && acotado(f.base));
}

/** Barrow con límites exactos en los extremos infinitos o donde la primitiva no existe. */
export function impropiaExacta({ integrando, a, b }: { readonly integrando: string; readonly a: string; readonly b: string }): Impropia | null {
  try {
    const va = numero(a), vb = numero(b), primitiva = integrarExpr(integrando);
    if (!primitiva || !(va < vb)) return null;
    const F = real(compilarFuncion(primitiva, "x")), f = real(compilarFuncion(leer(integrando).toString(), "x")), nodo = parse(primitiva) as unknown as Nodo;
    if (!continua(F, f, va, vb)) return null;
    const en = (texto: string, v: number, lado: 1 | -1): Cerrada | "infinito" | null => {
      if (Number.isFinite(v) && Number.isFinite(F(v))) { const x = cerradaDe(leer(texto)); return x && cerradaDe(nodo, x); }
      if (seAnula(nodo, v)) return [];
      const l = limiteLateral(primitiva, "x", v, lado);
      if (l.tipo === "infinito" && !l.estimado) return "infinito";
      if (l.tipo !== "finito" || l.estimado || l.tex === null) return null;
      const c = cerradaDe(leer(l.tex));
      return c && Math.abs(valorCerrado(c) - l.valor) <= 1e-9 * (1 + Math.abs(l.valor)) ? c : null;
    };
    const arriba = en(b, vb, -1), abajo = en(a, va, 1);
    if (arriba === "infinito" || abajo === "infinito") return { tipo: "diverge" };
    const r = arriba && abajo && restarCerradas(arriba, abajo), cuerpo = r && cerradaLatex(r);
    return r && cuerpo ? { tipo: "valor", valor: valorCerrado(r), cuerpo } : null;
  } catch {
    return null;
  }
}

const PASOS_DE = [1 / 16, 1 / 32, 1 / 64], ALCANCE_DE = 4.2;

/** Cuadratura doble exponencial en un intervalo finito, singular solo en sus extremos. `null` si no se estabiliza. */
export function cuadraturaExtremos(f: (x: number) => number, a: number, b: number): number | null {
  const medio = (b - a) / 2, valores: number[] = [];
  for (const h of PASOS_DE) {
    let total = 0;
    for (let k = -Math.round(ALCANCE_DE / h); k <= ALCANCE_DE / h; k++) {
      const t = k * h, u = Math.PI / 2 * Math.sinh(t), resto = Math.exp(-Math.abs(u)) / Math.cosh(u);
      const x = t < 0 ? a + medio * resto : b - medio * resto;
      if (x === a || x === b) continue;
      const y = f(x);
      if (!Number.isFinite(y)) return null;
      total += y * Math.PI / 2 * Math.cosh(t) / Math.cosh(u) ** 2;
    }
    valores.push(total * h * medio);
  }
  const [v0, v1, v2] = valores, tolerancia = 1e-6 * (1 + Math.abs(v2));
  return Math.abs(v2 - v1) < tolerancia && Math.abs(v1 - v0) < tolerancia ? v2 : null;
}
