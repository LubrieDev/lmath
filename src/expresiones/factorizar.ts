// Factorizar como lo haría un libro. Qué factores hay lo decide `Anillo.factorizar`; aquí se busca el
// método con el que se llega a ellos, para poder contarlo.

import { CERO, type Racional, UNO, cociente, esCero, producto, rac } from "../math/racional";
import { type E, type Leida, UN, clave, contiene, div, leer, letrasDe, menos, num, pot, prod, raiz, recorrer, sim, sum } from "./arbol";
import { ceros, simple } from "./ceros";
import { condicionesDe, hechosDe } from "./condicionesEscritas";
import { Cuerpo } from "./cuerpo";
import { latex } from "./escribir";
import { intentar, ordenar } from "./formas";
import { type PasoE, type ReglaAlgebra, hay } from "./pasos";
import type { Poli, Termino } from "./polinomios";
import { type Nota, type Transformada, comprobada } from "./simplificar";

interface Pieza { readonly p: Poli; readonly k: number }
interface Partida { readonly regla: ReglaAlgebra; readonly nuevas: readonly Pieza[]; readonly antes?: readonly E[]; readonly dato?: string }

const cruda = (b: E, k: number): E => ({ t: "pot", b, e: num(k) });
const crudaSuma = (...xs: E[]): E => ({ t: "sum", xs });
const abs = (n: bigint): bigint => (n < 0n ? -n : n);
export function raizEntera(n: bigint, k: number): bigint | null {
  if (n < 0n) { const r = k % 2 ? raizEntera(-n, k) : null; return r === null ? null : -r; }
  let r = BigInt(Math.round(Number(n) ** (1 / k)));
  while (r ** BigInt(k) > n) r--;
  while ((r + 1n) ** BigInt(k) <= n) r++;
  return r ** BigInt(k) === n ? r : null;
}
const mcd = (a: bigint, b: bigint): bigint => (b ? mcd(b, a % b) : abs(a));

/** `t = r^k`, con `r` un solo término. */
function raizTermino(t: Termino, k: number): Poli | null {
  const c = t.c.d === 1n ? raizEntera(t.c.n, k) : null;
  return c === null || t.e.some((x) => x % k) ? null : [{ e: t.e.map((x) => x / k), c: rac(c) }];
}
/** `α·u² + β·uv + γ·v²`, con `u` y `v` de un solo término sin coeficiente. */
export function comoTrinomio(p: Poli): { a: bigint; b: bigint; c: bigint; u: Poli; v: Poli } | null {
  if (p.length !== 3 || p.some((t) => t.c.d !== 1n)) return null;
  for (const [i, j, k] of [[0, 1, 2], [0, 2, 1], [1, 0, 2]]) {
    const [x, y, z] = [p[i], p[j], p[k]];
    if (!x.e.every((e, m) => e + z.e[m] === 2 * y.e[m] && e % 2 === 0 && z.e[m] % 2 === 0)) continue;
    const mitad = (t: Termino): Poli => [{ e: t.e.map((e) => e / 2), c: UNO }];
    return { a: x.c.n, b: y.c.n, c: z.c.n, u: mitad(x), v: mitad(z) };
  }
  return null;
}

