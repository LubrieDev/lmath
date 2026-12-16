import { type Expresion, entero, racional, simbolo, suma, producto, potencia, resta } from "../nucleo/expresion";
import type { Polinomio } from "../../math/polinomio";
import type { Racional } from "../../math/racional";
import { extraerPolinomiosMultivariantes } from "./multivariante";
import { radicalizarIdealCeroDimensional, verificarRadicalIdealCeroDimensional, type RadicalIdealCeroDimensional } from "./radicalIdeal";
import { resolverSistemaPolinomicoExacto, verificarSistemaPolinomicoExacto, solucionesDeBaseGroebner, type SistemaPolinomicoExacto } from "./sistemaPolinomico";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";

export interface ProyeccionIdealFinito {
  readonly variables: readonly string[];
  readonly separador?: { readonly variable: string; readonly coeficientes: readonly Racional[] };
}
export type SistemaPolinomicoRefinado =
  | { readonly tipo: "directo"; readonly sistema: SistemaPolinomicoExacto; readonly motivoRefinamiento?: string }
  | { readonly tipo: "refinado"; readonly radical: RadicalIdealCeroDimensional; readonly proyeccion: ProyeccionIdealFinito;
      readonly sistema: SistemaPolinomicoExacto;
      /** Original variable order; null means that a finite projection was not proved. */
      readonly coordenadas: readonly Polinomio[] | null };
function exigir<T>(r: ResultadoExacto<T>): T {
  if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo); return r.valor;
}
function expresion(q: Polinomio, variable: string, p: PolinomiosExactos): Expresion {
  p.r.reservar(q.length); const x = simbolo(variable);
  return suma(q.flatMap((c, i) => {
    p.r.paso(); return c.n ? [i === 0 ? racional(c) : producto([racional(c), i === 1 ? x : potencia(x, entero(i))])] : [];
  }));
}
function ampliadas(ecuaciones: readonly Expresion[], variables: readonly string[], radical: RadicalIdealCeroDimensional, p: PolinomiosExactos): Expresion[] {
  const a = radical.anuladores.flatMap((h, i) => {
    const libre = p.entrada(h.libre), q = p.entrada(h.polinomio);
    return libre.length < q.length ? [expresion(libre, variables[i], p)] : [];
  });
  p.r.reservar(ecuaciones.length + a.length); return [...ecuaciones, ...a];
}
function ecuacionesProyeccion(ecuaciones: readonly Expresion[], variables: readonly string[], a: ProyeccionIdealFinito, p: PolinomiosExactos): Expresion[] {
  if (!a.separador) return [...ecuaciones];
  const s = a.separador;
  return [...ecuaciones, resta(simbolo(s.variable), suma(s.coeficientes.map((q, i) => producto([racional(p.r.entrada(q)), simbolo(variables[i])]))))];
}
function coordenadas(s: SistemaPolinomicoExacto, variables: readonly string[], a: ProyeccionIdealFinito): readonly Polinomio[] | null {
  return s.tipo === "finitas" ? variables.map(v => s.coordenadas[a.variables.indexOf(v)]) : null;
}
/** Preserve the old direct fragment; zero-dimensional nonshape ideals first
 * lose multiplicities, then try another coordinate and bounded separators.
 * Any unresolved projection remains explicit, never a finite numerical list. */
export function resolverSistemaPolinomicoRefinado(ecuaciones: readonly Expresion[], variables: readonly string[], opciones: OpcionesExactas = {}): ResultadoExacto<SistemaPolinomicoRefinado> {
  return conRecursos(opciones, p => refinarSistemaPolinomicoGenerado(ecuaciones, variables,
    exigir(resolverSistemaPolinomicoExacto(ecuaciones, variables, { recursos: p.r })), p));
}
/** Internal composition point: original was generated in this same session.
 * Radicalization still checks its basis before using any normal forms. */
