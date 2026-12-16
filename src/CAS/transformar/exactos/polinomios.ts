import { type Racional, CERO, UNO, negado } from "../../../math/racional";
import { type Polinomio } from "../../../math/polinomio";
import { type Algebraico } from "../../numeros/algebraico";
import { FalloProveedor, RecursosExactos } from "./recursos";

export interface FactorExacto { readonly factor: Polinomio; readonly multiplicidad: number }
export interface FactorizacionExacta {
  readonly contenido: Racional;
  readonly factores: readonly FactorExacto[];
  readonly alcance: "libre-de-cuadrados";
}
export interface BezoutExacto { readonly mcd: Polinomio; readonly s: Polinomio; readonly t: Polinomio }

/** Núcleo ℚ[t] acotado. La representación coincide con math/polinomio; sus
 * rutinas heredadas no se invocan porque no admiten un presupuesto compartido. */
export class PolinomiosExactos {
  constructor(readonly r: RecursosExactos) {}
  normal(p: Polinomio): Polinomio {
    let n = p.length;
    while (n && p[n - 1].n === 0n) { this.r.paso(); n--; }
    if (n === p.length) return p;
    this.r.reservar(n); return p.slice(0, n);
  }
  entrada(p: Polinomio): Polinomio {
    this.r.grado(p.length - 1); this.r.reservar(p.length);
    return this.normal(p.map(q => this.r.entrada(q)));
  }
  iguales(a: Polinomio, b: Polinomio): boolean {
    const A = this.normal(a), B = this.normal(b);
    return A.length === B.length && A.every((q, i) => { this.r.paso(); return q.n === B[i].n && q.d === B[i].d; });
  }
  suma(a: Polinomio, b: Polinomio): Polinomio {
    const p = this.r.ceros(Math.max(a.length, b.length));
    for (let i = 0; i < p.length; i++) p[i] = this.r.suma(a[i] ?? CERO, b[i] ?? CERO);
    return this.normal(p);
  }
  escalar(a: Polinomio, q: Racional): Polinomio {
    this.r.reservar(a.length);
    return this.normal(a.map(c => this.r.producto(c, q)));
  }
  resta(a: Polinomio, b: Polinomio): Polinomio { return this.suma(a, this.escalar(b, { n: -1n, d: 1n })); }
  producto(a: Polinomio, b: Polinomio): Polinomio {
    this.r.paso();
    if (!a.length || !b.length) return [];
    this.r.grado(a.length + b.length - 2);
    const p = this.r.ceros(a.length + b.length - 1);
    for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++)
      p[i + j] = this.r.suma(p[i + j], this.r.producto(a[i], b[j]));
    return this.normal(p);
  }
  potencia(a: Polinomio, n: number): Polinomio {
    if (!Number.isSafeInteger(n) || n < 0) throw new FalloProveedor("entrada-invalida", "exponente");
    this.r.grado(Math.max(0, a.length - 1) * n);
    let p: Polinomio = [UNO], b = a;
    while (n) {
      this.r.paso();
      if (n % 2) p = this.producto(p, b);
      n = Math.floor(n / 2);
      if (n) b = this.producto(b, b);
    }
    return p;
  }
  dividir(a: Polinomio, b: Polinomio): { cociente: Polinomio; resto: Polinomio } {
    if (!b.length) throw new FalloProveedor("entrada-invalida", "divisor polinómico cero");
    this.r.reservar(a.length);
    let resto = a.slice();
    const cociente = this.r.ceros(Math.max(0, a.length - b.length + 1));
    while (resto.length >= b.length) {
      this.r.paso();
      const k = resto.length - b.length, c = this.r.cociente(resto[resto.length - 1], b[b.length - 1]);
      cociente[k] = c;
      for (let i = 0; i < b.length; i++) resto[i + k] = this.r.suma(resto[i + k], negado(this.r.producto(c, b[i])));
      // El coeficiente principal se anula exactamente, nunca por tolerancia.
      while (resto.length && resto[resto.length - 1].n === 0n) { this.r.paso(); resto.pop(); }
    }
    return { cociente: this.normal(cociente), resto };
  }
  exacta(a: Polinomio, b: Polinomio): Polinomio {
    const d = this.dividir(a, b);
    if (d.resto.length) throw new FalloProveedor("entrada-invalida", "división no exacta");
    return d.cociente;
  }
  monico(p: Polinomio): Polinomio { return p.length ? this.escalar(p, this.r.cociente(UNO, p[p.length - 1])) : []; }
  bezout(a: Polinomio, b: Polinomio): BezoutExacto {
    let A = a, B = b, s: Polinomio = [UNO], u: Polinomio = [], t: Polinomio = [], v: Polinomio = [UNO];
    while (B.length) {
      this.r.paso();
      const { cociente: q, resto } = this.dividir(A, B);
      [A, B] = [B, resto];
      [s, u] = [u, this.resta(s, this.producto(q, u))];
      [t, v] = [v, this.resta(t, this.producto(q, v))];
    }
    if (!A.length) return { mcd: [], s: [], t: [] };
    const k = this.r.cociente(UNO, A[A.length - 1]);
    return { mcd: this.escalar(A, k), s: this.escalar(s, k), t: this.escalar(t, k) };
  }
  mcd(a: Polinomio, b: Polinomio): Polinomio {
    while (b.length) { this.r.paso(); [a, b] = [b, this.dividir(a, b).resto]; }
    return this.monico(a);
  }
  derivada(a: Polinomio): Polinomio {
    const p = this.r.ceros(Math.max(0, a.length - 1));
    for (let i = 1; i < a.length; i++) p[i - 1] = this.r.producto(a[i], { n: BigInt(i), d: 1n });
    return this.normal(p);
  }
  evaluar(a: Polinomio, q: Racional): Racional {
    let s = CERO;
    for (let i = a.length - 1; i >= 0; i--) s = this.r.suma(this.r.producto(s, q), a[i]);
    return s;
  }
  factorizar(p: Polinomio): FactorizacionExacta {
    if (!p.length) throw new FalloProveedor("entrada-invalida", "factorización del polinomio cero");
    const contenido = p[p.length - 1], f = this.monico(p), factores: FactorExacto[] = [];
    let c = this.mcd(f, this.derivada(f)), w = this.exacta(f, c), i = 1;
    while (w.length > 1) {
      this.r.paso();
      const y = this.mcd(w, c), z = this.exacta(w, y);
      if (z.length > 1) { this.r.reservar(1); factores.push({ factor: z, multiplicidad: i }); }
      w = y; c = this.exacta(c, y); i++;
    }
    return { contenido, factores, alcance: "libre-de-cuadrados" };
  }
  libre(p: Polinomio): Polinomio { return this.monico(this.exacta(p, this.mcd(p, this.derivada(p)))); }
  sturm(p: Polinomio): readonly Polinomio[] {
    if (p.length < 2) return [p];
    this.r.reservar(2);
    const cadena = [p, this.derivada(p)];
    while (cadena[cadena.length - 1].length > 1) {
      this.r.paso();
      const resto = this.dividir(cadena[cadena.length - 2], cadena[cadena.length - 1]).resto;
      if (!resto.length) break;
      this.r.reservar(1);
      cadena.push(this.escalar(resto, { n: -1n, d: 1n }));
    }
    return cadena;
  }
  variaciones(cadena: readonly Polinomio[], q: Racional): number {
    let previo = 0, cambios = 0;
    for (const p of cadena) {
      const n = this.evaluar(p, q).n, signo = n < 0n ? -1 : n > 0n ? 1 : 0;
      if (signo && previo && signo !== previo) cambios++;
      if (signo) previo = signo;
    }
    return cambios;
  }
  cota(p: Polinomio): Racional {
    let m = 0n;
    for (let i = 0; i < p.length - 1; i++) {
      const q = this.r.cociente(p[i], p[p.length - 1]), n = q.n < 0n ? -q.n : q.n;
      const techo = n / q.d + 1n;
      if (techo > m) m = techo;
    }
    return this.r.racional(m + 1n);
  }
  /** Todos los ceros reales distintos, ordenados, en intervalos (a,b]. */
  raices(p: Polinomio): readonly Algebraico[] {
    if (!p.length) throw new FalloProveedor("entrada-invalida", "el polinomio cero tiene infinitos ceros");
    if (p.length === 1) return [];
    const f = this.libre(p), cadena = this.sturm(f), c = this.cota(f);
    const pila = [{ a: negado(c), b: c, va: this.variaciones(cadena, negado(c)), vb: this.variaciones(cadena, c) }];
    const salida: Algebraico[] = [];
    this.r.reservar(1);
    while (pila.length) {
      this.r.paso();
      const { a, b, va, vb } = pila.pop()!;
      if (va === vb) continue;
      if (va - vb === 1) { this.r.reservar(1); salida.push({ polinomio: f, a, b }); continue; }
      const medio = this.r.cociente(this.r.suma(a, b), { n: 2n, d: 1n }), vm = this.variaciones(cadena, medio);
      this.r.reservar(2);
      pila.push({ a: medio, b, va: vm, vb }, { a, b: medio, va, vb: vm });
    }
    return salida;
  }
}
