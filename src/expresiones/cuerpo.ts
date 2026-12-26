// Fracciones de polinomios cuyas letras son «núcleos»: x, √2, sin θ, e^x, ln x… Un núcleo algebraico lleva
// su relación (ρ² = 2, sin² = 1 − cos²), así que decidir si algo vale cero es reducir un polinomio.

import { type Racional, UNO, cociente, comparar, esEntero, negado, producto, rac, suma, CERO } from "../math/racional";
import { type E, clave, div, fun, num, pot, prod, raiz, sim, sum } from "./arbol";
import { evaluar } from "./evaluar";
import { Anillo, LimitePolinomios, type Poli } from "./polinomios";

export interface Frac { readonly n: Poli; readonly d: Poli }

/** De qué está hecho un núcleo; `exp` es `base^(tex·k)` y `radical` es `base^(1/q)`. */
export type Origen =
  | { readonly tipo: "letra" }
  | { readonly tipo: "radical"; readonly base: E; readonly q: number }
  | { readonly tipo: "exp"; readonly base: E; readonly baseF: Frac; readonly ex: Frac }
  | { readonly tipo: "ln"; readonly arg: E; readonly argF: Frac }
  | { readonly tipo: "sin" | "cos" | "sinh" | "cosh"; readonly angulo: Frac }
  | { readonly tipo: "abs"; readonly arg: Frac }
  | { readonly tipo: "otro" };

export interface Nucleo {
  readonly e: E; readonly origen: Origen;
  /** `ρ^q = valor`; sin ella, el núcleo se trata como una letra libre. */
  readonly q?: number; readonly valor?: Poli;
}

export interface Estilo {
  /** Separar `sin(a+b)`, `e^(a+b)` y pasar las hiperbólicas a exponenciales. */
  readonly abrir: boolean;
  /** Medir los ángulos en mitades: `(1 − cos 2x)/sin 2x` solo se reduce con `x`. */
  readonly mitad?: boolean;
}
/** Lo que obliga a volver a empezar: la raíz, el ángulo o el exponente común resultó más fino. */
class OtraVuelta extends Error {}
export class NoReal extends Error {}
export class DivisionPorCero extends Error {}

const LETRAS = 18, VUELTAS = 24, MULTIPLO_MAXIMO = 24, INDICE_MAXIMO = 12;
const MULTIPLO_DE_ARCO = 6n;
const abs = (n: bigint): bigint => (n < 0n ? -n : n);
const mcd = (a: bigint, b: bigint): bigint => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };
const mcdRac = (a: Racional, b: Racional): Racional => rac(mcd(a.n * b.d, b.n * a.d), a.d * b.d);
const mcm = (a: number, b: number): number => (a / Number(mcd(BigInt(a), BigInt(b)))) * b;

function primos(n: bigint): [bigint, number][] {
  const sale: [bigint, number][] = [];
  for (let p = 2n; p * p <= n && p < 20_000n; p += p === 2n ? 1n : 2n) {
    let k = 0;
    while (n % p === 0n) { n /= p; k++; }
    if (k) sale.push([p, k]);
  }
  if (n > 1n) {
    // Lo que queda puede ser un cuadrado de un primo grande.
    const r = BigInt(Math.round(Math.sqrt(Number(n))));
    sale.push(r * r === n && r > 1n ? [r, 2] : [n, 1]);
  }
  return sale;
}

/** `sin(kπ/12)` como suma de radicales. */
const R2 = raiz(num(2)), R3 = raiz(num(3)), R6 = prod(R2, R3);
const SENOS: readonly E[] = [num(0), div(sum(R6, prod(num(-1), R2)), num(4)), num(1, 2), div(R2, num(2)), div(R3, num(2)), div(sum(R6, R2), num(4)), num(1)];
export function senoNotable(k: number): E {
  const n = ((k % 24) + 24) % 24, m = n % 12, v = SENOS[m <= 6 ? m : 12 - m];
  return n > 12 ? prod(num(-1), v) : v;
}

export type Signo = "+" | "-" | ">=0" | "<=0" | null;
const opuesto = (s: Signo): Signo => s === "+" ? "-" : s === "-" ? "+" : s === ">=0" ? "<=0" : s === "<=0" ? ">=0" : null;
const porSigno = (a: Signo, b: Signo): Signo => {
  if (!a || !b) return null;
  const negativo = (a === "-" || a === "<=0") !== (b === "-" || b === "<=0"), estricto = a.length === 1 && b.length === 1;
  return negativo ? (estricto ? "-" : "<=0") : estricto ? "+" : ">=0";
};

/** Lo que se sabe por estar definida la expresión de partida. */
export interface Hechos { readonly noNegativos: readonly E[]; readonly positivos: readonly E[]; readonly noNulos: readonly E[]; readonly enteros: readonly E[] }
export const SIN_HECHOS: Hechos = { noNegativos: [], positivos: [], noNulos: [], enteros: [] };

export class Cuerpo {
  readonly A = new Anillo(LETRAS);
  readonly nucleos: Nucleo[] = [];
  private readonly indice = new Map<string, number>();
  private noNegativos: Poli[] = [];
  private positivos: Poli[] = [];
  private noNulos: Poli[] = [];
  private readonly enterosLeidos: Frac[] = [];
  private leyendo = false;

  private constructor(private readonly finos: Map<string, Racional>, readonly estilo: Estilo) {}

  /** Lee los hechos y las expresiones en un mismo cuerpo. */
  static de(es: readonly E[], hechos: Hechos, estilo: Estilo): { C: Cuerpo; fs: Frac[] } {
    const finos = new Map<string, Racional>();
    for (let i = 0; i < VUELTAS; i++) {
      const C = new Cuerpo(finos, estilo);
      try {
        C.anotar(hechos);
        return { C, fs: es.map((e) => C.leer(e)) };
      } catch (x) { if (!(x instanceof OtraVuelta)) throw x; }
    }
    throw new LimitePolinomios();
  }

