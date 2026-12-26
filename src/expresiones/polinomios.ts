import { type Racional, CERO, UNO, cociente, esCero, negado, producto, rac, suma } from "../math/racional";
import { factorizarRacional } from "../CAS/api";

export interface Termino { readonly e: readonly number[]; readonly c: Racional }
/** Términos en orden lexicográfico decreciente, sin coeficientes nulos. */
export type Poli = readonly Termino[];
export interface Factor { readonly p: Poli; readonly k: number }
export interface Factorizacion { readonly contenido: Racional; readonly factores: readonly Factor[]; readonly completa: boolean }

export class LimitePolinomios extends Error {}

const compara = (a: readonly number[], b: readonly number[]): number => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i];
  return 0;
};
const abs = (n: bigint): bigint => (n < 0n ? -n : n);
const mcdEntero = (a: bigint, b: bigint): bigint => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };

const INTENTOS_ESPECIALIZAR = 24;
const ESPECIALIZACIONES = 4;
const TERMINOS = 400;
const BITS = 1n << 2048n;

/** ℚ[x₁…xₙ] con un contador de operaciones: el límite no depende de la velocidad del equipo. */
const FACTORIZADOS = new Map<string, { readonly f: Factorizacion; readonly pasos: number }>();

export class Anillo {
  private pasos = 0;
  constructor(readonly n: number, private readonly tope = 400_000) {}

  gastar(k: number): void { if ((this.pasos += k) > this.tope) throw new LimitePolinomios(); }

  normal(ts: Iterable<Termino>): Poli {
    const m = new Map<string, Termino>();
    let k = 0;
    for (const t of ts) {
      k++;
      const clave = t.e.join(), v = m.get(clave), c = v ? suma(v.c, t.c) : t.c;
      if (esCero(c)) m.delete(clave); else m.set(clave, { e: t.e, c });
    }
    this.gastar(k + 1);
    if (m.size > TERMINOS) throw new LimitePolinomios();
    return [...m.values()].sort((a, b) => compara(a.e, b.e));
  }
  constante(c: Racional): Poli { return esCero(c) ? [] : [{ e: this.cero(), c }]; }
  variable(i: number, k = 1): Poli { return [{ e: this.cero().map((_, j) => (j === i ? k : 0)), c: UNO }]; }
  uno(): Poli { return this.constante(UNO); }
  private cero(): number[] { return new Array<number>(this.n).fill(0); }

  /** Las dos vienen ordenadas: basta con intercalarlas. */
  suma(a: Poli, b: Poli): Poli {
    this.gastar(a.length + b.length + 1);
    const r: Termino[] = [];
    let i = 0, j = 0;
    while (i < a.length && j < b.length) {
      const k = compara(a[i].e, b[j].e);
      if (k < 0) r.push(a[i++]);
      else if (k > 0) r.push(b[j++]);
      else { const c = suma(a[i].c, b[j].c); if (!esCero(c)) r.push({ e: a[i].e, c }); i++; j++; }
    }
    while (i < a.length) r.push(a[i++]);
    while (j < b.length) r.push(b[j++]);
    if (r.length > TERMINOS) throw new LimitePolinomios();
    return r;
  }
  escala(a: Poli, k: Racional): Poli { return esCero(k) ? [] : a.map((t) => ({ e: t.e, c: producto(t.c, k) })); }
  resta(a: Poli, b: Poli): Poli { return this.suma(a, this.escala(b, negado(UNO))); }
  producto(a: Poli, b: Poli): Poli {
    this.gastar(a.length * b.length);
    const ts: Termino[] = [];
    for (const s of a) for (const t of b) {
      const c = producto(s.c, t.c);
      if (abs(c.n) > BITS || c.d > BITS) throw new LimitePolinomios();
      ts.push({ e: s.e.map((x, i) => x + t.e[i]), c });
    }
    // Multiplicar por un solo término conserva el orden y no junta nada.
    if (a.length === 1 || b.length === 1) { this.gastar(ts.length + 1); return ts; }
    return this.normal(ts);
  }
  potencia(a: Poli, k: number): Poli {
    let r = this.uno();
    for (let i = 0; i < k; i++) r = this.producto(r, a);
    return r;
  }
  igual(a: Poli, b: Poli): boolean {
    return a.length === b.length && a.every((t, i) => t.c.n === b[i].c.n && t.c.d === b[i].c.d && compara(t.e, b[i].e) === 0);
  }
  grado(a: Poli, i: number): number { return a.reduce((g, t) => Math.max(g, t.e[i]), a.length ? 0 : -1); }
  esConstante(a: Poli): boolean { return a.every((t) => t.e.every((x) => x === 0)); }
  valorConstante(a: Poli): Racional | null { return a.length === 0 ? CERO : this.esConstante(a) ? a[0].c : null; }

