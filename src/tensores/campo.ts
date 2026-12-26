import { type E, CER, UN, esNum, neg, num, prod } from "../expresiones/arbol";
import { type Escalares, FallaTensor } from "./escalares";

export interface Indice { readonly n: string; readonly arriba: boolean }
/** Las componentes van con el primer índice variando más despacio. */
export interface Campo { readonly indices: readonly Indice[]; readonly xs: readonly E[] }
const RANGO_MAXIMO = 6;

export function* todos(n: number, rango: number): Generator<number[]> {
  const v = new Array<number>(rango).fill(0);
  for (;;) { yield [...v]; let i = rango - 1; while (i >= 0 && ++v[i] === n) v[i--] = 0; if (i < 0) return; }
}
export const lugar = (n: number, v: readonly number[]): number => v.reduce((a, b) => a * n + b, 0);
export function hacer(n: number, indices: readonly Indice[], f: (v: number[]) => E): Campo {
  if (indices.length > RANGO_MAXIMO) throw new FallaTensor("indices");
  return { indices, xs: [...todos(n, indices.length)].map(f) };
}
export const escalar = (e: E): Campo => ({ indices: [], xs: [e] });

/** Todo lo que sale de una métrica, calculado la primera vez que se pide. */
export class Geometria {
  readonly n: number;
  private readonly guardado = new Map<string, Campo>();
  constructor(readonly K: Escalares, readonly g: readonly (readonly E[])[], readonly inversa: readonly (readonly E[])[], readonly det: E) { this.n = g.length; }

  static de(K: Escalares, g: readonly (readonly E[])[]): Geometria {
    const n = g.length, det = determinante(K, g);
    if (esNum(det, 0)) throw new FallaTensor("degenerada");
    K.suponer(g.flat(), [det]);
    const inversa = g.map((_, i) => g.map((__, j) => { const m = g.filter((___, a) => a !== j).map((f) => f.filter((___, b) => b !== i)), c = n === 1 ? UN : determinante(K, m); return esNum(c, 0) ? CER : K.norma(prod((i + j) % 2 ? neg(c) : c, inverso(det))); }));
    return new Geometria(K, g, inversa, det);
  }
  private una(clave: string, hacerla: () => Campo): Campo { let c = this.guardado.get(clave); if (!c) this.guardado.set(clave, c = hacerla()); return c; }
  private indices(posiciones: string): Indice[] { return [...posiciones].map((p, i) => ({ n: `#${i}`, arriba: p === "u" })); }
  de(c: Campo, ...v: number[]): E { return c.xs[lugar(this.n, v)]; }

  metrica(): Campo { return this.una("g", () => hacer(this.n, this.indices("dd"), ([i, j]) => this.g[i][j])); }
  contra(): Campo { return this.una("gi", () => hacer(this.n, this.indices("uu"), ([i, j]) => this.inversa[i][j])); }
  private dg(i: number, j: number, k: number): E { return this.de(this.una("dg", () => hacer(this.n, this.indices("ddd"), ([a, b, c]) => a > b ? CER : this.K.derivada(this.g[a][b], this.K.coords[c]))), Math.min(i, j), Math.max(i, j), k); }
  /** `Γ^k_{ij}` */
  christoffel(): Campo {
    return this.una("G", () => {
      const K = this.K, medio = this.K.leer("1/2"), xs = new Map<string, E>();
      return hacer(this.n, this.indices("udd"), ([k, i, j]) => {
        const id = [k, Math.min(i, j), Math.max(i, j)].join();
        let e = xs.get(id);
        if (!e) xs.set(id, e = K.suma(this.g.map((_, l) => esNum(this.inversa[k][l], 0) ? CER : K.por(medio, this.inversa[k][l], K.suma([this.dg(l, j, i), this.dg(l, i, j), neg(this.dg(i, j, l))])))));
        return e;
      });
    });
  }
  /** Los sumandos no nulos de una componente, para enseñarlos. */
  sumandosChristoffel(k: number, i: number, j: number): [E, E, E, E][] { return this.g.flatMap((_, l): [E, E, E, E][] => { const t: [E, E, E, E] = [this.inversa[k][l], this.dg(l, j, i), this.dg(l, i, j), this.dg(i, j, l)]; return esNum(t[0], 0) || t.slice(1).every((x) => esNum(x, 0)) ? [] : [t]; }); }

