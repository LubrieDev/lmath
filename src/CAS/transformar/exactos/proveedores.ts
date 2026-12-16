import { type Expresion } from "../../nucleo/expresion";
import { type Algebraico } from "../../numeros/algebraico";
import { type Polinomio } from "../../../math/polinomio";
import { type Racional, CERO, UNO, negado } from "../../../math/racional";
import { PolinomiosExactos, type BezoutExacto, type FactorExacto, type FactorizacionExacta } from "./polinomios";
import { FalloProveedor, type OpcionesExactas } from "./recursos";
import { ejecutarConRecursos, type ResultadoOperacionExacta } from "../../ejecucion/operacionExacta";

export interface FraccionExacta {
  readonly variable: string;
  readonly numerador: Polinomio;
  readonly denominador: Polinomio;
  /** Conjunción p(t) != 0. Un polinomio vacío significa dominio vacío.
   * Nunca descartar esta lista al materializar la fracción simplificada. */
  readonly exclusiones: readonly Polinomio[];
}
export interface ParcialesExactas {
  readonly polinomio: Polinomio;
  readonly terminos: readonly { readonly numerador: Polinomio; readonly factor: Polinomio; readonly potencia: number }[];
  readonly exclusiones: readonly Polinomio[];
}
export type PeticionExacta =
  | { readonly operacion: "polinomio" | "fraccion"; readonly expresion: Expresion; readonly variable: string }
  | { readonly operacion: "dividir" | "mcd"; readonly a: Polinomio; readonly b: Polinomio }
  | { readonly operacion: "factorizar" | "raices"; readonly polinomio: Polinomio }
  | { readonly operacion: "parciales"; readonly numerador: Polinomio; readonly denominador: Polinomio; readonly factores?: readonly FactorExacto[] }
  | { readonly operacion: "radical"; readonly radicando: Racional; readonly indice: number };
export type ValorExacto =
  | { readonly operacion: "polinomio"; readonly variable: string; readonly polinomio: Polinomio }
  | { readonly operacion: "fraccion"; readonly fraccion: FraccionExacta }
  | { readonly operacion: "dividir"; readonly cociente: Polinomio; readonly resto: Polinomio }
  | ({ readonly operacion: "mcd" } & BezoutExacto)
  | ({ readonly operacion: "factorizar" } & FactorizacionExacta)
  | ({ readonly operacion: "parciales" } & ParcialesExactas)
  | { readonly operacion: "raices"; readonly raices: readonly Algebraico[] }
  | { readonly operacion: "radical"; readonly raiz: Algebraico };
export type ResultadoExacto<T = ValorExacto> = ResultadoOperacionExacta<T>;

/** Solo captura fallos de capacidad declarados. Un bug o una excepción de un
 * callback del consumidor se propaga, sin disfrazarse de agotamiento. */
export function conRecursos<T>(opciones: OpcionesExactas, f: (p: PolinomiosExactos) => T): ResultadoExacto<T> {
  return ejecutarConRecursos(opciones, r => f(new PolinomiosExactos(r)));
}