  private anotar(h: Hechos): void {
    // Primero las letras sueltas: √(xy) se separa si ya se sabe que x e y no son negativas.
    const peso = (e: E): number => clave(e).length, orden = (es: readonly E[]): E[] => [...es].sort((a, b) => peso(a) - peso(b));
    // Un hecho que no se sabe leer se queda sin usar; nunca se supone.
    const leer = (e: E): Frac | null => {
      this.leyendo = true;
      try { return this.leer(e); } catch (x) { if (x instanceof OtraVuelta) throw x; return null; } finally { this.leyendo = false; }
    };
    for (const e of h.enteros) { const f = leer(e); if (f) this.enterosLeidos.push(f); }
    for (let vuelta = 0; vuelta < 2; vuelta++) {
      for (const e of orden(h.positivos)) { const f = leer(e); if (f) this.positivo(this.A.producto(f.n, f.d), true); }
      for (const e of orden(h.noNegativos)) { const f = leer(e); if (f) this.positivo(this.A.producto(f.n, f.d), false); }
      for (const e of orden(h.noNulos)) { const f = leer(e); if (f) this.noNulo(f.n); }
    }
  }
  private positivo(p: Poli, estricto: boolean): void {
    if (!p.length || this.A.esConstante(p)) return;
    let c = this.A.primitivo(p);
    // Lo que ya tiene signo sobra: x²y ≥ 0 con x ≠ 0 dice que y ≥ 0.
    const f = this.A.factorizar(p), quedan = f.factores.filter(({ p: q, k }) => k % 2 === 1 && !this.signo(q));
    if (f.factores.every(({ p: q, k }) => k % 2 === 1 || estricto || this.esNoNulo(q) || quedan.length === 0)) {
      let r = this.A.constante(f.contenido);
      for (const { p: q, k } of f.factores) {
        const s = k % 2 === 1 ? this.signo(q) : null;
        if (k % 2 === 1 && !s) r = this.A.producto(r, q); else if (s === "-" || s === "<=0") r = this.A.escala(r, rac(-1n));
      }
      if (!this.A.esConstante(r)) c = this.A.primitivo(r);
    }
    const q = c.contenido.n < 0n ? this.A.escala(c.p, rac(-1n)) : c.p;
    (estricto ? this.positivos : this.noNegativos).push(q);
    if (estricto) this.noNulo(p);
  }
  private noNulo(p: Poli): void {
    if (p.length) for (const { p: q } of this.A.factorizar(p).factores) if (!this.noNulos.some((o) => this.A.igual(o, q))) this.noNulos.push(q);
  }
  get factoresNoNulos(): readonly Poli[] { return this.noNulos; }

  // ── Aritmética ──
  numero(v: Racional | number): Frac { return { n: this.A.constante(typeof v === "number" ? rac(BigInt(v)) : v), d: this.A.uno() }; }
  private de(n: Poli): Frac { return { n, d: this.A.uno() }; }
  reducir(p: Poli): Poli {
    for (;;) {
      const i = this.nucleos.findIndex((k, j) => k.q !== undefined && this.A.grado(p, j) >= k.q);
      if (i < 0) return p;
      const { q, valor } = this.nucleos[i] as Required<Nucleo>;
      let r: Poli = [];
      this.A.coeficientes(p, i).forEach((c, k) => {
        if (c.length) r = this.A.suma(r, this.A.producto(this.A.producto(c, this.A.potencia(valor, Math.floor(k / q))), this.A.variable(i, k % q)));
      });
      p = r;
    }
  }
  frac(n: Poli, d: Poli): Frac {
    n = this.reducir(n); d = this.reducir(d);
    if (!d.length) throw new DivisionPorCero();
    if (!n.length) return this.numero(0);
    const g = this.A.mcd(n, d);
    if (!this.A.esConstante(g)) { n = this.A.divide(n, g)!; d = this.A.divide(d, g)!; }
    const { contenido, p } = this.A.primitivo(d);
    return { n: this.A.escala(n, cociente(UNO, contenido)), d: p };
  }
  mas(a: Frac, b: Frac): Frac {
    return this.A.igual(a.d, b.d) ? this.frac(this.A.suma(a.n, b.n), a.d) : this.frac(this.A.suma(this.A.producto(a.n, b.d), this.A.producto(b.n, a.d)), this.A.producto(a.d, b.d));
  }
  por(a: Frac, b: Frac): Frac { return this.frac(this.A.producto(a.n, b.n), this.A.producto(a.d, b.d)); }
  entre(a: Frac, b: Frac): Frac { return this.frac(this.A.producto(a.n, b.d), this.A.producto(a.d, b.n)); }
  resta(a: Frac, b: Frac): Frac { return this.mas(a, { n: this.A.escala(b.n, rac(-1n)), d: b.d }); }
  escala(a: Frac, k: Racional): Frac { return { n: this.A.escala(a.n, k), d: a.d }; }
  potencia(a: Frac, k: number): Frac {
    if (k < 0) return this.potencia(this.entre(this.numero(1), a), -k);
    let r = this.numero(1);
    for (let i = 0; i < k; i++) r = this.por(r, a);
    return r;
  }
  igual(a: Frac, b: Frac): boolean { return this.reducir(this.A.resta(this.A.producto(a.n, b.d), this.A.producto(b.n, a.d))).length === 0; }
  constante(a: Frac): Racional | null {
    if (!this.A.esConstante(a.d) || !this.A.esConstante(a.n)) return null;
    return a.n.length ? cociente(a.n[0].c, a.d[0].c) : CERO;
  }

  // ── Núcleos ──
  private nucleo(k: string, crear: () => Nucleo): number {
    const ya = this.indice.get(k);
    if (ya !== undefined) return ya;
    const nuevo = crear(), i = this.nucleos.length;
    if (i >= LETRAS) throw new LimitePolinomios();
    this.nucleos.push(nuevo); this.indice.set(k, i);
    return i;
  }
  /** El paso común de una familia (`√`, un ángulo, un exponente); si no cabe, se afina y se empieza de nuevo. */
  private paso(familia: string, c: Racional): number {
    const g = this.finos.get(familia);
    if (g) { const k = cociente(c, g); if (esEntero(k)) return Number(k.n); }
    this.finos.set(familia, g ? mcdRac(g, c) : { n: abs(c.n), d: c.d });
    if (g) throw new OtraVuelta();
    return c.n < 0n ? -1 : 1;
  }
  private fino(familia: string): Racional { return this.finos.get(familia)!; }
  variable(i: number, k = 1): Frac { return k < 0 ? { n: this.A.uno(), d: this.A.variable(i, -k) } : this.de(this.A.variable(i, k)); }
  private f(p: Poli): Frac { return this.de(p); }

  private letra(s: string): Frac {
    // Con √x en la expresión, la letra es ρ = √x y x = ρ²: así desaparece la relación.
    const g = this.finos.get(`raiz ${s}`), q = g ? Number(g.d) : 1;
    const i = this.nucleo(s, () => ({ e: q === 1 ? sim(s) : raiz(sim(s), q), origen: q === 1 ? { tipo: "letra" } : { tipo: "radical", base: sim(s), q } }));
    return this.variable(i, q);
  }

  leer(e: E): Frac {
    switch (e.t) {
      case "num": return this.numero(e.v);
      case "sim": return this.letra(e.s);
      case "sum": return e.xs.map((x) => this.leer(x)).reduce((a, b) => this.mas(a, b));
      case "prod": return e.xs.map((x) => this.leer(x)).reduce((a, b) => this.por(a, b));
      case "pot": return this.elevar(this.leer(e.b), this.leer(e.e));
      default: return this.funcion(e.f, e.xs.map((x) => this.leer(x)));
    }
  }