  /** `a / b` si divide exacto; `null` si no. */
  divide(a: Poli, b: Poli): Poli | null {
    if (b.length === 0) return null;
    const coc: Termino[] = [];
    let r = a;
    while (r.length) {
      const e = r[0].e.map((x, i) => x - b[0].e[i]);
      if (e.some((x) => x < 0)) return null;
      const t: Termino = { e, c: cociente(r[0].c, b[0].c) };
      coc.push(t);
      r = this.resta(r, this.producto([t], b));
    }
    return this.normal(coc);
  }

  /** Coeficientes respecto de la variable `i`, de menor a mayor grado. */
  coeficientes(a: Poli, i: number): Poli[] {
    const cs: Termino[][] = Array.from({ length: this.grado(a, i) + 1 }, () => []);
    for (const t of a) cs[t.e[i]].push({ e: t.e.map((x, j) => (j === i ? 0 : x)), c: t.c });
    return cs.map((ts) => this.normal(ts));
  }
  desdeCoeficientes(cs: readonly Poli[], i: number): Poli {
    return this.normal(cs.flatMap((c, k) => c.map((t) => ({ e: t.e.map((x, j) => (j === i ? k : x)), c: t.c }))));
  }
  derivada(a: Poli, i: number): Poli {
    return this.normal(a.flatMap((t) => (t.e[i] ? [{ e: t.e.map((x, j) => (j === i ? x - 1 : x)), c: producto(t.c, rac(BigInt(t.e[i]))) }] : [])));
  }

  /** Coeficientes enteros sin factor común y con el primero positivo. */
  primitivo(a: Poli): { contenido: Racional; p: Poli } {
    if (!a.length) return { contenido: CERO, p: a };
    let d = 1n, g = 0n;
    for (const t of a) d = (d * t.c.d) / mcdEntero(d, t.c.d);
    for (const t of a) g = mcdEntero(g, (t.c.n * d) / t.c.d);
    if (a[0].c.n < 0n) g = -g;
    const contenido = rac(g, d);
    return { contenido, p: this.escala(a, cociente(UNO, contenido)) };
  }

  private mcdDe(ps: readonly Poli[]): Poli {
    let g: Poli = [];
    for (const p of ps) { g = this.mcd(g, p); if (g.length && this.esConstante(g)) break; }
    return g;
  }

  mcd(a: Poli, b: Poli): Poli {
    if (!a.length) return this.primitivo(b).p;
    if (!b.length) return this.primitivo(a).p;
    if (this.esConstante(a) || this.esConstante(b)) return this.uno();
    let i = 0;
    while (this.grado(a, i) === 0 && this.grado(b, i) === 0) i++;
    if (this.grado(a, i) === 0) return this.mcdDe([a, ...this.coeficientes(b, i)]);
    if (this.grado(b, i) === 0) return this.mcdDe([b, ...this.coeficientes(a, i)]);
    const sin = (p: Poli): { cont: Poli; prim: Poli } => {
      const cont = this.mcdDe(this.coeficientes(p, i));
      return { cont, prim: this.primitivo(this.divide(p, cont)!).p };
    };
    const A = sin(a), B = sin(b), cont = this.mcd(A.cont, B.cont);
    if (this.primosAlEspecializar(A.prim, B.prim, i)) return this.primitivo(cont).p;
    let [u, v] = this.grado(A.prim, i) >= this.grado(B.prim, i) ? [A.prim, B.prim] : [B.prim, A.prim];
    while (this.grado(v, i) > 0) {
      const r = this.pseudoResto(u, v, i);
      u = v;
      v = r.length && this.grado(r, i) > 0 ? sin(r).prim : r;
    }
    return this.primitivo(v.length ? cont : this.producto(cont, u)).p;
  }

  /** Un factor común en `i` seguiría siéndolo al dar valores a las demás letras, si `a` conserva su grado. */
  private primosAlEspecializar(a: Poli, b: Poli, i: number): boolean {
    if (this.presentes(a).length + this.presentes(b).length <= 2) return false;
    for (const base of [2, 5, -7]) {
      const en = (p: Poli): Poli => this.normal(p.map((t) => ({
        e: t.e.map((x, w) => (w === i ? x : 0)), c: t.e.reduce((c, x, w) => (w === i || x === 0 ? c : producto(c, rac(BigInt(base + 3 * w) ** BigInt(x)))), t.c),
      })));
      let u = en(a), v = en(b);
      if (this.grado(u, i) !== this.grado(a, i)) continue;
      while (v.length && this.grado(v, i) > 0) [u, v] = [v, this.primitivo(this.resto(u, v, i)).p];
      if (v.length) return true;
    }
    return false;
  }

