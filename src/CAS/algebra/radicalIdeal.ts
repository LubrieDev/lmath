import { CERO, UNO, negado, type Racional } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import { calcularGroebner, verificarGroebner, reducirPorGroebner, verificarCombinacionPolinomica,
  type BaseGroebner, type PolinomioMultivariante } from "./multivariante";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { verificarProveedorExacto } from "../transformar/exactos/verificar";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import type { PolinomiosExactos, FactorizacionExacta } from "../transformar/exactos/polinomios";

export interface AnuladorCoordenada {
  readonly variable: string; readonly polinomio: Polinomio;
  /** q(variable) = sum_j cocientes[j] * original.base[j]. */
  readonly cocientes: readonly PolinomioMultivariante[];
  readonly factorizacion: FactorizacionExacta; readonly libre: Polinomio;
}
export type RadicalIdealCeroDimensional =
  | { readonly tipo: "unidad"; readonly original: BaseGroebner; readonly radical: BaseGroebner; readonly anuladores: readonly [] }
  | { readonly tipo: "cero-dimensional"; readonly original: BaseGroebner; readonly radical: BaseGroebner;
      readonly anuladores: readonly AnuladorCoordenada[] };
export interface OpcionesRadicalIdeal extends OpcionesExactas {
  /** Optional existing certificate, checked before normal-form computations. */
  readonly baseInicial?: BaseGroebner;
}
const MAX_GRADO_ANULADOR = 32;
function exigir<T>(r: ResultadoExacto<T>): T {
  if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo); return r.valor;
}
function levantar(q: Polinomio, i: number, n: number, p: PolinomiosExactos): PolinomioMultivariante {
  p.r.reservar(q.length * (n + 1));
  return q.flatMap((coeficiente, k) => coeficiente.n ? [{ coeficiente, exponentes: Array.from({ length: n }, (_, j) => j === i ? k : 0) }] : []);
}
/** Incremental exact dependence of 1,x_i,x_i²,... in Q[x]/I. Only the first
 * relation is generated, but minimality is not needed by the verifier. */
function anulador(base: BaseGroebner, i: number, p: PolinomiosExactos): Polinomio {
  const filas: { pivote: string; valor: ReadonlyMap<string, Racional>; combinacion: readonly Racional[] }[] = [];
  for (let k = 0; k <= MAX_GRADO_ANULADOR; k++) {
    p.r.paso(); p.r.grado(k);
    const normal = exigir(reducirPorGroebner(levantar([...p.r.ceros(k), UNO], i, base.variables.length, p), base, { recursos: p.r })).resto;
    p.r.reservar(normal.length + k); const v = new Map(normal.map(t => [t.exponentes.join(","), t.coeficiente]));
    const combinacion = p.r.ceros(k);
    for (const f of filas) {
      p.r.paso(); const q = v.get(f.pivote); if (!q?.n) continue;
      for (const [m, c] of f.valor) {
        p.r.paso(); const valor = p.r.suma(v.get(m) ?? CERO, negado(p.r.producto(q, c)));
        if (valor.n) { if (!v.has(m)) p.r.reservar(1); v.set(m, valor); } else v.delete(m);
      }
      for (let j = 0; j < f.combinacion.length; j++) combinacion[j] = p.r.suma(combinacion[j], p.r.producto(q, f.combinacion[j]));
    }
    if (!v.size) return [...combinacion.map(negado), UNO];
    const [pivote, c] = v.entries().next().value!, escala = p.r.cociente(UNO, c);
    p.r.reservar(v.size + k + 1);
    filas.push({ pivote, valor: new Map([...v].map(([m, q]) => [m, p.r.producto(q, escala)])),
      combinacion: [...combinacion.map(q => negado(p.r.producto(q, escala))), escala] });
  }
  throw new FalloProveedor("no-soportado", "anulador de coordenada de grado mayor que 32");
}
function ampliar(originales: readonly PolinomioMultivariante[], a: readonly AnuladorCoordenada[], n: number, p: PolinomiosExactos): PolinomioMultivariante[] {
  const adicionales = a.flatMap((h, i) => {
    const libre = p.entrada(h.libre), q = p.entrada(h.polinomio);
    return libre.length < q.length ? [levantar(libre, i, n, p)] : [];
  });
  if (originales.length + adicionales.length > 16) throw new FalloProveedor("no-soportado", "más de dieciséis generadores tras radicalización");
  p.r.reservar(originales.length + adicionales.length); return [...originales, ...adicionales];
}
/** In characteristic zero, adjoining the square-free parts of coordinate
 * annihilators kills nilpotents without changing the complex or real zero set.
 * This is the ordinary radical of a finite ideal, not the real radical. */
