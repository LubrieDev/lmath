/** Álgebra de fracciones sobre átomos reales. Las identidades del anillo no
 * prueban dominio: el consumidor debe comprobarlo antes de cancelar. */
import { type Expresion, entero, racional, simbolo, constante, suma, producto, potencia, aplicacion, resta, hijos } from "../../nucleo/expresion";
import { iguales } from "../../nucleo/igualdad";
import { type Racional, CERO, UNO, potenciaConProducto } from "../../../math/racional";
import { type ContextoSimbolico } from "../contrato";
import { consultarSupuesto } from "../verificar";
import { consultarRelacionSupuestos } from "../condiciones";
import { RecursosExactos, FalloProveedor } from "../exactos/recursos";

interface Termino { coef: Racional; factores: number[] }
type Polinomio = Map<string, Termino>;
interface Fraccion { n: Polinomio; d: Polinomio }
interface Atomo { expresion: Expresion; cuadrado?: Racional }
const valor = (e: Expresion): Racional | null => e.clase === "literal" && e.numero.clase === "racional" ? e.numero.valor : null;
export const argumentoNatural = (e: Expresion): Expresion | null => e.clase === "aplicacion" &&
  ((e.funcion === "ln" && e.args.length === 1) || (e.funcion === "log" && e.args.length === 2 && e.args[1].clase === "constante" && e.args[1].nombre === "e")) ? e.args[0] : null;
const natural = (e: Expresion): Expresion => aplicacion("log", [e, constante("e")]);

