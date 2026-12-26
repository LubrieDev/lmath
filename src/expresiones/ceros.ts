// Todos los ceros reales de una expresión en una letra, con su forma exacta: se despeja un núcleo
// (x, √, e^x, ln, sen…) y se deshace, hasta llegar a la letra.

import { type Polinomio, raicesReales } from "../math/polinomio";
import { type Racional, UNO, cociente, esEntero, rac } from "../math/racional";
import { type E, NUM_E, NoLegible, PI, UN, clave, contiene, div, fun, leerNormalizada, letrasDe, menos, neg, num, poner, pot, prod, raiz, sum } from "./arbol";
import { type Condicion, condicionesDe, hechosDe } from "./condicionesEscritas";
import { Cuerpo, DivisionPorCero, type Frac, type Hechos, NoReal, SIN_HECHOS } from "./cuerpo";
import { evaluar } from "./evaluar";
import { raizEntera, signoDe } from "./fino";
import { contexto, mejorForma } from "./formas";
import { LimitePolinomios, type Poli } from "./polinomios";
import { rango } from "./rango";

/** `v + k·periodo`. Sin forma cerrada, `v` es `null` y `n` su valor aproximado; con otras letras, `n` es `NaN`. */
export interface Cero {
  readonly v: E | null; readonly n: number; readonly periodo: E | null;
  /** Con otras letras, lo que debe cumplirse para que valga: `√x = a` da `a²` si `a ≥ 0`. */
  readonly si?: readonly Condicion[];
}
export interface Ceros {
  readonly ceros: readonly Cero[];
  /** Aparecen al elevar al cuadrado y no cumplen. */
  readonly falsos: readonly Cero[];
  /** `false`: puede faltar alguno. */
  readonly completo: boolean;
  /** Se anula en todas partes. */
  readonly todos: boolean;
  /** Puede anularse en un intervalo entero, como `|x| − x`: la lista de ceros no basta. */
  readonly tramo: boolean;
  /** Con otras letras, se anula donde se cumple alguna: `|x−a| = x−a` si `x−a ≥ 0`. */
  readonly cuando: readonly Condicion[];
  /** `u = angulo + k·periodo` con `u` que no es una recta: `x² = kπ`. */
  readonly curvas: readonly Curva[];
  /** Quitando `curvas`, no falta ninguno. */
  readonly salvoCurvas: boolean;
}
export interface Curva { readonly u: E; readonly angulo: E; readonly periodo: E }
interface Marcha { readonly ceros: Cero[]; readonly falsos: Cero[]; completo: boolean; todos: boolean; tramo: boolean; cuando: Condicion[]; curvas: Curva[]; salvoCurvas: boolean }

const HONDO = 7, POTENCIA_ALTA = 64n, POTENCIA_MAXIMA = 2000n, POCAS_VUELTAS = 40;
export const simple = (e: E): E => mejorForma(e, contexto());
export const ceroEn = (v: E, periodo: E | null = null): Cero => { const s = letrasDe(v).length ? mejorForma(v, contexto(hechosDe(condicionesDe(v)))) : simple(v); return { v: s, n: letrasDe(s).length ? NaN : evaluar(s), periodo }; };
const cerca = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const DOS_PI = prod(num(2), PI);

export function ceros(e: E, letra: string, hechos: Hechos = SIN_HECHOS): Ceros {
  const m = buscar(e, letra, hechos, 0);
  return { ...m, ceros: ordenar(fundir(m.ceros)), falsos: ordenar(sinRepetir(m.falsos)) };
}
const nada = (): Marcha => ({ ceros: [], falsos: [], completo: true, todos: false, tramo: false, cuando: [], curvas: [], salvoCurvas: true });
const noSe = (): Marcha => ({ ...nada(), completo: false, salvoCurvas: false });
const enTramos = (): Marcha => ({ ...noSe(), tramo: true });
function sumar(r: Marcha, x: Marcha): void {
  r.ceros.push(...x.ceros); r.falsos.push(...x.falsos); r.curvas.push(...x.curvas); r.cuando.push(...x.cuando);
  r.tramo ||= x.tramo || x.todos;
  r.completo &&= x.completo && !x.todos; r.salvoCurvas &&= x.salvoCurvas && !x.todos;
}
const juntar = (ms: readonly Marcha[]): Marcha => { const r = nada(); for (const m of ms) sumar(r, m); return r; };
const esDeUna = (e: E, letra: string): boolean => letrasDe(e).every((l) => l === letra);
/** Compara `v` con una constante sin margen: 1.0000000000001 pasa de 1. */
const respecto = (v: Cero, a: E, margen = 1e-12): number => { const s = v.v ? signoDe(menos(v.v, a)) : null; if (s !== null) return s; const d = v.n - evaluar(a); return Math.abs(d) <= margen ? 0 : Math.sign(d); };

