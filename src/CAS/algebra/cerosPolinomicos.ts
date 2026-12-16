import { type Expresion, entero, racional, producto, potencia } from "../nucleo/expresion";
import { type Racional, UNO, CERO } from "../../math/racional";
import { extraerPolinomiosMultivariantes, verificarCombinacionPolinomica, type PolinomioMultivariante } from "./multivariante";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

export interface FactorCerosPolinomicos { readonly expresion: Expresion; readonly multiplicidad: number }
/** A zero-set certificate, not a factorization into irreducibles or an ideal
 * equality. For producto: source = unidad*product(f_i^m_i), reducida = product(f_i).
 * All expressions must be total rational polynomials before any cancellation. */
export interface ReduccionCerosPolinomicos {
  readonly tipo: "producto" | "todo"; readonly unidad: Racional;
  readonly factores: readonly FactorCerosPolinomicos[]; readonly reducida: Expresion;
}
function exigir<T>(r: ResultadoExacto<T>): T {
  if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo); return r.valor;
}
/** Remove only exposed products/powers, including exact zero summands. Sums
 * with multiple nonzero terms remain atoms; no multivariate factorizer is claimed. */
export function reducirCerosPolinomicos(expresion: Expresion, variables: readonly string[], opciones: OpcionesExactas = {}): ResultadoExacto<ReduccionCerosPolinomicos> {
  return conRecursos(opciones, p => {
    const opt = { recursos: p.r }, cache = new Map<Expresion, PolinomioMultivariante>();
    const polinomio = (e: Expresion): PolinomioMultivariante => {
      const anterior = cache.get(e); if (anterior) return anterior;
      const f = exigir(extraerPolinomiosMultivariantes([e], variables, opt))[0]; p.r.reservar(1); cache.set(e, f); return f;
    };
    // Admission visits every original child, including zero multiples and powers.
    const original = polinomio(expresion);
    if (!original.length) return { tipo: "todo", unidad: CERO, factores: [], reducida: entero(0) };
    let unidad = UNO;
    const factores: FactorCerosPolinomicos[] = [], formas: PolinomioMultivariante[] = [];
    const elevar = (q: Racional, m: number): Racional => {
      let v = UNO, b = q;
      while (m) { p.r.paso(); if (m % 2) v = p.r.producto(v, b); m = Math.floor(m / 2); if (m) b = p.r.producto(b, b); }
      return v;
    };
    const iguales = (a: PolinomioMultivariante, b: PolinomioMultivariante): boolean =>
      a.length === b.length && a.every((t, i) => { p.r.paso(); return t.coeficiente.n === b[i].coeficiente.n &&
        t.coeficiente.d === b[i].coeficiente.d && t.exponentes.every((n, j) => n === b[i].exponentes[j]); });
    const visitar = (e: Expresion, m: number): void => {
      p.r.paso(); p.r.grado(m); const f = polinomio(e);
      if (f.length === 1 && f[0].exponentes.every(n => n === 0)) { unidad = p.r.producto(unidad, elevar(f[0].coeficiente, m)); return; }
      if (e.clase === "producto") { e.factores.forEach(h => visitar(h, m)); return; }
      if (e.clase === "potencia" && e.exponente.clase === "literal" && e.exponente.numero.clase === "racional" &&
        e.exponente.numero.valor.d === 1n && e.exponente.numero.valor.n > 0n) {
        visitar(e.base, m * Number(e.exponente.numero.valor.n)); return;
      }
      if (e.clase === "suma") {
        const noNulos = e.sumandos.filter(h => polinomio(h).length > 0);
        if (noNulos.length === 1) { visitar(noNulos[0], m); return; }
      }
      // Normalize each exposed factor by its nonzero leading coefficient.
      const c = f[0].coeficiente, inverso = p.r.cociente(UNO, c);
      p.r.reservar(f.length * (variables.length + 1));
      const monico = f.map(t => ({ ...t, coeficiente: p.r.producto(t.coeficiente, inverso) }));
      unidad = p.r.producto(unidad, elevar(c, m));
      const i = formas.findIndex(g => iguales(g, monico));
      if (i >= 0) { const multiplicidad = factores[i].multiplicidad + m; p.r.grado(multiplicidad); factores[i] = { ...factores[i], multiplicidad }; }
      else {
        if (factores.length >= 12) throw new FalloProveedor("no-soportado", "más de doce factores expuestos");
        p.r.reservar(2); formas.push(monico);
        factores.push({ expresion: c.n === c.d ? e : producto([racional(inverso), e]), multiplicidad: m });
      }
    };
    visitar(expresion, 1);
    return { tipo: "producto", unidad, factores, reducida: producto(factores.map(f => f.expresion)) };
  });
}
/** Checks only total-polynomial identities and positive integer multiplicities.
 * No structural reduction, factorization, Groebner generation or root sampling. */
export function verificarReduccionCerosPolinomicos(expresion: Expresion, variables: readonly string[], v: ReduccionCerosPolinomicos,
  opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const opt = { recursos: p.r }, unidad = p.r.entrada(v.unidad);
    if (v.factores.length > 12) return false;
    const originales = exigir(extraerPolinomiosMultivariantes([expresion, v.reducida], variables, opt));
    if (v.tipo === "todo") return !originales[0].length && !originales[1].length && unidad.n === 0n && v.factores.length === 0;
    if (v.tipo !== "producto" || !unidad.n || !originales[0].length) return false;
    for (const f of v.factores) {
      p.r.paso(); if (!Number.isSafeInteger(f.multiplicidad) || f.multiplicidad < 1) return false;
      p.r.grado(f.multiplicidad);
    }
    const conMultiplicidades = producto([racional(unidad), ...v.factores.map(f => potencia(f.expresion, entero(f.multiplicidad)))]);
    const reducido = producto(v.factores.map(f => f.expresion));
    const propuestos = exigir(extraerPolinomiosMultivariantes([conMultiplicidades, reducido], variables, opt));
    const uno = [{ exponentes: variables.map(() => 0), coeficiente: UNO }];
    return verificarCombinacionPolinomica(originales[0], [propuestos[0]], [uno], variables, opt) &&
      verificarCombinacionPolinomica(originales[1], [propuestos[1]], [uno], variables, opt);
  });
  return r.estado === "calculado" && r.valor;
}