  /** Suma y multiplica fracciones sin cancelar nada, con el mínimo denominador común. */
  bruta(e: E): Frac {
    if (e.t === "sum") return e.xs.map((x) => this.bruta(x)).reduce((a, b) => {
      const g = this.A.mcd(a.d, b.d), ka = this.A.divide(b.d, g)!, kb = this.A.divide(a.d, g)!;
      return { n: this.reducir(this.A.suma(this.A.producto(a.n, ka), this.A.producto(b.n, kb))), d: this.A.producto(a.d, ka) };
    });
    if (e.t === "prod") return e.xs.map((x) => this.bruta(x)).reduce((a, b) => ({ n: this.A.producto(a.n, b.n), d: this.A.producto(a.d, b.d) }));
    if (e.t === "pot" && e.e.t === "num" && esEntero(e.e.v) && abs(e.e.v.n) <= 12n) {
      const { n, d } = this.bruta(e.b), k = Number(abs(e.e.v.n)), a = this.A.potencia(n, k), b = this.A.potencia(d, k);
      if (e.e.v.n > 0n) return { n: a, d: b };
      if (!a.length) throw new DivisionPorCero();
      return { n: b, d: a };
    }
    return this.leer(e);
  }

  // ── Potencias ──
  private elevar(b: Frac, ex: Frac): Frac {
    const c = this.constante(ex);
    if (c) {
      if (esEntero(c)) { if (abs(c.n) > 64n) throw new LimitePolinomios(); return this.potencia(b, Number(c.n)); }
      return this.potencia(this.raiz(b, Number(c.d)), Number(c.n));
    }
    if (!b.n.length) throw new NoReal();
    let r = this.numero(1);
    for (const t of this.sumandos(ex)) r = this.por(r, this.exponencial(b, t));
    return r;
  }
  private sumandos(f: Frac): Frac[] { return f.n.map((t) => this.frac([t], f.d)); }

  private esE(b: Frac): boolean { return this.igual(b, this.letra("e")); }

  /** `b^t`, con `t` de un solo término. */
  private exponencial(b: Frac, t: Frac): Frac {
    const k = this.constante(t);
    if (k) return this.elevar(b, this.numero(k));
    // b^(c·ln v / ln b) = v^c; con b = e, el divisor no está.
    const total = this.esE(b) ? t : this.por(t, this.logaritmo(b, true)), partes = this.partirLogaritmo(total);
    // Si el logaritmo elegido es el de la propia base, ya está en su forma final.
    if (partes && !this.igual(partes.v, b)) return this.elevar(partes.v, partes.resto);
    const q = this.constante(b);
    if (q && !(q.n === 1n || q.d === 1n)) return this.entre(this.exponencial(this.numero(rac(q.n)), t), this.exponencial(this.numero(rac(q.d)), t));
    if (q && q.d !== 1n) return this.entre(this.numero(1), this.exponencial(this.numero(rac(q.d)), t));
    if (q) {
      if (q.n <= 0n) throw new NoReal();
      if (q.n === 1n) return b;
      const ps = primos(q.n);
      if (ps.length > 1 || ps[0][1] > 1) return ps.map(([p, m]) => this.exponencial(this.numero(rac(p)), this.escala(t, rac(BigInt(m))))).reduce((a, c) => this.por(a, c));
    }
    const { contenido, p } = this.A.primitivo(t.n), unidad: Frac = { n: p, d: t.d };
    const nombre = `${clave(this.arbol(b))}^${clave(this.arbol(unidad))}`, m = this.paso(nombre, contenido), g = this.fino(nombre);
    const ex = this.escala(unidad, g);
    return this.variable(this.nucleo(nombre, () => ({ e: pot(this.arbol(b), this.arbol(ex)), origen: { tipo: "exp", base: this.arbol(b), baseF: b, ex } })), m);
  }
  /** `t = resto·ln v`, con `ln v` a la primera potencia y sin más logaritmos de letras en `resto`. */
  private partirLogaritmo(t: Frac): { v: Frac; resto: Frac } | null {
    if (t.n.length !== 1) return null;
    const logs = this.nucleos.flatMap((k, i) => k.origen.tipo === "ln" && this.A.grado(t.n, i) === 1 ? [i] : []);
    if (!logs.length) return null;
    const numerico = logs.find((j) => this.nucleos[j].e.t === "fun" && (this.nucleos[j].origen as { arg: E }).arg.t === "num");
    const i = logs.length > 1 && numerico !== undefined ? numerico : logs[0], origen = this.nucleos[i].origen as Origen & { tipo: "ln" };
    return { v: origen.argF, resto: this.frac(this.A.divide(t.n, this.A.variable(i))!, t.d) };
  }