function partir(C: Cuerpo, p: Poli): Partida | null {
  const { A } = C, e = (q: Poli): E => C.arbolPoli(q), une = (...qs: Poli[]): Pieza[] => qs.map((q) => ({ p: q, k: 1 }));
  if (p.length < 2) return null;
  const comun = p[0].e.map((_, i) => Math.min(...p.map((t) => t.e[i])));
  if (comun.some((k) => k)) {
    const m: Poli = [{ e: comun, c: UNO }];
    return { regla: "factorComun", nuevas: une(m, A.divide(p, m)!) };
  }
  const { factores } = A.factorizar(p);
  if (factores.length === 1 && factores[0].k === 1) return null;
  if (p.length === 2) {
    const [x, y] = p[0].c.n > 0n ? p : [p[1], p[0]], neg = { e: y.e, c: rac(-y.c.n, y.c.d) };
    const a = raizTermino(x, 2), b = raizTermino(neg, 2);
    if (a && b) return { regla: "diferenciaCuadrados", antes: [crudaSuma(cruda(e(a), 2), prod(num(-1), cruda(e(b), 2)))], nuevas: une(A.resta(a, b), A.suma(a, b)) };
    const c = raizTermino(x, 3), d = raizTermino(y, 3);
    if (c && d) {
      const resta = d[0].c.n < 0n, q = A.suma(A.resta(A.potencia(c, 2), A.producto(c, d)), A.potencia(d, 2));
      const valor = cruda(e(A.escala(d, rac(resta ? -1n : 1n))), 3);
      return { regla: resta ? "diferenciaCubos" : "sumaCubos", antes: [crudaSuma(cruda(e(c), 3), resta ? prod(num(-1), valor) : valor)], nuevas: une(A.suma(c, d), q) };
    }
  }
  const t = comoTrinomio(p);
  if (t) {
    const s = raizEntera(t.b * t.b - 4n * t.a * t.c, 2), k = (x: bigint, q: Poli): Poli => A.escala(q, rac(x));
    const ra = raizEntera(t.a, 2), rc = raizEntera(t.c, 2);
    if (s === 0n && ra !== null && rc !== null) {
      const x = k(ra, t.u), y = k(t.b < 0n ? -rc : rc, t.v), z = k(rc, t.v), doble: E = { t: "prod", xs: [num(t.b < 0n ? -2 : 2), e(x), e(z)] };
      return { regla: "trinomioCuadrado", antes: [{ t: "sum", xs: [cruda(e(x), 2), doble, cruda(e(z), 2)] }], nuevas: [{ p: A.suma(x, y), k: 2 }] };
    }
    if (s !== null && s !== 0n) {
      const [m, n] = [(t.b + s) / 2n, (t.b - s) / 2n], uv = A.producto(t.u, t.v), g = mcd(t.a, m), h = (n * g) / t.a;
      const uno = A.suma(k(t.a / g, t.u), k(m / g, t.v)), otro = A.suma(k(g, t.u), k(h, t.v));
      if (t.a === 1n) return { regla: "trinomio", nuevas: une(otro, uno) };
      const u2 = k(t.a, A.potencia(t.u, 2)), v2 = k(t.c, A.potencia(t.v, 2));
      return {
        regla: "trinomio", nuevas: une(otro, uno),
        antes: [crudaSuma(e(u2), e(k(m, uv)), e(k(n, uv)), e(v2)), sum(prod(e(k(g, t.u)), e(uno)), prod(e(k(h, t.v)), e(uno)))],
      };
    }
  }
  if (factores.length === 1 && factores[0].k > 2) return { regla: "potenciaBinomio", nuevas: [factores[0]] };
  if (p.length === 4) for (const [i, j, k, l] of [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]]) {
    const saca = (q: Poli): { g: Poli; q: Poli } => {
      const m: Poli = [{ e: q[0].e.map((x, s) => Math.min(x, q[1].e[s])), c: UNO }], { contenido, p: r } = A.primitivo(A.divide(q, m)!);
      return { g: A.escala(m, contenido), q: r };
    };
    const x = saca([p[i], p[j]]), y = saca([p[k], p[l]]);
    if (A.igual(x.q, y.q)) return { regla: "agrupar", antes: [sum(prod(e(x.g), e(x.q)), prod(e(y.g), e(y.q)))], nuevas: une(x.q, A.suma(x.g, y.g)) };
  }
  if (factores.length === 2 && factores.every((f) => f.k === 1)) {
    const media = rac(1n, 2n), [g, h] = factores.map((f) => f.p), x = A.escala(A.suma(g, h), media);
    let y = A.escala(A.resta(g, h), media);
    if (y.length === 1 && y[0].c.n < 0n) y = A.escala(y, rac(-1n));
    if (y.length === 1 && x.length <= 2 && p.length <= 3) return { regla: "formarCuadrado", antes: [crudaSuma(cruda(e(x), 2), prod(num(-1), cruda(e(y), 2)))], nuevas: une(g, h) };
  }
  const vivas = p[0].e.map((_, i) => i).filter((i) => A.grado(p, i) > 0);
  if (vivas.length === 1 && C.nucleos[vivas[0]].origen.tipo === "letra") {
    const [i] = vivas, raices = factores.flatMap(({ p: q }) => {
      if (A.grado(q, i) !== 1) return [];
      const [b, a] = A.coeficientes(q, i).map((c) => A.valorConstante(c)!);
      return [{ q, r: cociente(rac(-b.n, b.d), a) }];
    }).sort((a, b) => Number(abs(a.r.n) + a.r.d) - Number(abs(b.r.n) + b.r.d) || Number(b.r.n - a.r.n));
    if (raices.length) return { regla: "raizRacional", dato: `${latex(C.nucleos[i].e)}=${latex(num(raices[0].r))}`, nuevas: une(raices[0].q, A.divide(p, raices[0].q)!) };
  }
  return { regla: "factores", nuevas: factores };
}