  private pseudoResto(a: Poli, b: Poli, i: number): Poli {
    const n = this.grado(b, i), guia = this.coeficientes(b, i)[n];
    let r = a;
    while (r.length && this.grado(r, i) >= n) {
      const m = this.grado(r, i), cabeza = this.coeficientes(r, i)[m];
      r = this.resta(this.producto(r, guia), this.producto(this.producto(b, cabeza), this.variable(i, m - n)));
    }
    return r;
  }

  /** Potencia a potencia (Yun), respecto de `i`; `a` no tiene factores sin `i`. */
  private libresDeCuadrados(a: Poli, i: number): Factor[] {
    const sale: Factor[] = [];
    let c = this.mcd(a, this.derivada(a, i)), w = this.divide(a, c)!, k = 1;
    while (this.grado(w, i) > 0) {
      const y = this.mcd(w, c), z = this.divide(w, y)!;
      if (this.grado(z, i) > 0) sale.push({ p: this.primitivo(z).p, k });
      w = y; c = this.divide(c, y)!; k++;
    }
    return sale;
  }

  factorizar(a: Poli): Factorizacion {
    const id = `${this.n}|${a.map((t) => `${t.c.n}/${t.c.d}:${t.e.map((x, i) => (x ? `${i}^${x},` : "")).join("")}`).join("+")}`, ya = FACTORIZADOS.get(id);
    // Un acierto cuesta los mismos pasos que calcularlo: el resultado no depende de lo que se hizo antes.
    if (ya) { this.gastar(ya.pasos); return ya.f; }
    const antes = this.pasos, f = this.factorizarDeNuevo(a);
    if (FACTORIZADOS.size >= 2000) FACTORIZADOS.clear();
    FACTORIZADOS.set(id, { f, pasos: this.pasos - antes });
    return f;
  }
  private factorizarDeNuevo(a: Poli): Factorizacion {
    const { contenido, p } = this.primitivo(a);
    if (!a.length) return { contenido, factores: [], completa: true };
    const juntos: Factor[] = [];
    let completa = true;
    const anotar = (q: Poli, k: number): void => {
      const j = juntos.findIndex((f) => this.igual(f.p, q));
      if (j < 0) juntos.push({ p: q, k }); else juntos[j] = { p: q, k: juntos[j].k + k };
    };
    const partir = (q: Poli, k: number): void => {
      if (this.esConstante(q)) return;
      const i = this.principal(q), cont = this.mcdDe(this.coeficientes(q, i));
      if (!this.esConstante(cont)) { partir(cont, k); partir(this.primitivo(this.divide(q, cont)!).p, k); return; }
      for (const f of this.libresDeCuadrados(q, i)) {
        const r = this.irreducibles(f.p, i);
        completa &&= r.completa;
        for (const g of r.ps) anotar(g, k * f.k);
      }
    };
    partir(p, 1);
    let resto = p;
    for (const f of juntos) for (let j = 0; j < f.k; j++) resto = this.divide(resto, f.p)!;
    return { contenido: producto(contenido, this.valorConstante(resto)!), factores: juntos, completa };
  }

  private principal(q: Poli): number {
    let i = -1, g = Infinity;
    for (let j = 0; j < this.n; j++) { const d = this.grado(q, j); if (d > 0 && d < g) { g = d; i = j; } }
    return i;
  }
  private presentes(q: Poli): number[] { return Array.from({ length: this.n }, (_, i) => i).filter((i) => this.grado(q, i) > 0); }

