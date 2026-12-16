import type { Expresion } from "../nucleo/expresion";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { integrarRacional, verificarPrimitivaRacional } from "./integralRacional";
import { expresionExactaTexto } from "../presentacion/texto";
import { expresionExactaLatex, ErrorPresentacion } from "../presentacion/latex";
import { conRecursos, extraerFraccion, calcularPeticion, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor, RecursosExactos, type OpcionesExactas } from "../transformar/exactos/recursos";
import { LIMITES_RACIONAL_TEXTO, leerTextoRacional as entrada, gradosTextoRacional as grados, opcionesTextoRacional as opcionesAcotadas } from "./racionalTexto";

export const LIMITES_HERMITE_TEXTO = LIMITES_RACIONAL_TEXTO;
export type ResultadoHermiteTexto =
  | { readonly estado: "verificada"; readonly texto: string; readonly latex: string }
  | { readonly estado: "no-soportado" | "conservada"; readonly motivo: string };
/** A bounded exact-text path for rational Hermite primitives. A
 * denominator with square-free degree >=3 selects this path; algebraic-residue
 * remainders and low-degree compatibility templates retain their earlier route.
 * Exhaustion after selection never downgrades to the numerical legacy path. */
export function integrarHermiteTexto(texto: string, opciones: OpcionesExactas = {}): ResultadoHermiteTexto {
  const original = entrada(texto); if (!original) return { estado: "no-soportado", motivo: "fuera del texto racional Hermite acotado" };
  const g = grados(original);
  if (!g || g.d < 3) return { estado: "no-soportado", motivo: "fuera de los grados racionales Hermite productivos" };
  try {
    const r = new RecursosExactos(opcionesAcotadas(opciones)), opt = { recursos: r };
    const admision = conRecursos(opt, p => {
      const f = extraerFraccion(original, "x", p);
      return p.libre(f.denominador).length > 3;
    });
    if (admision.estado !== "calculado") throw new FalloProveedor(admision.estado, admision.motivo);
    if (!admision.valor) return { estado: "no-soportado", motivo: "sin denominador de grado libre de cuadrados alto" };
    const p = integrarRacional(original, "x", opt);
    if (p.estado !== "calculado") throw new FalloProveedor(p.estado, p.motivo);
    if (p.valor.metodo !== "hermite-racional" && p.valor.metodo !== "hermite-logaritmica-racional") return { estado: "no-soportado", motivo: "plantilla elemental de compatibilidad" };
    if (!verificarPrimitivaRacional(original, p.valor, opt)) {
      r.paso(0); return { estado: "conservada", motivo: "primitiva Hermite no verificada" };
    }
    const salida = expresionExactaTexto(p.valor.primitiva), latex = expresionExactaLatex(p.valor.primitiva);
    r.reservar(salida.length + latex.length);
    for (const s of [salida, latex]) {
      const vuelta = leerEntradaSimbolica(s, "matematico");
      if (!vuelta || !verificarPrimitivaRacional(original, { ...p.valor, primitiva: vuelta.expresion }, opt)) {
        r.paso(0); return { estado: "conservada", motivo: "presentación Hermite sin identidad o dominio" };
      }
    }
    r.paso(0); return { estado: "verificada", texto: salida, latex };
  } catch (e) {
    if (e instanceof FalloProveedor) return { estado: e.estado === "no-soportado" ? "no-soportado" : "conservada", motivo: `${e.estado}: ${e.motivo}` };
    if (e instanceof ErrorPresentacion) return { estado: "conservada", motivo: `presentación Hermite: ${e.motivo}` };
    throw e;
  }
}

/** Sufficient classical Barrow condition for this text consumer: finite
 * rational bounds and no zero of any original exclusion on the closed segment.
 * This does not classify improper convergence or use decimal endpoint samples. */
export function intervaloHermiteTextoValido(texto: string, inferior: string, superior: string, opciones: OpcionesExactas = {}): ResultadoExacto<boolean> {
  return conRecursos(opciones, padre => {
    const p = new PolinomiosExactos(new RecursosExactos(opcionesAcotadas({ recursos: padre.r })));
    const original = entrada(texto), a = entrada(inferior), b = entrada(superior);
    if (!original || !a || !b) throw new FalloProveedor("no-soportado", "intervalo Hermite fuera de la notación racional acotada");
    const limite = (e: Expresion) => {
      const f = calcularPeticion({ operacion: "polinomio", expresion: e, variable: "x" }, p);
      if (f.operacion !== "polinomio" || f.polinomio.length > 1) throw new FalloProveedor("no-soportado", "límite Hermite no racional constante");
      return f.polinomio[0] ?? p.r.racional(0n);
    };
    let A = limite(a), B = limite(b); if (p.r.comparar(A, B) > 0) [A, B] = [B, A];
    const f = extraerFraccion(original, "x", p);
    for (const q of f.exclusiones) {
      p.r.paso(); if (!q.length || !p.evaluar(q, A).n || !p.evaluar(q, B).n) return false;
      const cadena = p.sturm(p.libre(q));
      if (p.variaciones(cadena, A) !== p.variaciones(cadena, B)) return false;
    }
    return true;
  });
}