function piezasDe(C: Cuerpo, e: E, k: number): { c: Racional; ps: Pieza[] } {
  if (e.t === "prod") return e.xs.map((x) => piezasDe(C, x, k)).reduce((a, b) => ({ c: producto(a.c, b.c), ps: [...a.ps, ...b.ps] }));
  if (e.t === "pot" && e.e.t === "num" && e.e.v.d === 1n && abs(e.e.v.n) <= 12n && e.b.t !== "num") return piezasDe(C, e.b, k * Number(e.e.v.n));
  const f = C.leer(e), sale: Pieza[] = [];
  let c = UNO;
  for (const [p, signo] of [[f.n, 1], [f.d, -1]] as const) {
    if (!p.length) return { c: CERO, ps: [] };
    const { contenido, p: q } = C.A.primitivo(p);
    for (let i = 0; i < Math.abs(k); i++) c = signo * k > 0 ? producto(c, contenido) : cociente(c, contenido);
    if (!C.A.esConstante(q)) sale.push({ p: q, k: signo * k });
  }
  return { c, ps: sale };
}

/** `e^{2x}−1` se separa si `e^x` también está a mano. */
function exponenciales(e: E): E[] {
  const sale: E[] = [];
  recorrer(e, (x) => { if (x.t === "pot" && x.e.t === "prod" && x.e.xs[0].t === "num") sale.push(pot(x.b, prod(...x.e.xs.slice(1)))); });
  return sale;
}

const PASOS = 24;
interface Rota { readonly C: Cuerpo; readonly c: Racional; readonly ps: Pieza[]; readonly pasos: PasoE[]; readonly completa: boolean }
function romper({ e, noNegativos }: Leida): Rota | null {
  return intentar(() => {
    const { C } = Cuerpo.de([e, ...exponenciales(e)], hechosDe(condicionesDe(e, noNegativos)), { abrir: false }), { A } = C;
    let { c, ps } = piezasDe(C, e, 1), completa = true;
    const pasos: PasoE[] = [];
    const escribe = (qs: readonly Pieza[], medio?: { i: number; e: E }): E => prod(num(c), ...qs.map(({ p, k }, i) => (medio?.i === i ? (k === 1 ? medio.e : cruda(medio.e, k)) : pot(C.arbolPoli(p), num(k)))));
    const juntar = (qs: readonly Pieza[]): Pieza[] => {
      const r: Pieza[] = [];
      for (const q of qs) { const j = r.findIndex((x) => A.igual(x.p, q.p)); if (j < 0) r.push(q); else r[j] = { p: q.p, k: r[j].k + q.k }; }
      return r.filter((x) => x.k);
    };
    if (esCero(c)) return { C, c, ps: [], pasos: [], completa };
    ps = juntar(ps);
    pasos.push({ e: escribe(ps), regla: hay(e, (x) => x.t === "fun" && x.f !== "ln") && c.d === 1n && c.n === -1n ? "identidadTrigonometrica" : c.n === 1n && c.d === 1n ? "desarrollar" : "factorComun" });
    for (let vuelta = 0; vuelta < PASOS; vuelta++) {
      let hecho = false;
      for (let i = 0; i < ps.length && !hecho; i++) {
        completa &&= A.factorizar(ps[i].p).completa;
        const r = partir(C, ps[i].p);
        if (!r) continue;
        const { k } = ps[i];
        for (const antes of r.antes ?? []) pasos.push({ e: escribe(ps, { i, e: antes }), regla: r.regla });
        const nuevas = r.nuevas.map((q) => { const { contenido, p } = A.primitivo(q.p); for (let j = 0; j < Math.abs(k) * q.k; j++) c = k > 0 ? producto(c, contenido) : cociente(c, contenido); return { p, k: q.k * k }; });
        ps = juntar([...ps.slice(0, i), ...nuevas, ...ps.slice(i + 1)]);
        // Sacar el número y la letra es un solo paso.
        if (r.regla === "factorComun" && pasos.length === 1 && pasos[0].regla === "factorComun") pasos.pop();
        pasos.push({ e: escribe(ps), regla: r.regla, dato: r.dato });
        hecho = true;
      }
      if (!hecho) break;
    }
    ps = ordenar(ps);
    const fin = escribe(ps), ultimo = pasos[pasos.length - 1];
    pasos[pasos.length - 1] = { ...ultimo, e: fin };
    return { C, c, ps, pasos, completa };
  });
}
/** Dos factores distintos pueden escribirse igual: `sin 2x·cos x` lleva `cos x` dos veces. */
function reunir(c: E, ps: readonly { readonly e: E; readonly k: number }[]): E {
  const fs = new Map<string, { e: E; k: number }>();
  for (const { e: y, k } of ps) for (const e of y.t === "prod" ? y.xs : [y]) { const id = clave(e); fs.set(id, { e, k: k + (fs.get(id)?.k ?? 0) }); }
  return prod(c, ...[...fs.values()].map(({ e, k }) => pot(e, num(k))));
}
const armar = ({ C, c, ps }: Rota): E => reunir(num(c), ps.map(({ p, k }) => ({ e: C.arbolPoli(p), k })));

