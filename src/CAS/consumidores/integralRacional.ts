import { type Expresion, simbolo, entero, racional, suma, producto, potencia, cociente, resta, aplicacion, constante, hijos } from "../nucleo/expresion";
import { normalizar } from "../normal/canonica";
import { type Polinomio } from "../../math/polinomio";
import {  CERO } from "../../math/racional";
import { descomponerRacional } from "../algebra/factorizacionRacional";
import { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { conRecursos, extraerFraccion, calcularPeticion, type ResultadoExacto, type ParcialesExactas, type FraccionExacta } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import { reducirHermiteRacional, verificarReduccionHermiteRacional } from "./hermiteRacional";
import { comprobarPrimitivaRacional } from "./comprobarPrimitivaRacional";

export interface PrimitivaRacional {
  readonly primitiva: Expresion; readonly variable: string;
  readonly exclusiones: readonly Polinomio[];
  readonly metodo: "division-parciales-lineales-cuadraticas" | "hermite-racional" | "hermite-logaritmica-racional";
  readonly identidad: "derivada-verificada-exactamente";
}
function polinomio(a: Polinomio, x: Expresion): Expresion {
  return suma(a.flatMap((q, i) => q.n ? [producto([racional(q), potencia(x, entero(i))])].map(e => i === 0 ? racional(q) : e) : []));
}
const logAbs = (e: Expresion): Expresion => aplicacion("log", [aplicacion("abs", [e]), constante("e")]);
function reciprocal(q: Polinomio, k: number, x: Expresion, p: PolinomiosExactos): Expresion {
  const Q = polinomio(q, x), b = q[1];
  if (q.length === 2) return k === 1 ? cociente(logAbs(Q), racional(b)) : cociente(potencia(Q, entero(1 - k)), racional(p.r.producto(b, p.r.racional(1n - BigInt(k)))));
  const a = q[2], c = q[0], D = p.r.suma(p.r.producto(p.r.racional(4n), p.r.producto(a, c)), p.r.producto(p.r.racional(-1n), p.r.producto(b, b)));
  const t = suma([producto([racional(p.r.producto(p.r.racional(2n), a)), x]), racional(b)]);
  if (!D.n) {
    const coef = p.r.cociente(p.r.producto(p.r.racional(2n), p.r.racional(1n)), p.r.racional(1n - 2n * BigInt(k)));
    const escala = potencia(racional(p.r.producto(p.r.racional(4n), a)), entero(k - 1));
    return producto([racional(coef), escala, potencia(t, entero(1 - 2 * k))]);
  }
  const r = aplicacion("sqrt", [racional(D.n > 0n ? D : { n: -D.n, d: D.d })]);
  let J = D.n > 0n ? cociente(producto([entero(2), aplicacion("atan", [cociente(t, r)])]), r)
    : cociente(resta(logAbs(resta(t, r)), logAbs(suma([t, r]))), r);
  for (let j = 2; j <= k; j++) {
    p.r.paso(); const divisor = p.r.producto(D, p.r.racional(BigInt(j - 1)));
    J = suma([cociente(t, producto([racional(divisor), potencia(Q, entero(j - 1))])),
      producto([racional(p.r.cociente(p.r.producto(p.r.racional(BigInt(4 * j - 6)), a), divisor)), J])]);
  }
  return J;
}
function materializar(d: ParcialesExactas, x: Expresion, p: PolinomiosExactos): Expresion {
  const terminos: Expresion[] = d.polinomio.flatMap((q, i) => q.n ? [producto([racional(p.r.cociente(q, p.r.racional(BigInt(i + 1)))), potencia(x, entero(i + 1))])] : []);
  for (const t of d.terminos) {
    p.r.paso(); if (t.factor.length > 3) throw new FalloProveedor("no-soportado", "factor racional irreducible de grado superior a dos");
    if (t.factor.length === 2) { terminos.push(producto([racional(t.numerador[0]), reciprocal(t.factor, t.potencia, x, p)])); continue; }
    const A = t.numerador[1] ?? CERO, B = t.numerador[0] ?? CERO, a = t.factor[2], b = t.factor[1];
    const u = p.r.cociente(A, p.r.producto(p.r.racional(2n), a)), v = p.r.suma(B, p.r.producto(p.r.racional(-1n), p.r.producto(u, b)));
    const Q = polinomio(t.factor, x), directo = t.potencia === 1 ? logAbs(Q) : cociente(potencia(Q, entero(1 - t.potencia)), entero(1 - t.potencia));
    if (u.n) terminos.push(producto([racional(u), directo]));
    if (v.n) terminos.push(producto([racional(v), reciprocal(t.factor, t.potencia, x, p)]));
  }
  return normalizar(suma(terminos));
}
function limitarAST(e: Expresion, p: PolinomiosExactos): void {
  const pila = [{ e, profundidad: 1 }]; let nodos = 0;
  while (pila.length) { p.r.paso(); const h = pila.pop()!; if (++nodos > p.r.p.nodos || h.profundidad > p.r.p.profundidad) p.r.limite("AST de primitiva");
    for (const hijo of hijos(h.e)) pila.push({ e: hijo, profundidad: h.profundidad + 1 }); }
}
function generar(e: Expresion, variable: string, p: PolinomiosExactos): PrimitivaRacional {
  const f = extraerFraccion(e, variable, p);
  if (f.exclusiones.some(q => !q.length)) throw new FalloProveedor("entrada-invalida", "integrando con dominio vacío");
  const fs = descomponerRacional(f.denominador, p).factores;
  if (fs.some(q => q.factor.length > 3)) {
    const r = reducirHermiteRacional(e, variable, { recursos: p.r });
    if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo);
    if (!verificarReduccionHermiteRacional(e, variable, r.valor, { recursos: p.r })) {
      p.r.paso(0); throw new FalloProveedor("no-soportado", "reducción Hermite sin prueba completa");
    }
    const x = simbolo(variable), terminos: Expresion[] = [polinomio(r.valor.polinomio, x),
      cociente(polinomio(r.valor.racional.numerador, x), polinomio(r.valor.racional.denominador, x))];
    if (r.valor.resto.numerador.length) {
      const factores = fs.filter(h => !p.dividir(r.valor.resto.denominador, h.factor).resto.length).map(h => ({ factor: h.factor, multiplicidad: 1 }));
      const d = calcularPeticion({ operacion: "parciales", numerador: r.valor.resto.numerador, denominador: r.valor.resto.denominador, factores }, p);
      if (d.operacion !== "parciales") throw new Error("Contrato del resto Hermite");
      const bajos: ParcialesExactas["terminos"][number][] = [];
      for (const t of d.terminos) {
        p.r.paso(); if (t.factor.length <= 3) { bajos.push(t); continue; }
        const dq = p.derivada(t.factor), k = p.r.cociente(t.numerador[t.numerador.length - 1], dq[dq.length - 1]);
        if (!p.iguales(t.numerador, p.escalar(dq, k))) throw new FalloProveedor("no-soportado", "residuos algebraicos de grado alto pendientes");
        terminos.push(producto([racional(k), logAbs(polinomio(t.factor, x))]));
      }
      terminos.push(materializar({ polinomio: [], terminos: bajos, exclusiones: f.exclusiones }, x, p));
    }
    const primitiva = normalizar(suma(terminos));
    limitarAST(primitiva, p);
    const pura = !r.valor.resto.numerador.length;
    if (!(pura ? verificarRacionalPura(f, primitiva, variable, p) : comprobarPrimitivaRacional(f, primitiva, variable, p))) throw new FalloProveedor("no-soportado", "primitiva Hermite sin identidad o dominio independientes");
    return { primitiva, variable, exclusiones: f.exclusiones, metodo: pura ? "hermite-racional" : "hermite-logaritmica-racional", identidad: "derivada-verificada-exactamente" };
  }
  const d = calcularPeticion({ operacion: "parciales", numerador: f.numerador, denominador: f.denominador, factores: fs }, p);
  if (d.operacion !== "parciales") throw new Error("Contrato de fracciones parciales.");
  const primitiva = materializar(d, simbolo(variable), p); limitarAST(primitiva, p);
  if (!comprobarPrimitivaRacional(f, primitiva, variable, p)) throw new FalloProveedor("no-soportado", "identidad o dominio de primitiva no verificados");
  return { primitiva, variable, exclusiones: f.exclusiones, metodo: "division-parciales-lineales-cuadraticas", identidad: "derivada-verificada-exactamente" };
}
export function integrarRacional(e: Expresion, variable: string, opciones: OpcionesExactas = {}): ResultadoExacto<PrimitivaRacional> {
  return conRecursos(opciones, p => generar(e, variable, p));
}
/** A rational candidate is checked by coefficient differentiation and exact
 * fraction normalization, independently of Hermite. Every syntactic pole must
 * already be excluded by the source, including holes that cancel in its value. */