  /** La raíz real de índice `q`. */
  private raiz(b: Frac, q: number): Frac {
    if (q > INDICE_MAXIMO) throw new LimitePolinomios();
    if (!b.n.length) return b;
    const c = this.constante(b);
    if (c) return this.raizRacional(c, q);
    const doble = q === 2 ? this.radicalDoble(b) : null;
    if (doble) return doble;
    // (n/d)^(1/q) = (n·d^(q−1))^(1/q)/|d|
    const { contenido, factores } = this.A.factorizar(this.reducir(this.A.producto(b.n, this.A.potencia(b.d, q - 1))));
    let sale = this.entre(this.numero(1), q % 2 ? this.de(b.d) : this.valorAbsoluto(this.de(b.d))), signo = contenido.n < 0n ? -1 : 1, dentro = this.A.uno();
    const pendientes: { p: Poli; k: number }[] = [];
    const juntos = this.pitagoricas(factores);
    signo *= juntos.signo;
    for (const { p, k } of juntos.factores) {
      const exp = this.potenciaDe(p);
      if (exp) { sale = this.por(sale, this.exponencial(exp.base, this.escala(exp.ex, rac(BigInt(k), BigInt(q))))); continue; }
      const s = this.signo(p), r = k % q, m = (k - r) / q;
      if (s === "+" || s === ">=0") { sale = this.por(sale, this.por(this.potencia(this.de(p), m), this.radical(p, r, q))); continue; }
      if (s === "-" || s === "<=0") {
        const o = this.A.escala(p, rac(-1n));
        if (k % 2) signo = -signo;
        sale = this.por(sale, this.por(this.potencia(this.de(o), m), this.radical(o, r, q))); continue;
      }
      if (q % 2) { sale = this.por(sale, this.por(this.potencia(this.de(p), m), this.radical(p, r, q))); continue; }
      sale = this.por(sale, this.potencia(this.valorAbsoluto(this.de(p)), m));
      if (r) pendientes.push({ p, k: r });
    }
    if (q % 2) return this.por(sale, this.raizRacional(signo < 0 ? { n: -abs(contenido.n), d: contenido.d } : { n: abs(contenido.n), d: contenido.d }, q));
    const g = pendientes.reduce((a, { k }) => Number(mcd(BigInt(a), BigInt(k))), q);
    for (const { p, k } of pendientes) dentro = this.A.producto(dentro, this.A.potencia(p, k / g));
    sale = this.por(sale, this.raizRacional({ n: abs(contenido.n), d: contenido.d }, q));
    if (!pendientes.length) { if (signo < 0) throw new NoReal(); return sale; }
    if (g % 2 === 0) { if (signo < 0) throw new NoReal(); return this.por(sale, this.raiz(this.valorAbsoluto(this.de(dentro)), q / g)); }
    return this.por(sale, this.radical(signo < 0 ? this.A.escala(dentro, rac(-1n)) : dentro, 1, q));
  }
  /** `(cos − 1)(cos + 1) = −sin²`, que la forma canónica guarda sin senos al cuadrado. */
  private pitagoricas(factores: readonly { p: Poli; k: number }[]): { factores: { p: Poli; k: number }[]; signo: number } {
    let quedan = [...factores], signo = 1;
    this.nucleos.forEach(({ origen: o, valor }, i) => {
      if ((o.tipo !== "sin" && o.tipo !== "sinh") || !valor) return;
      const c = this.nucleos.findIndex(({ origen: q }) => q.tipo === (o.tipo === "sin" ? "cos" : "cosh") && this.igual(q.angulo, o.angulo)), x = this.A.variable(c), uno = this.A.uno();
      const [a, b] = [this.A.resta(x, uno), this.A.suma(x, uno)].map((p) => quedan.find((f) => this.A.igual(f.p, p)));
      if (!a || !b || a.k !== b.k) return;
      quedan = [...quedan.filter((f) => f !== a && f !== b), { p: this.A.variable(i), k: 2 * a.k }];
      if (o.tipo === "sin" && a.k % 2) signo = -signo;
    });
    return { factores: quedan, signo };
  }
  private potenciaDe(p: Poli): { base: Frac; ex: Frac } | null {
    const i = this.nucleos.findIndex((_, j) => this.A.igual(p, this.A.variable(j))), o = this.nucleos[i]?.origen;
    return o?.tipo === "exp" ? { base: o.baseF, ex: o.ex } : null;
  }
  /** `p^(r/q)` con `p` sin cuadrados y el signo ya resuelto. */
  private radical(p: Poli, r: number, q: number): Frac {
    if (r === 0) return this.numero(1);
    const i = p.length === 1 && p[0].c.n === 1n && p[0].c.d === 1n ? this.nucleos.findIndex((_, j) => this.A.igual(p, this.A.variable(j))) : -1, o = this.nucleos[i]?.origen;
    if (o && (o.tipo === "letra" || o.tipo === "radical") && this.nucleos[i].q === undefined) {
      const nombre = o.tipo === "letra" ? (this.nucleos[i].e as E & { t: "sim" }).s : (o.base as E & { t: "sim" }).s, previo = o.tipo === "letra" ? 1 : o.q;
      if (previo * q > INDICE_MAXIMO * 2) throw new LimitePolinomios();
      this.finos.set(`raiz ${nombre}`, rac(1n, BigInt(previo * q / Number(mcd(BigInt(q), BigInt(r))))));
      throw new OtraVuelta();
    }
    if (o?.tipo === "radical") {
      const nombre = `radical ${clave(o.base)}`;
      this.finos.set(nombre, rac(1n, BigInt(mcm(Number(this.fino(nombre).d), o.q * q)))); throw new OtraVuelta();
    }
    const base = this.arbolPoli(p), nombre = `radical ${clave(base)}`, m = this.paso(nombre, rac(BigInt(r), BigInt(q))), Q = Number(this.fino(nombre).d);
    if (Number(this.fino(nombre).n) !== 1) { this.finos.set(nombre, rac(1n, BigInt(Q))); throw new OtraVuelta(); }
    if (Q > INDICE_MAXIMO) throw new LimitePolinomios();
    return this.variable(this.nucleo(nombre, () => ({ e: raiz(base, Q), origen: { tipo: "radical", base, q: Q }, q: Q, valor: p })), m);
  }
  private raizRacional(c: Racional, q: number): Frac {
    if (c.n < 0n) { if (q % 2 === 0) throw new NoReal(); return this.escala(this.raizRacional(negado(c), q), rac(-1n)); }
    let fuera = rac(1n, c.d), f = this.numero(1);
    const ps = new Map<bigint, number>();
    for (const [p, k] of primos(c.n)) ps.set(p, k);
    for (const [p, k] of primos(c.d)) ps.set(p, (ps.get(p) ?? 0) + k * (q - 1));
    for (const [p, k] of ps) {
      const m = Math.floor(k / q), r = k % q;
      fuera = producto(fuera, rac(p ** BigInt(m)));
      if (r) f = this.por(f, this.radical(this.A.constante(rac(p)), r, q));
    }
    return this.escala(f, fuera);
  }
  /** `√(a+b√r)` con `a² − b²r` cuadrado: `√5+2√6 = √3+√2`. */
  private radicalDoble(b: Frac): Frac | null {
    const den = this.A.valorConstante(b.d);
    if (!den || b.n.length !== 2) return null;
    const i = b.n.findIndex((t) => t.e.every((x) => x === 0));
    if (i < 0) return null;
    const a = cociente(b.n[i].c, den), m = this.escala(this.f([b.n[1 - i]]), cociente(UNO, den)), m2 = this.constante(this.por(m, m));
    if (!m2) return null;
    const dd = suma(producto(a, a), negado(m2)), raizDe = (n: bigint): bigint | null => { const r = BigInt(Math.round(Math.sqrt(Number(n)))); return r * r === n ? r : null; };
    if (dd.n < 0n || a.n < 0n) return null;
    const n = raizDe(dd.n), d = raizDe(dd.d);
    if (n === null || d === null) return null;
    const r = rac(n, d), mitad = rac(1n, 2n), signo = Math.sign(this.numerico(m));
    return this.mas(this.raizRacional(producto(suma(a, r), mitad), 2), this.escala(this.raizRacional(producto(suma(a, negado(r)), mitad), 2), rac(BigInt(signo))));
  }

