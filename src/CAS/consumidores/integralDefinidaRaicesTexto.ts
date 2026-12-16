import { integralDefinidaRaices, verificarIntegralDefinidaRaices, type IntegralDefinidaRaices } from "./integralDefinidaRaices";
import { integralDefinidaRacionalTexto, primitivaIntegralDefinidaRacionalTexto, LIMITES_INTEGRAL_DEFINIDA_TEXTO, type IntegralDefinidaTexto, type PrimitivaIntegralDefinidaTexto } from "./integralDefinidaTexto";
import { presentarIntegralDefinidaRaices } from "../presentacion/integralDefinidaRaices";
import { presentarPrimitivaRacionalRaices } from "../presentacion/integralRacionalRaices";
import { peticionIntegralTextoRacional, opcionesTextoRacional } from "./racionalTexto";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { RecursosExactos, FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

export type IntegralDefinidaRaicesTexto =
  | { readonly tipo: "divergente"; readonly integral: Extract<IntegralDefinidaRaices, { tipo: "divergente" }> }
  | { readonly tipo: "valor"; readonly representacion: "raices"; readonly texto: null; readonly latex: string;
      readonly integral: Extract<IntegralDefinidaRaices, { tipo: "valor" }> };
export type IntegralDefinidaExactaTexto = IntegralDefinidaRaicesTexto |
  (Extract<IntegralDefinidaTexto, { tipo: "valor" }> & { readonly representacion: "escalar" });
export type PrimitivaIntegralDefinidaExactaTexto =
  | Extract<IntegralDefinidaRaicesTexto, { tipo: "divergente" }>
  | (Extract<PrimitivaIntegralDefinidaTexto, { tipo: "primitiva" }> & { readonly representacion: "escalar" })
  | { readonly tipo: "primitiva"; readonly representacion: "raices"; readonly texto: null;
      readonly latex: string; readonly dominioLatex: string;
      readonly integral: Extract<IntegralDefinidaRaices, { tipo: "valor" }> };

/** Original bounded source, convergence, complete root primitive, endpoint
 * certificates and checked constant display all share one resource session. */
export function integralDefinidaRaicesTexto(texto: string, inferior: string, superior: string,
  opciones: OpcionesExactas = {}): ResultadoExacto<IntegralDefinidaRaicesTexto> {
  return conRecursos(opciones, padre => {
    const p = new PolinomiosExactos(new RecursosExactos(opcionesTextoRacional({ recursos: padre.r }, LIMITES_INTEGRAL_DEFINIDA_TEXTO))), opt = { recursos: p.r };
    const s = peticionIntegralTextoRacional(texto, inferior, superior, p), r = integralDefinidaRaices(s, opt);
    if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo);
    // The checked presenter proves the entire value. Divergence has already
    // been independently proved by the producer's convergence stage.
    if (r.valor.tipo === "divergente") return { tipo: "divergente", integral: r.valor };
    const vista = presentarIntegralDefinidaRaices(s, r.valor, opt);
    if (vista.estado !== "calculado") throw new FalloProveedor(vista.estado, vista.motivo);
    return { tipo: "valor", representacion: "raices", texto: null, latex: vista.valor.latex, integral: r.valor };
  });
}

/** Keep compact scalar results; when that grammar is unsupported, evaluate
 * algebraic root sums under the SAME budget/deadline, without retrying a failed
 * session. A root-sum value has no scalar text for a numerical curve oracle. */
export function integralDefinidaExactaTexto(texto: string, inferior: string, superior: string,
  opciones: OpcionesExactas = {}): ResultadoExacto<IntegralDefinidaExactaTexto> {
  return conRecursos(opciones, padre => {
    const p = new PolinomiosExactos(new RecursosExactos(opcionesTextoRacional({ recursos: padre.r }, LIMITES_INTEGRAL_DEFINIDA_TEXTO))), opt = { recursos: p.r };
    const anterior = integralDefinidaRacionalTexto(texto, inferior, superior, opt);
    if (anterior.estado === "calculado") {
      if (anterior.valor.tipo === "divergente") return anterior.valor;
      return { ...anterior.valor, representacion: "escalar" };
    }
    if (anterior.estado !== "no-soportado") throw new FalloProveedor(anterior.estado, anterior.motivo);
    const r = integralDefinidaRaicesTexto(texto, inferior, superior, opt);
    if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo);
    return r.valor;
  });
}

/** A checked primitive for an ordinary definite integral. Compact scalar
 * notation is retained; complete root sums extend it without scalar parsing.
 * The full source/convergence/endpoint proof is checked before showing Barrow,
 * including continuity across original holes. Every attempt shares one session. */
export function primitivaIntegralDefinidaExactaTexto(texto: string, inferior: string, superior: string,
  opciones: OpcionesExactas = {}): ResultadoExacto<PrimitivaIntegralDefinidaExactaTexto> {
  return conRecursos(opciones, padre => {
    const p = new PolinomiosExactos(new RecursosExactos(opcionesTextoRacional({ recursos: padre.r }, LIMITES_INTEGRAL_DEFINIDA_TEXTO))), opt = { recursos: p.r };
    const anterior = primitivaIntegralDefinidaRacionalTexto(texto, inferior, superior, opt);
    if (anterior.estado === "calculado") {
      if (anterior.valor.tipo === "divergente") return anterior.valor;
      return { ...anterior.valor, representacion: "escalar" };
    }
    if (anterior.estado !== "no-soportado") throw new FalloProveedor(anterior.estado, anterior.motivo);
    const s = peticionIntegralTextoRacional(texto, inferior, superior, p), r = integralDefinidaRaices(s, opt);
    if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo);
    const verificada = verificarIntegralDefinidaRaices(s, r.valor, opt);
    p.r.paso(0);
    if (!verificada) throw new FalloProveedor("entrada-invalida", "Barrow de raíces sin certificado completo");
    if (r.valor.tipo === "divergente") return { tipo: "divergente", integral: r.valor };
    const vista = presentarPrimitivaRacionalRaices(s.expresion, s.variable, r.valor.primitiva, opt);
    if (vista.estado !== "calculado") throw new FalloProveedor(vista.estado, vista.motivo);
    return { tipo: "primitiva", representacion: "raices", texto: null,
      latex: vista.valor.latex, dominioLatex: vista.valor.dominioLatex, integral: r.valor };
  });
}
