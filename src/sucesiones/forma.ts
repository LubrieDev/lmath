import { parse, type FunctionNode, type MathNode, type OperatorNode, type SymbolNode } from "mathjs";
import { factor } from "../complejos/latex";
import { cocienteS, igualesS, productoS, raizS, sumaS, valor, type Surdo } from "../geometria/surdo";
import { deEntero, enteroDe, exacto, NADA, negarS, numeroS, pelar, potenciaS, restaS, simbolosDe, sustituir, texDe, UNIDAD } from "./exacto";

/** `p(n)·rⁿ`, con `p` de menor a mayor grado. */
export interface Sumando { readonly r: Surdo; readonly p: readonly Surdo[] }
/** Una suma de `p(n)·rⁿ` con razones distintas: progresiones, polinomios, Fibonacci… La vacía es cero. */
export type Forma = readonly Sumando[];

const GRADO_MAXIMO = 12, SUMANDOS_MAXIMOS = 6;
const recortar = (p: readonly Surdo[]): readonly Surdo[] => { let k = p.length; while (k > 0 && p[k - 1].length === 0) k--; return p.slice(0, k); };
export const sumaP = (a: readonly Surdo[], b: readonly Surdo[]): readonly Surdo[] => recortar(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => sumaS(a[i] ?? NADA, b[i] ?? NADA)));
export function productoP(a: readonly Surdo[], b: readonly Surdo[]): readonly Surdo[] {
  const r: Surdo[] = Array.from({ length: Math.max(0, a.length + b.length - 1) }, () => NADA);
  a.forEach((x, i) => b.forEach((y, j) => { r[i + j] = sumaS(r[i + j], productoS(x, y)); }));
  return recortar(r);
}
export const evaluarP = (p: readonly Surdo[], n: number): Surdo => p.reduceRight((s, c) => sumaS(productoS(s, deEntero(n)), c), NADA);

export const constante = (c: Surdo): Forma => c.length ? [{ r: UNIDAD, p: [c] }] : [];
export const polinomica = (p: readonly Surdo[]): Forma => recortar(p).length ? [{ r: UNIDAD, p: recortar(p) }] : [];
export const geometrica = (c: Surdo, r: Surdo): Forma => c.length && r.length ? [{ r, p: [c] }] : [];
const VARIABLE: Forma = polinomica([NADA, UNIDAD]);

export function sumaF(a: Forma, b: Forma): Forma {
  const r = [...a];
  for (const s of b) {
    const i = r.findIndex((t) => igualesS(t.r, s.r));
    if (i < 0) r.push(s); else r[i] = { r: s.r, p: sumaP(r[i].p, s.p) };
  }
  return r.filter((s) => s.p.length > 0);
}
export const productoF = (a: Forma, b: Forma): Forma => a.reduce<Forma>((s, x) => sumaF(s, b.map((y) => ({ r: productoS(x.r, y.r), p: productoP(x.p, y.p) }))), []);
export const restaF = (a: Forma, b: Forma): Forma => sumaF(a, productoF(constante(deEntero(-1)), b));

export function evaluarF(f: Forma, n: number): Surdo | null {
  let s = NADA;
  for (const { r, p } of f) { const k = potenciaS(r, n); if (!k) return null; s = sumaS(s, productoS(evaluarP(p, n), k)); }
  return s;
}
export const evaluarNum = (f: Forma, n: number): number =>
  f.reduce((s, { r, p }) => s + p.reduceRight((q, c) => q * n + numeroS(c), 0) * Math.pow(numeroS(r), n), 0);

/** `f(n + k)`. */
export function trasladar(f: Forma, k: number): Forma | null {
  const salida: Sumando[] = [];
  for (const { r, p } of f) {
    const e = potenciaS(r, k);
    if (!e) return null;
    const x = [deEntero(k), UNIDAD], q = p.reduceRight<readonly Surdo[]>((s, c) => sumaP(productoP(s, x), [c]), []);
    salida.push({ r, p: productoP(q, [e]) });
  }
  return salida.filter((s) => s.p.length > 0);
}

/** `an + b` con `a` y `b` enteros. */
function exponente(f: Forma): { a: number; b: number } | null {
  if (f.length === 0) return { a: 0, b: 0 };
  if (f.length > 1 || !igualesS(f[0].r, UNIDAD) || f[0].p.length > 2) return null;
  const b = enteroDe(f[0].p[0]), a = enteroDe(f[0].p[1] ?? NADA);
  return a === null || b === null ? null : { a, b };
}