function buscar(e: E, letra: string, hechos: Hechos, hondo: number): Marcha {
  if (hondo > HONDO) return noSe();
  const directa = potenciaAlta(e, letra, hondo) ?? dosPotencias(e, letra, hondo) ?? potenciasDeUnaBase(e, letra, hondo) ?? igualDeAngulos(e, letra);
  if (directa) return directa;
  let ultimo: Marcha | null = null;
  for (const estilo of [{ abrir: false }, { abrir: true }]) {
    try {
      const { C, fs: [f] } = Cuerpo.de([e], hechos, estilo);
      if (!f.n.length) return { ...nada(), todos: true };
      const r = nada();
      for (const { p } of C.A.factorizar(f.n).factores) {
        sumar(r, deFactor(C, p, letra, hondo));
      }
      // a·(x−1) = 0: con a = 0 vale cualquier x.
      const sueltos = C.A.factorizar(f.n).factores.map(({ p }) => C.arbolPoli(p)).filter((q) => !contiene(q, letra) && letrasDe(q).length > 0);
      if (sueltos.length) r.ceros.splice(0, r.ceros.length, ...r.ceros.map((z) => conSi(z, ...sueltos.map((q): Condicion => ({ tipo: "noNulo", e: q })))));
      if (r.completo || r.tramo || r.cuando.length || r.salvoCurvas) return r;
      if (!ultimo || r.ceros.length > ultimo.ceros.length) ultimo = r;
    } catch (x) {
      if (x instanceof NoReal || x instanceof DivisionPorCero) return nada();
      if (!(x instanceof LimitePolinomios)) throw x;
    }
  }
  return ultimo ?? noSe();
}

function deFactor(C: Cuerpo, p: Poli, letra: string, hondo: number): Marcha {
  const { A } = C, con = C.nucleos.flatMap((k, i) => (A.grado(p, i) > 0 && contiene(k.e, letra) ? [i] : []));
  if (!con.length) return nada();
  if (con.length === 1) return enUnNucleo(C, p, con[0], letra, hondo);
  if (con.length === 2) {
    const [a, b] = con.map((i) => C.nucleos[i].origen), c = a.tipo === "cos" ? con[0] : b.tipo === "cos" ? con[1] : -1, s = a.tipo === "sin" ? con[0] : b.tipo === "sin" ? con[1] : -1;
    if (c >= 0 && s >= 0 && (a.tipo === "cos" || a.tipo === "sin") && (b.tipo === "cos" || b.tipo === "sin") && C.igual(a.angulo, b.angulo)) return senoYCoseno(C, p, s, c, a.angulo, letra, hondo);
  }
  const algebraico = con.filter((i) => C.esAlgebraico(i)).sort((a, b) => clave(C.nucleos[b].e).length - clave(C.nucleos[a].e).length)[0];
  if (algebraico !== undefined) {
    const r = buscar(C.arbolPoli(C.norma(p, algebraico)), letra, SIN_HECHOS, hondo + 1), e = C.arbolPoli(p);
    if (letrasDe(e).length > 1) {
      // A + B·ρ = 0 con ρ = √u o |u|: al elevar al cuadrado se cuela −A/B < 0.
      const { origen, q = 0 } = C.nucleos[algebraico], cs = A.coeficientes(p, algebraico), signo = origen.tipo === "abs" || (origen.tipo === "radical" && q % 2 === 0);
      if (!signo && !(origen.tipo === "radical" && cs.length === 2)) return noSe();
      if (cs.length !== 2) return noSe();
      const [A0, B0] = [C.arbolPoli(cs[0]), C.arbolPoli(cs[1])], un = A.uno(), sinAnular = !letrasDe(B0).length;
      // Con A = ±B·ρ y B ≥ 0 basta −A ≥ 0, y dividir entre B perdería B = 0.
      const pide = sinAnular ? neg(div(A0, B0)) : C.garantiza({ n: cs[1], d: un }, false) ? neg(A0) : C.garantiza({ n: A.normal(cs[1].map((t) => ({ ...t, c: { n: -t.c.n, d: t.c.d } }))), d: un }, false) ? A0 : r.todos ? neg(prod(A0, B0)) : neg(div(A0, B0));
      if (r.todos) return signo ? { ...nada(), completo: false, salvoCurvas: false, cuando: [{ tipo: "noNegativo", e: pide }] } : noSe();
      if (r.tramo || r.cuando.length || r.curvas.length) return noSe();
      return { ...r, ceros: r.ceros.flatMap((z) => (!z.v ? [] : !signo || anula(poner(e, letra, z.v)) ? [z] : [conSi(z, { tipo: "noNegativo", e: poner(pide, letra, z.v) })])) };
    }
    if (r.todos || r.tramo) return enTramos();
    const buenos = r.ceros.filter((z) => cumple(e, letra, z)), malos = r.ceros.filter((z) => !buenos.includes(z));
    return { ...nada(), ceros: buenos, falsos: [...r.falsos, ...malos], completo: r.completo, salvoCurvas: r.completo };
  }
  return porLogaritmos(C, p, con, letra, hondo) ?? noSe();
}

/** El valor de `e` en el cero es cero: exacto si se puede, y si no, con el margen del redondeo. */
export function cumple(e: E, letra: string, z: Cero): boolean {
  if (z.v && letrasDe(z.v).length) return anula(poner(e, letra, z.v));
  const p = z.periodo ? evaluar(z.periodo) : 0;
  return (z.periodo ? [0, 1, -1, 2, -2, 3] : [0]).some((k) => {
    const x = z.n + k * p, v = evaluar(e, { [letra]: x });
    if (Number.isFinite(v) && Math.abs(v) > 1e-7 * Math.max(1, escala(e, { [letra]: x }))) return false;
    if (!z.v) return Number.isFinite(v);
    const en = poner(e, letra, z.periodo ? sum(z.v, prod(num(k), z.periodo)) : z.v), s = signoDe(en);
    return s === null ? anula(en) : s === 0;
  });
}
const escala = (e: E, en: Record<string, number>): number => e.t === "sum" ? Math.max(...e.xs.map((x) => Math.abs(evaluar(x, en)) || 0)) : 1;
export function anula(e: E): boolean {
  try { return Cuerpo.de([e], SIN_HECHOS, { abrir: true }).fs[0].n.length === 0; } catch { return false; }
}