/** Extracción directa, sin texto, mathjs, Number ni deducción de procedencia. */
export function extraerFraccion(e: Expresion, variable: string, p: PolinomiosExactos): FraccionExacta {
  if (!variable || variable.length > 1024) throw new FalloProveedor("entrada-invalida", "variable");
  const exclusiones: Polinomio[] = [];
  let nodos = 0;
  const excluir = (a: Polinomio): void => {
    p.r.reservar(1); exclusiones.push(p.monico(a));
  };
  type Frac = { n: Polinomio; d: Polinomio };
  function visitar(e: Expresion, profundidad: number): Frac {
    p.r.paso();
    if (++nodos > p.r.p.nodos) p.r.limite("nodos");
    if (profundidad > p.r.p.profundidad) p.r.limite("profundidad");
    switch (e.clase) {
      case "literal": {
        if (e.numero.clase !== "racional") throw new FalloProveedor("no-soportado", "literal no racional exacto");
        const q = p.r.entrada(e.numero.valor);
        return { n: q.n ? [q] : [], d: [UNO] };
      }
      case "simbolo":
        if (e.nombre !== variable) throw new FalloProveedor("no-soportado", "coeficiente paramétrico");
        p.r.grado(1); return { n: [CERO, UNO], d: [UNO] };
      case "suma": case "producto": {
        const hs = e.clase === "suma" ? e.sumandos : e.factores;
        if (hs.length > p.r.p.nodos - nodos) p.r.limite("nodos");
        let a: Frac = { n: e.clase === "suma" ? [] : [UNO], d: [UNO] };
        for (const h of hs) {
          const b = visitar(h, profundidad + 1);
          a = { n: e.clase === "suma" ? p.suma(p.producto(a.n, b.d), p.producto(b.n, a.d)) : p.producto(a.n, b.n),
            d: p.producto(a.d, b.d) };
        }
        return a;
      }
      case "potencia": case "aplicacion": {
        if (e.clase === "aplicacion" && (e.funcion !== "potenciaReal" || e.args.length !== 2))
          throw new FalloProveedor("no-soportado", "función fuera de ℚ[t]");
        const base = e.clase === "potencia" ? e.base : e.args[0], exponente = e.clase === "potencia" ? e.exponente : e.args[1];
        // Evaluate a closed rational exponent with the same visitor and session.
        // Its original denominator holes are recorded before any power folding.
        // This admits 1-d after slider substitution without a double conversion.
        const ex=visitar(exponente,profundidad+1);
        if(ex.n.length>1||ex.d.length!==1||!ex.d[0].n)
          throw new FalloProveedor("no-soportado","exponente no racional constante");
        const q=p.r.cociente(ex.n[0]??CERO,ex.d[0]);
        if (q.d !== 1n) throw new FalloProveedor("no-soportado", "exponente fraccionario");
        const b = visitar(base, profundidad + 1);
        // Constant powers consume coefficient bits, not polynomial degree.
        // Their original operands/exclusions have already been visited. Keep
        // a bounded integer exponent even for the constant units 0 and 1.
        const techo=b.n.length<=1&&b.d.length<=1?4096:p.r.p.grado;
        if (q.n > BigInt(techo) || q.n < -BigInt(techo)) p.r.limite("exponente");
        const k = Number(q.n < 0n ? -q.n : q.n);
        if (q.n <= 0n) excluir(b.n); // incluye 0^0, además del dominio interno de b
        if (q.n < 0n && !b.n.length) return { n: [], d: [UNO] }; // dominio vacío ya registrado
        return q.n < 0n ? { n: p.potencia(b.d, k), d: p.potencia(b.n, k) }
          : { n: p.potencia(b.n, k), d: p.potencia(b.d, k) };
      }
      default: throw new FalloProveedor("no-soportado", "expresión fuera de ℚ[t]");
    }
  }
  const { n, d } = visitar(e, 1);
  const g = p.mcd(n, d), a = p.exacta(n, g), b = p.exacta(d, g);
  const k = p.r.cociente(UNO, b[b.length - 1]);
  return { variable, numerador: p.escalar(a, k), denominador: p.escalar(b, k), exclusiones };
}

export function leerFactores(fs: readonly FactorExacto[], p: PolinomiosExactos): readonly FactorExacto[] {
  if (fs.length > p.r.p.grado) p.r.limite("factores");
  p.r.reservar(fs.length);
  return fs.map(f => {
    p.r.paso();
    if (!Number.isSafeInteger(f.multiplicidad) || f.multiplicidad < 1 || f.multiplicidad > p.r.p.grado)
      throw new FalloProveedor("entrada-invalida", "multiplicidad");
    const factor = p.entrada(f.factor);
    if (factor.length < 2 || !p.iguales(factor, p.monico(factor)))
      throw new FalloProveedor("entrada-invalida", "factor no mónico o constante");
    return { factor, multiplicidad: f.multiplicidad };
  });
}

export function reconstruirFactores(fs: readonly FactorExacto[], p: PolinomiosExactos): Polinomio {
  let producto: Polinomio = [UNO];
  for (const f of fs) producto = p.producto(producto, p.potencia(f.factor, f.multiplicidad));
  return producto;
}
export function factoresCoprimos(fs: readonly FactorExacto[], p: PolinomiosExactos): boolean {
  for (let i = 0; i < fs.length; i++) {
    if (p.mcd(fs[i].factor, p.derivada(fs[i].factor)).length !== 1) return false;
    for (let j = 0; j < i; j++) if (p.mcd(fs[i].factor, fs[j].factor).length !== 1) return false;
  }
  return true;
}