export function formaDe(nodo: MathNode): Forma | null {
  const m = pelar(nodo);
  if (!simbolosDe(m).has("n")) { const c = exacto(m, new Map()); return c && constante(c); }
  if (m.type === "SymbolNode") return VARIABLE;
  if (m.type === "FunctionNode") {
    const f = m as FunctionNode;
    // cos(nπ) = (−1)ⁿ
    if (f.fn.name !== "cos") return null;
    const u = linealEnPi(f.args[0]) ? formaDe(sustituir(f.args[0], new Map([["pi", parse("1")]]))) : null, e = u && exponente(u);
    return e && [{ r: deEntero(e.a % 2 ? -1 : 1), p: [deEntero(e.b % 2 ? -1 : 1)] }];
  }
  if (m.type !== "OperatorNode") return null;
  const { op, args } = m as OperatorNode;
  if (op === "^") {
    const e = formaDe(args[1]), k = e && exponente(e);
    if (!k) return null;
    if (k.a !== 0) {
      const base = simbolosDe(args[0]).has("n") ? null : exacto(args[0], new Map());
      const r = base?.length ? potenciaS(base, k.a) : null, c = base?.length ? potenciaS(base, k.b) : null;
      return r && c && [{ r, p: [c] }];
    }
    const base = formaDe(args[0]);
    if (!base || k.b < 0 || k.b > GRADO_MAXIMO) return base && k.b < 0 ? inversa(potencia(base, -k.b)) : null;
    return potencia(base, k.b);
  }
  const v: Forma[] = [];
  for (const h of args) { const x = formaDe(h); if (!x) return null; v.push(x); }
  const [a, b] = v;
  if (args.length === 1) return op === "-" ? restaF([], a) : op === "+" ? a : null;
  const r = op === "+" ? v.reduce(sumaF) : op === "-" ? restaF(a, b) : op === "*" ? v.reduce(productoF) : op === "/" ? cociente(a, b) : null;
  return r && r.length <= SUMANDOS_MAXIMOS && r.every((s) => s.p.length <= GRADO_MAXIMO + 1) ? r : null;
}
function linealEnPi(n: MathNode): boolean {
  let veces = 0;
  n.traverse((h) => { if (h.type === "SymbolNode" && (h as SymbolNode).name === "pi") veces++; });
  const m = pelar(n) as OperatorNode;
  return veces === 1 && m.type === "OperatorNode" && m.op === "*";
}
function potencia(f: Forma, k: number): Forma { let r = constante(UNIDAD); for (let i = 0; i < k; i++) r = productoF(r, f); return r; }
function inversa(f: Forma): Forma | null {
  if (f.length !== 1 || f[0].p.length !== 1) return null;
  const r = cocienteS(UNIDAD, f[0].r), c = cocienteS(UNIDAD, f[0].p[0]);
  return r && c && [{ r, p: [c] }];
}
const cociente = (a: Forma, b: Forma): Forma | null => { const i = inversa(b); return i && productoF(a, i); };

/** El polinomio de grado menor que `v.length` que vale `v[i]` en `desde + i`. */
export function interpolar(v: readonly Surdo[], desde: number): readonly Surdo[] {
  const d = [...v];
  for (let k = 1; k < d.length; k++) for (let i = d.length - 1; i >= k; i--) d[i] = productoS(restaS(d[i], d[i - 1]), [{ r: 1n, c: { n: 1n, d: BigInt(k) } }]);
  return d.reduceRight<readonly Surdo[]>((s, c, i) => sumaP(productoP(s, [deEntero(-(desde + i)), UNIDAD]), [c]), []);
}

/** Lo que suma la forma de `desde` a `n`, si tiene fórmula de este mismo tipo. */
export function sumaParcial(f: Forma, desde: number): Forma | null {
  let s: Forma = [];
  for (const { r, p } of f) {
    if (igualesS(r, UNIDAD)) {
      let ac = NADA;
      s = sumaF(s, polinomica(interpolar(Array.from({ length: p.length + 1 }, (_, i) => (ac = sumaS(ac, evaluarP(p, desde + i)))), desde)));
    } else {
      if (p.length !== 1) return null;
      const den = cocienteS(p[0], restaS(r, UNIDAD)), ini = potenciaS(r, desde);
      if (!den || !ini) return null;
      s = sumaF(s, sumaF(geometrica(productoS(den, r), r), constante(negarS(productoS(den, ini)))));
    }
  }
  return s;
}

