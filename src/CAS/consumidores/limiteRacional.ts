import type { Expresion } from "../nucleo/expresion";
import { type Racional, CERO, UNO, negado } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import { type PolinomiosExactos } from "../transformar/exactos/polinomios";
import { conRecursos, extraerFraccion, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

export type PuntoLimiteRacional = { readonly tipo: "finito"; readonly valor: Racional } | { readonly tipo: "infinito"; readonly signo: 1 | -1 };
export interface PeticionLimiteRacional { readonly expresion: Expresion; readonly variable: string; readonly punto: PuntoLimiteRacional; readonly direccion: "izquierda" | "derecha" | "ambas" }
export type ValorLimiteRacional = { readonly tipo: "finito"; readonly valor: Racional } | { readonly tipo: "infinito"; readonly signo: 1 | -1 };
export type LimiteRacional = ValorLimiteRacional | { readonly tipo: "no-existe"; readonly izquierda: ValorLimiteRacional; readonly derecha: ValorLimiteRacional };

function signo(q: Racional): 1 | -1 { return q.n > 0n ? 1 : -1; }
function iguales(a: ValorLimiteRacional, b: ValorLimiteRacional): boolean {
  return a.tipo === "finito" && b.tipo === "finito" ? a.valor.n === b.valor.n && a.valor.d === b.valor.d : a.tipo === "infinito" && b.tipo === "infinito" && a.signo === b.signo;
}
function orden(a: Polinomio, q: Racional, p: PolinomiosExactos): { orden: number; coeficiente: Racional } {
  let k = 0, v = p.evaluar(a, q);
  while (!v.n && a.length > 1) { p.r.paso(); a = p.exacta(a, [negado(q), UNO]); v = p.evaluar(a, q); k++; }
  return { orden: k, coeficiente: v };
}
/** Para un racional real, una división local exacta determina su término
 * dominante. No utiliza muestras ni equipara los dos lados de un polo impar. */
export function limiteRacional(s: PeticionLimiteRacional, opciones: OpcionesExactas = {}): ResultadoExacto<LimiteRacional> {
  return conRecursos(opciones, p => {
    if (!["izquierda", "derecha", "ambas"].includes(s.direccion) || !["finito", "infinito"].includes(s.punto.tipo)) throw new FalloProveedor("entrada-invalida", "dirección o punto del límite");
    if (s.punto.tipo === "finito") p.r.entrada(s.punto.valor);
    else if (![1, -1].includes(s.punto.signo)) throw new FalloProveedor("entrada-invalida", "signo de infinito");
    const f = extraerFraccion(s.expresion, s.variable, p);
    if (f.exclusiones.some(q => !q.length)) throw new FalloProveedor("entrada-invalida", "dominio vacío");
    if (!f.numerador.length) return { tipo: "finito", valor: CERO };
    if (s.punto.tipo === "infinito") {
      if (![1, -1].includes(s.punto.signo)) throw new FalloProveedor("entrada-invalida", "signo de infinito");
      const grado = f.numerador.length - f.denominador.length, q = p.r.cociente(f.numerador[f.numerador.length - 1], f.denominador[f.denominador.length - 1]);
      return grado < 0 ? { tipo: "finito", valor: CERO } : grado === 0 ? { tipo: "finito", valor: q }
        : { tipo: "infinito", signo: (signo(q) * (s.punto.signo === -1 && grado % 2 ? -1 : 1)) as 1 | -1 };
    }
    const q = p.r.entrada(s.punto.valor), n = orden(f.numerador, q, p), d = orden(f.denominador, q, p), k = n.orden - d.orden;
    const c = p.r.cociente(n.coeficiente, d.coeficiente);
    if (k >= 0) return { tipo: "finito", valor: k > 0 ? CERO : c };
    const derecha: ValorLimiteRacional = { tipo: "infinito", signo: signo(c) };
    const izquierda: ValorLimiteRacional = { tipo: "infinito", signo: (signo(c) * (k % 2 ? -1 : 1)) as 1 | -1 };
    return s.direccion === "derecha" ? derecha : s.direccion === "izquierda" ? izquierda : iguales(izquierda, derecha) ? derecha : { tipo: "no-existe", izquierda, derecha };
  });
}
/** Verificación por derivadas y coeficientes de Taylor, independiente de las
 * divisiones por x-a usadas para generar el límite finito. */
export function verificarLimiteRacional(s: PeticionLimiteRacional, candidato: LimiteRacional, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    if (!["izquierda", "derecha", "ambas"].includes(s.direccion) || !["finito", "infinito"].includes(s.punto.tipo)) return false;
    if (s.punto.tipo === "finito") p.r.entrada(s.punto.valor); else if (![1, -1].includes(s.punto.signo)) return false;
    const f = extraerFraccion(s.expresion, s.variable, p); if (f.exclusiones.some(q => !q.length)) return false;
    if (!f.numerador.length) return candidato.tipo === "finito" && !p.r.entrada(candidato.valor).n;
    let k: number, c: Racional;
    if (s.punto.tipo === "infinito") {
      if (![1, -1].includes(s.punto.signo)) return false;
      k = f.denominador.length - f.numerador.length;
      c = p.r.cociente(f.numerador[f.numerador.length - 1], f.denominador[f.denominador.length - 1]);
      if (s.punto.signo === -1 && k % 2) c = negado(c);
    } else {
      const x = p.r.entrada(s.punto.valor);
      const taylor = (a: Polinomio): { k: number; c: Racional } => {
        let k = 0, factorial = UNO, c = p.evaluar(a, x);
        while (!c.n && a.length > 1) { a = p.derivada(a); k++; factorial = p.r.producto(factorial, p.r.racional(BigInt(k))); c = p.evaluar(a, x); }
        return { k, c: p.r.cociente(c, factorial) };
      };
      const n = taylor(f.numerador), d = taylor(f.denominador); k = n.k - d.k; c = p.r.cociente(n.c, d.c);
    }
    if (k >= 0) return candidato.tipo === "finito" && p.r.comparar(p.r.entrada(candidato.valor), k ? CERO : c) === 0;
    const derecha: ValorLimiteRacional = { tipo: "infinito", signo: signo(c) }, izquierda: ValorLimiteRacional = { tipo: "infinito", signo: (signo(c) * (k % 2 ? -1 : 1)) as 1 | -1 };
    if (s.punto.tipo === "infinito") return candidato.tipo === "infinito" && candidato.signo === derecha.signo;
    if (s.direccion === "ambas" && !iguales(izquierda, derecha)) return candidato.tipo === "no-existe" && iguales(candidato.izquierda, izquierda) && iguales(candidato.derecha, derecha);
    return candidato.tipo !== "no-existe" && iguales(candidato, s.direccion === "izquierda" ? izquierda : derecha);
  });
  return r.estado === "calculado" && r.valor;
}
