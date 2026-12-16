import { type Expresion, entero, racional, simbolo, suma, producto, potencia, resta } from "../nucleo/expresion";
import { type Racional, CERO, UNO } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import { type PolinomiosExactos } from "../transformar/exactos/polinomios";
import { conRecursos, extraerFraccion, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

export interface PeticionSerieRacional { readonly expresion: Expresion; readonly variable: string; readonly centro: Racional; readonly orden: number }
export interface SerieRacional {
  readonly centro: Racional; readonly variable: string;
  readonly inicio: number; readonly coeficientes: readonly Racional[];
  readonly restoOrden: number; readonly exclusiones: readonly Polinomio[];
  readonly tipo: "Taylor" | "Laurent";
  readonly alcance: "entorno-perforado-del-centro";
}
function trasladar(a: Polinomio, c: Racional, p: PolinomiosExactos): Polinomio {
  let v: Polinomio = [];
  for (let i = a.length - 1; i >= 0; i--) v = p.suma(p.producto(v, [c, UNO]), [a[i]]);
  return v;
}
const orden = (a: Polinomio): number => { let k = 0; while (k < a.length && !a[k].n) k++; return k; };
function validar(s: PeticionSerieRacional, p: PolinomiosExactos): Racional {
  if (!Number.isSafeInteger(s.orden) || s.orden < 1 || s.orden > 24) throw new FalloProveedor("entrada-invalida", "orden de serie");
  return p.r.entrada(s.centro);
}
/** División formal de Taylor de polinomios exactos. Las potencias negativas se
 * conservan como Laurent; el orden del resto es explícito y no se cuenta como
 * un término ordinario. Un racional es analítico/meromorfo en un entorno pequeño,
 * pero no se afirma aquí un radio numérico de convergencia. */
export function serieRacional(s: PeticionSerieRacional, opciones: OpcionesExactas = {}): ResultadoExacto<SerieRacional> {
  return conRecursos(opciones, p => {
    const centro = validar(s, p), f = extraerFraccion(s.expresion, s.variable, p);
    if (f.exclusiones.some(q => !q.length)) throw new FalloProveedor("entrada-invalida", "dominio vacío");
    const N = trasladar(f.numerador, centro, p), D = trasladar(f.denominador, centro, p), vN = orden(N), vD = orden(D);
    const inicio = N.length ? vN - vD : 0, n = N.slice(vN), d = D.slice(vD), coeficientes: Racional[] = [];
    p.r.reservar(Math.max(0, s.orden - inicio));
    if (N.length) for (let j = 0; j < s.orden - inicio; j++) {
      let c = n[j] ?? CERO;
      for (let i = 1; i <= j && i < d.length; i++) c = p.r.suma(c, p.r.producto(p.r.racional(-1n), p.r.producto(d[i], coeficientes[j - i])));
      coeficientes.push(p.r.cociente(c, d[0]));
    }
    return { centro, variable: s.variable, inicio, coeficientes, restoOrden: s.orden, exclusiones: f.exclusiones,
      tipo: inicio < 0 ? "Laurent" : "Taylor", alcance: "entorno-perforado-del-centro" };
  });
}
export function expresionSerieRacional(s: SerieRacional): Expresion {
  const u = resta(simbolo(s.variable), racional(s.centro));
  return suma(s.coeficientes.flatMap((q, i) => q.n ? [s.inicio + i === 0 ? racional(q) : producto([racional(q), potencia(u, entero(s.inicio + i))])] : []));
}
/** La resta entre original y polinomio de Laurent debe tener orden al menos N.
 * Esta comprobación de valoración verifica todos los coeficientes de una vez,
 * sin repetir la recurrencia que generó la serie. */
export function verificarSerieRacional(s: PeticionSerieRacional, candidato: SerieRacional, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const c = validar(s, p);
    if (candidato.variable !== s.variable || candidato.restoOrden !== s.orden || p.r.comparar(c, p.r.entrada(candidato.centro)) !== 0 ||
        candidato.alcance !== "entorno-perforado-del-centro" || !Number.isSafeInteger(candidato.inicio) || Math.abs(candidato.inicio) > p.r.p.grado ||
        candidato.coeficientes.length > s.orden + p.r.p.grado || candidato.tipo !== (candidato.inicio < 0 ? "Laurent" : "Taylor")) return false;
    candidato.coeficientes.forEach(q => p.r.entrada(q));
    if (candidato.coeficientes.length && candidato.inicio + candidato.coeficientes.length !== s.orden) return false;
    const f = extraerFraccion(s.expresion, s.variable, p);
    if (f.exclusiones.some(q => !q.length) || f.exclusiones.length !== candidato.exclusiones.length || !f.exclusiones.every((q, i) => p.iguales(q, p.entrada(candidato.exclusiones[i])))) return false;
    const diferencial = extraerFraccion(resta(s.expresion, expresionSerieRacional(candidato)), s.variable, p);
    if (!diferencial.numerador.length) return true;
    const n = trasladar(diferencial.numerador, c, p), d = trasladar(diferencial.denominador, c, p);
    return orden(n) - orden(d) >= s.orden;
  });
  return r.estado === "calculado" && r.valor;
}
