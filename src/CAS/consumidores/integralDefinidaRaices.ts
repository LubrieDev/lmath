import type { Polinomio } from "../../math/polinomio";
import { CERO, UNO, negado, type Racional } from "../../math/racional";
import type { PuntoLimiteRacional } from "./limiteRacional";
import { integrarRacionalRaices, verificarPrimitivaRacionalRaices, type PrimitivaRacionalRaices } from "./integralRacionalRaices";
import { convergenciaRacional, verificarConvergenciaRacional, type ConvergenciaRacional, type PeticionConvergenciaRacional } from "./convergenciaRacional";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";

export type ExtremoPrimitivaRaices =
  | { readonly tipo: "finito"; readonly punto: Racional; readonly racional: Racional }
  | { readonly tipo: "infinito"; readonly signo: -1 | 1; readonly racional: Racional;
      readonly coeficienteLogaritmico: Racional; readonly fase: 0 | 1 };
export interface TerminoLogaritmicoRaices { readonly punto: Racional; readonly coeficiente: Racional }
export interface SumaLogaritmicaConstante {
  readonly polinomio: Polinomio;
  readonly residuos: Polinomio;
  /** Sum c*L(q), with the same real/conjugate-paired L as the primitive. */
  readonly terminos: readonly TerminoLogaritmicoRaices[];
  /** Multiplies 2*pi*Im(sum over Im(a)>0 of r(a)). */
  readonly fase: Racional;
}
export interface ValorIntegralRaices { readonly racional: Racional; readonly logaritmos: SumaLogaritmicaConstante | null }
export type IntegralDefinidaRaices =
  | { readonly tipo: "divergente"; readonly convergencia: ConvergenciaRacional }
  | { readonly tipo: "valor"; readonly convergencia: ConvergenciaRacional; readonly primitiva: PrimitivaRacionalRaices;
      readonly inferior: ExtremoPrimitivaRaices; readonly superior: ExtremoPrimitivaRaices;
      readonly valor: ValorIntegralRaices; readonly metodo: "barrow-raices-con-extremos-y-fases-verificados" };
const iguales = (a: Racional, b: Racional) => a.n === b.n && a.d === b.d;
const restar = (a: Racional, b: Racional, p: PolinomiosExactos) => p.r.suma(a, negado(b));

function extremo(h: PrimitivaRacionalRaices, q: PuntoLimiteRacional, p: PolinomiosExactos): ExtremoPrimitivaRaices {
  const v = h.hermite;
  if (q.tipo === "finito") {
    const d = p.evaluar(v.racional.denominador, q.valor);
    if (!d.n || !p.evaluar(v.resto.denominador, q.valor).n)
      throw new FalloProveedor("entrada-invalida", "extremo en polo de la primitiva");
    return { tipo: "finito", punto: q.valor, racional: p.r.suma(p.evaluar(v.polinomio, q.valor),
      p.r.cociente(p.evaluar(v.racional.numerador, q.valor), d)) };
  }
  // Sum of all residues is the t^(deg(S)-1) coefficient of N. Cancellation
  // must hold at EACH infinite endpoint, before subtracting endpoint values.
  const traza = v.resto.numerador[v.resto.denominador.length - 2] ?? CERO;
  if (p.normal(v.polinomio).length || traza.n)
    throw new FalloProveedor("no-soportado", "crecimiento no finito de la primitiva en infinito");
  return { tipo: "infinito", signo: q.signo, racional: CERO, coeficienteLogaritmico: CERO,
    fase: h.logaritmos !== null && q.signo === -1 ? 1 : 0 };
}
function valor(h: PrimitivaRacionalRaices, inferior: ExtremoPrimitivaRaices, superior: ExtremoPrimitivaRaices,
  p: PolinomiosExactos): ValorIntegralRaices {
  const racional = restar(superior.racional, inferior.racional, p), terminos: TerminoLogaritmicoRaices[] = [];
  if (h.logaritmos === null) return { racional, logaritmos: null };
  if (inferior.tipo === "finito") terminos.push({ punto: inferior.punto, coeficiente: negado(UNO) });
  if (superior.tipo === "finito") terminos.push({ punto: superior.punto, coeficiente: UNO });
  if (terminos.length === 2 && iguales(terminos[0].punto, terminos[1].punto)) terminos.length = 0;
  const fase = p.r.racional(BigInt((superior.tipo === "infinito" ? superior.fase : 0) -
    (inferior.tipo === "infinito" ? inferior.fase : 0)));
  return { racional, logaritmos: terminos.length || fase.n ? {
    polinomio: h.hermite.resto.denominador, residuos: h.logaritmos.residuos, terminos, fase,
  } : null };
}

/** Complete ordinary Q(x) definite values with rational or signed-infinite
 * endpoints, subject to shared capacity. Logarithmic sums are evaluated at
 * finite constants; infinity contributes its proved finite phase. Never PV. */
