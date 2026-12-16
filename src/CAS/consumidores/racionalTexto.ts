import { hijos, type Expresion } from "../nucleo/expresion";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { normalizar } from "../normal/canonica";
import { FalloProveedor, presupuestoExactoDe, type OpcionesExactas, type PresupuestoExacto } from "../transformar/exactos/recursos";
import { extraerFraccion } from "../transformar/exactos/proveedores";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import type { PuntoLimiteRacional } from "./limiteRacional";
import { CERO } from "../../math/racional";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

/** Admission shared by exact rational text consumers, before expansion. */
export const LIMITES_RACIONAL_TEXTO = /* @__PURE__ */ Object.freeze({ caracteres: 512, nodosEntrada: 96, profundidadEntrada: 12,
  operaciones: 100000, celdas: 60000, bits: 1024, grado: 24, nodos: 512, profundidad: 48, milisegundos: plazoSeguridad(250) });
/** Written extended-real endpoint tokens, not overflow or division by zero.
 * Shared with numerical consumers; finite/rational admission remains separate. */
export function signoInfinitoTexto(texto: string): -1 | 1 | null {
  if (texto.length > LIMITES_RACIONAL_TEXTO.caracteres) return null;
  const infinito = /^([+-]?)(?:\\infty|∞|infty|Infinity|inf)$/.exec(texto.trim());
  return infinito ? infinito[1] === "-" ? -1 : 1 : null;
}
export function leerTextoRacional(texto: string): Expresion | null {
  if (texto.length > LIMITES_RACIONAL_TEXTO.caracteres) return null;
  const e = leerEntradaSimbolica(texto, "lmath")?.expresion; if (!e) return null;
  const pila = [{ e, nivel: 1 }]; let n = 0;
  while (pila.length) {
    const { e: h, nivel } = pila.pop()!;
    if (++n > LIMITES_RACIONAL_TEXTO.nodosEntrada || nivel > LIMITES_RACIONAL_TEXTO.profundidadEntrada ||
      (!["literal", "simbolo", "suma", "producto", "potencia"].includes(h.clase) &&
        !(h.clase === "aplicacion" && h.funcion === "potenciaReal" && h.args.length === 2)) ||
      h.clase === "simbolo" && h.nombre !== "x" || h.clase === "literal" && h.numero.clase !== "racional") return null;
    for (const e of hijos(h)) pila.push({ e, nivel: nivel + 1 });
  }
  return e;
}
export function opcionesTextoRacional(opciones: OpcionesExactas, limites: PresupuestoExacto = LIMITES_RACIONAL_TEXTO): OpcionesExactas {
  const solicitado = presupuestoExactoDe(opciones.presupuesto);
  const presupuesto = Object.fromEntries(Object.keys(solicitado).map(k => [k,
    Math.min(solicitado[k as keyof PresupuestoExacto], limites[k as keyof PresupuestoExacto])])) as unknown as PresupuestoExacto;
  return { ...opciones, presupuesto };
}
export function peticionIntegralTextoRacional(texto: string, inferior: string, superior: string, p: PolinomiosExactos) {
  const original = leerTextoRacional(texto);
  if (!original || !gradosTextoRacional(original)) throw new FalloProveedor("no-soportado", "fuera del texto racional acotado");
  const extremo = (texto: string): PuntoLimiteRacional => {
    if (texto.length > LIMITES_RACIONAL_TEXTO.caracteres) throw new FalloProveedor("no-soportado", "extremo demasiado largo");
    const infinito = signoInfinitoTexto(texto);
    if (infinito !== null) return { tipo: "infinito", signo: infinito };
    const e = leerTextoRacional(texto);
    if (!e || !gradosTextoRacional(e)) throw new FalloProveedor("no-soportado", "extremo fuera del texto racional");
    const f = extraerFraccion(e, "x", p);
    if (f.numerador.length > 1 || f.denominador.length !== 1 || f.exclusiones.some(a => a.length !== 1))
      throw new FalloProveedor("no-soportado", "extremo no racional constante definido");
    return { tipo: "finito", valor: p.r.cociente(f.numerador[0] ?? CERO, f.denominador[0]) };
  };
  return { expresion: original, variable: "x", inferior: extremo(inferior), superior: extremo(superior) };
}
/** Conservative bounds; cancellation never permits expanding a huge input. */
export function gradosTextoRacional(e: Expresion): { n: number; d: number } | null {
  if (e.clase === "literal") return { n: 0, d: 0 };
  if (e.clase === "simbolo") return { n: 1, d: 0 };
  if (e.clase === "suma" || e.clase === "producto") {
    let a = { n: 0, d: 0 };
    for (const h of e.clase === "suma" ? e.sumandos : e.factores) {
      const b = gradosTextoRacional(h); if (!b) return null;
      a = e.clase === "suma" ? { n: Math.max(a.n + b.d, b.n + a.d), d: a.d + b.d } : { n: a.n + b.n, d: a.d + b.d };
      if (a.n > LIMITES_RACIONAL_TEXTO.grado || a.d > LIMITES_RACIONAL_TEXTO.grado) return null;
    }
    return a;
  }
  if (e.clase !== "potencia" && !(e.clase === "aplicacion" && e.funcion === "potenciaReal" && e.args.length === 2)) return null;
  const k = normalizar(e.clase === "potencia" ? e.exponente : e.args[1]), b = gradosTextoRacional(e.clase === "potencia" ? e.base : e.args[0]);
  if (!b || k.clase !== "literal" || k.numero.clase !== "racional") return null;
  const q = k.numero.valor;
  if (q.d !== 1n || q.n > 24n || q.n < -24n) return null;
  const t = Number(q.n), a = t < 0 ? { n: -t * b.d, d: -t * b.n } : { n: t * b.n, d: t * b.d };
  return a.n <= LIMITES_RACIONAL_TEXTO.grado && a.d <= LIMITES_RACIONAL_TEXTO.grado ? a : null;
}