function verificarRacionalPura(f: FraccionExacta, candidata: Expresion, variable: string, p: PolinomiosExactos): boolean {
  const c = extraerFraccion(candidata, variable, p);
  for (const exclusion of c.exclusiones) {
    if (!exclusion.length) return false;
    let pendiente = p.libre(exclusion);
    for (const original of f.exclusiones) {
      p.r.paso(); pendiente = p.exacta(pendiente, p.mcd(pendiente, original));
      if (pendiente.length === 1) break;
    }
    if (pendiente.length !== 1) return false;
  }
  const dd = p.derivada(c.denominador), h = p.mcd(c.denominador, dd), radical = p.exacta(c.denominador, h);
  const dn = p.resta(p.producto(p.derivada(c.numerador), radical), p.producto(c.numerador, p.exacta(dd, h)));
  const de = p.producto(c.denominador, radical), g = p.mcd(dn, de);
  return p.iguales(p.exacta(dn, g), f.numerador) && p.iguales(p.exacta(de, g), f.denominador);
}
/** Independent value/domain proof; never invokes candidate generation. */
export function verificarPrimitivaRacional(e: Expresion, candidato: PrimitivaRacional, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    if (candidato.identidad !== "derivada-verificada-exactamente" || !["hermite-racional", "hermite-logaritmica-racional", "division-parciales-lineales-cuadraticas"].includes(candidato.metodo)) return false;
    const f = extraerFraccion(e, candidato.variable, p);
    if (f.exclusiones.some(q => !q.length) || f.exclusiones.length !== candidato.exclusiones.length ||
        !f.exclusiones.every((q, i) => p.iguales(q, p.entrada(candidato.exclusiones[i])))) return false;
    if (candidato.metodo === "hermite-racional") {
      limitarAST(candidato.primitiva, p);
      return verificarRacionalPura(f, candidato.primitiva, candidato.variable, p);
    }
    return comprobarPrimitivaRacional(f, candidato.primitiva, candidato.variable, p);
  });
  return r.estado === "calculado" && r.valor;
}
