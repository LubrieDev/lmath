import { integralDefinidaRacional, verificarIntegralDefinidaRacional, type IntegralDefinidaRacional } from "./integralDefinidaRacional";
import { AritmeticaExtremosRacionales } from "./extremosPrimitivaRacional";
import { LIMITES_RACIONAL_TEXTO, peticionIntegralTextoRacional, opcionesTextoRacional } from "./racionalTexto";
import { expresionExactaTexto } from "../presentacion/texto";
import { expresionExactaLatex, ErrorPresentacion } from "../presentacion/latex";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { RecursosExactos, FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import type { Expresion } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { normalizar } from "../normal/canonica";
import { argumentoNatural } from "../transformar/calculo/algebraReal";
export type IntegralDefinidaTexto =
  | { readonly tipo: "divergente"; readonly integral: Extract<IntegralDefinidaRacional, { tipo: "divergente" }> }
  | { readonly tipo: "valor"; readonly integral: Extract<IntegralDefinidaRacional, { tipo: "valor" }>; readonly texto: string; readonly latex: string };
export type PrimitivaIntegralDefinidaTexto =
  | { readonly tipo: "divergente"; readonly integral: Extract<IntegralDefinidaRacional, { tipo: "divergente" }> }
  | { readonly tipo: "primitiva"; readonly integral: Extract<IntegralDefinidaRacional, { tipo: "valor" }>; readonly texto: string; readonly latex: string };
export const LIMITES_INTEGRAL_DEFINIDA_TEXTO = /* @__PURE__ */ Object.freeze({ ...LIMITES_RACIONAL_TEXTO, operaciones: 200000, celdas: 100000 });
/** Compact conventional typography, still accepted only after exact re-reading. */
function latexValor(e: Expresion): string {
  const arg = argumentoNatural(e);
  if (arg?.clase === "literal" && arg.numero.clase === "racional" && arg.numero.valor.d === 1n && arg.numero.valor.n > 0n)
    return `\\ln ${arg.numero.valor.n}`;
  if (e.clase === "producto") {
    const q = e.factores.find(h => h.clase === "literal" && h.numero.clase === "racional");
    const hs = e.factores.filter(h => h !== q), h = hs[0];
    if (q?.clase === "literal" && q.numero.clase === "racional" && hs.length === 1 &&
      (h.clase === "constante" && h.nombre === "pi" || argumentoNatural(h) || h.clase === "aplicacion" && h.funcion === "sqrt")) {
      const { n, d } = q.numero.valor, k = n < 0n ? -n : n;
      const numerador = (k === 1n ? "" : `${k}`) + latexValor(h);
      return (n < 0n ? "-" : "") + (d === 1n ? numerador : `\\frac{${numerador}}{${d}}`);
    }
  }
  return expresionExactaLatex(e);
}

/** One bounded session through original source, convergence, primitive/extension
 * proof, endpoint certificates and exact round-trip value presentation. */
export function integralDefinidaRacionalTexto(texto: string, inferior: string, superior: string, opciones: OpcionesExactas = {}): ResultadoExacto<IntegralDefinidaTexto> {
  return conRecursos(opciones, padre => {
    const p = new PolinomiosExactos(new RecursosExactos(opcionesTextoRacional({ recursos: padre.r }, LIMITES_INTEGRAL_DEFINIDA_TEXTO))), opt = { recursos: p.r };
    const s = peticionIntegralTextoRacional(texto, inferior, superior, p), r = integralDefinidaRacional(s, opt);
    if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo);
    if (!verificarIntegralDefinidaRacional(s, r.valor, opt)) {
      p.r.paso(0); throw new FalloProveedor("entrada-invalida", "integral definida sin certificado independiente");
    }
    if (r.valor.tipo === "divergente") return { tipo: "divergente", integral: r.valor };
    try {
      const texto = expresionExactaTexto(r.valor.valor), latex = latexValor(r.valor.valor);
      p.r.reservar(texto.length + latex.length);
      const a = new AritmeticaExtremosRacionales(s.variable, p);
      for (const salida of [texto, latex]) {
        const vuelta = leerEntradaSimbolica(salida, "matematico");
        if (!vuelta || !a.equivalentesValores(vuelta.expresion, r.valor.valor))
          throw new FalloProveedor("entrada-invalida", "presentación del valor sin identidad exacta");
      }
      return { tipo: "valor", integral: r.valor, texto, latex };
    } catch (e) {
      if (e instanceof ErrorPresentacion) throw new FalloProveedor(e.motivo, "presentación del valor racional definido");
      throw e;
    }
  });
}

/** Primitive presentation for a definite integral, never an indefinite-integral
 * UI. Its source, continuity and separate endpoint limits are proved first;
 * both displayed forms must preserve that primitive's exact structural normal
 * form (including its domain), without recomputing the endpoint proof. */
export function primitivaIntegralDefinidaRacionalTexto(texto: string, inferior: string, superior: string, opciones: OpcionesExactas = {}): ResultadoExacto<PrimitivaIntegralDefinidaTexto> {
  return conRecursos(opciones, padre => {
    const p = new PolinomiosExactos(new RecursosExactos(opcionesTextoRacional({ recursos: padre.r }, LIMITES_INTEGRAL_DEFINIDA_TEXTO))), opt = { recursos: p.r };
    const s = peticionIntegralTextoRacional(texto, inferior, superior, p), r = integralDefinidaRacional(s, opt);
    if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo);
    if (!verificarIntegralDefinidaRacional(s, r.valor, opt)) {
      p.r.paso(0); throw new FalloProveedor("entrada-invalida", "primitiva definida sin certificado independiente");
    }
    if (r.valor.tipo === "divergente") return { tipo: "divergente", integral: r.valor };
    try {
      const texto = expresionExactaTexto(r.valor.primitiva.primitiva), latex = expresionExactaLatex(r.valor.primitiva.primitiva);
      p.r.reservar(texto.length + latex.length);
      const a = new AritmeticaExtremosRacionales(s.variable, p), canonica = normalizar(r.valor.primitiva.primitiva); a.acotar(canonica);
      for (const salida of [texto, latex]) {
        const vuelta = leerEntradaSimbolica(salida, "matematico");
        if (vuelta) a.acotar(vuelta.expresion);
        const escrita = vuelta && normalizar(vuelta.expresion); if (escrita) a.acotar(escrita);
        if (!escrita || !iguales(escrita, canonica)) {
          p.r.paso(0); throw new FalloProveedor("entrada-invalida", "presentación de primitiva sin continuidad o extremos certificados");
        }
      }
      return { tipo: "primitiva", integral: r.valor, texto, latex };
    } catch (e) {
      if (e instanceof ErrorPresentacion) throw new FalloProveedor(e.motivo, "presentación de primitiva de integral definida");
      throw e;
    }
  });
}