// ── Un solo núcleo: raíces del polinomio y a deshacerlo ──
function enUnNucleo(C: Cuerpo, p: Poli, i: number, letra: string, hondo: number): Marcha {
  const { vs, completo } = raicesDe(C.A.coeficientes(p, i).map((c) => ({ p: c, e: C.arbolPoli(c) })), C), r: Marcha = { ...nada(), completo, salvoCurvas: completo };
  for (const v of vs) {
    const suyo = deshacer(C, i, v, letra, hondo);
    sumar(r, v.si ? todosCon(suyo, ...v.si) : suyo);
  }
  return r;
}

const conSi = (z: Cero, ...cs: Condicion[]): Cero => ({ ...z, si: [...(z.si ?? []), ...cs] });
const todosCon = (m: Marcha, ...cs: Condicion[]): Marcha => ({ ...m, ceros: m.ceros.map((z) => conSi(z, ...cs)) });

type Coef = { readonly p: Poli; readonly e: E };
/** Raíces reales de `Σ cₖ·tᵏ`: despejar, radicales o la fórmula; si no, aisladas y con `≈`. */
function raicesDe(cs: readonly Coef[], C: Cuerpo): { vs: Cero[]; completo: boolean } {
  const n = cs.length - 1, vivos = cs.flatMap((c, k) => (c.p.length ? [k] : [])), g = vivos.reduce((a, b) => mcd(a, b), 0);
  if (n < 1) return { vs: [], completo: true };
  if (vivos.length === 1) return { vs: [ceroEn(num(0))], completo: true };
  if (g > 1) {
    const { vs, completo } = raicesDe(cs.filter((_, k) => k % g === 0), C);
    return { vs: vs.flatMap((w) => radicales(w, g).map((z) => (w.si ? conSi(z, ...w.si) : z))), completo };
  }
  const guia: Condicion[] = letrasDe(cs[n].e).length ? [{ tipo: "noNulo", e: cs[n].e }] : [], cero = (e: E): Cero => (guia.length ? conSi(ceroEn(e), ...guia) : ceroEn(e));
  if (n === 1) return { vs: [cero(neg(div(cs[0].e, cs[1].e)))], completo: true };
  if (n === 2) {
    const [c, b, a] = cs.map((x) => x.e), D = simple(menos(pot(b, num(2)), prod(num(4), a, c))), valor = letrasDe(D).length ? null : signoDe(D) ?? Math.sign(evaluar(D));
    if (valor === -1) return { vs: [], completo: true };
    return { vs: [1, -1].map((s) => cero(div(sum(neg(b), prod(num(s), raiz(D))), prod(num(2), a)))), completo: true };
  }
  const racionales = cs.map((c) => C.A.valorConstante(c.p));
  if (racionales.some((c) => c === null)) return { vs: [], completo: false };
  return { vs: raicesReales(racionales as Polinomio).map((x) => x.exacto ? ceroEn(num(x.exacto)) : { v: null, n: x.valor, periodo: null }), completo: true };
}
const mcd = (a: number, b: number): number => (b ? mcd(b, a % b) : a);
function radicales(w: Cero, q: number): Cero[] {
  const justa = w.v?.t === "num" ? raizJusta(w.v.v, q) : null;
  if (justa) return q % 2 || justa.n === 0n ? [ceroEn(num(justa))] : [ceroEn(num(justa)), ceroEn(neg(num(justa)))];
  if (!w.v) return q % 2 ? [{ ...w, n: Math.sign(w.n) * Math.abs(w.n) ** (1 / q) }] : w.n < 0 ? [] : [1, -1].map((s) => ({ ...w, n: s * w.n ** (1 / q) }));
  if (q % 2) return [ceroEn(raiz(w.v, q))];
  const signo = letrasDe(w.v).length ? 1 : respecto(w, num(0));
  if (signo < 0) return [];
  const r = raiz(w.v, q);
  return signo === 0 ? [ceroEn(num(0))] : [ceroEn(r), ceroEn(neg(r))];
}
/** La raíz de índice `q` si es racional: `1` y no `1^{1/100}`. */
function raizJusta(v: Racional, q: number): Racional | null {
  if (v.n < 0n && q % 2 === 0) return null;
  const n = raizEntera(v.n < 0n ? -v.n : v.n, BigInt(q)), d = raizEntera(v.d, BigInt(q));
  return n ** BigInt(q) === (v.n < 0n ? -v.n : v.n) && d ** BigInt(q) === v.d ? rac(v.n < 0n ? -n : n, d) : null;
}
/** `a·uⁿ + b = 0` con un exponente que no cabe desarrollado. */
function potenciaAlta(e: E, letra: string, hondo: number): Marcha | null {
  const xs = e.t === "sum" ? e.xs : [e], [suyo, ...otros] = xs.filter((x) => contiene(x, letra));
  if (!suyo || otros.length || !esDeUna(e, letra)) return null;
  const fs = suyo.t === "prod" ? suyo.xs : [suyo], potencias = fs.filter((x) => contiene(x, letra)), [p] = potencias;
  if (potencias.length !== 1 || p.t !== "pot" || p.e.t !== "num" || !esEntero(p.e.v) || p.e.v.n <= POTENCIA_ALTA || p.e.v.n > POTENCIA_MAXIMA) return null;
  const { b } = p, valor = simple(div(neg(sum(...xs.filter((x) => x !== suyo))), prod(...fs.filter((x) => x !== p)))), w: Cero = { v: valor, n: evaluar(valor), periodo: null };
  const r = recta(b, letra), zs = radicales(w, Number(p.e.v.n));
  // Un índice tan alto no cabe en el cuerpo, pero de una recta se despeja igual.
  if (r) return { ...nada(), ceros: zs.map((z) => (z.v ? ceroEn(div(menos(z.v, r.b), r.a)) : { ...z, n: (z.n - evaluar(r.b)) / evaluar(r.a) })) };
  return juntar(zs.map((z) => (z.v ? buscar(menos(b, z.v), letra, SIN_HECHOS, hondo + 1) : numerica(b, z.n, letra))));
}