  // ── Signos ──
  numerico(f: Frac): number { return evaluar(this.arbol(f)); }
  private esNoNulo(p: Poli): boolean { return this.noNulos.some((q) => this.A.igual(p, q)); }
  signo(p: Poli): Signo {
    if (!p.length) return ">=0";
    const v = this.numerico(this.de(p));
    if (Number.isFinite(v)) return Math.abs(v) < 1e-9 ? null : v > 0 ? "+" : "-";
    const directo = this.signoFactor(p);
    if (directo && directo.length === 1) return directo;
    const f = this.A.factorizar(p);
    if (f.factores.length === 1 && f.factores[0].k === 1) return directo;
    let s: Signo = f.contenido.n < 0n ? "-" : "+";
    for (const { p: q, k } of f.factores) {
      const suyo = this.signoFactor(q), nulo = !this.esNoNulo(q) && suyo?.length !== 1;
      s = porSigno(s, k % 2 === 0 ? (nulo ? ">=0" : "+") : suyo && this.esNoNulo(q) ? (suyo === "+" || suyo === ">=0" ? "+" : "-") : suyo);
    }
    return s ?? directo;
  }
  private signoFactor(p: Poli): Signo {
    const { contenido, p: q } = this.A.primitivo(p), gira = contenido.n < 0n, noNulo = this.esNoNulo(q), menosQ = this.A.escala(q, rac(-1n));
    const da = (s: Signo): Signo => { const t = s && noNulo ? (s === ">=0" ? "+" : s === "<=0" ? "-" : s) : s; return gira ? opuesto(t) : t; };
    for (const [lista, s] of [[this.positivos, "+"], [this.noNegativos, ">=0"]] as const) {
      if (lista.some((o) => this.A.igual(o, q))) return da(s);
      if (lista.some((o) => this.A.igual(o, menosQ))) return da(opuesto(s));
    }
    for (const [r, s] of [[q, 1], [menosQ, -1]] as const) {
      const bajo = this.cota(r);
      if (bajo) return da(s > 0 ? (bajo === "+" ? "+" : ">=0") : bajo === "+" ? "-" : "<=0");
    }
    return this.enUnIntervalo(q, da);
  }
  /** Una suma de cosas que no son negativas. */
  private cota(p: Poli): "+" | ">=0" | null {
    let estricto = false;
    for (const t of p) {
      if (t.c.n < 0n) return null;
      let positivo = true;
      for (const [i, k] of t.e.entries()) {
        if (!k) continue;
        const s = this.signoNucleo(i);
        if (k % 2 && s !== "+" && s !== ">=0") return null;
        if (s !== "+" && s !== "-" && !this.esNoNulo(this.A.variable(i))) positivo = false;
      }
      estricto ||= positivo;
    }
    return estricto ? "+" : ">=0";
  }
  private signoNucleo(i: number): Signo {
    const { e, origen } = this.nucleos[i], v = this.A.variable(i);
    if (e.t === "sim" && (e.s === "pi" || e.s === "e")) return "+";
    if (origen.tipo === "exp" || origen.tipo === "cosh") return "+";
    if (origen.tipo === "abs") return ">=0";
    if (origen.tipo === "radical" && origen.q % 2 === 0) return origen.base.t === "num" ? "+" : ">=0";
    if (origen.tipo === "radical" && origen.base.t === "num") return "+";
    if (e.t === "fun" && e.f === "fact") return "+";
    return this.positivos.some((o) => this.A.igual(o, v)) ? "+" : this.noNegativos.some((o) => this.A.igual(o, v)) ? ">=0" : null;
  }
  /** `x+1` con `x ≥ 3`: el signo de una recta, por los límites conocidos de su letra. */
  private enUnIntervalo(p: Poli, da: (s: Signo) => Signo): Signo {
    const recta = this.recta(p);
    if (!recta) return null;
    const { i, a, b } = recta, corte = negado(cociente(b, a));
    let s: Signo = null;
    for (const [lista, estricto] of [[this.positivos, true], [this.noNegativos, false]] as const) for (const o of lista) {
      const r = this.recta(o);
      if (!r || r.i !== i) continue;
      const en = negado(cociente(r.b, r.a)), c = comparar(en, corte), arriba = r.a.n > 0n;
      if (arriba ? c >= 0 : c <= 0) {
        const lado = (a.n > 0n) === arriba, fuerte = estricto || c !== 0;
        s = lado ? (fuerte ? "+" : s ?? ">=0") : fuerte ? "-" : s ?? "<=0";
      }
    }
    return da(s);
  }
  private recta(p: Poli): { i: number; a: Racional; b: Racional } | null {
    const i = this.nucleos.findIndex((k, j) => k.origen.tipo === "letra" && this.A.grado(p, j) === 1);
    if (i < 0 || p.length > 2) return null;
    const [b, a] = this.A.coeficientes(p, i).map((c) => this.A.valorConstante(c));
    return a && b ? { i, a, b } : null;
  }

  valorAbsoluto(f: Frac): Frac {
    const { contenido, factores } = this.A.factorizar(f.n);
    let r = this.numero(contenido.n < 0n ? negado(contenido) : contenido);
    if (!this.A.esConstante(f.d)) r = this.entre(r, this.valorAbsoluto(this.de(f.d)));
    else if (this.A.valorConstante(f.d)) r = this.escala(r, cociente(UNO, { n: abs(f.d[0].c.n), d: f.d[0].c.d }));
    for (const { p, k } of factores) {
      const s = this.signo(p);
      r = this.por(r, this.potencia(s === "+" || s === ">=0" || k % 2 === 0 && !s ? this.de(p) : s ? this.de(this.A.escala(p, rac(-1n))) : this.barras(p), k));
    }
    return r;
  }
  private barras(p: Poli): Frac {
    const arg = this.arbolPoli(p);
    return this.variable(this.nucleo(`|${clave(arg)}|`, () => ({ e: fun("abs", arg), origen: { tipo: "abs", arg: this.de(p) }, q: 2, valor: this.reducir(this.A.producto(p, p)) })));
  }

  // ── Funciones ──
  private funcion(f: string, xs: readonly Frac[]): Frac {
    const [u] = xs, uno = this.numero(1);
    const trig = (g: "sin" | "cos"): Frac => this.trigonometrica(g, u, false), hip = (g: "sin" | "cos"): Frac => this.hiperbolica(g, u);
    switch (f) {
      case "abs": return this.valorAbsoluto(u);
      case "ln": return this.logaritmo(u);
      case "log": return this.entre(this.logaritmo(u), this.logaritmo(xs[1]));
      case "sin": case "cos": return trig(f);
      case "tan": return this.entre(trig("sin"), trig("cos"));
      case "cot": return this.entre(trig("cos"), trig("sin"));
      case "sec": return this.entre(uno, trig("cos"));
      case "csc": return this.entre(uno, trig("sin"));
      case "sinh": return hip("sin");
      case "cosh": return hip("cos");
      case "tanh": return this.entre(hip("sin"), hip("cos"));
      case "coth": return this.entre(hip("cos"), hip("sin"));
      case "sech": return this.entre(uno, hip("cos"));
      case "csch": return this.entre(uno, hip("sin"));
      case "fact": return this.factorial(u);
      case "asin": case "acos": case "atan": { const v = this.arcoNotable(f, u); if (v) return v; }
    }
    if (f === "acos" && this.estilo.abrir) return this.resta(this.escala(this.letra("pi"), rac(1n, 2n)), this.funcion("asin", xs));
    const args = xs.map((x) => this.arbol(x)), e = fun(f, ...args);
    return this.variable(this.nucleo(clave(e), () => ({ e, origen: { tipo: "otro" } })));
  }
  private arcoNotable(f: string, u: Frac): Frac | null {
    const v = this.numerico(u);
    if (!Number.isFinite(v)) return null;
    const k = Math.round((f === "asin" ? Math.asin(v) : f === "acos" ? Math.acos(v) : Math.atan(v)) / (Math.PI / 12));
    if (!Number.isFinite(k)) { if (f !== "atan") throw new NoReal(); return null; }
    const s = this.leer(senoNotable(k)), c = this.leer(senoNotable(k + 6)), valor = f === "asin" ? s : f === "acos" ? c : c.n.length ? this.entre(s, c) : null;
    return valor && this.igual(valor, u) ? this.escala(this.letra("pi"), rac(BigInt(k), 12n)) : null;
  }
  private factorial(u: Frac): Frac {
    if (!this.A.esConstante(u.d)) throw new LimitePolinomios();
    const c = this.constante(u);
    if (c) {
      if (!esEntero(c) || c.n < 0n) throw new NoReal();
      if (c.n > 300n) throw new LimitePolinomios();
      let r = 1n;
      for (let k = 2n; k <= c.n; k++) r *= k;
      return this.numero(rac(r));
    }
    const suelto = u.n.find((t) => t.e.every((x) => x === 0))?.c ?? CERO;
    if (!esEntero(suelto)) throw new LimitePolinomios();
    const base = this.resta(u, this.numero(suelto)), nombre = `! ${clave(this.arbol(base))}`, previo = this.finos.get(nombre), k = Number(suelto.n);
    // El más bajo de la familia: (n+1)! = (n+1)·n!
    if (!previo || Number(previo.n) - 1000 > k) { this.finos.set(nombre, rac(BigInt(k + 1000))); if (previo) throw new OtraVuelta(); }
    const m = Number(this.finos.get(nombre)!.n) - 1000;
    if (k - m > 24) throw new LimitePolinomios();
    const e = fun("fact", this.arbol(this.mas(base, this.numero(m))));
    let r = this.variable(this.nucleo(nombre, () => ({ e, origen: { tipo: "otro" } })));
    for (let j = m + 1; j <= k; j++) r = this.por(r, this.mas(base, this.numero(j)));
    return r;
  }