export class AlgebraReal {
  private readonly atomos: Atomo[] = [];
  constructor(readonly contexto: ContextoSimbolico, readonly r: RecursosExactos) {}
  /** Ring equality modulo a triangular set of exact square relations. The
   * caller must establish definedness of the real expressions before using
   * them. No sign or branch is inferred from r²=u. Non-polynomial radicands
   * and cyclic relations are deliberately outside this bounded proof. */
  equivalentesCuadrados(a: Expresion, b: Expresion, relaciones: readonly { simbolo: Expresion; cuadrado: Expresion }[]): boolean {
    this.validar(a); this.validar(b);
    if (relaciones.length > this.r.p.nodos) this.r.limite("relaciones cuadráticas");
    const A = this.leer(a), B = this.leer(b), reglas = new Map<number, Polinomio>();
    for (const h of relaciones) {
      this.r.paso(); if (h.simbolo.clase !== "simbolo") throw new FalloProveedor("entrada-invalida", "generador cuadrático");
      this.validar(h.cuadrado); this.atomo(h.simbolo);
      const id = this.atomos.findIndex(t => iguales(t.expresion, h.simbolo));
      if (reglas.has(id)) return false;
      const f = this.leer(h.cuadrado), d = this.escalar({ n: f.d, d: this.constante(UNO) });
      if (!d?.n) return false;
      reglas.set(id, this.escala(f.n, this.r.cociente(UNO, d)));
    }
    const visitados = new Set<number>(), activos = new Set<number>();
    const aciclica = (id: number): boolean => {
      this.r.paso(); if (activos.has(id)) return false; if (visitados.has(id)) return true;
      activos.add(id);
      for (const t of reglas.get(id)?.values() ?? []) for (const hijo of t.factores)
        if (reglas.has(hijo) && !aciclica(hijo)) return false;
      activos.delete(id); visitados.add(id); return true;
    };
    if (![...reglas.keys()].every(aciclica)) return false;
    const reducir = (p: Polinomio, nivel = 0): Polinomio => {
      this.r.paso(); if (nivel > this.r.p.profundidad) this.r.limite("reducción cuadrática");
      let salida: Polinomio = new Map();
      for (const t of p.values()) {
        this.r.paso(); const i = t.factores.findIndex((id, j) => id === t.factores[j + 1] && reglas.has(id));
        if (i < 0) { this.poner(salida, [...t.factores], t.coef); continue; }
        const resto: Polinomio = new Map();
        this.poner(resto, [...t.factores.slice(0, i), ...t.factores.slice(i + 2)], t.coef);
        salida = this.mas(salida, reducir(this.por(resto, reglas.get(t.factores[i])!), nivel + 1));
      }
      return salida;
    };
    return !reducir(this.mas(this.por(A.n, B.d), this.escala(this.por(B.n, A.d), this.r.racional(-1n)))).size;
  }
  validar(e: Expresion): void {
    const pila = [{ e, profundidad: 1 }]; let nodos = 0;
    while (pila.length) {
      this.r.paso(); const { e: a, profundidad } = pila.pop()!;
      if (++nodos > this.r.p.nodos || profundidad > this.r.p.profundidad) this.r.limite("AST");
      if (a.clase === "literal") {
        if (a.numero.clase !== "racional") throw new FalloProveedor("no-soportado", "literal aproximado/algebraico");
        this.r.entrada(a.numero.valor);
      } else if (!["simbolo", "constante", "suma", "producto", "potencia", "aplicacion"].includes(a.clase))
        throw new FalloProveedor("no-soportado", "clase fuera del cálculo real");
      if (a.clase === "aplicacion" && !((a.args.length === 1 && ["sqrt", "ln", "sin", "cos", "exp", "abs"].includes(a.funcion)) ||
          (a.args.length === 2 && a.funcion === "potenciaReal") || argumentoNatural(a))) throw new FalloProveedor("no-soportado", "función fuera del cálculo real");
      const hs = hijos(a);
      if (hs.length + pila.length + nodos > this.r.p.nodos) this.r.limite("AST");
      for (const h of hs) pila.push({ e: h, profundidad: profundidad + 1 });
    }
  }
  private constante(q: Racional): Polinomio {
    this.r.reservar(1); return q.n === 0n ? new Map<string, Termino>() : new Map([["", { coef: q, factores: [] }]]);
  }
  private poner(p: Polinomio, factores: number[], coef: Racional): void {
    this.r.paso(); factores.sort((a, b) => a - b);
    const fs: number[] = [];
    for (let i = 0; i < factores.length; i++) {
      const id = factores[i], cuadrado = this.atomos[id].cuadrado;
      if (cuadrado && factores[i + 1] === id) { coef = this.r.producto(coef, cuadrado); i++; }
      else fs.push(id);
    }
    this.r.grado(fs.length);
    const clave = fs.join(","), previo = p.get(clave);
    if (previo) coef = this.r.suma(previo.coef, coef);
    if (coef.n === 0n) p.delete(clave);
    else { this.r.reservar(fs.length + 1); p.set(clave, { coef, factores: fs }); }
  }
  private mas(a: Polinomio, b: Polinomio): Polinomio {
    const p: Polinomio = new Map();
    for (const t of [...a.values(), ...b.values()]) this.poner(p, [...t.factores], t.coef);
    return p;
  }
  private por(a: Polinomio, b: Polinomio): Polinomio {
    const p: Polinomio = new Map();
    for (const x of a.values()) for (const y of b.values()) this.poner(p, [...x.factores, ...y.factores], this.r.producto(x.coef, y.coef));
    return p;
  }
  private escala(a: Polinomio, q: Racional): Polinomio { return this.por(a, this.constante(q)); }
  private igualPol(a: Polinomio, b: Polinomio): boolean {
    this.r.paso(); return a.size === b.size && [...a].every(([k, t]) => { const u = b.get(k); return u && this.r.comparar(t.coef, u.coef) === 0; });
  }
  private dividirExacto(n: Polinomio, d: Polinomio): Polinomio | null {
    if ([...n.values(), ...d.values()].some(t => t.factores.some(id => this.atomos[id].cuadrado))) return null;
    const orden = (a: Termino, b: Termino): number => {
      if (a.factores.length !== b.factores.length) return a.factores.length - b.factores.length;
      for (let id = 0; id < this.atomos.length; id++) {
        const dif = a.factores.filter(i => i === id).length - b.factores.filter(i => i === id).length;
        if (dif) return dif;
      }
      return 0;
    };
    const lider = (p: Polinomio): Termino => { const ts = [...p.values()].sort(orden); return ts[ts.length - 1]; };
    const divisor = lider(d), cociente: Polinomio = new Map(); let resto = n;
    while (resto.size) {
      this.r.paso(); const t = lider(resto), factores = [...t.factores];
      for (const id of divisor.factores) {
        const i = factores.indexOf(id); if (i < 0) return null;
        factores.splice(i, 1);
      }
      const coef = this.r.cociente(t.coef, divisor.coef), termino: Polinomio = new Map();
      this.poner(termino, factores, coef); this.poner(cociente, [...factores], coef);
      resto = this.mas(resto, this.escala(this.por(termino, d), this.r.racional(-1n)));
    }
    return this.igualPol(this.por(cociente, d), n) ? cociente : null;
  }
  private reducir(f: Fraccion): Fraccion {
    if (!f.d.size) throw new FalloProveedor("no-soportado", "denominador simbólicamente nulo");
    if (!f.n.size) return { n: this.constante(CERO), d: this.constante(UNO) };
    const a = [...f.n.values()][0], b = f.d.get(a.factores.join(","));
    if (b) {
      const q = this.r.cociente(a.coef, b.coef);
      if (this.igualPol(f.n, this.escala(f.d, q))) return { n: this.constante(q), d: this.constante(UNO) };
    }
    if (!f.d.has("") || f.d.size > 1) {
      const q = this.dividirExacto(f.n, f.d);
      if (q) return { n: q, d: this.constante(UNO) };
    }
    const k = [...f.d.keys()].sort()[0], q = this.r.cociente(UNO, f.d.get(k)!.coef);
    return { n: this.escala(f.n, q), d: this.escala(f.d, q) };
  }
  private sumar(a: Fraccion, b: Fraccion): Fraccion {
    if (this.igualPol(a.d, b.d)) return this.reducir({ n: this.mas(a.n, b.n), d: a.d });
    return this.reducir({ n: this.mas(this.por(a.n, b.d), this.por(b.n, a.d)), d: this.por(a.d, b.d) });
  }
  private multiplicar(a: Fraccion, b: Fraccion): Fraccion { return this.reducir({ n: this.por(a.n, b.n), d: this.por(a.d, b.d) }); }
  private numero(q: Racional): Fraccion { return { n: this.constante(q), d: this.constante(UNO) }; }
  private atomo(e: Expresion, cuadrado?: Racional): Fraccion {
    this.r.paso(); let id = this.atomos.findIndex(a => iguales(a.expresion, e));
    if (id < 0) { this.r.reservar(1); id = this.atomos.length; this.atomos.push({ expresion: e, cuadrado }); }
    return { n: new Map([[String(id), { coef: UNO, factores: [id] }]]), d: this.constante(UNO) };
  }
  private elevar(f: Fraccion, k: bigint): Fraccion {
    const n = k < 0n ? -k : k;
    if (n > BigInt(this.r.p.grado)) this.r.limite("exponente entero");
    if (k < 0n) f = { n: f.d, d: f.n };
    if (n === 0n) return this.numero(UNO);
    if (f.n.size <= 1 && f.d.size <= 1) {
      // Integer powers of a monomial need one factor construction, rather than
      // repeated fraction reduction. poner still applies exact square relations
      // and checks the resulting degree; scalar powers use shared accounting.
      const elevarMonomio = (p: Polinomio): Polinomio => {
        const t = [...p.values()][0], out: Polinomio = new Map();
        if (!t) return out;
        const count = Number(n); this.r.reservar(t.factores.length * count);
        const factores = Array.from({ length: count }, () => t.factores).flat();
        this.poner(out, factores, potenciaConProducto(t.coef, count, (a,b) => this.r.producto(a,b)));
        return out;
      };
      return this.reducir({ n: elevarMonomio(f.n), d: elevarMonomio(f.d) });
    }
    let a = this.numero(UNO);
    for (let ex = n; ex > 0n; ex /= 2n) {
      this.r.paso();
      if (ex % 2n) a = this.multiplicar(a, f);
      if (ex > 1n) f = this.multiplicar(f, f);
    }
    return this.reducir(a);
  }
  private raiz(q: Racional): Fraccion {
    if (q.n < 0n) throw new FalloProveedor("no-soportado", "raíz no real");
    let n = this.r.multiplicarEnteros(q.n, q.d), fuera = 1n;
    // Factorización acotada: detenerse conserva un radical exacto sin afirmar
    // que todos los radicandos fueron reducidos a una base independiente.
    for (let p = 2n; p <= n / p && p <= 1024n; p++) {
      this.r.paso(); const p2 = this.r.multiplicarEnteros(p, p);
      while (n !== 0n && n % p2 === 0n) { this.r.paso(); fuera = this.r.multiplicarEnteros(fuera, p); n /= p2; }
    }
    if (n === 0n || n === 1n) return this.numero(this.r.racional(n === 0n ? 0n : fuera, q.d));
    return this.multiplicar(this.numero(this.r.racional(fuera, q.d)), this.atomo(aplicacion("sqrt", [racional(this.r.racional(n))]), this.r.racional(n)));
  }
  private leerPotencia(base: Expresion, exponente: Expresion): Fraccion {
    const ex = this.leer(exponente), q = this.escalar(ex);
    if (q?.d === 1n) return this.elevar(this.leer(base), q.n);
    if (!this.positivo(base)) throw new FalloProveedor("no-soportado", "potencia general sin base positiva");
    // x^(m+u)=x^m*x^u sobre x>0. La parte no constante se orienta
    // por el signo de su primer coeficiente; -u representa el inverso de x^u.
    const constEx = ex.n.get("")?.coef;
    if (this.escalar({ n: ex.d, d: this.constante(UNO) })?.n !== 1n) throw new FalloProveedor("no-soportado", "exponente racional funcional");
    const m = constEx ? constEx.n / constEx.d : 0n;
    const resto = this.mas(ex.n, this.constante(this.r.racional(-m)));
    const primero = [...resto.entries()].sort(([a], [b]) => a.localeCompare(b))[0]?.[1];
    if (!primero) return this.elevar(this.leer(base), m);
    const negativo = primero.coef.n < 0n;
    const orientado = negativo ? this.escala(resto, this.r.racional(-1n)) : resto;
    const e = this.expPol(orientado), b = this.exp(this.leer(base));
    const v = valor(e), bv = valor(b);
    const atom = v?.n === 1n && v.d === 2n && bv ? this.raiz(bv)
      : this.atomo(v?.n === 1n && v.d === 2n ? aplicacion("sqrt", [b]) : potencia(b, e));
    return this.multiplicar(this.elevar(this.leer(base), m), negativo ? this.elevar(atom, -1n) : atom);
  }
  private log(e: Expresion): Fraccion {
    if (!this.positivo(e)) throw new FalloProveedor("no-soportado", "logaritmo sin argumento positivo");
    if (e.clase === "producto" && e.factores.every(f => this.positivo(f)))
      return e.factores.reduce((a, f) => this.sumar(a, this.log(f)), this.numero(CERO));
    if (e.clase === "potencia" && this.positivo(e.base)) return this.multiplicar(this.leer(e.exponente), this.log(e.base));
    const b = this.exp(this.leer(e)), v = valor(b);
    return v && v.n === v.d ? this.numero(CERO) : this.atomo(natural(b));
  }
  private leer(e: Expresion): Fraccion {
    this.r.paso();
    const q = valor(e); if (q) return this.numero(q);
    switch (e.clase) {
      case "suma": return e.sumandos.reduce((a, h) => this.sumar(a, this.leer(h)), this.numero(CERO));
      case "producto": return e.factores.reduce((a, h) => this.multiplicar(a, this.leer(h)), this.numero(UNO));
      case "potencia": return this.leerPotencia(e.base, e.exponente);
      case "aplicacion": {
        if (e.funcion === "potenciaReal") return this.leerPotencia(e.args[0], e.args[1]);
        if (argumentoNatural(e)) return this.log(e.args[0]);
        if (e.funcion === "sqrt") {
          const b = this.exp(this.leer(e.args[0])), v = valor(b);
          return v ? this.raiz(v) : this.leerPotencia(e.args[0], racional(this.r.racional(1n, 2n)));
        }
        return this.atomo(aplicacion(e.funcion, e.args.map(a => this.exp(this.leer(a)))));
      }
      case "simbolo": return this.atomo(simbolo(e.nombre));
      case "constante": return this.atomo(e);
      default: throw new FalloProveedor("no-soportado", "álgebra fuera del fragmento");
    }
  }
  private escalar(f: Fraccion): Racional | null {
    if (f.n.size > 1 || f.d.size !== 1 || !f.d.has("") || (f.n.size && !f.n.has(""))) return null;
    return this.r.cociente(f.n.get("")?.coef ?? CERO, f.d.get("")!.coef);
  }
  private expPol(p: Polinomio): Expresion {
    return suma([...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, t]) =>
      producto([...(t.coef.n === t.coef.d && t.factores.length ? [] : [racional(t.coef)]), ...t.factores.map(id => this.atomos[id].expresion)])));
  }
  private exp(f: Fraccion): Expresion {
    const v = this.escalar(f); if (v) return racional(v);
    // Conjugación en el álgebra cuadrática. Solo se usa cuando TODOS los átomos
    // del denominador tienen cuadrados racionales; no hay agujeros paramétricos.
    for (let paso = 0; paso < 8 && (!f.d.has("") || f.d.size > 1); paso++) {
      const ids = [...new Set([...f.d.values()].flatMap(t => t.factores))];
      if (!ids.length || ids.some(id => !this.atomos[id].cuadrado)) break;
      const id = ids[0], conjugado: Polinomio = new Map();
      for (const t of f.d.values()) this.poner(conjugado, [...t.factores], t.factores.includes(id) ? this.r.producto(t.coef, this.r.racional(-1n)) : t.coef);
      const d = this.por(f.d, conjugado);
      if (!d.size) break; // dependencia radical no decidida: nunca dividir por 0.
      f = this.reducir({ n: this.por(f.n, conjugado), d });
    }
    const den = f.d.get("");
    if (den && f.d.size === 1) return this.expPol(this.escala(f.n, this.r.cociente(UNO, den.coef)));
    return producto([this.expPol(f.n), potencia(this.expPol(f.d), entero(-1))]);
  }
  normal(e: Expresion): Expresion { return this.exp(this.reducir(this.leer(e))); }
  equivalentes(a: Expresion, b: Expresion): boolean {
    const x = this.leer(a), y = this.leer(b);
    return this.igualPol(this.por(x.n, y.d), this.por(y.n, x.d));
  }
  private intervalo(e: Expresion): [Racional, Racional] | null {
    const v = valor(e); if (v) return [v, v];
    if (e.clase === "aplicacion" && e.funcion === "sqrt") {
      const q = valor(e.args[0]); if (!q || q.n < 0n) return null;
      let a = CERO, b = this.r.suma(q, UNO);
      for (let i = 0; i < 24; i++) {
        const m = this.r.cociente(this.r.suma(a, b), this.r.racional(2n));
        if (this.r.comparar(this.r.producto(m, m), q) <= 0) a = m; else b = m;
      }
      return [a, b];
    }
    if (e.clase === "suma" || e.clase === "producto") {
      const prod = e.clase === "producto"; let par: [Racional, Racional] = prod ? [UNO, UNO] : [CERO, CERO];
      for (const h of prod ? e.factores : e.sumandos) {
        const p = this.intervalo(h); if (!p) return null;
        if (!prod) par = [this.r.suma(par[0], p[0]), this.r.suma(par[1], p[1])];
        else { const vs = par.flatMap(a => p.map(b => this.r.producto(a, b))).sort((a, b) => this.r.comparar(a, b)); par = [vs[0], vs[3]]; }
      }
      return par;
    }
    if (e.clase === "potencia" && valor(e.exponente)?.n === -1n && valor(e.exponente)?.d === 1n) {
      const p = this.intervalo(e.base);
      if (p && (p[0].n > 0n || p[1].n < 0n)) return [this.r.cociente(UNO, p[1]), this.r.cociente(UNO, p[0])];
    }
    return null;
  }
  positivo(e: Expresion): boolean {
    this.r.paso();
    if (consultarSupuesto(e, "positivo", this.contexto) === "demostrado") return true;
    if (e.clase === "potencia" || e.clase === "aplicacion" && e.funcion === "potenciaReal") {
      const [b, q] = e.clase === "potencia" ? [e.base, e.exponente] : e.args;
      return this.positivo(b) && this.definida(q);
    }
    if (e.clase === "producto") return e.factores.every(h => this.positivo(h));
    const p = this.intervalo(e); return !!p && p[0].n > 0n;
  }
  distintos(a: Expresion, b: Expresion): boolean {
    if (consultarRelacionSupuestos(a, "!=", b, this.contexto) === "demostrado") return true;
    const p = this.intervalo(resta(a, b));
    return !!p && (p[0].n > 0n || p[1].n < 0n);
  }
  private diferenciaMonotona(e: Expresion): boolean {
    if (e.clase !== "suma" || e.sumandos.length !== 2) return false;
    const [a, b] = e.sumandos.map(t => {
      if (t.clase !== "producto") return { signo: 1, e: t };
      const i = t.factores.findIndex(f => valor(f)?.n === -1n && valor(f)?.d === 1n);
      return i < 0 ? { signo: 1, e: t } : { signo: -1, e: producto(t.factores.filter((_, j) => j !== i)) };
    });
    if (a.signo === b.signo) return false;
    const pq = (t: Expresion): readonly Expresion[] | null => t.clase === "potencia" ? [t.base, t.exponente]
      : t.clase === "aplicacion" && t.funcion === "potenciaReal" ? t.args : null;
    const p = pq(a.e), q = pq(b.e);
    if (p && q) return this.equivalentes(p[1], q[1]) && this.noCero(p[1]) &&
      this.positivo(p[0]) && this.positivo(q[0]) && this.distintos(p[0], q[0]);
    if (argumentoNatural(a.e) && argumentoNatural(b.e) && a.e.clase === "aplicacion" && b.e.clase === "aplicacion")
      return this.positivo(a.e.args[0]) && this.positivo(b.e.args[0]) && this.distintos(a.e.args[0], b.e.args[0]);
    return false;
  }
  noCero(e: Expresion): boolean {
    this.r.paso();
    if (consultarSupuesto(e, "noCero", this.contexto) === "demostrado") return true;
    if (e.clase === "producto") return e.factores.every(h => this.noCero(h));
    if (e.clase === "potencia") return this.noCero(e.base) && this.definida(e.exponente);
    if (e.clase === "aplicacion" && argumentoNatural(e)) {
      const a = e.args[0];
      if (!this.positivo(a)) return false;
      if (a.clase === "producto" && a.factores.length === 2) {
        const i = a.factores.findIndex(f => f.clase === "potencia" && valor(f.exponente)?.n === -1n && valor(f.exponente)?.d === 1n);
        const inv = a.factores[i];
        if (inv?.clase === "potencia" && this.distintos(a.factores[1 - i], inv.base)) return true;
      }
      return this.distintos(a, entero(1));
    }
    if (this.diferenciaMonotona(e)) return true;
    const p = this.intervalo(e); if (p && (p[0].n > 0n || p[1].n < 0n)) return true;
    const n = this.normal(e), q = valor(n);
    return q ? q.n !== 0n : consultarSupuesto(n, "noCero", this.contexto) === "demostrado";
  }
  definida(e: Expresion): boolean {
    this.r.paso();
    if (valor(e) || e.clase === "simbolo" || e.clase === "constante") return true;
    if (e.clase === "suma" || e.clase === "producto") return hijos(e).every(h => this.definida(h));
    if (e.clase === "potencia" || e.clase === "aplicacion" && e.funcion === "potenciaReal") {
      const [b, ex] = e.clase === "potencia" ? [e.base, e.exponente] : e.args;
      if (!this.definida(b) || !this.definida(ex)) return false;
      const q = valor(ex);
      return q?.d === 1n ? q.n > 0n || this.noCero(b) : this.positivo(b);
    }
    if (e.clase === "aplicacion") {
      if (argumentoNatural(e)) return this.positivo(e.args[0]);
      if (e.funcion === "sqrt") return this.positivo(e.args[0]) || valor(e.args[0])?.n === 0n;
      return ["sin", "cos", "exp", "abs"].includes(e.funcion) && e.args.every(h => this.definida(h));
    }
    return false;
  }
}