/** `u^v = w`, con la letra en la base y en el exponente: `v·ln u = ln w`, antes de que `u^{x+1}` se parta en `u·u^x`. */
function dosPotencias(e: E, letra: string, hondo: number): Marcha | null {
  if (e.t !== "sum" || e.xs.length !== 2 || !esDeUna(e, letra)) return null;
  const factores = (t: E): readonly E[] => (t.t === "prod" ? t.xs : [t]), suyas = e.xs.map((t) => factores(t).flatMap((f) => (f.t === "pot" && contiene(f.b, letra) && contiene(f.e, letra) ? [f.b] : [])));
  if (!suyas.flat().length || e.xs.some((t) => factores(t).some((f) => f.t === "sum" || (f.t === "fun" && f.f !== "abs")))) return null;
  const [a, b] = e.xs, juntos = juntar([buscar(fun("ln", fun("abs", div(a, b))), letra, { ...SIN_HECHOS, positivos: suyas.flat() }, hondo + 1), ...e.xs.filter((t) => factores(t).some((f) => !(f.t === "pot" && contiene(f.e, letra)) && contiene(f, letra))).map((t) => buscar(t, letra, SIN_HECHOS, hondo + 1))]);
  if (juntos.tramo) return null;
  const existe = (z: Cero): boolean => z.periodo !== null || suyas.flat().every((u) => evaluar(u, { [letra]: z.n }) > 0);
  return { ...juntos, ceros: juntos.ceros.filter((z) => existe(z) && cumple(e, letra, z)) };
}

/** `c·u^p = d·u^q` con una letra en `p`: `u^{p−q} = d/c`, con `u > 0`. Queda incompleta porque `x^a = x` tiene además `x = −1` si `a` es impar. */
function potenciasDeUnaBase(e: E, letra: string, hondo: number): Marcha | null {
  if (e.t !== "sum") return null;
  const factores = (t: E): readonly E[] => (t.t === "prod" ? t.xs : [t]);
  for (const suya of e.xs) {
    const p = factores(suya).find((f) => f.t === "pot" && contiene(f.b, letra) && !contiene(f.e, letra) && letrasDe(f.e).length > 0);
    if (p?.t !== "pot" || factores(suya).some((f) => f !== p && contiene(f, letra))) continue;
    const resto = sum(...e.xs.filter((t) => t !== suya)), c = prod(...factores(suya).filter((f) => f !== p));
    for (const q of [UN, ...factores(resto).flatMap((f) => (f.t === "pot" && f.e.t === "num" ? [f.e] : []))]) {
      const w = simple(div(neg(resto), prod(c, pot(p.b, q)))), conLetras = letrasDe(w).length > 0;
      if (contiene(w, letra) || (!conLetras && signoDe(w) !== 1)) continue;
      const d = simple(menos(p.e, q)), r = buscar(menos(p.b, clave(w) === clave(UN) ? UN : pot(w, div(UN, d))), letra, SIN_HECHOS, hondo + 1);
      return { ...todosCon(r, { tipo: "noNulo", e: d }, ...(conLetras ? [{ tipo: "positivo", e: w } as Condicion] : [])), completo: false, salvoCurvas: false };
    }
  }
  return null;
}

