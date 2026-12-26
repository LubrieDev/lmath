// Demuestra que un polinomio irreducible de grado primo no se resuelve con radicales.
//
// Galois: si se resuelve, ninguna permutación de sus raíces, salvo la identidad, deja fijas dos o más, y las
// demás se mueven en ciclos iguales. Los grados de sus factores módulo un primo son los ciclos de una de ellas.

type Mod = number[];
const PRIMOS = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43];
const recorta = (p: Mod): Mod => { let n = p.length; while (n && !p[n - 1]) n--; return p.slice(0, n); };
const inverso = (a: number, q: number): number => { let r = 1; for (let e = q - 2, b = a % q; e; e >>= 1, b = (b * b) % q) if (e & 1) r = (r * b) % q; return r; };
function resto(a: Mod, b: Mod, q: number): Mod {
  const r = [...a], g = b.length - 1, i = inverso(b[g], q);
  for (let k = r.length - 1; k >= g; k--) { const c = (r[k] * i) % q; if (c) for (let j = 0; j <= g; j++) r[k - g + j] = (r[k - g + j] + (q - c) * b[j]) % q; }
  return recorta(r.slice(0, Math.max(g, 0)));
}
const mcd = (a: Mod, b: Mod, q: number): Mod => (b.length ? mcd(b, resto(a, b, q), q) : a);
function por(a: Mod, b: Mod, m: Mod, q: number): Mod {
  const r = Array<number>(Math.max(0, a.length + b.length - 1)).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => { r[i + j] = (r[i + j] + x * y) % q; }));
  return resto(r, m, q);
}
function entre(a: Mod, b: Mod, q: number): Mod {
  const r = [...a], g = b.length - 1, i = inverso(b[g], q), c: Mod = [];
  for (let k = r.length - 1; k >= g; k--) { c[k - g] = (r[k] * i) % q; for (let j = 0; j <= g; j++) r[k - g + j] = (r[k - g + j] + (q - c[k - g]) * b[j]) % q; }
  return recorta(c);
}
/** Cuántos factores hay de cada grado; `null` si `q` no sirve porque hay repetidos o baja el grado. */
function ciclos(cs: readonly bigint[], q: number): number[] | null {
  let p = recorta(cs.map((c) => Number(((c % BigInt(q)) + BigInt(q)) % BigInt(q))));
  if (p.length !== cs.length) return null;
  const derivada = recorta(p.slice(1).map((c, i) => (c * (i + 1)) % q));
  if (!derivada.length || mcd(p, derivada, q).length > 1) return null;
  const sale: number[] = [];
  let x: Mod = resto([0, 1], p, q);
  for (let d = 1; p.length > 1; d++) {
    let y: Mod = [1];
    for (let i = 0; i < q; i++) y = por(y, x, p, q);
    x = y;
    const z = Array.from({ length: Math.max(x.length, 2) }, (_, i) => x[i] ?? 0);
    z[1] = (z[1] + q - 1) % q;
    const g = mcd(p, recorta(z), q);
    if (g.length > 1) { for (let i = 0; i < (g.length - 1) / d; i++) sale.push(d); p = entre(p, g, q); if (p.length > 1) x = resto(x, p, q); }
    if (2 * (d + 1) > p.length - 1 && p.length > 1) { sale.push(p.length - 1); break; }
  }
  return sale;
}
/** `cs`: coeficientes enteros, del término suelto al principal, de un polinomio irreducible. */
export function noResoluble(cs: readonly bigint[]): boolean {
  const n = cs.length - 1;
  if (![5, 7, 11, 13].includes(n)) return false;
  return PRIMOS.some((q) => {
    const ds = ciclos(cs, q);
    if (!ds || ds.every((d) => d === 1) || ds.length === 1) return false;
    const movidos = ds.filter((d) => d > 1);
    return ds.length - movidos.length !== 1 || movidos.some((d) => d !== movidos[0]);
  });
}