export function factorizarLeida(l: Leida): Transformada {
  const r = romper(l);
  if (!r) return comprobada(l, l.e, [], ["incompleta"]);
  const sola = r.ps.length === 1 && r.ps[0].k === 1 && r.ps[0].p.length > 1 && r.c.n === 1n && r.c.d === 1n, lineal = sola && r.ps[0].p.every((t) => t.e.reduce((s, x) => s + x, 0) <= 1);
  const notas: Nota[] = !r.completa ? ["incompleta"] : sola && !lineal ? ["irreducible"] : [];
  return comprobada(l, armar(r), r.pasos, notas);
}
/** Factores con coeficientes enteros. */
export const factorizar = (tex: string): Transformada => factorizarLeida(leer(tex));

// ── Con radicales y con complejos ──
const I = sim("i");
/** Horner con coeficientes exactos, del mayor al menor. El resto se sabe que es cero. */
function dividirPorRaiz(cs: readonly E[], r: E): E[] {
  const sale: E[] = [];
  for (const c of cs.slice(0, -1)) sale.push(sale.length ? simple(sum(c, prod(sale[sale.length - 1], r))) : c);
  return sale;
}
const enLetra = (cs: readonly E[], x: E): E => sum(...cs.map((c, i) => (i === cs.length - 1 ? c : prod(c, pot(x, num(cs.length - 1 - i))))));
/** Raíces de `a·w² + b·w + c`; con `D < 0`, como parte real y parte imaginaria. */
function cuadratica(a: E, b: E, c: E): { D: E; medio: E; ancho: E } {
  const D = simple(menos(pot(b, num(2)), prod(num(4), a, c)));
  return { D, medio: simple(div(prod(num(-1), b), prod(num(2), a))), ancho: D };
}