/** `núcleo = v` → `letra = …`. */
function deshacer(C: Cuerpo, i: number, v: Cero, letra: string, hondo: number): Marcha {
  const m = deshacerSin(C, i, v, letra, hondo), w = v.v, { e, origen: o } = C.nucleos[i];
  if (!w || !letrasDe(w).length) return m;
  const noNegativo = (...es: E[]): Marcha => todosCon(m, ...es.map((x): Condicion => ({ tipo: "noNegativo", e: x }))), medio = prod(num(1, 2), PI);
  if (o.tipo === "abs" || (o.tipo === "radical" && o.q % 2 === 0)) return noNegativo(w);
  if (o.tipo === "cosh") return noNegativo(menos(w, UN));
  if (e.t !== "fun") return m;
  switch (e.f) {
    case "asin": return noNegativo(sum(medio, w), menos(medio, w));
    case "acos": return noNegativo(w, menos(PI, w));
    case "atan": return todosCon(m, { tipo: "positivo", e: sum(medio, w) }, { tipo: "positivo", e: menos(medio, w) });
  }
  return m;
}
function deshacerSin(C: Cuerpo, i: number, v: Cero, letra: string, hondo: number): Marcha {
  const { e, origen: o } = C.nucleos[i], uno = (z: Cero): Marcha => ({ ...nada(), ceros: [z] }), n = v.n, signo = respecto(v, num(0));
  if (o.tipo === "letra") return uno(v);
  const sigue = (u: E, valor: E | null, aprox: number): Marcha => {
    if (valor) return buscar(menos(u, valor), letra, SIN_HECHOS, hondo + 1);
    return numerica(u, aprox, letra);
  };
  const enFalso = (r: Marcha): Marcha => ({ ...nada(), falsos: [...r.falsos, ...r.ceros] });
  switch (o.tipo) {
    case "radical": {
      const r = sigue(o.base, v.v && pot(v.v, num(o.q)), n ** o.q);
      return o.q % 2 === 0 && signo < 0 ? enFalso(r) : r;
    }
    case "exp": {
      if (signo <= 0) return nada();
      const u = C.arbol(o.ex), base = evaluar(o.base);
      // Con x^{sin x} = 1 dividir entre ln x perdería x = 1.
      if (contiene(o.base, letra)) return v.v ? buscar(menos(prod(u, fun("ln", o.base)), fun("ln", v.v)), letra, { ...SIN_HECHOS, positivos: [o.base] }, hondo + 1) : noSe();
      const r = sigue(u, v.v && (clave(o.base) === "e" ? fun("ln", v.v) : div(fun("ln", v.v), fun("ln", o.base))), Math.log(n) / Math.log(base));
      // Con a = 1, a^x = 1 vale para cualquier x.
      return letrasDe(o.base).length ? todosCon(r, { tipo: "noNulo", e: menos(o.base, UN) }) : r;
    }
    case "ln": return sigue(o.arg, v.v && pot(NUM_E, v.v), Math.exp(n));
    case "abs": {
      const u = C.arbol(o.arg);
      if (signo < 0) return enFalso(juntar([sigue(u, v.v, n), sigue(u, v.v && neg(v.v), -n)]));
      return signo === 0 ? sigue(u, num(0), 0) : juntar([sigue(u, v.v, n), sigue(u, v.v && neg(v.v), -n)]);
    }
    case "sin": case "cos": {
      const angular = (w: E, a: E, T: E): Marcha => deAngulo(w, a, T, letra, hondo), extremo = Math.max(respecto(v, UN), -respecto(v, num(-1)));
      if (extremo > 0) return nada();
      if (!v.v) { const t = o.tipo === "sin" ? Math.asin(n) : Math.acos(n), w = C.arbol(o.angulo); return juntar([t, o.tipo === "sin" ? Math.PI - t : -t].map((y) => angularCerca(w, y, letra))); }
      const a = fun(o.tipo === "sin" ? "asin" : "acos", v.v), u = C.arbol(o.angulo);
      if (signo === 0) return angular(u, o.tipo === "sin" ? num(0) : div(PI, num(2)), PI);
      if (extremo === 0) return angular(u, a, DOS_PI);
      return juntar([angular(u, a, DOS_PI), angular(u, o.tipo === "sin" ? menos(PI, a) : neg(a), DOS_PI)]);
    }
    case "sinh": return sigue(C.arbol(o.angulo), v.v && fun("ln", sum(v.v, raiz(sum(pot(v.v, num(2)), UN)))), Math.asinh(n));
    case "cosh": {
      const sobre = respecto(v, UN);
      if (sobre < 0) return nada();
      const u = C.arbol(o.angulo), w = v.v && fun("ln", sum(v.v, raiz(menos(pot(v.v, num(2)), UN))));
      return sobre === 0 ? sigue(u, num(0), 0) : juntar([sigue(u, w, Math.acosh(n)), sigue(u, w && neg(w), -Math.acosh(n))]);
    }
  }
  if (e.t !== "fun" || !v.v) return noSe();
  const [u] = e.xs, medio = prod(num(1, 2), PI);
  switch (e.f) {
    case "asin": return respecto(v, medio) > 0 || respecto(v, neg(medio)) < 0 ? nada() : sigue(u, fun("sin", v.v), Math.sin(n));
    case "acos": return signo < 0 || respecto(v, PI) > 0 ? nada() : sigue(u, fun("cos", v.v), Math.cos(n));
    case "atan": return respecto(v, medio) >= 0 || respecto(v, neg(medio)) <= 0 ? nada() : sigue(u, fun("tan", v.v), Math.tan(n));
    case "fact": return deFactorial(u, n, letra, hondo);
  }
  return noSe();
}
function deFactorial(u: E, n: number, letra: string, hondo: number): Marcha {
  const sale = nada();
  for (let k = 0, f = 1; f <= n && k <= 20; f *= ++k) if (f === n) {
    sumar(sale, buscar(menos(u, num(k)), letra, SIN_HECHOS, hondo + 1));
  }
  return Number.isNaN(n) ? noSe() : sale;
}
/** Un valor sin forma cerrada solo se deshace si lo de dentro es una recta. */
function numerica(u: E, w: number, letra: string): Marcha {
  const r = recta(u, letra);
  if (!r) return noSe();
  const a = evaluar(r.a), b = evaluar(r.b);
  return Number.isFinite(a) && Number.isFinite(b) ? { ...nada(), ceros: [{ v: null, n: (w - b) / a, periodo: null }] } : noSe();
}
/** `u = a·letra + b`, con `a` y `b` sin la letra. */
export function recta(u: E, letra: string): { a: E; b: E } | null {
  try {
    const { C, fs: [f] } = Cuerpo.de([u], SIN_HECHOS, { abrir: false }), i = C.nucleos.findIndex((k) => k.origen.tipo === "letra" && clave(k.e) === letra);
    if (i < 0 || C.A.grado(f.d, i) > 0 || C.A.grado(f.n, i) !== 1 || C.nucleos.some((k, j) => j !== i && contiene(k.e, letra) && (C.A.grado(f.n, j) > 0 || C.A.grado(f.d, j) > 0))) return null;
    const [b, a] = C.A.coeficientes(f.n, i), d = C.arbolPoli(f.d);
    return { a: simple(div(C.arbolPoli(a), d)), b: simple(div(C.arbolPoli(b), d)) };
  } catch (x) { if (x instanceof LimitePolinomios) return null; throw x; }
}
function angular(u: E, angulo: E, periodo: E, letra: string): Marcha {
  const r = recta(u, letra);
  if (!r) return esDeUna(u, letra) ? { ...nada(), completo: false, curvas: [{ u, angulo, periodo }] } : noSe();
  const p = simple(div(periodo, r.a));
  return { ...nada(), ceros: [ceroEn(div(menos(angulo, r.b), r.a), evaluar(p) < 0 ? simple(neg(p)) : p)] };
}