  private logaritmo(u: Frac, soltar = false): Frac {
    const c = this.constante(u);
    if (c && c.n <= 0n) throw new NoReal();
    const { contenido, factores } = this.A.factorizar(u.n), abajo = this.A.factorizar(u.d);
    const todos = [...factores, ...abajo.factores.map(({ p, k }) => ({ p, k: -k }))], racional = cociente(contenido, abajo.contenido);
    let r = this.numero(0), signo = racional.n < 0n ? -1 : 1, dentro = this.numero(1);
    const dudosos: { p: Poli; k: number }[] = [];
    for (const { p, k } of todos) {
      const s = this.signo(p);
      const propio = s === "+" || s === ">=0" || (soltar && k % 2 === 0) ? p : s ? this.A.escala(p, rac(-1n)) : null;
      if (propio) { if (propio !== p && k % 2) signo = -signo; r = this.mas(r, this.escala(this.lnFactor(propio), rac(BigInt(k)))); }
      else if (k % 2 === 0) r = this.mas(r, this.escala(this.lnDe(this.barras(p)), rac(BigInt(k))));
      else { dentro = this.por(dentro, this.potencia(this.de(p), k)); dudosos.push({ p, k }); }
    }
    // La base entera es positiva: si solo hay un factor dudoso, su signo queda decidido.
    if (soltar && dudosos.length === 1) {
      const { p, k } = dudosos[0];
      r = this.mas(r, this.escala(this.lnFactor(signo < 0 ? this.A.escala(p, rac(-1n)) : p), rac(BigInt(k))));
    }
    else if (this.constante(dentro)) { if (signo < 0 && !this.leyendo) throw new NoReal(); }
    // ln(xy) = ln|x| + ln|y| siempre que xy > 0.
    else if (this.estilo.abrir && dudosos.length > 1) for (const { p, k } of dudosos) r = this.mas(r, this.escala(this.lnDe(this.barras(p)), rac(BigInt(k))));
    else r = this.mas(r, this.lnDe(signo < 0 ? this.escala(dentro, rac(-1n)) : dentro));
    for (const [n, s] of [[abs(racional.n), 1], [racional.d, -1]] as const)
      for (const [p, k] of primos(n)) r = this.mas(r, this.escala(this.lnDe(this.numero(rac(p))), rac(BigInt(k * s))));
    return r;
  }
  private lnFactor(p: Poli): Frac {
    const i = this.nucleos.findIndex((_, j) => this.A.igual(p, this.A.variable(j))), o = this.nucleos[i]?.origen;
    if (o?.tipo === "exp") return this.por(o.ex, this.logaritmo(o.baseF, true));
    if (o?.tipo === "radical") {
      const base = this.leer(o.base);
      return this.escala(this.nucleos[i].q === undefined ? this.lnDe(base) : this.logaritmo(base, true), rac(1n, BigInt(o.q)));
    }
    if (o?.tipo === "letra" && this.igual(this.de(p), this.letra("e"))) return this.numero(1);
    return this.lnDe(this.de(p));
  }
  private lnDe(u: Frac): Frac {
    const arg = this.arbol(u);
    return this.variable(this.nucleo(`ln ${clave(arg)}`, () => ({ e: fun("ln", arg), origen: { tipo: "ln", arg, argF: u } })));
  }