  private irreducibles(q: Poli, i: number): { ps: Poli[]; completa: boolean } {
    if (this.grado(q, i) === 1) return { ps: [q], completa: true };
    const vs = this.presentes(q);
    if (vs.length === 1) {
      const r = this.unaVariable(q, i);
      return r ? { ps: r, completa: true } : { ps: [q], completa: false };
    }
    const total = q[0].e.reduce((s, x) => s + x, 0), j = vs[vs.length - 1];
    if (q.every((t) => t.e.reduce((s, x) => s + x, 0) === total)) {
      const plano = this.normal(q.map((t) => ({ e: t.e.map((x, k) => (k === j ? 0 : x)), c: t.c }))), f = this.factorizar(plano);
      return { completa: f.completa, ps: f.factores.flatMap((g) => {
        const m = Math.max(...g.p.map((t) => t.e.reduce((s, x) => s + x, 0)));
        const lleno = this.normal(g.p.map((t) => ({ e: t.e.map((x, k) => (k === j ? m - t.e.reduce((s, y) => s + y, 0) : x)), c: t.c })));
        return Array.from({ length: g.k }, () => lleno);
      }) };
    }
    if (vs.some((v) => this.irreducibleAlEspecializar(q, v, vs))) return { ps: [q], completa: true };
    return this.porElevacion(q, vs);
  }

  private unaVariable(q: Poli, i: number): Poli[] | null {
    const cs = Array.from({ length: this.grado(q, i) + 1 }, () => CERO);
    for (const t of q) cs[t.e[i]] = t.c;
    const f = factorizarRacional(cs, { presupuesto: { grado: 96, operaciones: 1_500_000, celdas: 1_500_000, milisegundos: 10_000 } });
    if (f.estado !== "calculado") return null;
    return f.valor.factores.flatMap(({ factor, multiplicidad }) => {
      const p = this.primitivo(this.normal(factor.map((c, k) => ({ e: this.cero().map((_, j) => (j === i ? k : 0)), c })))).p;
      return Array.from({ length: multiplicidad }, () => p);
    });
  }

  /** Si al dar números a las demás letras queda irreducible y del mismo grado, ya lo era. */
  private irreducibleAlEspecializar(q: Poli, v: number, vs: readonly number[]): boolean {
    if (!this.esConstante(this.mcdDe(this.coeficientes(q, v)))) return false;
    for (const base of [1n, 2n, 3n, 5n]) {
      const p = this.normal(q.map((t) => {
        let c = t.c;
        vs.forEach((w, k) => { if (w !== v) c = producto(c, rac((base + 2n * BigInt(k)) ** BigInt(t.e[w]))); });
        return { e: t.e.map((x, j) => (j === v ? x : 0)), c };
      }));
      if (this.grado(p, v) !== this.grado(q, v)) continue;
      if (this.unaVariable(p, v)?.length === 1) return true;
    }
    return false;
  }

  /** Cada letra distinta de `v` pasa a ser ella misma más `giro·v` más `centro`. */
  private mover(q: Poli, v: number, giro: readonly number[], centro: readonly number[]): Poli {
    const potencias = giro.map((g, w) => {
      const base = w === v ? this.variable(v) : this.normal([...this.variable(w), ...this.escala(this.variable(v), rac(BigInt(g))), ...this.constante(rac(BigInt(centro[w])))]);
      const sale: Poli[] = [this.uno()];
      for (let k = 1; k <= this.grado(q, w); k++) sale.push(this.producto(sale[k - 1], base));
      return sale;
    });
    return this.normal(q.flatMap((t) => t.e.reduce<Poli>((a, k, w) => (k === 0 ? a : this.producto(a, potencias[w][k])), this.constante(t.c))));
  }