/** `u = angulo + k·periodo`. Si `u` no pasa de una cota, como `sin x`, solo valen unas pocas vueltas. */
function deAngulo(u: E, angulo: E, periodo: E, letra: string, hondo: number): Marcha {
  const [a, b] = rango(u);
  if (recta(u, letra) || !Number.isFinite(a) || !Number.isFinite(b)) return angular(u, angulo, periodo, letra);
  const p = evaluar(periodo), t = evaluar(angulo), desde = Math.ceil((a - t) / p - 1e-9), hasta = Math.floor((b - t) / p + 1e-9);
  return hasta - desde > POCAS_VUELTAS || !(p > 0) ? noSe() : juntar(Array.from({ length: Math.max(0, hasta - desde + 1) }, (_, i) => buscar(menos(u, sum(angulo, prod(num(desde + i), periodo))), letra, SIN_HECHOS, hondo + 1)));
}

function angularCerca(u: E, angulo: number, letra: string): Marcha {
  const r = recta(u, letra);
  if (!r) return noSe();
  const p = simple(div(DOS_PI, r.a)), T = evaluar(p), n = (angulo - evaluar(r.b)) / evaluar(r.a), vuelta = Math.abs(T);
  return Number.isFinite(n) ? { ...nada(), ceros: [{ v: null, n: n - vuelta * Math.floor(n / vuelta), periodo: T < 0 ? simple(neg(p)) : p }] } : noSe();
}
/** `cos P = ±cos Q`, con los senos pasados a cosenos: los ángulos son iguales u opuestos. */
function igualDeAngulos(e: E, letra: string): Marcha | null {
  if (e.t !== "sum" || e.xs.length !== 2) return null;
  const onda = (y: E): { k: number; P: E } | null => {
    const [k, f] = y.t === "prod" && y.xs.length === 2 ? [evaluar(y.xs[0]), y.xs[1]] : [1, y];
    return f.t !== "fun" || !contiene(f, letra) || Number.isNaN(k) ? null : f.f === "cos" ? { k, P: f.xs[0] } : f.f === "sin" ? { k, P: menos(prod(num(1, 2), PI), f.xs[0]) } : null;
  };
  const [o, w] = e.xs.map(onda);
  if (!o || !w || !o.k || Math.abs(o.k) !== Math.abs(w.k)) return null;
  const R = o.k === -w.k ? w.P : sum(w.P, PI), us = [menos(o.P, R), sum(o.P, R)].map(simple);
  // Un ángulo sin la letra: si no es una vuelta entera, por ahí no hay ninguna.
  if (us.some((u) => !contiene(u, letra) && !signoDe(fun("sin", prod(num(1, 2), u))))) return null;
  const ms = us.map((u) => (contiene(u, letra) ? angular(u, num(0), DOS_PI, letra) : nada()));
  return ms.every((m) => m.salvoCurvas) ? juntar(ms) : null;
}

