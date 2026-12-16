import { type Expresion, entero, racional as literalRacional, simbolo, suma, producto, potencia, cociente, contieneSimbolo, hijos } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { normalizar } from "../normal/canonica";
import type { Polinomio } from "../../math/polinomio";
import { negado } from "../../math/racional";
import { extraerFraccion, type FraccionExacta } from "../transformar/exactos/proveedores";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor } from "../transformar/exactos/recursos";
import { AlgebraReal } from "../transformar/calculo/algebraReal";

/** Independent checker for rational primitives expressed with integer powers,
 * positive constant square roots, real atan and natural logarithms. No partial
 * fractions, factorization, integration templates or registry callbacks. */
export function comprobarPrimitivaRacional(f: FraccionExacta, candidata: Expresion, variable: string, p: PolinomiosExactos): boolean {
  const algebra = new AlgebraReal({ uso: "integrar", variable, supuestos: [] }, p.r);
  const racional = (e: Expresion) => e.clase === "literal" && e.numero.clase === "racional" ? p.r.entrada(e.numero.valor) : null;
  const exponente = (e: Expresion): bigint => {
    const q = racional(normalizar(e));
    if (!q || q.d !== 1n) throw new FalloProveedor("no-soportado", "potencia fuera de la prueba racional elemental");
    if (q.n > BigInt(p.r.p.grado) || q.n < -BigInt(p.r.p.grado)) p.r.limite("exponente de primitiva");
    return q.n;
  };
  const sinRaices = (q: Polinomio): boolean => {
    if (!q.length) return false; if (q.length === 1) return true;
    const a = p.libre(q), s = p.sturm(a), c = p.cota(a);
    return p.variaciones(s, negado(c)) === p.variaciones(s, c);
  };
  const cubierto = (q: Polinomio): boolean => {
    if (!q.length) return false;
    let a = p.libre(q);
    for (const h of f.exclusiones) { p.r.paso(); a = p.exacta(a, p.mcd(a, h)); if (a.length === 1) return true; }
    return sinRaices(a);
  };
  // Build an UNREDUCED fraction over polynomial/radical expressions. Taking
  // the norm of the whole reduced quotient could cancel a zero against a pole
  // of its conjugate, incorrectly proving nonvanishing at an original zero.
  const fraccion = (e: Expresion): { n: Expresion; d: Expresion } => {
    p.r.paso(); p.r.reservar(4);
    if (racional(e) || e.clase === "simbolo" && e.nombre === variable) return { n: e, d: entero(1) };
    if (e.clase === "aplicacion" && e.funcion === "sqrt" && e.args.length === 1 && racional(normalizar(e.args[0]))) return { n: e, d: entero(1) };
    if (e.clase === "suma" || e.clase === "producto") {
      let a = { n: e.clase === "suma" ? entero(0) as Expresion : entero(1) as Expresion, d: entero(1) as Expresion };
      for (const h of e.clase === "suma" ? e.sumandos : e.factores) {
        const b = fraccion(h);
        a = { n: e.clase === "suma" ? suma([producto([a.n, b.d]), producto([b.n, a.d])]) : producto([a.n, b.n]), d: producto([a.d, b.d]) };
        acotar(a.n, "fracción de prueba de primitiva"); acotar(a.d, "fracción de prueba de primitiva");
      }
      return a;
    }
    if (e.clase === "potencia") {
      const a = fraccion(e.base), k = exponente(e.exponente), j = entero(k < 0n ? -k : k);
      const n = potencia(k < 0n ? a.d : a.n, j), d = potencia(k < 0n ? a.n : a.d, j);
      acotar(n, "fracción de prueba de primitiva"); acotar(d, "fracción de prueba de primitiva");
      return { n, d };
    }
    throw new FalloProveedor("no-soportado", "argumento fuera de Q(x) con radicales constantes");
  };
  const conjugado = (e: Expresion, raiz: Expresion): Expresion => {
    p.r.paso(); if (iguales(e, raiz)) return producto([entero(-1), e]);
    if (e.clase === "suma") return suma(e.sumandos.map(h => conjugado(h, raiz)));
    if (e.clase === "producto") return producto(e.factores.map(h => conjugado(h, raiz)));
    if (e.clase === "potencia") return potencia(conjugado(e.base, raiz), e.exponente);
    return e;
  };
  const noCero = (e: Expresion): boolean => {
    let n = algebra.normal(fraccion(e).n); acotar(n, "norma de prueba de primitiva");
    for (let i = 0; ; i++) {
      const pila = [n]; let raiz: Expresion | undefined;
      while (pila.length) { p.r.paso(); const h = pila.pop()!;
        if (h.clase === "aplicacion" && h.funcion === "sqrt") { raiz = h; break; } pila.push(...hijos(h)); }
      if (!raiz) break;
      if (i >= 4) throw new FalloProveedor("no-soportado", "más de cuatro conjugaciones radicales en la prueba de dominio");
      n = algebra.normal(producto([n, conjugado(n, raiz)]));
      acotar(n, "norma de prueba de primitiva");
    }
    const a = extraerFraccion(n, variable, p);
    return a.denominador.length === 1 && cubierto(a.numerador);
  };
  const positiva = (e: Expresion): boolean => {
    if (e.clase === "aplicacion" && e.funcion === "abs" && e.args.length === 1) return noCero(e.args[0]);
    if (algebra.positivo(e)) return true;
    const a = fraccion(e), g = extraerFraccion(algebra.normal(producto([a.n, a.d])), variable, p);
    return g.denominador.length === 1 && sinRaices(g.numerador) && p.evaluar(g.numerador, p.r.racional(0n)).n > 0n;
  };
  const dominio = (e: Expresion): boolean => {
    p.r.paso();
    if (e.clase === "literal") return racional(e) !== null;
    if (e.clase === "simbolo") return e.nombre === variable;
    if (e.clase === "constante") return ["e", "pi", "tau", "phi"].includes(e.nombre);
    if (!hijos(e).every(dominio)) return false;
    if (e.clase === "suma" || e.clase === "producto") return true;
    if (e.clase === "potencia") return exponente(e.exponente) > 0n || noCero(e.base);
    if (e.clase !== "aplicacion") return false;
    if (e.funcion === "atan" || e.funcion === "abs") return e.args.length === 1;
    if (e.funcion === "sqrt" && e.args.length === 1) { const q = racional(normalizar(e.args[0])); return q !== null && q.n >= 0n; }
    if (e.funcion === "log" && e.args.length === 2 && e.args[1].clase === "constante" && e.args[1].nombre === "e") return positiva(e.args[0]);
    return false;
  };
  const derivada = (e: Expresion): Expresion => {
    p.r.paso(); if (!contieneSimbolo(e, variable)) return entero(0);
    if (e.clase === "simbolo") return entero(1);
    if (e.clase === "suma") return suma(e.sumandos.map(derivada));
    if (e.clase === "producto") {
      let a: Expresion = entero(1), da: Expresion = entero(0);
      for (const h of e.factores) { p.r.reservar(8); const db = derivada(h);
        da = suma([...(racional(da)?.n === 0n ? [] : [producto([da, h])]), ...(racional(db)?.n === 0n ? [] : [producto([a, db])])]);
        acotar(da, "derivada de prueba de primitiva"); a = producto([a, h]); }
      return da;
    }
    if (e.clase === "potencia") { const k = exponente(e.exponente); return !k ? entero(0) : k === 1n ? derivada(e.base) : producto([entero(k), potencia(e.base, entero(k - 1n)), derivada(e.base)]); }
    if (e.clase === "aplicacion" && e.funcion === "log" && e.args.length === 2 && e.args[1].clase === "constante" && e.args[1].nombre === "e") {
      const u = e.args[0].clase === "aplicacion" && e.args[0].funcion === "abs" ? e.args[0].args[0] : e.args[0]; return cociente(derivada(u), u);
    }
    if (e.clase === "aplicacion" && e.funcion === "atan" && e.args.length === 1) return cociente(derivada(e.args[0]), suma([entero(1), potencia(e.args[0], entero(2))]));
    throw new FalloProveedor("no-soportado", "función fuera de la prueba de primitivas racionales");
  };
  function acotar(e: Expresion, motivo = "AST de prueba de primitiva"): void {
    const pila = [{ e, nivel: 1 }]; let n = 0;
    while (pila.length) { p.r.paso(); const h = pila.pop()!;
      if (++n > p.r.p.nodos || h.nivel > p.r.p.profundidad) p.r.limite(motivo);
      for (const e of hijos(h.e)) pila.push({ e, nivel: h.nivel + 1 }); }
  }
  acotar(candidata); if (!dominio(candidata)) return false;
  const d = derivada(candidata); acotar(d);
  // The source is already reduced by exact extraction; no original-domain
  // obligation is inferred from the value identity checked here.
  const x = simbolo(variable);
  const pol = (a: Polinomio) => suma(a.flatMap((q, i) => q.n ? [i ? producto([literalRacional(q), potencia(x, entero(i))]) : literalRacional(q)] : []));
  return algebra.equivalentes(d, cociente(pol(f.numerador), pol(f.denominador)));
}