export function refinarSistemaPolinomicoGenerado(ecuaciones: readonly Expresion[], variables: readonly string[], original: SistemaPolinomicoExacto,
  p: PolinomiosExactos): SistemaPolinomicoRefinado {
    const opt = { recursos: p.r };
    if (original.tipo !== "implicito" || original.certificado.dimension !== "cero-dimensional") return { tipo: "directo", sistema: original };
    const F = exigir(extraerPolinomiosMultivariantes(ecuaciones, variables, opt));
    const r = radicalizarIdealCeroDimensional(F, variables, { ...opt, baseInicial: original.certificado });
    if (r.estado === "no-soportado") return { tipo: "directo", sistema: original, motivoRefinamiento: r.motivo };
    const radical = exigir(r), base = ampliadas(ecuaciones, variables, radical, p);
    let proyeccion: ProyeccionIdealFinito = { variables: [...variables] }, sistema = solucionesDeBaseGroebner(radical.radical, p);
    if (sistema.tipo === "implicito" && variables.length > 1) {
      const alternativa = { variables: [...variables.slice(1), variables[0]] };
      const s = exigir(resolverSistemaPolinomicoExacto(base, alternativa.variables, opt));
      if (s.tipo !== "implicito") { proyeccion = alternativa; sistema = s; }
    }
    if (sistema.tipo === "implicito" && variables.length < 6 && base.length < 16) {
      let variable = "parametroSistema"; while (variables.includes(variable)) variable += "_0";
      for (let k = 1; k <= 3 && sistema.tipo === "implicito"; k++) {
        const coeficientes = variables.map((_, i) => p.r.racional(BigInt(k + 1) ** BigInt(i)));
        proyeccion = { variables: [...variables, variable], separador: { variable, coeficientes } };
        sistema = exigir(resolverSistemaPolinomicoExacto(ecuacionesProyeccion(base, variables, proyeccion, p), proyeccion.variables, opt));
      }
    }
    return { tipo: "refinado", radical, proyeccion, sistema, coordenadas: coordenadas(sistema, variables, proyeccion) };
}
/** No radicalization, normal-form power dependence, projection selection,
 * elimination or isolation. The checked radical proves zero-set preservation;
 * the checked extended ideal proves coverage in the offered parameter. */
export function verificarSistemaPolinomicoRefinado(ecuaciones: readonly Expresion[], variables: readonly string[], v: SistemaPolinomicoRefinado, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const opt = { recursos: p.r };
    if (v.tipo === "directo") return verificarSistemaPolinomicoExacto(ecuaciones, variables, v.sistema, opt);
    if (v.tipo !== "refinado") return false;
    const F = extraerPolinomiosMultivariantes(ecuaciones, variables, opt);
    if (F.estado !== "calculado" || !verificarRadicalIdealCeroDimensional(F.valor, variables, v.radical, opt)) return false;
    const a = v.proyeccion, nombres = [...variables];
    if (a.separador) {
      if (nombres.includes(a.separador.variable) || !/^[A-Za-z][A-Za-z0-9_]*$/.test(a.separador.variable) || a.separador.variable.length > 64 ||
        a.separador.coeficientes.length !== variables.length) return false;
      nombres.push(a.separador.variable);
    }
    if (a.variables.length !== nombres.length || new Set(a.variables).size !== nombres.length || a.variables.some(n => !nombres.includes(n))) return false;
    const base = ampliadas(ecuaciones, variables, v.radical, p), eqs = ecuacionesProyeccion(base, variables, a, p);
    if (!verificarSistemaPolinomicoExacto(eqs, a.variables, v.sistema, opt)) return false;
    const qs = coordenadas(v.sistema, variables, a);
    return qs ? !!v.coordenadas && v.coordenadas.length === qs.length && qs.every((q, i) => p.iguales(q, p.entrada(v.coordenadas![i]))) : v.coordenadas === null;
  });
  return r.estado === "calculado" && r.valor;
}