  /** `R^r_{smn} = ∂_mΓ^r_{ns} − ∂_nΓ^r_{ms} + Γ^r_{ml}Γ^l_{ns} − Γ^r_{nl}Γ^l_{ms}` */
  sumandosRiemann(r: number, s: number, m: number, n: number): E[] {
    const G = this.christoffel(), K = this.K, G3 = (a: number, b: number, c: number): E => this.de(G, a, b, c);
    const ts = [K.derivada(G3(r, n, s), K.coords[m]), neg(K.derivada(G3(r, m, s), K.coords[n]))];
    for (let l = 0; l < this.n; l++) ts.push(prod(G3(r, m, l), G3(l, n, s)), neg(prod(G3(r, n, l), G3(l, m, s))));
    return ts.filter((t) => !esNum(t, 0));
  }
  riemann(): Campo {
    return this.una("R4", () => {
      const xs = new Map<string, E>();
      return hacer(this.n, this.indices("uddd"), ([r, s, m, n]) => {
        if (m === n) return CER;
        const id = [r, s, Math.min(m, n), Math.max(m, n)].join();
        let e = xs.get(id);
        if (!e) xs.set(id, e = this.K.suma(this.sumandosRiemann(r, s, Math.min(m, n), Math.max(m, n))));
        return m < n ? e : this.K.norma(neg(e));
      });
    });
  }
  ricci(): Campo { return this.una("R2", () => { const R = this.riemann(); return hacer(this.n, this.indices("dd"), ([a, b]) => this.K.suma(this.g.map((_, r) => this.de(R, r, a, r, b)))); }); }
  escalar(): E { return this.una("R0", () => escalar(this.K.suma([...todos(this.n, 2)].map(([a, b]) => this.K.por(this.inversa[a][b], this.de(this.ricci(), a, b)))))).xs[0]; }
  einstein(): Campo { return this.una("E", () => { const R = this.ricci(), s = this.escalar(), m = num(-1, 2); return hacer(this.n, this.indices("dd"), ([a, b]) => this.K.suma([this.de(R, a, b), this.K.por(m, s, this.g[a][b])])); }); }
  weyl(): Campo {
    return this.una("C", () => {
      const n = this.n, K = this.K;
      if (n < 3) throw new FallaTensor("pocas", "3");
      const R4 = this.mover(this.riemann(), "dddd"), R2 = this.ricci(), s = this.escalar(), { g } = this, a = num(1, n - 2), b = num(1, (n - 1) * (n - 2)), r = (i: number, j: number): E => this.de(R2, i, j);
      return hacer(n, this.indices("dddd"), ([i, k, l, m]) => i === k || l === m ? CER : K.suma([
        this.de(R4, i, k, l, m),
        K.por(a, K.suma([K.por(r(i, m), g[k][l]), neg(K.por(r(i, l), g[k][m])), K.por(r(k, l), g[i][m]), neg(K.por(r(k, m), g[i][l]))])),
        K.por(b, s, K.suma([K.por(g[i][l], g[k][m]), neg(K.por(g[i][m], g[k][l]))])),
      ]));
    });
  }
  kretschmann(): E {
    return this.una("K", () => { const abajo = this.mover(this.riemann(), "dddd"), arriba = this.mover(this.riemann(), "uuuu"); return escalar(this.K.suma(abajo.xs.map((x, i) => this.K.por(x, arriba.xs[i])))); }).xs[0];
  }