/** `aₙ = c₁aₙ₋₁ + c₂aₙ₋₂ + q(n)` resuelta desde `ini`, los términos que empiezan en `desde`. */
export function resolverLineal(coef: readonly Surdo[], q: readonly Surdo[], ini: readonly Surdo[], desde: number): Forma | null {
  if (coef.length === 1) {
    const [r] = coef;
    if (r.length === 0) return null;
    if (igualesS(r, UNIDAD)) {
      const v = [ini[0]];
      while (v.length < q.length + 1) v.push(sumaS(v[v.length - 1], evaluarP(q, desde + v.length)));
      return polinomica(interpolar(v, desde));
    }
    if (q.length > 1) return null;
    const fijo = q.length ? cocienteS(q[0], restaS(UNIDAD, r)) : NADA, k = potenciaS(r, -desde);
    return fijo && k && sumaF(constante(fijo), geometrica(productoS(restaS(ini[0], fijo), k), r));
  }
  if (coef.length !== 2 || q.length > 1) return null;
  const [p, s] = coef, resto = restaS(restaS(UNIDAD, p), s);
  if (q.length && resto.length === 0) return null;
  const fijo = q.length ? cocienteS(q[0], resto) : NADA;
  if (!fijo) return null;
  const [u, v] = ini.map((x) => restaS(x, fijo)), raices = raicesCaracteristicas(p, s);
  if (!raices) return null;
  const [r1, r2] = raices, e1 = potenciaS(r1, desde), e2 = potenciaS(r2, desde);
  if (!e1 || !e2) return null;
  if (igualesS(r1, r2)) {
    // u = (A + B·m)rᵐ, v = (A + B(m+1))rᵐ⁺¹
    const x = cocienteS(u, e1), y = cocienteS(v, productoS(e1, r1));
    if (!x || !y) return null;
    const b = restaS(y, x), a = restaS(x, productoS(b, deEntero(desde)));
    return sumaF(constante(fijo), [{ r: r1, p: sumaP([a], [NADA, b]) }].filter((t) => t.p.length));
  }
  const den = restaS(r2, r1), a = cocienteS(restaS(productoS(u, r2), v), productoS(den, e1)), b = cocienteS(restaS(v, productoS(u, r1)), productoS(den, e2));
  return a && b && sumaF(constante(fijo), sumaF(geometrica(a, r1), geometrica(b, r2)));
}
/** Las soluciones de `x² = px + s`, primero la mayor; `null` si no son reales y distintas de cero. */
export function raicesCaracteristicas(p: Surdo, s: Surdo): readonly [Surdo, Surdo] | null {
  const disc = sumaS(productoS(p, p), productoS(deEntero(4), s)), d = numeroS(disc) < 0 ? null : raizS(disc), medio = cocienteS(UNIDAD, deEntero(2))!;
  if (!d) return null;
  const r = [productoS(medio, sumaS(p, d)), productoS(medio, restaS(p, d))] as const;
  return r[0].length && r[1].length ? r : null;
}

const cs = (c: Surdo): string => texDe(valor(0, c));
export function polinomioLatex(p: readonly Surdo[], x = "n"): string {
  let s = "";
  for (let k = p.length - 1; k >= 0; k--) {
    if (!p[k].length) continue;
    const letra = k === 0 ? "" : k === 1 ? x : `${x}^{${k}}`, t = cs(p[k]), c = !letra ? t : t === "1" ? "" : t === "-1" ? "-" : factor(t);
    s += `${s === "" || c.startsWith("-") ? "" : "+"}${c}${letra}`;
  }
  return s || "0";
}
export const baseLatex = (r: Surdo): string => { const t = cs(r); return /^\d+$/.test(t) ? t : `\\left(${t}\\right)`; };
/** `3·2ⁿ⁻¹`: con el primer término a la vista. */
export function geometricaLatex(primero: Surdo, r: Surdo, desde: number): string {
  if (cs(r) === "-1") { const s = cs(desde % 2 ? negarS(primero) : primero); return `${s === "1" ? "" : s === "-1" ? "-" : `${factor(s)}\\cdot `}\\left(-1\\right)^{n}`; }
  const e = desde === 0 ? "n" : `n${desde > 0 ? "-" : "+"}${Math.abs(desde)}`, c = cs(primero), b = baseLatex(r);
  return c === "1" ? `${b}^{${e}}` : c === "-1" ? `-${b}^{${e}}` : `${factor(c)}\\cdot ${b}^{${e}}`;
}
export function formaLatex(f: Forma, desde: number): string {
  if (f.length === 1 && f[0].p.length === 1 && !igualesS(f[0].r, UNIDAD)) {
    const primero = evaluarF(f, desde);
    if (primero && cs(primero).length < 24) return geometricaLatex(primero, f[0].r, desde);
  }
  const orden = [...f].sort((a, b) => Number(igualesS(a.r, UNIDAD)) - Number(igualesS(b.r, UNIDAD)) || numeroS(b.r) - numeroS(a.r));
  const guia = ({ p }: Sumando): number => numeroS(p[p.length - 1]), positivo = orden.findIndex((s) => guia(s) > 0);
  if (positivo > 0) orden.unshift(...orden.splice(positivo, 1));
  return orden.reduce((s, { r, p }) => {
    if (igualesS(r, UNIDAD)) { const t = polinomioLatex(p); return `${s}${s && !t.startsWith("-") ? "+" : ""}${t}`; }
    const t = p.filter((c) => c.length).length > 1 ? `\\left(${polinomioLatex(p)}\\right)\\cdot ` : p.length > 1 ? `${polinomioLatex(p)}\\cdot ` : cs(p[0]) === "1" ? "" : cs(p[0]) === "-1" ? "-" : `${factor(cs(p[0]))}\\cdot `;
    return `${s}${s && !t.startsWith("-") ? "+" : ""}${t}${baseLatex(r)}^{n}`;
  }, "") || "0";
}