  /**
   * Elevación de Hensel: se dan valores a todas las letras menos una, se factoriza ahí y los factores se
   * reconstruyen grado a grado. Todo factor verdadero es el producto de algunos de los reconstruidos.
   */
  private porElevacion(q: Poli, vs: readonly number[]): { ps: Poli[]; completa: boolean } {
    const grado = (p: Poli): number => p.reduce((g, t) => Math.max(g, t.e.reduce((s, x) => s + x, 0)), 0);
    const total = grado(q);
    const v = vs.find((w) => this.grado(q, w) === total) ?? vs[0];
    let mejor: { g: Poli; piezas: Poli[]; giro: number[]; centro: number[] } | null = null;
    for (let n = 0, validos = 0; n < INTENTOS_ESPECIALIZAR && validos < ESPECIALIZACIONES; n++) {
      const giro = this.cero().map((_, w) => (w !== v && vs.includes(w) ? (this.grado(q, v) === total && n < 6 ? 0 : 1 + ((n + w) % 5)) : 0));
      const centro = this.cero().map((_, w) => (w !== v && vs.includes(w) ? ((n * (w + 2)) % 9) - 4 : 0));
      const g = this.mover(q, v, giro, centro);
      if (this.grado(g, v) !== total) continue;
      const piezas = this.unaVariable(this.normal(g.filter((t) => t.e.every((x, w) => w === v || x === 0))), v);
      if (!piezas || piezas.some((p, i) => piezas.some((o, j) => j < i && this.igual(o, p)))) continue;
      validos++;
      if (piezas.length === 1) return { ps: [q], completa: true };
      if (!mejor || piezas.length < mejor.piezas.length) mejor = { g, piezas, giro, centro };
    }
    if (!mejor) return { ps: [q], completa: false };
    const { giro, centro } = mejor, fuera = (t: Termino): number => t.e.reduce((s, x, w) => (w === v ? s : s + x), 0);
    const guia = mejor.g.find((t) => t.e[v] === total)!.c, g = this.escala(mejor.g, cociente(UNO, guia));
    const hasta = g.reduce((m, t) => Math.max(m, fuera(t)), 0), recorta = (p: Poli, n: number): Poli => p.filter((t) => fuera(t) <= n);
    const base = mejor.piezas.map((p) => this.escala(p, cociente(UNO, p[0].c)));
    const inversos = base.map((f, i) => this.inverso(this.resto(base.reduce<Poli>((a, o, j) => (j === i ? a : this.producto(a, o)), this.uno()), f, v), f, v));
    let elevados = base;
    for (let n = 1; n <= hasta; n++) {
      const error = this.resta(g, elevados.reduce<Poli>((a, f) => recorta(this.producto(a, f), n), this.uno())).filter((t) => fuera(t) === n);
      const porMonomio = new Map<string, Termino[]>();
      for (const t of error) { const clave = t.e.map((x, w) => (w === v ? 0 : x)).join(); porMonomio.set(clave, [...(porMonomio.get(clave) ?? []), t]); }
      const sumas = base.map((): Termino[] => []);
      for (const ts of porMonomio.values()) {
        const monomio = ts[0].e.map((x, w) => (w === v ? 0 : x)), e = ts.map((t) => ({ e: this.cero().map((_, w) => (w === v ? t.e[v] : 0)), c: t.c }));
        base.forEach((f, i) => { for (const t of this.resto(this.producto(e, inversos[i]), f, v)) sumas[i].push({ e: t.e.map((x, w) => x + monomio[w]), c: t.c }); });
      }
      elevados = elevados.map((f, i) => this.normal([...f, ...sumas[i]]));
    }
    const atras = giro.map((k) => -k), alCentro = centro.map((c) => -c), sale: Poli[] = [];
    let queda = q, quedan = elevados;
    const buscar = (desde: number, cuantos: number, elegidos: readonly number[]): readonly number[] | null => {
      if (cuantos === 0) {
        const cand = this.primitivo(this.mover(elegidos.reduce<Poli>((a, k) => recorta(this.producto(a, quedan[k]), hasta), this.uno()), v, atras, alCentro)).p;
        const c = grado(cand) < grado(queda) ? this.divide(queda, cand) : null;
        if (!c) return null;
        sale.push(cand); queda = this.primitivo(c).p;
        return elegidos;
      }
      for (let k = desde; k <= quedan.length - cuantos; k++) { const h = buscar(k + 1, cuantos - 1, [...elegidos, k]); if (h) return h; }
      return null;
    };
    for (let r = 1; quedan.length >= 2 * r;) {
      const usados = buscar(0, r, []);
      if (usados) quedan = quedan.filter((_, k) => !usados.includes(k)); else r++;
    }
    return { ps: [...sale, queda], completa: true };
  }

  private resto(a: Poli, f: Poli, v: number): Poli {
    let r = a;
    while (r.length && r[0].e[v] >= f[0].e[v]) r = this.resta(r, this.producto(f, [{ e: r[0].e.map((x, w) => x - f[0].e[w]), c: cociente(r[0].c, f[0].c) }]));
    return r;
  }

  /** Inverso de `a` módulo `f`, los dos en la sola letra `v` y sin factores comunes. */
  private inverso(a: Poli, f: Poli, v: number): Poli {
    let [r0, r1, s0, s1]: Poli[] = [f, a, [], this.uno()];
    while (!this.esConstante(r1)) {
      let r = r0, s = s0;
      while (r.length && r[0].e[v] >= r1[0].e[v]) {
        const t: Poli = [{ e: r[0].e.map((x, w) => x - r1[0].e[w]), c: cociente(r[0].c, r1[0].c) }];
        r = this.resta(r, this.producto(t, r1)); s = this.resta(s, this.producto(t, s1));
      }
      [r0, r1, s0, s1] = [r1, r, s1, s];
    }
    return this.resto(this.escala(s1, cociente(UNO, r1[0].c)), f, v);
  }
}