  /** Sube y baja índices hasta dejarlos como dice `a`: `u` arriba y `d` abajo. */
  mover(c: Campo, a: string): Campo {
    return c.indices.reduce((x, ix, p) => {
      const arriba = a[p] === "u";
      if (ix.arriba === arriba) return x;
      const m = arriba ? this.inversa : this.g;
      return hacer(this.n, x.indices.map((y, q) => (q === p ? { ...y, arriba } : y)), (v) => this.K.suma(m[v[p]].map((k, l) => esNum(k, 0) ? CER : this.K.por(k, x.xs[lugar(this.n, v.map((y, q) => (q === p ? l : y)))]))));
    }, c);
  }
  /** `∇_n`: el índice nuevo va delante. */
  covariante(c: Campo, n: string): Campo {
    const G = this.christoffel(), K = this.K;
    return hacer(this.n, [{ n, arriba: false }, ...c.indices], ([k, ...v]) => K.suma([
      K.derivada(c.xs[lugar(this.n, v)], K.coords[k]),
      ...c.indices.flatMap((ix, p) => this.g.map((_, l) => {
        const x = c.xs[lugar(this.n, v.map((y, q) => (q === p ? l : y)))], y = ix.arriba ? this.de(G, v[p], k, l) : this.de(G, l, k, v[p]);
        return ix.arriba ? K.por(y, x) : neg(K.por(y, x));
      })),
    ]));
  }
}
export function parcial(K: Escalares, c: Campo, n: string): Campo {
  const d = K.coords.length;
  return hacer(d, [{ n, arriba: false }, ...c.indices], ([k, ...v]) => K.derivada(c.xs[lugar(d, v)], K.coords[k]));
}
const inverso = (e: E): E => ({ t: "pot", b: e, e: num(-1) });
export function determinante(K: Escalares, m: readonly (readonly E[])[]): E {
  if (m.length === 1) return K.norma(m[0][0]);
  return K.suma(m[0].map((x, j) => esNum(x, 0) ? CER : K.por(num(j % 2 ? -1 : 1), x, determinante(K, m.slice(1).map((f) => f.filter((_, k) => k !== j))))));
}

/** Producto con el convenio de suma: lo que se repite, una vez arriba y otra abajo, se suma. */
export function producto(K: Escalares, a: Campo, b: Campo): Campo {
  const n = K.coords.length, comunes = b.indices.filter((x) => a.indices.some((y) => y.n === x.n)).map((x) => x.n), deA = a.indices.filter((x) => !comunes.includes(x.n)), deB = b.indices.filter((x) => !comunes.includes(x.n));
  for (const c of comunes) if (a.indices.find((x) => x.n === c)!.arriba === b.indices.find((x) => x.n === c)!.arriba) throw new FallaTensor("repetido", c);
  const indices = [...deA, ...deB];
  return hacer(n, indices, (v) => {
    const valor = new Map(indices.map((x, i) => [x.n, v[i]])), ts: E[] = [];
    for (const s of todos(n, comunes.length)) {
      comunes.forEach((c, i) => valor.set(c, s[i]));
      const x = a.xs[lugar(n, a.indices.map((i) => valor.get(i.n)!))], y = b.xs[lugar(n, b.indices.map((i) => valor.get(i.n)!))];
      if (!esNum(x, 0) && !esNum(y, 0)) ts.push(K.por(x, y));
    }
    return K.suma(ts);
  });
}
/** Suma los índices repetidos dentro de un mismo tensor. */
export function contraer(K: Escalares, c: Campo): Campo {
  const n = K.coords.length, i = c.indices.findIndex((x, p) => c.indices.some((y, q) => q > p && y.n === x.n));
  if (i < 0) return c;
  const iguales = c.indices.flatMap((x, p) => (x.n === c.indices[i].n ? [p] : []));
  if (iguales.length > 2 || c.indices[iguales[0]].arriba === c.indices[iguales[1]].arriba) throw new FallaTensor("repetido", c.indices[i].n);
  const [p, q] = iguales, indices = c.indices.filter((_, k) => k !== p && k !== q);
  return contraer(K, hacer(n, indices, (v) => K.suma(K.coords.map((_, l) => { const w = [...v]; w.splice(p, 0, l); w.splice(q, 0, l); return c.xs[lugar(n, w)]; }))));
}
/** Las componentes puestas en el orden de `como`; los dos tienen que tener los mismos índices libres. */
export function reordenar(n: number, c: Campo, como: readonly Indice[]): Campo {
  if (c.indices.length !== como.length) throw new FallaTensor("libres");
  const sitio = c.indices.map((x) => { const i = como.findIndex((y) => y.n === x.n && y.arriba === x.arriba); if (i < 0) throw new FallaTensor("libres", x.n); return i; });
  return hacer(n, como, (v) => c.xs[lugar(n, sitio.map((s) => v[s]))]);
}
export function sumar(K: Escalares, cs: readonly Campo[]): Campo {
  const n = K.coords.length, ys = cs.map((c) => reordenar(n, c, cs[0].indices));
  return { indices: cs[0].indices, xs: cs[0].xs.map((_, i) => K.suma(ys.map((y) => y.xs[i]))) };
}