  private trigonometrica(cual: "sin" | "cos", u: Frac, h: boolean): Frac {
    const otro = cual === "sin" ? "cos" : "sin", f = h ? { sin: "sinh", cos: "cosh" } as const : { sin: "sin", cos: "cos" } as const;
    if (!u.n.length) return this.numero(cual === "cos" ? 1 : 0);
    if (!h) {
      const vuelto = this.deUnArco(cual, u);
      if (vuelto) return vuelto;
      const pi = this.indice.get("pi"), i = pi === undefined ? -1 : u.n.findIndex((t) => t.e.every((x, j) => x === (j === pi ? 1 : 0)));
      if (i >= 0 && this.A.esConstante(u.d)) {
        const k = producto(cociente(u.n[i].c, u.d[0].c), rac(12n));
        if (esEntero(k)) {
          const resto = this.resta(u, this.escala(this.letra("pi"), rac(k.n, 12n))), n = Number(((k.n % 24n) + 24n) % 24n), s = this.leer(senoNotable(n)), c = this.leer(senoNotable(n + 6));
          if (!resto.n.length) return cual === "sin" ? s : c;
          if (n % 6 === 0 || this.estilo.abrir) {
            const mismo = this.trigonometrica(cual, resto, h), cruzado = this.trigonometrica(otro, resto, h);
            return cual === "sin" ? this.mas(this.por(mismo, c), this.por(cruzado, s)) : this.resta(this.por(mismo, c), this.por(cruzado, s));
          }
        }
      }
    }
    const { contenido, p } = this.A.primitivo(u.n);
    if (this.estilo.abrir && p.length > 1 && this.A.esConstante(u.d)) {
      const a = this.frac(this.A.normal([u.n[0]]), u.d), b = this.frac(this.A.normal(u.n.slice(1)), u.d);
      const [sa, ca, sb, cb] = [this.trigonometrica("sin", a, h), this.trigonometrica("cos", a, h), this.trigonometrica("sin", b, h), this.trigonometrica("cos", b, h)];
      return cual === "sin" ? this.mas(this.por(sa, cb), this.por(ca, sb)) : this[h ? "mas" : "resta"](this.por(ca, cb), this.por(sa, sb));
    }
    const unidad: Frac = { n: p, d: u.d }, familia = `${h ? "h" : ""}angulo ${clave(this.arbol(unidad))}`;
    if (this.estilo.mitad && !this.finos.has(familia)) this.finos.set(familia, rac(abs(contenido.n), contenido.d * 2n));
    const m = this.paso(familia, contenido), angulo = this.escala(unidad, this.fino(familia)), arg = this.arbol(angulo);
    if (Math.abs(m) > MULTIPLO_MAXIMO) throw new LimitePolinomios();
    const c = this.nucleo(`${f.cos} ${clave(arg)}`, () => ({ e: fun(f.cos, arg), origen: { tipo: f.cos, angulo } }));
    const uno = this.A.uno(), c2 = this.A.variable(c, 2);
    const s = this.nucleo(`${f.sin} ${clave(arg)}`, () => ({ e: fun(f.sin, arg), origen: { tipo: f.sin, angulo }, q: 2, valor: h ? this.A.resta(c2, uno) : this.A.resta(uno, c2) }));
    const C = this.variable(c), dosC = this.escala(C, rac(2n));
    let [a, b] = cual === "sin" ? [this.numero(0), this.variable(s)] : [this.numero(1), C];
    for (let k = 1; k < Math.abs(m); k++) [a, b] = [b, this.resta(this.por(dosC, b), a)];
    return m < 0 && cual === "sin" ? this.escala(b, rac(-1n)) : b;
  }
  /** `sin(arcsin u) = u` y `cos(arcsin u) = √(1−u²)`; con un múltiplo entero del arco, por `sin(k+1)a = 2cos a·sin ka − sin(k−1)a`. */
  private deUnArco(cual: "sin" | "cos", u: Frac): Frac | null {
    if (u.n.length !== 1) return null;
    const veces = this.constante(this.frac([{ ...u.n[0], e: u.n[0].e.map(() => 0) }], u.d));
    if (!veces || !esEntero(veces) || abs(veces.n) > MULTIPLO_DE_ARCO) return null;
    const i = this.nucleos.findIndex((_, j) => this.A.igual([{ ...u.n[0], c: rac(1n) }], this.A.variable(j))), e = this.nucleos[i]?.e;
    if (e?.t !== "fun" || !["asin", "acos", "atan"].includes(e.f) || !this.A.esConstante(u.d)) return null;
    const x = this.leer(e.xs[0]), dos = this.por(x, x), uno = this.numero(1);
    const h = e.f === "atan" ? this.entre(uno, this.raiz(this.mas(uno, dos), 2)) : this.raiz(this.resta(uno, dos), 2);
    const seno = e.f === "atan" ? this.por(x, h) : e.f === "asin" ? x : h, coseno = e.f === "acos" ? x : h, dosC = this.escala(coseno, rac(2n));
    let [a, b] = cual === "sin" ? [this.numero(0), seno] : [uno, coseno];
    for (let k = 1n; k < abs(veces.n); k++) [a, b] = [b, this.resta(this.por(dosC, b), a)];
    return veces.n < 0n && cual === "sin" ? this.escala(b, rac(-1n)) : b;
  }
  private hiperbolica(cual: "sin" | "cos", u: Frac): Frac {
    if (!this.estilo.abrir) return this.trigonometrica(cual, u, true);
    const e = this.elevar(this.letra("e"), u), i = this.entre(this.numero(1), e);
    return this.escala(cual === "sin" ? this.resta(e, i) : this.mas(e, i), rac(1n, 2n));
  }

  // ── Lo que garantiza el dominio de partida ──
  /** La conjugada respecto del núcleo `i` y el producto de las dos, que ya no lo lleva. */
  private conjugar(d: Poli, i: number): { por: Poli; norma: Poli } {
    const { q, valor } = this.nucleos[i] as Required<Nucleo>, cs = this.A.coeficientes(d, i), c = (k: number): Poli => cs[k] ?? [];
    if (cs.filter((x) => x.length).length === 1) {
      const k = cs.length - 1, por = this.A.variable(i, q - k);
      return { por, norma: this.reducir(this.A.producto(d, por)) };
    }
    if (q === 2) { const por = this.A.suma(c(0), this.A.producto(this.A.escala(c(1), rac(-1n)), this.A.variable(i))); return { por, norma: this.reducir(this.A.producto(d, por)) }; }
    // La primera columna de la adjunta de «multiplicar por d» en la base 1, ρ, ρ²…
    const M = Array.from({ length: q }, (_, f) => Array.from({ length: q }, (_, j) => (f >= j ? c(f - j) : this.A.producto(c(q + f - j), valor))));
    const det = (m: Poli[][]): Poli => m.length === 0 ? this.A.uno() : m[0].reduce<Poli>((r, x, j) => {
      if (!x.length) return r;
      const t = this.A.producto(x, det(m.slice(1).map((f) => f.filter((_, k) => k !== j))));
      return j % 2 ? this.A.resta(r, t) : this.A.suma(r, t);
    }, []);
    let por: Poli = [];
    for (let j = 0; j < q; j++) {
      const menor = det(M.slice(1).map((f) => f.filter((_, k) => k !== j)));
      por = this.A.suma(por, this.A.producto(j % 2 ? this.A.escala(menor, rac(-1n)) : menor, this.A.variable(i, j)));
    }
    return { por, norma: this.reducir(this.A.producto(d, por)) };
  }
  esAlgebraico(i: number): boolean { return this.nucleos[i].q !== undefined; }
  norma(p: Poli, i: number): Poli { return this.conjugar(p, i).norma; }
  /** Sin núcleos algebraicos abajo; con `trig`, tampoco senos. */
  racionalizar(f: Frac, trig: boolean): Frac {
    for (let i = this.nucleos.length - 1; i >= 0; i--) {
      const { q, origen } = this.nucleos[i];
      if (q === undefined || this.A.grado(f.d, i) < 1 || (!trig && origen.tipo !== "radical")) continue;
      const { por } = this.conjugar(f.d, i);
      f = this.frac(this.A.producto(f.n, por), this.A.producto(f.d, por));
    }
    return f;
  }