/** `A(cos) + B(cos)·sin = 0`. */
function senoYCoseno(C: Cuerpo, p: Poli, s: number, c: number, angulo: Frac, letra: string, hondo: number): Marcha {
  const { A } = C, [a = [], b = []] = A.coeficientes(p, s), u = C.arbol(angulo);
  // a·cos + b·sin = 0: la tangente vale −a/b.
  const [a0 = [], a1 = [], ...a2] = A.coeficientes(a, c);
  if (!a0.length && !a2.length && A.grado(b, c) === 0 && !contiene(C.arbolPoli(b), letra)) return angular(u, fun("atan", neg(div(C.arbolPoli(a1), C.arbolPoli(b)))), PI, letra);
  const { vs, completo } = raicesDe(A.coeficientes(C.norma(p, s), c).map((q) => ({ p: q, e: C.arbolPoli(q) })), C), r: Marcha = { ...nada(), completo, salvoCurvas: completo };
  const X = "angulo", enX = C.arbolPoli(p), arg = clave(u), cambia = (e: E): E => (e.t === "fun" && (e.f === "sin" || e.f === "cos") && clave(e.xs[0]) === arg ? fun(e.f, { t: "sim", s: X }) : e.t === "sum" ? sum(...e.xs.map(cambia)) : e.t === "prod" ? prod(...e.xs.map(cambia)) : e.t === "pot" ? pot(cambia(e.b), e.e) : e);
  const f = cambia(enX);
  if (contiene(f, letra) || hondo > HONDO) return noSe();
  for (const v of vs) {
    if (Number.isNaN(v.n)) { sumar(r, noSe()); continue; }
    const extremo = Math.max(respecto(v, UN), -respecto(v, num(-1)));
    if (extremo > 0) continue;
    if (!v.v) {
      // Con B ≠ 0 el seno es −A/B: su signo elige entre x y −x sin mirar si el resto es pequeño.
      const en = (q: Poli): number => A.coeficientes(q, c).reduce((y, k, i) => y + evaluar(C.arbolPoli(k)) * v.n ** i, 0), B = en(b), t = Math.acos(Math.max(-1, Math.min(1, v.n)));
      if (!(Math.abs(B) > 1e-7)) { sumar(r, noSe()); continue; }
      sumar(r, angularCerca(u, en(a) / B > 0 ? -t : t, letra)); continue;
    }
    const t = fun("acos", v.v), candidatos = extremo === 0 ? [t] : [t, neg(t)];
    for (const x of candidatos) if (Math.abs(evaluar(f, { [X]: evaluar(x) })) < 1e-7 && signoDe(poner(f, X, x)) === 0) sumar(r, angular(u, x, DOS_PI, letra));
  }
  return r;
}

/** `a·2^x + b·3^x = 0` y `k₁ln u + k₂ln v + c = 0`. */
function porLogaritmos(C: Cuerpo, p: Poli, con: number[], letra: string, hondo: number): Marcha | null {
  const { A } = C, tipos = new Set(con.map((i) => C.nucleos[i].origen.tipo));
  if (p.length === 2 && con.some((i) => { const o = C.nucleos[i].origen; return o.tipo === "exp" && contiene(o.base, letra); })) {
    const r = dosPotencias(sum(...p.map((t) => C.monomio(t.c, t.e))), letra, hondo + 1);
    if (r) return r;
  }
  if (p.length === 2 && tipos.size === 1 && tipos.has("exp")) {
    const [x, y] = p.map((t) => C.monomio(t.c, t.e)), q = neg(div(x, y));
    // Las exponenciales son positivas: el cociente lo decide el signo de los coeficientes.
    if (Number.isFinite(evaluar(q, { [letra]: 0.37 })) && evaluar(q, { [letra]: 0.37 }) < 0) return nada();
    return buscar(fun("ln", q), letra, SIN_HECHOS, hondo + 1);
  }
  if (tipos.size === 1 && tipos.has("ln") && p.every((t) => t.e.every((k, i) => !k || !con.includes(i) || k === 1) && con.filter((i) => t.e[i]).length <= 1)) {
    const ks: [number, Racional][] = [], resto: E[] = [];
    let d: Poli | null = null;
    for (const t of p) {
      const i = con.find((j) => t.e[j]);
      if (i === undefined) { resto.push(C.monomio(t.c, t.e)); continue; }
      const otro = A.normal([{ e: t.e.map((k, j) => (j === i ? 0 : k)), c: UNO }]);
      if (d && !A.igual(d, otro)) return null;
      d = otro; ks.push([i, t.c]);
    }
    const g = ks.reduce((a, [, k]) => mcdBig(a, k.n), 0n), m = ks.reduce((a, [, k]) => (a * k.d) / mcdBig(a, k.d), 1n);
    const u = prod(...ks.map(([i, k]) => pot((C.nucleos[i].origen as { arg: E }).arg, num(cociente(k, rac(g, m))))));
    const c = div(prod(num(cociente(rac(-m), rac(g))), sum(...resto)), C.arbolPoli(d!)), ecuacion = menos(u, resto.length ? pot(NUM_E, c) : UN), r = buscar(ecuacion, letra, SIN_HECHOS, hondo + 1), e = C.arbolPoli(p);
    // Con otras letras no se puede comprobar: vale donde existen los logaritmos.
    if (letrasDe(e).length > 1) return { ...r, ceros: r.ceros.flatMap((z) => (z.v ? [conSi(z, ...ks.map(([i]): Condicion => ({ tipo: "positivo", e: poner((C.nucleos[i].origen as { arg: E }).arg, letra, z.v!) })))] : [])), falsos: [] };
    if (r.todos || r.tramo) return enTramos();
    const buenos = r.ceros.filter((z) => cumple(e, letra, z));
    return { ...nada(), ceros: buenos, falsos: [...r.falsos, ...r.ceros.filter((z) => !buenos.includes(z))], completo: r.completo, salvoCurvas: r.completo };
  }
  return null;
}
const mcdBig = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };

