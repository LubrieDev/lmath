import type { Expresion } from "../nucleo/expresion";
import type { Polinomio } from "../../math/polinomio";
import { UNO } from "../../math/racional";
import { conRecursos, extraerFraccion, calcularPeticion, type ResultadoExacto } from "../transformar/exactos/proveedores";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

export interface FraccionHermite { readonly numerador: Polinomio; readonly denominador: Polinomio }
export interface ReduccionHermiteRacional {
  readonly variable: string;
  /** Constante de integración fijada a cero. */
  readonly polinomio: Polinomio;
  readonly racional: FraccionHermite;
  readonly resto: FraccionHermite;
  readonly exclusiones: readonly Polinomio[];
  readonly metodo: "hermite-bezout-libre-de-cuadrados";
  readonly identidad: "integrando=derivada(polinomio+racional)+resto";
}
function normal(f: FraccionHermite, p: PolinomiosExactos): FraccionHermite {
  if (!f.denominador.length) throw new FalloProveedor("entrada-invalida", "denominador Hermite cero");
  const g = p.mcd(f.numerador, f.denominador), n = p.exacta(f.numerador, g), d = p.exacta(f.denominador, g);
  const k = p.r.cociente(UNO, d[d.length - 1]);
  return { numerador: p.escalar(n, k), denominador: p.escalar(d, k) };
}
function sumar(a: FraccionHermite, b: FraccionHermite, p: PolinomiosExactos): FraccionHermite {
  const g = p.mcd(a.denominador, b.denominador), u = p.exacta(a.denominador, g), v = p.exacta(b.denominador, g);
  return normal({ numerador: p.suma(p.producto(a.numerador, v), p.producto(b.numerador, u)),
    denominador: p.producto(a.denominador, v) }, p);
}
/** Hermite over Q[x], using square-free decomposition and Bezout inverses.
 * No irreducible factorization or numerical roots are needed. The output is
 * a decomposition, not a claim that the remaining logarithmic part is zero. */
export function reducirHermiteRacional(e: Expresion, variable: string, opciones: OpcionesExactas = {}): ResultadoExacto<ReduccionHermiteRacional> {
  return conRecursos(opciones, p => {
    const f = extraerFraccion(e, variable, p);
    if (f.exclusiones.some(q => !q.length)) throw new FalloProveedor("entrada-invalida", "integrando Hermite con dominio vacío");
    const factores = p.factorizar(f.denominador).factores;
    const d = calcularPeticion({ operacion: "parciales", numerador: f.numerador, denominador: f.denominador, factores }, p);
    if (d.operacion !== "parciales") throw new Error("Contrato de parciales Hermite");
    const polinomio = p.r.ceros(d.polinomio.length + 1);
    p.r.grado(d.polinomio.length);
    for (let i = 0; i < d.polinomio.length; i++) polinomio[i + 1] = p.r.cociente(d.polinomio[i], p.r.racional(BigInt(i + 1)));
    let racional: FraccionHermite = { numerador: [], denominador: [UNO] };
    let resto: FraccionHermite = { numerador: [], denominador: [UNO] };
    for (const t of d.terminos) {
      p.r.paso(); const q = t.factor, dq = p.derivada(q), b = p.bezout(dq, q);
      if (b.mcd.length !== 1) throw new Error("Factor Hermite no libre de cuadrados");
      let a = t.numerador;
      for (let k = t.potencia; k > 1; k--) {
        p.r.paso();
        // B*q' = -A/(k-1) (mod q), then A/q^k = (B/q^(k-1))' + C/q^(k-1).
        const B = p.dividir(p.escalar(p.producto(a, b.s), p.r.racional(-1n, BigInt(k - 1))), q).resto;
        const numeradorDerivada = p.resta(p.producto(p.derivada(B), q), p.escalar(p.producto(B, dq), p.r.racional(BigInt(k - 1))));
        a = p.exacta(p.resta(a, numeradorDerivada), q);
        racional = sumar(racional, { numerador: B, denominador: p.potencia(q, k - 1) }, p);
      }
      resto = sumar(resto, { numerador: a, denominador: q }, p);
    }
    return { variable, polinomio: p.normal(polinomio), racional, resto, exclusiones: f.exclusiones,
      metodo: "hermite-bezout-libre-de-cuadrados", identidad: "integrando=derivada(polinomio+racional)+resto" };
  });
}

/** Independent check: canonical proper fractions, square-free remainder,
 * no new denominator zeros, retained source holes and one cleared polynomial
 * differential identity. It never calls Hermite, partial fractions or factoring. */
export function verificarReduccionHermiteRacional(e: Expresion, variable: string, v: ReduccionHermiteRacional, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    if (v.variable !== variable || v.metodo !== "hermite-bezout-libre-de-cuadrados" ||
        v.identidad !== "integrando=derivada(polinomio+racional)+resto") return false;
    const f = extraerFraccion(e, variable, p);
    if (f.exclusiones.some(q => !q.length) || v.exclusiones.length !== f.exclusiones.length ||
        !f.exclusiones.every((q, i) => p.iguales(q, p.entrada(v.exclusiones[i])))) return false;
    const pol = p.entrada(v.polinomio);
    if (pol.length && pol[0].n !== 0n) return false;
    const leer = (a: FraccionHermite): FraccionHermite | null => {
      const n = p.entrada(a.numerador), d = p.entrada(a.denominador);
      if (!d.length || n.length >= d.length || d[d.length - 1].n !== 1n || d[d.length - 1].d !== 1n ||
          p.mcd(n, d).length !== 1 || p.dividir(f.denominador, d).resto.length) return null;
      return { numerador: n, denominador: d };
    };
    const A = leer(v.racional), B = leer(v.resto); if (!A || !B) return false;
    if (p.mcd(B.denominador, p.derivada(B.denominador)).length !== 1) return false;
    // Cancel the known gcd(b,b') before multiplying. Its derivative denominator
    // b*rad(b) must divide the original D, avoiding unnecessary degree doubling.
    const db = p.derivada(A.denominador), h = p.mcd(A.denominador, db);
    const radical = p.exacta(A.denominador, h), dh = p.exacta(db, h);
    const den = p.producto(A.denominador, radical), nd = p.resta(p.producto(p.derivada(A.numerador), radical), p.producto(A.numerador, dh));
    const division = p.dividir(f.denominador, den); if (division.resto.length) return false;
    const esperado = p.suma(p.producto(p.derivada(pol), f.denominador),
      p.suma(p.producto(nd, division.cociente), p.producto(B.numerador, p.exacta(f.denominador, B.denominador))));
    return p.iguales(esperado, f.numerador);
  });
  return r.estado === "calculado" && r.valor;
}