export function radicalizarIdealCeroDimensional(originales: readonly PolinomioMultivariante[], variables: readonly string[],
  opciones: OpcionesRadicalIdeal = {}): ResultadoExacto<RadicalIdealCeroDimensional> {
  return conRecursos(opciones, p => {
    const opt = { recursos: p.r }, original = opciones.baseInicial ?? exigir(calcularGroebner(originales, variables, opt));
    if (!verificarGroebner(originales, variables, original, opt)) { p.r.paso(0); throw new FalloProveedor("entrada-invalida", "base original de radicalización sin certificado"); }
    if (original.dimension === "ideal-unidad") return { tipo: "unidad", original, radical: original, anuladores: [] };
    if (original.dimension !== "cero-dimensional") throw new FalloProveedor("no-soportado", "radicalización requiere un ideal cero-dimensional");
    const anuladores = variables.map((variable, i): AnuladorCoordenada => {
      const polinomio = anulador(original, i, p), division = exigir(reducirPorGroebner(levantar(polinomio, i, variables.length, p), original, opt));
      if (division.resto.length) throw new Error("Anulador fuera del ideal original");
      const factorizacion = p.factorizar(polinomio), libre = factorizacion.factores.reduce((s, f) => p.producto(s, f.factor), [UNO] as Polinomio);
      return { variable, polinomio, cocientes: division.cocientes, factorizacion, libre };
    });
    const aumentados = ampliar(originales, anuladores, variables.length, p), radical = exigir(calcularGroebner(aumentados, variables, opt));
    if (radical.dimension !== "cero-dimensional") throw new Error("Radicalización cambió la dimensión del ideal finito");
    return { tipo: "cero-dimensional", original, radical, anuladores };
  });
}
/** Does not compute normal-form powers, solve dependencies, factor, divide by
 * a Groebner basis or generate either basis. It checks membership identities,
 * square-free factor certificates and equality of the enlarged ideal. Any
 * nonzero coordinate annihilators work; they need not be the generator's ones. */
export function verificarRadicalIdealCeroDimensional(originales: readonly PolinomioMultivariante[], variables: readonly string[],
  v: RadicalIdealCeroDimensional, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const opt = { recursos: p.r };
    if (!verificarGroebner(originales, variables, v.original, opt)) return false;
    if (v.tipo === "unidad") return v.anuladores.length === 0 && v.original.dimension === "ideal-unidad" &&
      v.radical.dimension === "ideal-unidad" && verificarGroebner(originales, variables, v.radical, opt);
    if (v.tipo !== "cero-dimensional" || v.original.dimension !== "cero-dimensional" || v.radical.dimension !== "cero-dimensional" || v.anuladores.length !== variables.length) return false;
    for (let i = 0; i < variables.length; i++) {
      const h = v.anuladores[i], q = p.entrada(h.polinomio), libre = p.entrada(h.libre);
      if (h.variable !== variables[i] || q.length < 2 || q.length > MAX_GRADO_ANULADOR + 1 || !p.iguales(q, p.monico(q))) return false;
      if (!verificarCombinacionPolinomica(levantar(q, i, variables.length, p), v.original.base, h.cocientes, variables, opt)) return false;
      if (verificarProveedorExacto({ operacion: "factorizar", polinomio: q }, { operacion: "factorizar", ...h.factorizacion }, opt).estado !== "demostrada") return false;
      const producto = h.factorizacion.factores.reduce((s, f) => p.producto(s, p.entrada(f.factor)), [UNO] as Polinomio);
      if (!p.iguales(libre, producto)) return false;
    }
    return verificarGroebner(ampliar(originales, v.anuladores, variables.length, p), variables, v.radical, opt);
  });
  return r.estado === "calculado" && r.valor;
}