// ── Presentación ──
export const mismo = (a: Cero, b: Cero): boolean => a.v && b.v && clave(a.v) === clave(b.v) ? true : Number.isNaN(a.n) || Number.isNaN(b.n) ? Boolean(a.v && b.v && anula(menos(a.v, b.v))) : cerca(a.n, b.n) && (!a.v || !b.v || !signoDe(menos(a.v, b.v)));
const sinRepetir = (zs: readonly Cero[]): Cero[] => zs.reduce<Cero[]>((r, z) => { const i = r.findIndex((y) => clave(y.periodo ?? UN) === clave(z.periodo ?? UN) && mismo(y, z)); if (i < 0) r.push(z); else if (!r[i].v && z.v) r[i] = z; return r; }, []);
const ordenar = (zs: Cero[]): Cero[] => [...zs].sort((a, b) => a.n - b.n || 0);

/** `a − b = vueltas·periodo`, sin margen cuando los dos son exactos. */
const desfase = (a: Cero, b: Cero, vueltas: E, periodo: E): boolean => !a.v || !b.v || letrasDe(periodo).length > 0 || !signoDe(sum(a.v, neg(b.v), neg(prod(vueltas, periodo))));
/** Con letras: `a − b` y `periodo` se comparan en un punto cualquiera, y la igualdad se demuestra. */
function desfaseConLetras(a: Cero, b: Cero, parte: number, m: number, periodo: E): boolean {
  if (!a.v || !b.v || JSON.stringify((a.si ?? []).map((c) => c.tipo + clave(c.e))) !== JSON.stringify((b.si ?? []).map((c) => c.tipo + clave(c.e)))) return false;
  const en = Object.fromEntries(["k", ...letrasDe(sum(a.v, b.v, periodo))].map((l, i) => [l, 0.7312 + 0.3719 * i])), r = Math.round(evaluar(div(menos(a.v, b.v), periodo), en) - parte / m);
  return Number.isFinite(r) && anula(menos(menos(a.v, b.v), prod(num(rac(BigInt(parte + r * m), BigInt(m))), periodo)));
}
/** Un representante en `[0, periodo)` y `π/2 + 2kπ` con `3π/2 + 2kπ` como `π/2 + kπ`. */
export function fundir(zs: readonly Cero[]): Cero[] {
  const sueltos = zs.filter((z) => !z.periodo), familias = zs.filter((z): z is Cero & { periodo: E } => z.periodo !== null).map((z) => {
    const p = evaluar(z.periodo), vueltas = Math.floor(z.n / p + 1e-9);
    return !vueltas ? z : z.v ? ceroEn(menos(z.v, prod(num(vueltas), z.periodo)), z.periodo) : { ...z, n: z.n - vueltas * p };
  });
  const letra = sinRepetir(familias), sale: Cero[] = [];
  while (letra.length) {
    const z = letra[0], P = evaluar(z.periodo!), grupo = letra.filter((y) => clave(y.periodo!) === clave(z.periodo!));
    let hecho = false;
    for (let m = grupo.length; m > 1 && !hecho; m--) {
      const equis = Array.from({ length: m }, (_, k) => grupo.find((y) => { if (Number.isNaN(y.n) || Number.isNaN(z.n) || Number.isNaN(P)) return desfaseConLetras(y, z, k, m, z.periodo!); const r = (y.n - z.n - (k * P) / m) / P; return Math.abs(r - Math.round(r)) < 1e-9 && desfase(y, z, num(k + Math.round(r) * m, m), z.periodo!); }));
      if (equis.some((y) => !y) || new Set(equis).size !== m) continue;
      for (const y of equis) letra.splice(letra.indexOf(y!), 1);
      const periodo = simple(div(z.periodo!, num(m))), menor = (equis as Cero[]).reduce((a, b) => (b.n < a.n || ((Number.isNaN(a.n) || Number.isNaN(b.n)) && clave(b.v!).length < clave(a.v!).length) ? b : a));
      letra.push({ ...menor, periodo }); hecho = true;
    }
    if (!hecho) { sale.push(z); letra.shift(); }
  }
  // Una familia que ya está dentro de otra de periodo menor sobra.
  const dentro = (a: Cero, b: Cero): boolean => { const p = evaluar(b.periodo!), r = (a.n - b.n) / p, m = a.periodo ? evaluar(a.periodo) / p : 0; return Math.abs(r - Math.round(r)) < 1e-9 && desfase(a, b, num(Math.round(r)), b.periodo!) && Math.abs(m - Math.round(m)) < 1e-9; };
  const libres = sale.filter((a, i) => !sale.some((b, j) => i !== j && dentro(a, b) && !(dentro(b, a) && i < j)));
  return [...sinRepetir(sueltos).filter((z) => !libres.some((f) => dentro(z, f))), ...libres];
}

/** Lo que vale una expresión de la que, simplificada, no queda ninguna letra. */
export function valorConstante(expr: string): number | null {
  try { const e = simple(leerNormalizada(expr).e); return letrasDe(e).length ? null : evaluar(e); } catch (x) { if (x instanceof NoLegible) return null; throw x; }
}
