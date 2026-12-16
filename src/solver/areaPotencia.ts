import { parse } from "mathjs";
import { valorConstanteEstable } from "../algebra/expr/valorConstante";
import { exponenteRacional } from "../algebra/potenciaRacional";
import type { Nodo } from "../algebra/expr/nodo";
import { constanteExacta } from "../math/simbolico/constanteExacta";
import { rac, suma, resta, type Racional } from "../math/racional";

interface Monomio { coef: number; exp: Racional; negativo: boolean; cero: boolean }
export type AreaPotencia = { valor: number; impropia: boolean } | { fallo: "dominio" | "divergente" };

/** Reconoce productos y cocientes de constantes y potencias de x. Conserva el
 * dominio de cada factor, incluso si su coeficiente es cero o se cancela x. */
function monomio(n: Nodo): Monomio | null {
  if (n.type === "ParenthesisNode") return monomio(n.content);
  if (!n.filter(v => v.isSymbolNode === true && v.name === "x").length) {
    const coef = valorConstanteEstable(n);
    return typeof coef === "number" && Number.isFinite(coef)
      ? { coef, exp: rac(0n), negativo: true, cero: true } : null;
  }
  if (n.isSymbolNode && n.name === "x") return { coef: 1, exp: rac(1n), negativo: true, cero: true };
  if (n.op === "-" && n.args.length === 1) {
    const m = monomio(n.args[0]);
    return m && { ...m, coef: -m.coef };
  }
  if (n.op === "^") {
    let base = n.args[0];
    while (base.type === "ParenthesisNode") base = base.content;
    const exp = constanteExacta(n.args[1]);
    if (!base.isSymbolNode || base.name !== "x" || !exp) return null;
    const escrita = exponenteRacional(n.args[1]);
    return { coef: 1, exp, negativo: exp.d === 1n || (escrita !== null && escrita[1] % 2 === 1), cero: exp.n > 0n };
  }
  if ((n.op === "*" || n.op === "/") && n.args.length === 2) {
    const a = monomio(n.args[0]), b = monomio(n.args[1]);
    if (!a || !b || (n.op === "/" && b.coef === 0)) return null;
    return {
      coef: n.op === "*" ? a.coef * b.coef : a.coef / b.coef,
      exp: n.op === "*" ? suma(a.exp,b.exp) : resta(a.exp,b.exp),
      negativo: a.negativo && b.negativo,
      cero: a.cero && b.cero && (n.op !== "/" || b.exp.n === 0n),
    };
  }
  return null;
}

/** Integral analítica de k*x^p, sin escaneo ni cuadratura. La diferencia de
 * potencias usa expm1 para intervalos estrechos y exponentes próximos a -1. */
export function areaPotencia(norm: string, a: number, b: number, extremos?: readonly [string,string]): AreaPotencia | null {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  try {
    const m = monomio(parse(norm) as unknown as Nodo);
    if (!m || !Number.isFinite(m.coef)) return null;
    const lo = Math.min(a,b), hi = Math.max(a,b), orient = a <= b ? 1 : -1;
    // Mantiene la convención de areaDefinida para un intervalo vacío. Las
    // constantes inválidas del integrando se rechazan antes, en el llamador.
    if (a === b) return { valor: 0, impropia: false };
    if (lo < 0 && !m.negativo) return { fallo: "dominio" };
    const tocaCero = lo <= 0 && hi >= 0;
    const q = suma(m.exp,rac(1n));
    if (tocaCero && q.n <= 0n && m.coef !== 0) return { fallo: "divergente" };
    if (m.coef === 0) return { valor: 0, impropia: tocaCero && !m.cero };
    const p1 = Number(q.n)/Number(q.d);
    const ra = extremos ? constanteExacta(parse(extremos[0]) as unknown as Nodo) : null;
    const rb = extremos ? constanteExacta(parse(extremos[1]) as unknown as Nodo) : null;
    const ancho = ra && rb ? resta(rb,ra) : null;
    const distancia = ancho ? Math.abs(Number(ancho.n)/Number(ancho.d)) : hi-lo;
    const tramo = (desde: number, hasta: number, coef: number): number => {
      if (desde === hasta) return 0;
      const logRazon = Math.log1p((lo*hi > 0 ? distancia : hasta-desde)/desde);
      if (q.n === 0n) return coef * logRazon;
      if (desde === 0) return coef * Math.pow(hasta,p1)/p1;
      return coef * Math.pow(desde,p1) * Math.expm1(p1*logRazon)/p1;
    };
    let valor = 0;
    if (hi > 0) valor += tramo(Math.max(0,lo),hi,m.coef);
    if (lo < 0) {
      const coefNeg = m.coef * (m.exp.n % 2n === 0n ? 1 : -1);
      valor += tramo(Math.max(0,-hi),-lo,coefNeg);
    }
    return Number.isFinite(valor) ? { valor: orient*valor, impropia: tocaCero && !m.cero } : null;
  } catch { return null; }
}