  /** Demuestra que `p` no se anula donde existe la expresión de partida; `false` es «no lo sé». */
  nuncaNulo(p: Poli, hondo = 0): boolean {
    if (!p.length) return false;
    if (this.A.esConstante(p)) return true;
    return this.A.factorizar(p).factores.every(({ p: q }) => {
      if (this.esNoNulo(q) || this.signo(q)?.length === 1) return true;
      const suelto = this.nucleos.findIndex((_, j) => this.A.igual(q, this.A.variable(j)));
      if (suelto >= 0) {
        const { q: r, valor, origen } = this.nucleos[suelto];
        if (origen.tipo === "cos" || origen.tipo === "sin") return this.trigNoNulo(suelto, hondo);
        return r !== undefined && origen.tipo !== "otro" && hondo < 3 && this.nuncaNulo(valor!, hondo + 1);
      }
      if (hondo >= 3) return false;
      return this.nucleos.some((k, i) => k.q !== undefined && this.A.grado(q, i) > 0 && this.nuncaNulo(this.norma(q, i), hondo + 1));
    });
  }
  /** `cos² = (1−sin)(1+sin)`, y lo mismo al revés. */
  private trigNoNulo(i: number, hondo: number): boolean {
    const { origen } = this.nucleos[i], uno = this.A.uno();
    if (hondo >= 3 || (origen.tipo !== "cos" && origen.tipo !== "sin")) return false;
    const otro = this.nucleos.findIndex(({ origen: o }) => o.tipo === (origen.tipo === "cos" ? "sin" : "cos") && this.igual(o.angulo, origen.angulo));
    if (otro < 0) return false;
    const x = this.A.variable(otro);
    return [this.A.resta(x, uno), this.A.suma(x, uno)].every((q) => this.esNoNulo(q));
  }
  /** Con los signos que se saben, `f ≥ 0` (o `f > 0`). */
  garantiza(f: Frac, estricto: boolean): boolean {
    const p = this.A.producto(f.n, f.d);
    if (!p.length) return !estricto;
    const s = this.signo(p);
    return s === "+" || (s === ">=0" && (!estricto || this.nuncaNulo(p)));
  }
  esEnteroSeguro(f: Frac): boolean {
    if (!this.A.esConstante(f.d)) return false;
    const sinCte = (x: Frac): string => clave(this.arbol(this.frac(x.n.filter((t) => t.e.some((k) => k > 0)), x.d))), propia = f.n.find((t) => t.e.every((k) => k === 0));
    const c = propia ? cociente(propia.c, f.d[0].c) : CERO;
    if (!esEntero(c)) return false;
    return this.enterosLeidos.some((e) => sinCte(e) === sinCte(f))
      || f.n.every((t) => esEntero(cociente(t.c, f.d[0].c)) && t.e.every((k, i) => !k || this.enterosLeidos.some((e) => sinCte(e) === clave(this.nucleos[i].e))));
  }

  // ── De vuelta al árbol ──
  arbol(f: Frac): E {
    if (this.A.esConstante(f.d)) return prod(num(cociente(UNO, f.d[0].c)), this.arbolPoli(f.n));
    if ([...f.n, ...f.d].every((t) => esEntero(t.c))) return div(this.arbolPoli(f.n), this.arbolPoli(f.d));
    const n = this.A.primitivo(f.n), d = this.A.primitivo(f.d);
    return prod(num(cociente(n.contenido, d.contenido)), div(this.arbolPoli(n.p), this.arbolPoli(d.p)));
  }
  /** El grado de cada término cuenta solo las letras: `x²+√2x+1`. */
  arbolPoli(p: Poli): E {
    const esLetra = this.nucleos.map((k) => k.e.t === "sim" && k.e.s !== "pi" && k.e.s !== "e"), grado = (e: readonly number[]): number => e.reduce((s, x, i) => s + (esLetra[i] ? x : 0), 0);
    const resto = (e: readonly number[]): number => e.reduce((s, x, i) => s + (x && !esLetra[i] ? 1 : 0), 0);
    const nombres = this.nucleos.map((k) => clave(k.e)), orden = nombres.map((_, i) => i).sort((a, b) => (nombres[a] < nombres[b] ? -1 : 1));
    const ts = [...p].sort((a, b) => {
      const d = grado(b.e) - grado(a.e) || resto(b.e) - resto(a.e);
      if (d) return d;
      for (const i of orden) if (a.e[i] !== b.e[i]) return b.e[i] - a.e[i];
      return 0;
    }).map((t) => this.monomio(t.c, t.e));
    // «1 − x» se lee mejor que «−x + 1».
    if (ts.length === 2 && p.some((t) => t.c.n > 0n) && (ts[0].t === "num" ? ts[0].v.n < 0n : ts[0].t === "prod" && ts[0].xs[0].t === "num" && ts[0].xs[0].v.n < 0n)) ts.reverse();
    return sum(...ts);
  }
  monomio(c: Racional, e: readonly number[]): E {
    const raices = new Map<number, bigint>(), exps = new Map<string, { base: E; ex: E[] }>(), otros: E[] = [], sueltos: [number, E][] = [];
    e.forEach((k, i) => {
      if (!k) return;
      const { e: de, origen } = this.nucleos[i];
      if (origen.tipo === "radical" && origen.base.t === "num") {
        const g = Number(mcd(BigInt(k), BigInt(origen.q))), q = origen.q / g;
        raices.set(q, (raices.get(q) ?? 1n) * (origen.base.v.n ** BigInt(k / g)));
      } else if (origen.tipo === "radical") {
        const g = Number(mcd(BigInt(k), BigInt(origen.q)));
        const [entero, r] = [Math.trunc(k / origen.q), k % origen.q];
        // x√x y no √(x³), salvo que sea una potencia exacta.
        if (r === 0) otros.push(pot(origen.base, num(entero))); else { if (entero) otros.push(pot(origen.base, num(entero))); sueltos.push([origen.q / g, pot(origen.base, num(r / g))]); }
      } else if (origen.tipo === "exp") {
        const id = clave(origen.base), v = exps.get(id) ?? { base: origen.base, ex: [] };
        v.ex.push(this.arbol(this.escala(origen.ex, rac(BigInt(k))))); exps.set(id, v);
      } else otros.push(pot(de, num(k)));
    });
    // Las letras, por orden alfabético y con π delante: `xy`, `2πr`.
    const nombre = (x: E): string => (x.t === "pot" ? nombre(x.b) : x.t === "sim" ? (x.s === "pi" ? "" : x.s) : "~");
    otros.sort((a, b) => (nombre(a) < nombre(b) ? -1 : nombre(a) > nombre(b) ? 1 : 0));
    const exponenciales = new Map<string, { base: E; ex: E }>();
    for (const { base, ex } of exps.values()) {
      const x = sum(...ex), id = base.t === "num" ? `# ${clave(x)}` : clave(base), v = exponenciales.get(id);
      exponenciales.set(id, v ? { base: prod(v.base, base), ex: x } : { base, ex: x });
    }
    const juntas = new Map<number, E[]>();
    for (const [q, b] of sueltos) juntas.set(q, [...(juntas.get(q) ?? []), b]);
    for (const [q, n] of raices) if (juntas.has(q)) { juntas.set(q, [num(n), ...juntas.get(q)!]); raices.delete(q); }
    return prod(num(c), ...[...raices].map(([q, n]) => raiz(num(n), q)), ...otros, ...[...juntas].map(([q, bs]) => raiz(prod(...bs), q)), ...[...exponenciales.values()].map(({ base, ex }) => pot(base, ex)));
  }
}
