import type { Expresion } from "../nucleo/expresion";
import type { Polinomio } from "../../math/polinomio";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import { reducirHermiteRacional, verificarReduccionHermiteRacional, type ReduccionHermiteRacional } from "./hermiteRacional";

export interface LogaritmosRaicesRacionales {
  /** r(t), with r*S' - N = cociente*S for the square-free Hermite N/S.
   * The producer reduces r modulo S; the checker accepts other valid witnesses. */
  readonly residuos: Polinomio;
  readonly cociente: Polinomio;
}
/** A real elementary primitive with implicit algebraic constants, on each
 * connected component of the ORIGINAL real domain. With Hermite remainder N/S:
 * P + A + sum(real roots a) r(a)*ln|x-a|
 *       + 2*Re sum(roots a with Im(a)>0) r(a)*Log(x-a).
 * S is square-free and ALL of its complex roots are included once. Principal
 * Log is only used for nonreal a, so no real path crosses its branch cut.
 * This structured value is not an Expresion AST or an indefinite-integral UI. */
export interface PrimitivaRacionalRaices {
  readonly tipo: "primitiva-racional-raices";
  readonly hermite: ReduccionHermiteRacional;
  readonly logaritmos: LogaritmosRaicesRacionales | null;
  readonly identidad: "derivada-real-en-dominio-original";
}

/** General rational logarithmic part by exact residues in Q[t]/(S), without
 * irreducible factoring, radical formulas or numerical complex roots. */
export function integrarRacionalRaices(e: Expresion, variable: string, opciones: OpcionesExactas = {}): ResultadoExacto<PrimitivaRacionalRaices> {
  return conRecursos(opciones, p => {
    const h = reducirHermiteRacional(e, variable, { recursos: p.r });
    if (h.estado !== "calculado") throw new FalloProveedor(h.estado, h.motivo);
    const { numerador: N, denominador: S } = h.valor.resto;
    let logaritmos: LogaritmosRaicesRacionales | null = null;
    if (N.length) {
      const derivada = p.derivada(S), b = p.bezout(derivada, S);
      if (b.mcd.length !== 1) throw new Error("Resto Hermite no libre de cuadrados");
      const residuos = p.dividir(p.producto(N, b.s), S).resto;
      const cociente = p.exacta(p.resta(p.producto(residuos, derivada), N), S);
      logaritmos = { residuos, cociente };
    }
    return { tipo: "primitiva-racional-raices", hermite: h.valor, logaritmos,
      identidad: "derivada-real-en-dominio-original" };
  });
}

/** Independent local proof. Hermite's checker binds P'+A'+N/S and original
 * exclusions to the source. The congruence proves r(a)=N(a)/S'(a) at EVERY
 * complex root. Lagrange partial fractions then prove the derivative of the
 * complete conjugate-paired logarithmic sum. No integration, Bezout inversion,
 * factorization, root isolation or numerical sampling is called here. */
export function verificarPrimitivaRacionalRaices(e: Expresion, variable: string, v: PrimitivaRacionalRaices, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    if (v.tipo !== "primitiva-racional-raices" || v.identidad !== "derivada-real-en-dominio-original" ||
        !verificarReduccionHermiteRacional(e, variable, v.hermite, { recursos: p.r })) return false;
    const N = p.entrada(v.hermite.resto.numerador), S = p.entrada(v.hermite.resto.denominador);
    if (!N.length) return v.logaritmos === null;
    if (v.logaritmos === null) return false;
    const residuos = p.entrada(v.logaritmos.residuos), cociente = p.entrada(v.logaritmos.cociente);
    return p.iguales(p.resta(p.producto(residuos, p.derivada(S)), N), p.producto(cociente, S));
  });
  return r.estado === "calculado" && r.valor;
}
