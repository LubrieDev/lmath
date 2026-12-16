import type { Expresion } from "../nucleo/expresion";
import type { Polinomio } from "../../math/polinomio";
import { CERO, UNO, type Racional } from "../../math/racional";
import { conRecursos, extraerFraccion, type ResultadoExacto } from "../transformar/exactos/proveedores";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

export interface AntidiferenciaPolinomica {
  readonly variable: string;
  /** F(t+1)-F(t)=f(t), F(0)=0; coeficientes en orden ascendente. */
  readonly polinomio: Polinomio;
  readonly alcance: "polinomio-racional-total";
}
export interface PeticionSumaPolinomica {
  readonly expresion: Expresion; readonly variable: string;
  /** Intervalo inclusivo de enteros; superior < inferior da una suma vacía. */
  readonly inferior: bigint; readonly superior: bigint;
}
export interface SumaPolinomicaExacta {
  readonly antidiferencia: AntidiferenciaPolinomica;
  readonly valor: Racional; readonly vacia: boolean;
}
function polinomioTotal(e: Expresion, variable: string, p: PolinomiosExactos): Polinomio {
  const f = extraerFraccion(e, variable, p);
  if (f.denominador.length !== 1 || f.exclusiones.some(q => q.length !== 1 || !q[0].n))
    throw new FalloProveedor("no-soportado", "sumando fuera de polinomios racionales totales");
  return p.escalar(f.numerador, p.r.cociente(UNO, f.denominador[0]));
}
/** Integra la base de Newton binomial(t,k) mediante diferencias finitas.
 * No itera sobre los extremos de la suma. */
function construir(f: Polinomio, variable: string, p: PolinomiosExactos): AntidiferenciaPolinomica {
  if (!f.length) return { variable, polinomio: [], alcance: "polinomio-racional-total" };
  p.r.grado(f.length);
  p.r.reservar(f.length);
  let diferencias = Array.from({ length: f.length }, (_, i) => p.evaluar(f, p.r.racional(BigInt(i))));
  let base: Polinomio = [UNO], F: Polinomio = [];
  for (let k = 0; k < f.length; k++) {
    base = p.escalar(p.producto(base, [p.r.racional(-BigInt(k)), UNO]), p.r.racional(1n, BigInt(k + 1)));
    F = p.suma(F, p.escalar(base, diferencias[0]));
    p.r.reservar(Math.max(0, diferencias.length - 1));
    diferencias = diferencias.slice(1).map((q, i) => p.r.suma(q, { n: -diferencias[i].n, d: diferencias[i].d }));
  }
  return { variable, polinomio: F, alcance: "polinomio-racional-total" };
}
/** Comprueba la identidad por composición de Horner, sin reconstruir Newton. */
function comprobar(f: Polinomio, variable: string, v: AntidiferenciaPolinomica, p: PolinomiosExactos): boolean {
  if (v.variable !== variable || v.alcance !== "polinomio-racional-total") return false;
  const F = p.entrada(v.polinomio);
  if (F[0]?.n) return false;
  let desplazado: Polinomio = [];
  for (let i = F.length - 1; i >= 0; i--) desplazado = p.suma(p.producto(desplazado, [UNO, UNO]), [F[i]]);
  return p.iguales(p.resta(desplazado, F), f);
}
export function antidiferenciaPolinomica(e: Expresion, variable: string, opciones: OpcionesExactas = {}): ResultadoExacto<AntidiferenciaPolinomica> {
  return conRecursos(opciones, p => construir(polinomioTotal(e, variable, p), variable, p));
}
export function verificarAntidiferenciaPolinomica(e: Expresion, variable: string, v: AntidiferenciaPolinomica, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => comprobar(polinomioTotal(e, variable, p), variable, v, p));
  return r.estado === "calculado" && r.valor;
}
function extremos(s: PeticionSumaPolinomica, p: PolinomiosExactos): { a: Racional; b: Racional; vacia: boolean } {
  if (typeof s.inferior !== "bigint" || typeof s.superior !== "bigint") throw new FalloProveedor("entrada-invalida", "extremos enteros bigint");
  const a = p.r.entrada({ n: s.inferior, d: 1n }), superior = p.r.entrada({ n: s.superior, d: 1n });
  return { a, b: p.r.suma(superior, UNO), vacia: s.superior < s.inferior };
}
export function sumarPolinomioExacto(s: PeticionSumaPolinomica, opciones: OpcionesExactas = {}): ResultadoExacto<SumaPolinomicaExacta> {
  return conRecursos(opciones, p => {
    const t = extremos(s, p), antidiferencia = construir(polinomioTotal(s.expresion, s.variable, p), s.variable, p);
    const valor = t.vacia ? CERO : p.r.suma(p.evaluar(antidiferencia.polinomio, t.b),
      p.r.producto(p.r.racional(-1n), p.evaluar(antidiferencia.polinomio, t.a)));
    return { antidiferencia, valor, vacia: t.vacia };
  });
}
export function verificarSumaPolinomica(s: PeticionSumaPolinomica, v: SumaPolinomicaExacta, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const t = extremos(s, p), f = polinomioTotal(s.expresion, s.variable, p);
    if (v.vacia !== t.vacia || !comprobar(f, s.variable, v.antidiferencia, p)) return false;
    const valor = p.r.entrada(v.valor), F = p.entrada(v.antidiferencia.polinomio);
    const esperado = t.vacia ? CERO : p.r.suma(p.evaluar(F, t.b), p.r.producto(p.r.racional(-1n), p.evaluar(F, t.a)));
    return p.r.comparar(valor, esperado) === 0;
  });
  return r.estado === "calculado" && r.valor;
}
