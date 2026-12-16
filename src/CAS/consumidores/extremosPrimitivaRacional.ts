import { type Expresion, type Aplicacion, entero, racional, simbolo, constante, suma, producto, potencia, cociente, aplicacion, hijos, contieneSimbolo } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { normalizar } from "../normal/canonica";
import { AlgebraReal, argumentoNatural } from "../transformar/calculo/algebraReal";
import { CampoRaizReal } from "../algebra/campoAlgebraico";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { extraerFraccion } from "../transformar/exactos/proveedores";
import { FalloProveedor } from "../transformar/exactos/recursos";
import { type Racional, CERO, UNO, negado } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import type { PuntoLimiteRacional } from "./limiteRacional";

export interface TerminoPrimitivaExtremos { readonly coeficiente: Expresion; readonly funcion: Aplicacion }
export interface FormaPrimitivaExtremos { readonly racional: Expresion; readonly terminos: readonly TerminoPrimitivaExtremos[] }
/** At infinity, argumento(x)=lider*x^potencia*(1+o(1)); at a finite
 * endpoint, potencia=0 and lider is its exact value. */
export interface GermenArgumentoPrimitiva { readonly potencia: number; readonly lider: Expresion }
export interface ExtremoPrimitivaRacional {
  readonly racional: Racional;
  readonly argumentos: readonly GermenArgumentoPrimitiva[];
  readonly valor: Expresion;
}
type PolCoef = readonly Expresion[];
type FraccionCoef = { n: PolCoef; d: PolCoef };
const literal = (e: Expresion) => e.clase === "literal" && e.numero.clase === "racional" ? e.numero.valor : null;
const fallo = (motivo: string): never => { throw new FalloProveedor("no-soportado", motivo); };

/** Trusted arithmetic/elementary endpoint rules. Candidate generation and the
 * certificate checker below use different quotient/value identities; neither
 * samples floating values or chooses an arctangent branch numerically. */
