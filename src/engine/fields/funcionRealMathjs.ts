// Oráculo FuncionReal sobre mathjs (CUARENTENA de mathjs)
//
// Convierte una expresión YA NORMALIZADA en un `FuncionReal` (oráculo y=f(x)) con
// `compilarFuncion`, de modo que se reconocen exactamente las mismas funciones (incluidas las
// trig inversas inyectadas) que en el resto del plugin.
//
// `compilarFuncion` devuelve `any`: un número, NaN, ±Infinity o un Complex de
// mathjs (p.ej. sqrt(-1)). El contrato `FuncionReal.eval` es `number`, donde
// "no finito" = fuera del dominio real. Por eso se COACCIONA todo lo que no sea
// `number` a NaN: es la semántica correcta del contrato y es indistinguible para
// el muestreo (que ya filtra con Number.isFinite, igual que _graph).

import { compilarFuncion } from "../../algebra/evaluador";
import { compilarRealRapido, type FuncionNativa } from "../../CAS/api";
import { CacheAcotada } from "../../algebra/cacheAcotada";
import { compilarGuardaDominioReal, restriccionesDe, variablesLibresDe } from "../../math/dominio";
import { semillasDeDominioPolinomico, semillasDeExtremosExponenciales } from "../../math/semillasGeometricas";
import type { FuncionReal } from "../contracts";

const funcionesConDominio = new CacheAcotada<FuncionNativa>();

function denominadoresDe(expr: string): ((x: number) => number)[] {
  if (!expr.includes("/") && !expr.includes("^")) return [];
  return (restriccionesDe(expr) ?? [])
    .filter((r) => r.tipo === "noCero" && variablesLibresDe(r.expr).join() === "x")
    .slice(0, 8)
    .flatMap((r) => compilarRealRapido(r.expr, ["x"], "dominio") ?? []);
}

export function crearFuncionReal(exprNormalizada: string): FuncionReal {
  try {
    const propia = funcionesConDominio.obtener(exprNormalizada) ?? compilarRealRapido(exprNormalizada, ["x"], "dominio");
    if (propia) funcionesConDominio.guardar(exprNormalizada, propia);
    const g = propia ?? compilarFuncion(exprNormalizada, "x");
    const definida = propia ? null : compilarGuardaDominioReal(exprNormalizada);
    let puntosDeInteres: readonly number[] = [];
    if (/[/^]|\b(?:sqrt|nthRoot|acosh|asech|asec|acsc|dom)\s*\(/.test(exprNormalizada)) {
      try { puntosDeInteres=semillasDeDominioPolinomico(exprNormalizada); }
      catch { /* Una pista opcional nunca invalida una función compilable. */ }
    }
    if (/\bexp\s*\(/.test(exprNormalizada))
      puntosDeInteres = [...new Set([...puntosDeInteres, ...semillasDeExtremosExponenciales(exprNormalizada)])];
    const denominadores = denominadoresDe(exprNormalizada);
    return {
      ...(denominadores.length ? { denominadores } : {}),
      ...(puntosDeInteres.length ? { puntosDeInteres } : {}),
      eval: (x: number): number => {
        const v = g(x);
        if (definida && typeof v === "number" && Number.isFinite(v) && !definida(x)) return NaN;
        return typeof v === "number" ? v : NaN; // Complex / no-número → fuera de dominio
      },
    };
  } catch {
    // Expresión vacía o no compilable: función sin valor (plano vacío).
    return { eval: () => NaN };
  }
}
