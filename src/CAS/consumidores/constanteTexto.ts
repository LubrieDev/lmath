import type { Racional } from "../../math/racional";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { tokenizar } from "../io/leer/lexico";
import { constanteRacionalConRecursos } from "../numeros/constanteRacional";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, RecursosExactos, presupuestoExactoDe, type OpcionesExactas, type PresupuestoExacto } from "../transformar/exactos/recursos";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

export const LIMITES_CONSTANTE_TEXTO = /* @__PURE__ */ Object.freeze({
  caracteres: 512, nodos: 512, profundidad: 48, grado: 64, bits: 4096,
  operaciones: 40000, celdas: 24000, milisegundos: plazoSeguridad(24),
});

/** Exact written scalar arithmetic, with typed interruption and no MathJS route.
 * The input is already normalized by historical consumers; rational-only
 * admission makes log bases/angle units irrelevant here. LMath power syntax
 * still distinguishes written fractions from decimal/computed exponents. */
export function evaluarConstanteRacionalTexto(texto: string, opciones: OpcionesExactas = {}): ResultadoExacto<Racional> {
  return conRecursos(opciones, p => {
    const solicitado = presupuestoExactoDe(opciones.presupuesto);
    const presupuesto = Object.fromEntries(Object.keys(solicitado).map(k => [k,
      Math.min(solicitado[k as keyof PresupuestoExacto], LIMITES_CONSTANTE_TEXTO[k as keyof PresupuestoExacto])])) as unknown as PresupuestoExacto;
    // Share the parent's clock/cancellation/counters, while capping this adapter
    // before reading any exact literal. No result/precision recognition cache.
    const r = new RecursosExactos({ ...opciones, recursos: p.r, presupuesto });
    if (typeof texto !== "string" || !texto.trim()) throw new FalloProveedor("entrada-invalida", "constante vacía");
    if (texto.length > LIMITES_CONSTANTE_TEXTO.caracteres) r.limite("caracteres");
    // Bound scientific notation before the reader allocates exact powers of ten.
    let tokens;
    try { tokens = tokenizar(texto, true); }
    catch (e) { if (e instanceof SyntaxError) throw new FalloProveedor("entrada-invalida", e.message); throw e; }
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      r.paso();
      if (t.tipo !== "numero") continue;
      if (tokens[i - 1]?.tipo === "numero") throw new FalloProveedor("entrada-invalida", "literales numéricos consecutivos");
      const partes = t.texto.split(/[eE]/), exp = Number(partes[1] ?? 0);
      if (!Number.isSafeInteger(exp) || Math.abs(exp) > r.p.bits || partes[0].length > r.p.bits) r.limite("literal");
    }
    const lectura = leerEntradaSimbolica(texto, "lmath");
    if (!lectura) throw new FalloProveedor("entrada-invalida", "constante no legible");
    r.paso(0);
    return constanteRacionalConRecursos(lectura.expresion, r);
  });
}

/** Compatibility shape used by existing vector and endpoint consumers. */
export function leerRacionalConstante(texto: string): Racional | null {
  const r = evaluarConstanteRacionalTexto(texto);
  return r.estado === "calculado" ? r.valor : null;
}