export function integralDefinidaRaices(s: PeticionConvergenciaRacional, opciones: OpcionesExactas = {}): ResultadoExacto<IntegralDefinidaRaices> {
  return conRecursos(opciones, p => {
    const opt = { recursos: p.r }, c = convergenciaRacional(s, opt);
    if (c.estado !== "calculado") throw new FalloProveedor(c.estado, c.motivo);
    if (!verificarConvergenciaRacional(s, c.valor, opt)) {
      p.r.paso(0); throw new FalloProveedor("entrada-invalida", "convergencia no verificada");
    }
    if (c.valor.tipo === "divergente") return { tipo: "divergente", convergencia: c.valor };
    const h = integrarRacionalRaices(s.expresion, s.variable, opt);
    if (h.estado !== "calculado") throw new FalloProveedor(h.estado, h.motivo);
    const inferior = extremo(h.valor, s.inferior, p), superior = extremo(h.valor, s.superior, p);
    return { tipo: "valor", convergencia: c.valor, primitiva: h.valor, inferior, superior,
      valor: valor(h.valor, inferior, superior, p), metodo: "barrow-raices-con-extremos-y-fases-verificados" };
  });
}

function comprobarExtremo(h: PrimitivaRacionalRaices, q: PuntoLimiteRacional, v: ExtremoPrimitivaRaices,
  p: PolinomiosExactos): boolean {
  const R = p.r.entrada(v.racional), H = h.hermite;
  if (q.tipo === "finito") {
    if (v.tipo !== "finito" || !iguales(p.r.entrada(v.punto), q.valor)) return false;
    const d = p.evaluar(H.racional.denominador, q.valor);
    // Local quotient identity; no candidate endpoint is regenerated.
    return d.n !== 0n && p.evaluar(H.resto.denominador, q.valor).n !== 0n &&
      iguales(p.r.producto(restar(R, p.evaluar(H.polinomio, q.valor), p), d), p.evaluar(H.racional.numerador, q.valor));
  }
  if (v.tipo !== "infinito" || v.signo !== q.signo || R.n || p.entrada(H.polinomio).length ||
      p.r.entrada(v.coeficienteLogaritmico).n) return false;
  const N = p.entrada(H.resto.numerador), S = p.entrada(H.resto.denominador);
  return !(N[S.length - 2] ?? CERO).n && v.fase === (h.logaritmos !== null && q.signo === -1 ? 1 : 0);
}
function comprobarValor(h: PrimitivaRacionalRaices, a: ExtremoPrimitivaRaices, b: ExtremoPrimitivaRaices,
  v: ValorIntegralRaices, p: PolinomiosExactos): boolean {
  if (!iguales(p.r.entrada(v.racional), restar(b.racional, a.racional, p))) return false;
  const fase = (b.tipo === "infinito" ? b.fase : 0) - (a.tipo === "infinito" ? a.fase : 0);
  const mismo = a.tipo === "finito" && b.tipo === "finito" && iguales(a.punto, b.punto);
  const tieneTerminos = (a.tipo === "finito" || b.tipo === "finito") && !mismo;
  if (h.logaritmos === null || !tieneTerminos && !fase) return v.logaritmos === null;
  const L = v.logaritmos; if (L === null || L.terminos.length > 8) return false;
  const S = p.entrada(h.hermite.resto.denominador), residuos = p.entrada(L.residuos);
  if (!p.iguales(S, p.entrada(L.polinomio)) ||
      p.dividir(p.resta(residuos, p.entrada(h.logaritmos.residuos)), S).resto.length ||
      !iguales(p.r.entrada(L.fase), p.r.racional(BigInt(fase)))) return false;
  let ca = CERO, cb = CERO;
  p.r.reservar(L.terminos.length);
  for (const t of L.terminos) {
    const q = p.r.entrada(t.punto), c = p.r.entrada(t.coeficiente);
    if (a.tipo === "finito" && iguales(q, a.punto)) ca = p.r.suma(ca, c);
    else if (b.tipo === "finito" && iguales(q, b.punto)) cb = p.r.suma(cb, c);
    else return false;
  }
  return iguales(ca, a.tipo === "finito" ? negado(UNO) : CERO) && iguales(cb, b.tipo === "finito" ? UNO : CERO);
}

/** Independent proof of convergence, continuity, endpoint quotient identities,
 * residue trace, separate infinite phases and the offered constant value.
 * Hermite's canonical denominator divisibility ensures no poles at original
 * removable holes; the fixed real/conjugate Log semantics ensures continuity
 * throughout the reduced interval. No integration, factorization, inversion,
 * isolation or endpoint generation is called here. */
export function verificarIntegralDefinidaRaices(s: PeticionConvergenciaRacional, v: IntegralDefinidaRaices,
  opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const opt = { recursos: p.r };
    if (!verificarConvergenciaRacional(s, v.convergencia, opt)) return false;
    if (v.tipo === "divergente") return v.convergencia.tipo === "divergente";
    if (v.tipo !== "valor" || v.convergencia.tipo === "divergente" ||
        v.metodo !== "barrow-raices-con-extremos-y-fases-verificados" ||
        !verificarPrimitivaRacionalRaices(s.expresion, s.variable, v.primitiva, opt)) return false;
    return comprobarExtremo(v.primitiva, s.inferior, v.inferior, p) && comprobarExtremo(v.primitiva, s.superior, v.superior, p) &&
      comprobarValor(v.primitiva, v.inferior, v.superior, v.valor, p);
  });
  return r.estado === "calculado" && r.valor;
}