function conRadicales(C: Cuerpo, p: Poli, complejos: boolean): { fs: E[]; notas: Nota[] } {
  const { A } = C, entera = { fs: [C.arbolPoli(p)], notas: [] as Nota[] };
  const vivas = p[0].e.map((_, i) => i).filter((i) => A.grado(p, i) > 0);
  if (p.length < 2 || p.every((t) => t.e.reduce((s, x) => s + x, 0) <= 1)) return entera;
  const pareja = (cs: readonly E[], x: E): E[] => {
    const { D, medio } = cuadratica(cs[0], cs[1], cs[2]), v = simple(D);
    if (!complejos) return [enLetra(cs, x)];
    const ancho = simple(div(raiz(prod(num(-1), v)), prod(num(2), cs[0])));
    return [cs[0], menos(menos(x, medio), prod(ancho, I)), sum(menos(x, medio), prod(ancho, I))];
  };
  if (vivas.length === 1 && C.nucleos[vivas[0]].origen.tipo === "letra") {
    const [i] = vivas, x = C.nucleos[i].e, letra = letrasDe(x)[0], z = ceros(C.arbolPoli(p), letra);
    if (!z.completo || z.ceros.some((r) => !r.v)) return { ...entera, notas: ["sinFormaExacta"] };
    let cs: E[] = [...A.coeficientes(p, i)].reverse().map((c) => num(A.valorConstante(c)!));
    const fs: E[] = [];
    for (const { v } of [...z.ceros].sort((a, b) => Math.abs(a.n) - Math.abs(b.n) || b.n - a.n)) { fs.push(menos(x, v!)); cs = dividirPorRaiz(cs, v!); }
    if (cs.length === 1) return { fs: [cs[0], ...fs], notas: [] };
    if (cs.length === 3) return { fs: [...fs, ...pareja(cs, x)], notas: fs.length || complejos ? [] : ["irreducibleReales"] };
    // x⁴+bx²+c sin raíces reales = (x²+q)² − (2q−b)x², con q=√c.
    if (cs.length === 5 && cs[1].t === "num" && cs[3].t === "num" && esCero(cs[1].v) && esCero(cs[3].v)) {
      const b = simple(div(cs[2], cs[0])), q = simple(raiz(div(cs[4], cs[0]))), s = simple(raiz(menos(prod(num(2), q), b)));
      if (!contiene(s, letra)) return { fs: [cs[0], ...fs, ...[prod(num(-1), s), s].flatMap((m) => pareja([UN, m, q], x))], notas: [] };
    }
    return { ...entera, notas: ["sinFormaExacta"] };
  }
  const t = p.length === 2 ? comoTrinomio2(p) : comoTrinomio(p);
  if (!t) return entera;
  const D = t.b * t.b - 4n * t.a * t.c, u = C.arbolPoli(t.u), v = C.arbolPoli(t.v);
  if (D < 0n && !complejos) return { ...entera, notas: ["irreducibleReales"] };
  const medio = num(rac(-t.b, 2n * t.a)), ancho = simple(div(raiz(num(abs(D))), num(2n * t.a))), w = D < 0n ? prod(ancho, I) : ancho;
  return { fs: [num(t.a), menos(menos(u, prod(medio, v)), prod(w, v)), sum(menos(u, prod(medio, v)), prod(w, v))], notas: [] };
}
/** `α·u² + γ·v²`. */
function comoTrinomio2(p: Poli): ReturnType<typeof comoTrinomio> {
  if (p.some((t) => t.c.d !== 1n || t.e.some((x) => x % 2))) return null;
  const mitad = (t: Termino): Poli => [{ e: t.e.map((x) => x / 2), c: UNO }];
  return { a: p[0].c.n, b: 0n, c: p[1].c.n, u: mitad(p[0]), v: mitad(p[1]) };
}

/** `a` y `b` coinciden sabiendo que `i² = −1`. */
export function igualConI(a: E, b: E): boolean {
  return intentar(() => {
    const { C, fs: [x, y] } = Cuerpo.de([a, b, I], hechosDe([]), { abrir: false }), { A } = C;
    const d = C.reducir(A.resta(A.producto(x.n, y.d), A.producto(y.n, x.d))), i = C.nucleos.findIndex((n) => n.e.t === "sim" && n.e.s === "i");
    const suma = (r: number): Poli => A.coeficientes(d, i).reduce<Poli>((s, c, k) => (k % 2 === r ? A.suma(s, A.escala(c, rac(k % 4 < 2 ? 1n : -1n))) : s), []);
    return !d.length || (!suma(0).length && !suma(1).length);
  }) ?? false;
}

/** Sigue con radicales y, si se pide, con números complejos. */
export function factorizarMas(tex: string, complejos: boolean): Transformada {
  const l = leer(tex), base = factorizarLeida(l), r = romper(l);
  if (!r || base.vacia || (complejos && letrasDe(l.e).includes("i"))) return base;
  const notas = new Set<Nota>(base.notas.filter((n) => n === "incompleta")), fs: { e: E; k: number }[] = [];
  for (const { p, k } of r.ps) {
    const x = intentar(() => conRadicales(r.C, p, complejos)) ?? { fs: [r.C.arbolPoli(p)], notas: ["sinFormaExacta"] as Nota[] };
    for (const n of x.notas) notas.add(n);
    fs.push(...x.fs.map((e) => ({ e, k })));
  }
  const e = reunir(num(r.c), fs), regla: ReglaAlgebra = "formulaCuadratica", hayI = contiene(e, "i");
  if (latex(e) === base.tex) return { ...base, notas: [...notas] };
  if (!hayI) { const r2 = comprobada(l, e, [...base.pasos, { e, regla }], [...notas]); return r2.cambia ? r2 : { ...base, notas: [...notas] }; }
  if (!igualConI(l.e, e)) return base;
  return { ...base, e, tex: latex(e), cambia: true, notas: [...notas], pasos: [...base.pasos, { e, regla, tex: latex(e) }] };
}