function parciales(n: Polinomio, d: Polinomio, fs: readonly FactorExacto[], p: PolinomiosExactos): ParcialesExactas {
  if (!d.length) throw new FalloProveedor("entrada-invalida", "denominador polinómico cero");
  if (!p.iguales(reconstruirFactores(fs, p), p.monico(d)) || !factoresCoprimos(fs, p))
    throw new FalloProveedor("entrada-invalida", "factores no reconstruyen el denominador o no son coprimos/libres de cuadrados");
  const k = p.r.cociente(UNO, d[d.length - 1]), N = p.escalar(n, k), D = p.monico(d);
  const division = p.dividir(N, D), terminos: Array<{ numerador: Polinomio; factor: Polinomio; potencia: number }> = [];
  for (const f of fs) {
    const q = p.potencia(f.factor, f.multiplicidad), otro = p.exacta(D, q), b = p.bezout(otro, q);
    let a = p.dividir(p.producto(division.resto, b.s), q).resto;
    for (let j = f.multiplicidad; j >= 1; j--) {
      const digito = p.dividir(a, f.factor);
      if (digito.resto.length) { p.r.reservar(1); terminos.push({ numerador: digito.resto, factor: f.factor, potencia: j }); }
      a = digito.cociente;
    }
  }
  // Incluso 0/d conserva todos los polos originales como exclusiones.
  return { polinomio: division.cociente, terminos, exclusiones: [p.monico(d)] };
}

export function polinomioRadical(q: Racional, indice: number, p: PolinomiosExactos): Polinomio {
  if (!Number.isSafeInteger(indice) || indice < 1) throw new FalloProveedor("entrada-invalida", "índice radical");
  p.r.grado(indice); q = p.r.entrada(q);
  if (indice % 2 === 0 && q.n < 0n) throw new FalloProveedor("entrada-invalida", "radical sin valor real");
  const pol = p.r.ceros(indice + 1); pol[0] = negado(q); pol[indice] = UNO;
  return pol;
}

export function calcularPeticion(s: PeticionExacta, p: PolinomiosExactos): ValorExacto {
  switch (s.operacion) {
    case "polinomio": case "fraccion": {
      const f = extraerFraccion(s.expresion, s.variable, p);
      if (s.operacion === "fraccion") return { operacion: "fraccion", fraccion: f };
      if (f.denominador.length !== 1 || f.exclusiones.some(a => a.length !== 1))
        throw new FalloProveedor("no-soportado", "función parcial o no polinómica");
      return { operacion: "polinomio", variable: s.variable, polinomio: f.numerador };
    }
    case "dividir": return { operacion: "dividir", ...p.dividir(p.entrada(s.a), p.entrada(s.b)) };
    case "mcd": return { operacion: "mcd", ...p.bezout(p.entrada(s.a), p.entrada(s.b)) };
    case "factorizar": return { operacion: "factorizar", ...p.factorizar(p.entrada(s.polinomio)) };
    case "parciales": {
      const n = p.entrada(s.numerador), d = p.entrada(s.denominador);
      const fs = s.factores === undefined ? p.factorizar(d).factores : leerFactores(s.factores, p);
      return { operacion: "parciales", ...parciales(n, d, fs, p) };
    }
    case "raices": return { operacion: "raices", raices: p.raices(p.entrada(s.polinomio)) };
    case "radical": {
      const pol = polinomioRadical(s.radicando, s.indice, p), rs = p.raices(pol);
      return { operacion: "radical", raiz: rs[rs.length - 1] };
    }
  }
}

/** "calculado" no constituye autorización de reescritura: comprobar el valor
 * con verificarProveedorExacto y transportar sus exclusiones al consumidor. */
export function ejecutarProveedorExacto(s: PeticionExacta, opciones: OpcionesExactas = {}): ResultadoExacto {
  return conRecursos(opciones, p => calcularPeticion(s, p));
}
