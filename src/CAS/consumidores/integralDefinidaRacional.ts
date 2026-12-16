import { type Expresion, simbolo, entero, racional, suma, producto, potencia, cociente, resta } from "../nucleo/expresion";
import type { Polinomio } from "../../math/polinomio";
import type { PuntoLimiteRacional } from "./limiteRacional";
import { limiteRacional, verificarLimiteRacional } from "./limiteRacional";
import { integrarRacional, verificarPrimitivaRacional, type PrimitivaRacional } from "./integralRacional";
import { convergenciaRacional, verificarConvergenciaRacional, type ConvergenciaRacional, type PeticionConvergenciaRacional } from "./convergenciaRacional";
import { AritmeticaExtremosRacionales, type FormaPrimitivaExtremos, type ExtremoPrimitivaRacional } from "./extremosPrimitivaRacional";
import { conRecursos, extraerFraccion, type FraccionExacta, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";

export type IntegralDefinidaRacional =
  | { readonly tipo: "divergente"; readonly convergencia: ConvergenciaRacional }
  | { readonly tipo: "valor"; readonly convergencia: ConvergenciaRacional; readonly valor: Expresion;
      readonly primitiva: PrimitivaRacional; readonly forma: FormaPrimitivaExtremos;
      readonly inferior: ExtremoPrimitivaRacional; readonly superior: ExtremoPrimitivaRacional;
      readonly metodo: "barrow-con-extension-continua-y-extremos-exactos" };
/** A reduced rational expression is used only for the primitive's extension
 * proof. The result always retains the original source domain separately. */
function extension(f: FraccionExacta): Expresion {
  const x = simbolo(f.variable);
  const pol = (a: Polinomio) => suma(a.flatMap((q, i) => !q.n ? [] : [i ? producto([racional(q), i === 1 ? x : potencia(x, entero(i))]) : racional(q)]));
  return cociente(pol(f.numerador), pol(f.denominador));
}
function comprobarExtension(original: FraccionExacta, v: PrimitivaRacional, p: PolinomiosExactos): boolean {
  if (v.variable !== original.variable || v.exclusiones.length !== original.exclusiones.length ||
    !v.exclusiones.every((a, i) => p.iguales(p.entrada(a), original.exclusiones[i]))) return false;
  const e = extension(original), f = extraerFraccion(e, v.variable, p);
  // This stronger independent identity/domain proof on the reduced domain
  // also proves the primitive on every point of the original domain.
  return verificarPrimitivaRacional(e, { ...v, exclusiones: f.exclusiones }, { recursos: p.r });
}
function generarExtremo(a: AritmeticaExtremosRacionales, forma: FormaPrimitivaExtremos, punto: PuntoLimiteRacional): ExtremoPrimitivaRacional {
  const l = limiteRacional({ expresion: forma.racional, variable: a.variable, punto, direccion: "ambas" }, { recursos: a.p.r });
  if (l.estado !== "calculado") throw new FalloProveedor(l.estado, l.motivo);
  if (l.valor.tipo !== "finito") throw new FalloProveedor("no-soportado", "parte racional de primitiva sin límite finito");
  const argumentos = forma.terminos.map(t => a.generarGermen(a.argumento(t.funcion), punto));
  return { racional: l.valor.valor, argumentos, valor: a.valorExtremo(forma, punto, l.valor.valor, argumentos) };
}
function verificarExtremo(a: AritmeticaExtremosRacionales, forma: FormaPrimitivaExtremos, punto: PuntoLimiteRacional, v: ExtremoPrimitivaRacional): boolean {
  if (!verificarLimiteRacional({ expresion: forma.racional, variable: a.variable, punto, direccion: "ambas" },
    { tipo: "finito", valor: v.racional }, { recursos: a.p.r }) || v.argumentos.length !== forma.terminos.length) return false;
  for (let i = 0; i < forma.terminos.length; i++)
    if (!a.verificarGermen(a.argumento(forma.terminos[i].funcion), punto, v.argumentos[i])) return false;
  return a.equivalentesValores(v.valor, a.valorExtremo(forma, punto, v.racional, v.argumentos));
}
/** Exact ordinary definite integration for the rational primitive fragment.
 * Logarithmic growth cancels within each endpoint before any subtraction;
 * independent convergence forbids using infinity-infinity as a principal value. */
export function integralDefinidaRacional(s: PeticionConvergenciaRacional, opciones: OpcionesExactas = {}): ResultadoExacto<IntegralDefinidaRacional> {
  return conRecursos(opciones, p => {
    const opt = { recursos: p.r }, c = convergenciaRacional(s, opt);
    if (c.estado !== "calculado") throw new FalloProveedor(c.estado, c.motivo);
    if (!verificarConvergenciaRacional(s, c.valor, opt)) { p.r.paso(0); throw new FalloProveedor("entrada-invalida", "convergencia no verificada"); }
    if (c.valor.tipo === "divergente") return { tipo: "divergente", convergencia: c.valor };
    const r = integrarRacional(s.expresion, s.variable, opt);
    if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo);
    if (!comprobarExtension(c.valor.fraccion, r.valor, p)) {
      p.r.paso(0); throw new FalloProveedor("no-soportado", "primitiva sin extensión continua verificada");
    }
    const a = new AritmeticaExtremosRacionales(s.variable, p), forma = a.generarForma(r.valor.primitiva);
    const inferior = generarExtremo(a, forma, s.inferior), superior = generarExtremo(a, forma, s.superior);
    return { tipo: "valor", convergencia: c.valor, valor: a.normalValor(resta(superior.valor, inferior.valor)),
      primitiva: r.valor, forma, inferior, superior, metodo: "barrow-con-extension-continua-y-extremos-exactos" };
  });
}
/** Independent certificate checking. Never integrates, decomposes the primitive
 * or generates an endpoint germ. Quotient identities and Taylor/Sturm limit
 * checks bind each value to the original problem, including removable holes. */
export function verificarIntegralDefinidaRacional(s: PeticionConvergenciaRacional, v: IntegralDefinidaRacional, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const opt = { recursos: p.r };
    if (!verificarConvergenciaRacional(s, v.convergencia, opt)) return false;
    if (v.tipo === "divergente") return v.convergencia.tipo === "divergente";
    if (v.tipo !== "valor" || v.convergencia.tipo === "divergente" || v.primitiva.variable !== s.variable ||
      v.metodo !== "barrow-con-extension-continua-y-extremos-exactos" || !comprobarExtension(v.convergencia.fraccion, v.primitiva, p)) return false;
    const a = new AritmeticaExtremosRacionales(s.variable, p);
    return a.verificarForma(v.primitiva.primitiva, v.forma) && verificarExtremo(a, v.forma, s.inferior, v.inferior) &&
      verificarExtremo(a, v.forma, s.superior, v.superior) && a.equivalentesValores(v.valor, resta(v.superior.valor, v.inferior.valor));
  });
  return r.estado === "calculado" && r.valor;
}
