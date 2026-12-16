import { aplicacion, entero, hijos, potencia, producto, racional, simbolo, type Expresion } from "../nucleo/expresion";
import { polinomioComoExpresion } from "../algebra/operacionesExpresion";
import { raizEntera } from "../../math/simbolico/valorExacto";
import { CERO, UNO, negado, type Racional } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import type { PresupuestoSimbolico } from "./contrato";
import { conRecursos, extraerFraccion } from "./exactos/proveedores";
import type { PolinomiosExactos } from "./exactos/polinomios";
import { FalloProveedor } from "./exactos/recursos";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

/** A bounded proposal for total univariate Q polynomials. Source exclusions are
 * checked BEFORE using the reduced fraction; a removable hole is not a polynomial
 * identity on the whole real line. No factoring or approximate coefficient test. */
function conPolinomio<T>(e: Expresion, presupuesto: PresupuestoSimbolico,
  f: (a: Polinomio, variable: string, p: PolinomiosExactos) => T): T | null {
  if (e.clase !== "aplicacion" || e.funcion !== "sqrt" || e.args.length !== 1) return null;
  const variables = new Set<string>(), pila = [e.args[0]];
  let nodos = 0;
  while (pila.length) {
    const h = pila.pop()!;
    if (++nodos > Math.min(96, presupuesto.nodos)) return null;
    if (h.clase === "simbolo") variables.add(h.nombre);
    pila.push(...hijos(h));
  }
  if (variables.size > 1) return null;
  const variable = [...variables][0] ?? "x";
  const r = conRecursos({ presupuesto: { operaciones: 12000, grado: 12,
    bits: Math.min(1024, presupuesto.bits), celdas: 10000, nodos: Math.min(96, presupuesto.nodos),
    profundidad: Math.min(12, presupuesto.profundidadAST), milisegundos: Math.floor(Math.min(plazoSeguridad(24), presupuesto.milisegundos)) } }, p => {
    const a = total(e.args[0], variable, p);
    return f(a, variable, p);
  });
  return r.estado === "calculado" ? r.valor : null;
}
export function polinomioTotalCuadrado(e: Expresion, variable: string, p: PolinomiosExactos): Polinomio {
  const a = extraerFraccion(e, variable, p);
  if (a.denominador.length !== 1 || a.exclusiones.some(q => q.length !== 1 || !q[0].n))
    throw new FalloProveedor("no-soportado", "cuadrado con exclusiones originales");
  return a.numerador;
}
const total = polinomioTotalCuadrado;
export function construirCuadradoConRecursos(e: Expresion, variable: string, p: PolinomiosExactos): Polinomio | null {
  return raiz(total(e, variable, p), p);
}
/** Exact triangular coefficient recurrence from the leading term. Generation
 * may fail; the independent checker below never calls this reconstruction. */
function raiz(a: Polinomio, p: PolinomiosExactos): Polinomio | null {
  if (!a.length) return [];
  const grado = a.length - 1, lider = a[grado];
  if (grado % 2 || lider.n <= 0n || lider.n.toString(2).length > 256 || lider.d.toString(2).length > 256) return null;
  p.r.paso();
  const n = raizEntera(lider.n), d = raizEntera(lider.d);
  if (n === null || d === null) return null;
  const m = grado / 2, b = p.r.ceros(m + 1);
  b[m] = p.r.racional(n, d);
  const divisor = p.r.producto(p.r.racional(2n), b[m]);
  for (let k = m - 1; k >= 0; k--) {
    let suma = CERO;
    for (let i = k + 1; i < m; i++) {
      const j = m + k - i;
      if (j > k && j < m) suma = p.r.suma(suma, p.r.producto(b[i], b[j]));
    }
    b[k] = p.r.cociente(p.r.suma(a[m + k] ?? CERO, negado(suma)), divisor);
  }
  return p.iguales(p.producto(b, b), a) ? b : null;
}
export const raizPolinomicaConRecursos = raiz;
export function proponerCuadradoPolinomico(e: Expresion, presupuesto: PresupuestoSimbolico): Expresion | null {
  return conPolinomio(e, presupuesto, (a, variable, p) => {
    const b = raiz(a, p);
    if (b === null) return null;
    if (!b.length) return entero(0);
    if (b.length === 1) return racional(b[0]);
    const doble = raiz(b, p);
    if (doble !== null) return potencia(polinomioComoExpresion(doble, variable), entero(2));
    if (b.slice(0, -1).every(q => !q.n)) {
      const k = b.length - 1, u = k === 1 ? simbolo(variable) : potencia(simbolo(variable), entero(k));
      const magnitud = k % 2 ? aplicacion("abs", [u]) : u;
      return b[k].n === b[k].d ? magnitud : producto([racional(b[k]), magnitud]);
    }
    return aplicacion("abs", [polinomioComoExpresion(b, variable)]);
  });
}
/** Prove the ORIGINAL radical equals a nonnegative offered expression by exact
 * coefficient multiplication and structural positivity. No root reconstruction,
 * sampling, float tolerance, generator callback or new domain assumption. */
export function verificarCuadradoPolinomico(e: Expresion, v: Expresion, presupuesto: PresupuestoSimbolico): boolean {
  return conPolinomio(e, presupuesto, (a, variable, p) => {
    let u = v, coef: Racional = UNO;
    if (u.clase === "producto" && u.factores.length === 2) {
      const c = u.factores[0];
      if (c.clase !== "literal" || c.numero.clase !== "racional" || c.numero.valor.n <= 0n) return false;
      coef = p.r.entrada(c.numero.valor); u = u.factores[1];
    }
    let b: Polinomio;
    if (u.clase === "aplicacion" && u.funcion === "abs" && u.args.length === 1) b = total(u.args[0], variable, p);
    else if (u.clase === "potencia" && u.exponente.clase === "literal" && u.exponente.numero.clase === "racional"
      && u.exponente.numero.valor.d === 1n && u.exponente.numero.valor.n > 0n && u.exponente.numero.valor.n % 2n === 0n) b = total(u, variable, p);
    else if (u.clase === "literal" && u.numero.clase === "racional" && u.numero.valor.n >= 0n) b = total(u, variable, p);
    else return false;
    b = p.escalar(b, coef);
    return p.iguales(p.producto(b, b), a);
  }) === true;
}