export class AritmeticaExtremosRacionales {
  readonly algebra: AlgebraReal;
  private readonly campos = new Map<string, CampoRaizReal>();
  constructor(readonly variable: string, readonly p: PolinomiosExactos) {
    this.algebra = new AlgebraReal({ uso: "integrar", variable, supuestos: [] }, p.r);
  }
  acotar(e: Expresion): void {
    const pila = [{ e, nivel: 1 }]; let nodos = 0;
    while (pila.length) {
      this.p.r.paso(); const { e, nivel } = pila.pop()!;
      if (++nodos > this.p.r.p.nodos || nivel > this.p.r.p.profundidad) this.p.r.limite("AST de extremos racionales");
      for (const h of hijos(e)) pila.push({ e: h, nivel: nivel + 1 });
    }
  }
  normal(e: Expresion): Expresion {
    this.acotar(e); const v = normalizar(this.algebra.normal(e)); this.acotar(v); return v;
  }
  /** One quadratic field per argument/coefficient. Different terms may use
   * different fields. Sign and equality at the positive root use exact Sturm. */
  cuadratica(e: Expresion): { expresion: Expresion; signo: -1 | 0 | 1 } {
    this.acotar(e);
    const validar = (e: Expresion): void => {
      this.p.r.paso();
      if (literal(e)) { this.p.r.entrada(literal(e)!); return; }
      if (e.clase === "suma" || e.clase === "producto") { hijos(e).forEach(validar); return; }
      if (e.clase === "potencia") {
        const k = this.exponente(e.exponente); validar(e.base);
        if (k <= 0 && !this.cuadratica(e.base).signo) fallo("potencia constante indefinida");
        return;
      }
      if (e.clase === "aplicacion" && e.funcion === "sqrt" && e.args.length === 1) {
        const q = literal(normalizar(e.args[0]));
        if (q && this.p.r.entrada(q).n >= 0n) return;
      }
      fallo("constante fuera de una extensión cuadrática real");
    };
    validar(e); e = this.normal(e);
    let raiz: Expresion | undefined;
    const pila = [e];
    while (pila.length) {
      this.p.r.paso(); const h = pila.pop()!;
      if (h.clase === "aplicacion" && h.funcion === "sqrt") {
        if (raiz && !iguales(raiz, h)) fallo("múltiples radicales en un argumento de extremo"); raiz = h;
      } else pila.push(...hijos(h));
    }
    if (!raiz) {
      const q = literal(e); if (!q) return fallo("constante racional sin normalización exacta");
      return { expresion: racional(q), signo: q.n < 0n ? -1 : q.n > 0n ? 1 : 0 };
    }
    const d = literal((raiz as Aplicacion).args[0])!;
    const clave = `${d.n}/${d.d}`;
    let campo = this.campos.get(clave);
    if (!campo) {
      campo = new CampoRaizReal({ polinomio: [negado(d), CERO, UNO], a: CERO, b: this.p.r.suma(d, UNO) }, this.p);
      this.campos.set(clave, campo);
    }
    const c = campo;
    const leer = (e: Expresion): Polinomio => {
      this.p.r.paso(); const q = literal(e); if (q) return q.n ? [q] : [];
      if (iguales(e, raiz)) return [CERO, UNO];
      if (e.clase === "suma") return e.sumandos.reduce((a, h) => c.suma(a, leer(h)), [] as Polinomio);
      if (e.clase === "producto") return e.factores.reduce((a, h) => c.producto(a, leer(h)), [UNO] as Polinomio);
      if (e.clase === "potencia") {
        const k = this.exponente(e.exponente); let b = leer(e.base), a: Polinomio = [UNO];
        if (k < 0) b = c.inverso(b);
        for (let i = 0; i < Math.abs(k); i++) a = c.producto(a, b);
        return a;
      }
      return fallo("constante fuera del cuerpo cuadrático seleccionado");
    };
    const a = leer(e), signo = c.signo(a);
    return { signo, expresion: normalizar(suma([racional(a[0] ?? CERO), ...(a[1]?.n ? [producto([racional(a[1]), raiz])] : [])])) };
  }
  exponente(e: Expresion): number {
    const q = literal(normalizar(e));
    if (!q || q.d !== 1n) return fallo("exponente de extremo no entero literal");
    if (q.n > BigInt(this.p.r.p.grado) || q.n < -BigInt(this.p.r.p.grado)) this.p.r.limite("exponente de extremos");
    return Number(q.n);
  }
  private pol(a: PolCoef): PolCoef {
    this.p.r.grado(Math.max(0, a.length - 1)); this.p.r.reservar(a.length);
    const b = a.map(h => this.normal(h));
    while (b.length && this.cuadratica(b[b.length - 1]).signo === 0) b.pop();
    return b;
  }
  private sumar(a: PolCoef, b: PolCoef): PolCoef {
    return this.pol(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => suma([a[i] ?? entero(0), b[i] ?? entero(0)])));
  }
  private multiplicar(a: PolCoef, b: PolCoef): PolCoef {
    if (!a.length || !b.length) return [];
    this.p.r.grado(a.length + b.length - 2); this.p.r.reservar(a.length + b.length - 1);
    const c = Array.from({ length: a.length + b.length - 1 }, () => entero(0) as Expresion);
    for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
      this.p.r.paso(); c[i + j] = this.normal(suma([c[i + j], producto([a[i], b[j]])]));
    }
    return this.pol(c);
  }
  private elevar(a: PolCoef, k: number): PolCoef {
    let b: PolCoef = [entero(1)];
    for (let i = 0; i < k; i++) b = this.multiplicar(b, a);
    return b;
  }
  fraccion(e: Expresion): FraccionCoef {
    this.acotar(e);
    const leer = (e: Expresion): FraccionCoef => {
      this.p.r.paso();
      if (!contieneSimbolo(e, this.variable)) return { n: [this.cuadratica(e).expresion], d: [entero(1)] };
      if (e.clase === "simbolo" && e.nombre === this.variable) return { n: [entero(0), entero(1)], d: [entero(1)] };
      if (e.clase === "suma" || e.clase === "producto") {
        let a: FraccionCoef = { n: e.clase === "suma" ? [] : [entero(1)], d: [entero(1)] };
        for (const h of hijos(e)) {
          const b = leer(h);
          a = { n: e.clase === "suma" ? this.sumar(this.multiplicar(a.n, b.d), this.multiplicar(b.n, a.d)) : this.multiplicar(a.n, b.n), d: this.multiplicar(a.d, b.d) };
        }
        return a;
      }
      if (e.clase === "potencia") {
        const k = this.exponente(e.exponente), a = leer(e.base);
        if (!k && !a.n.length || k < 0 && !a.n.length) return fallo("potencia indefinida en argumento de extremo");
        return { n: this.elevar(k < 0 ? a.d : a.n, Math.abs(k)), d: this.elevar(k < 0 ? a.n : a.d, Math.abs(k)) };
      }
      return fallo("argumento fuera de funciones racionales cuadráticas");
    };
    const a = leer(e); return { n: this.pol(a.n), d: this.pol(a.d) };
  }
  evaluar(a: PolCoef, q: Racional): Expresion {
    let b: Expresion = entero(0);
    for (let i = a.length - 1; i >= 0; i--) b = this.normal(suma([producto([b, racional(q)]), a[i]]));
    return b;
  }
  argumento(f: Aplicacion): Expresion {
    const natural = argumentoNatural(f);
    if (natural) return natural.clase === "aplicacion" && natural.funcion === "abs" && natural.args.length === 1 ? natural.args[0] : natural;
    if (f.funcion === "atan" && f.args.length === 1) return f.args[0];
    return fallo("función fuera de extremos logarítmicos/arcotangentes");
  }
  generarGermen(e: Expresion, punto: PuntoLimiteRacional): GermenArgumentoPrimitiva {
    const f = this.fraccion(e);
    if (!f.d.length) return fallo("argumento con dominio vacío");
    if (punto.tipo === "finito") {
      const d = this.evaluar(f.d, punto.valor);
      if (!this.cuadratica(d).signo) return fallo("argumento no definido en extremo finito");
      return { potencia: 0, lider: this.cuadratica(cociente(this.evaluar(f.n, punto.valor), d)).expresion };
    }
    return !f.n.length ? { potencia: 0, lider: entero(0) } : {
      potencia: f.n.length - f.d.length, lider: this.cuadratica(cociente(f.n[f.n.length - 1], f.d[f.d.length - 1])).expresion,
    };
  }
  /** Check value by multiplication, not the generator's division. */
  verificarGermen(e: Expresion, punto: PuntoLimiteRacional, v: GermenArgumentoPrimitiva): boolean {
    const f = this.fraccion(e), c = this.cuadratica(v.lider);
    if (!f.d.length || !Number.isSafeInteger(v.potencia)) return false;
    if (punto.tipo === "finito") {
      const d = this.evaluar(f.d, punto.valor);
      return v.potencia === 0 && this.cuadratica(d).signo !== 0 &&
        this.algebra.equivalentes(producto([v.lider, d]), this.evaluar(f.n, punto.valor));
    }
    return !f.n.length ? v.potencia === 0 && c.signo === 0 : c.signo !== 0 && v.potencia === f.n.length - f.d.length &&
      this.algebra.equivalentes(producto([v.lider, f.d[f.d.length - 1]]), f.n[f.n.length - 1]);
  }
  logAbs(e: Expresion): Expresion {
    const a = this.cuadratica(e); if (!a.signo) return fallo("logaritmo de cero en extremo");
    const positivo = a.signo < 0 ? this.normal(producto([entero(-1), a.expresion])) : a.expresion;
    return this.algebra.equivalentes(positivo, entero(1)) ? entero(0) : aplicacionNatural(positivo);
  }
  atan(e: Expresion): Expresion {
    const a = this.cuadratica(e); if (!a.signo) return entero(0);
    for (const [cuadrado, divisor] of [[UNO, 4], [this.p.r.racional(1n, 3n), 6], [this.p.r.racional(3n), 3]] as const)
      if (this.algebra.equivalentes(potencia(a.expresion, entero(2)), racional(cuadrado))) return producto([racional(this.p.r.racional(BigInt(a.signo), BigInt(divisor))), constante("pi")]);
    return aplicacion("atan", [a.expresion]);
  }
  valorExtremo(forma: FormaPrimitivaExtremos, punto: PuntoLimiteRacional, racionalValor: Racional, argumentos: readonly GermenArgumentoPrimitiva[]): Expresion {
    if (argumentos.length !== forma.terminos.length) return fallo("número de argumentos de extremo");
    let crecimiento: Expresion = entero(0); const valores: Expresion[] = [racional(racionalValor)];
    forma.terminos.forEach((t, i) => {
      const c = this.cuadratica(t.coeficiente).expresion, a = argumentos[i]; let v: Expresion;
      if (argumentoNatural(t.funcion)) {
        if (punto.tipo === "infinito") crecimiento = this.normal(suma([crecimiento, producto([c, entero(a.potencia)])]));
        v = this.logAbs(a.lider);
      } else {
        v = punto.tipo === "infinito" && a.potencia > 0 ? producto([racional(this.p.r.racional(BigInt(this.cuadratica(a.lider).signo * (punto.signo === -1 && a.potencia % 2 ? -1 : 1)), 2n)), constante("pi")])
          : punto.tipo === "infinito" && a.potencia < 0 ? entero(0) : this.atan(a.lider);
      }
      valores.push(producto([c, v]));
    });
    if (!this.algebra.equivalentes(crecimiento, entero(0))) return fallo("crecimiento logarítmico no cancelado");
    return this.normalValor(suma(valores));
  }
  /** Validate all original constant subtrees before cancellation; atomization
   * preserves logarithm/atan values while ring arithmetic normalizes sums. */
  normalValor(e: Expresion): Expresion {
    this.acotar(e); const atomos: Expresion[] = [];
    const atomo = (e: Expresion): Expresion => {
      let i = atomos.findIndex(h => iguales(h, e)); if (i < 0) { this.p.r.reservar(1); i = atomos.length; atomos.push(e); }
      return simbolo(`extremo${i}`);
    };
    const leer = (e: Expresion): Expresion => {
      this.p.r.paso();
      if (literal(e)) return racional(this.p.r.entrada(literal(e)!));
      if (e.clase === "constante" && e.nombre === "pi") return e;
      if (e.clase === "suma") return suma(e.sumandos.map(leer));
      if (e.clase === "producto") return producto(e.factores.map(leer));
      if (e.clase === "potencia") {
        const k = this.exponente(e.exponente);
        if (k <= 0 && !this.cuadratica(e.base).signo) return fallo("división por cero en valor de integral");
        return potencia(leer(e.base), entero(k));
      }
      if (e.clase === "aplicacion" && e.funcion === "sqrt") return this.cuadratica(e).expresion;
      const arg = argumentoNatural(e);
      if (arg) {
        const q = arg.clase === "aplicacion" && arg.funcion === "abs" && arg.args.length === 1 ? arg.args[0] : arg;
        if (q === arg && this.cuadratica(q).signo <= 0) return fallo("logaritmo real sin argumento positivo");
        const v = this.logAbs(q); return literal(v) ? v : atomo(v);
      }
      if (e.clase === "aplicacion" && e.funcion === "atan" && e.args.length === 1) {
        const v = this.atan(e.args[0]); return v.clase === "aplicacion" ? atomo(v) : v;
      }
      return fallo("valor fuera de constantes reales de integral racional");
    };
    const restaurar = (e: Expresion): Expresion => {
      this.p.r.paso();
      if (e.clase === "simbolo") return atomos[Number(e.nombre.slice(7))] ?? fallo("átomo de valor desconocido");
      if (e.clase === "suma") return suma(e.sumandos.map(restaurar));
      if (e.clase === "producto") return producto(e.factores.map(restaurar));
      if (e.clase === "potencia") return potencia(restaurar(e.base), e.exponente);
      return e;
    };
    const v = normalizar(restaurar(this.normal(leer(e)))); this.acotar(v); return v;
  }
  equivalentesValores(a: Expresion, b: Expresion): boolean {
    return iguales(this.normalValor(suma([a, producto([entero(-1), b])])), entero(0));
  }
  verificarForma(primitiva: Expresion, forma: FormaPrimitivaExtremos): boolean {
    this.acotar(primitiva); this.acotar(forma.racional);
    if (forma.terminos.length > this.p.r.p.nodos) this.p.r.limite("términos de primitiva");
    const f = extraerFraccion(forma.racional, this.variable, this.p); if (f.exclusiones.some(a => !a.length)) return false;
    const atomos: Expresion[] = [];
    const cambiar = (e: Expresion): Expresion => {
      this.p.r.paso();
      if (argumentoNatural(e) || e.clase === "aplicacion" && e.funcion === "atan") {
        // Exact writers may reread -1 as (-1)*1. Structural normalization
        // preserves domains and branches while giving that same atom one name.
        const canonica = normalizar(e); this.acotar(canonica);
        let i = atomos.findIndex(h => iguales(h, canonica)); if (i < 0) { i = atomos.length; atomos.push(canonica); this.p.r.reservar(1); }
        return simbolo(`${this.variable}__funcion${i}`);
      }
      if (e.clase === "suma") return suma(e.sumandos.map(cambiar));
      if (e.clase === "producto") return producto(e.factores.map(cambiar));
      if (e.clase === "potencia") return potencia(cambiar(e.base), e.exponente);
      return e;
    };
    const original = cambiar(primitiva), reconstruido: Expresion[] = [forma.racional];
    for (const t of forma.terminos) {
      this.cuadratica(t.coeficiente); this.acotar(t.funcion); this.argumento(t.funcion);
      reconstruido.push(producto([t.coeficiente, cambiar(t.funcion)]));
    }
    return this.algebra.equivalentes(original, suma(reconstruido));
  }
  generarForma(primitiva: Expresion): FormaPrimitivaExtremos {
    this.acotar(primitiva); const racionales: Expresion[] = [], terminos: TerminoPrimitivaExtremos[] = [];
    const especiales = new Map<Expresion, boolean>();
    const especial = (e: Expresion): boolean => {
      this.p.r.paso(); const anterior = especiales.get(e); if (anterior !== undefined) return anterior;
      const v = !!argumentoNatural(e) || e.clase === "aplicacion" && e.funcion === "atan" || hijos(e).some(especial);
      this.p.r.reservar(1); especiales.set(e, v); return v;
    };
    const visitar = (e: Expresion, c: Expresion): void => {
      this.p.r.paso();
      if (!especial(e)) { racionales.push(producto([c, e])); return; }
      if (e.clase === "suma") { e.sumandos.forEach(h => visitar(h, c)); return; }
      if (e.clase === "producto") {
        const hs: Expresion[] = [];
        for (const h of e.factores) {
          if (!contieneSimbolo(h, this.variable) && !especial(h)) c = this.normal(producto([c, this.cuadratica(h).expresion])); else hs.push(h);
        }
        if (hs.length === 1) { visitar(hs[0], c); return; }
      }
      if (e.clase === "aplicacion" && (argumentoNatural(e) || e.funcion === "atan")) {
        this.p.r.reservar(1); terminos.push({ coeficiente: this.cuadratica(c).expresion, funcion: e }); return;
      }
      fallo("primitiva fuera de combinación lineal racional/log/atan");
    };
    visitar(primitiva, entero(1));
    const forma = { racional: this.normal(suma(racionales)), terminos };
    if (!this.verificarForma(primitiva, forma)) return fallo("descomposición de primitiva sin identidad");
    return forma;
  }
}
function aplicacionNatural(e: Expresion): Expresion {
  return aplicacion("log", [e, constante("e")]);
}
