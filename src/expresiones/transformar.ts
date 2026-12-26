// Las transformaciones que se eligen: desarrollar, completar el cuadrado, juntar en una fracción,
// fracciones simples, y cambios de trigonometría y logaritmos.

import { type Racional, UNO, cociente, rac } from "../math/racional";
import { type E, type Leida, UN, clave, conHijos, div, esNum, fun, inv, leer, letrasDe, menos, neg, num, porIncognita, pot, prod, recorrer, sim, sum } from "./arbol";
import { simple } from "./ceros";
import { type Condicion, condicionesDe, hechosDe } from "./condicionesEscritas";
import { Cuerpo, type Frac, type Hechos } from "./cuerpo";
import { latex, partes } from "./escribir";
import { costo, deFactores, intentar, juntarLogaritmos, ordenar, plegar } from "./formas";
import { type PasoE, type ReglaAlgebra, aSenosYCosenos, deFraccion, hay } from "./pasos";
import type { Poli } from "./polinomios";
import { type Transformada, comprobada } from "./simplificar";

const hechosEn = ({ e, noNegativos }: Leida): Hechos => hechosDe(condicionesDe(e, noNegativos));
const noAplica = (l: Leida): Transformada => comprobada(l, l.e, [], ["noAplica"]);
const crudaSuma = (...xs: E[]): E => (xs.length === 1 ? xs[0] : { t: "sum", xs });
/** Un solo cambio que se explica con una regla. */
const deUnPaso = (l: Leida, r: E | null, regla: ReglaAlgebra): Transformada => (r ? comprobada(l, r, [{ e: r, regla }]) : noAplica(l));

// ── Desarrollar ──
const esPotenciaDeSuma = (e: E): boolean => e.t === "pot" && e.b.t === "sum" && e.e.t === "num" && e.e.v.d === 1n && e.e.v.n > 1n;
const abrirPotencias = (C: Cuerpo, e: E): E => (esPotenciaDeSuma(e) ? C.arbol(C.leer(e)) : e.t === "sum" || e.t === "prod" ? conHijos(e, (x) => abrirPotencias(C, x)) : e);
function repartir(C: Cuerpo, e: E): E {
  if (e.t === "sum") return crudaSuma(...e.xs.flatMap((x) => { const y = repartir(C, x); return y.t === "sum" ? y.xs : [y]; }));
  if (e.t !== "prod" || !e.xs.some((x) => x.t === "sum")) return e;
  const sumandos = e.xs.reduce<E[]>((ts, x) => ts.flatMap((t) => (x.t === "sum" ? x.xs.map((y) => prod(t, y)) : [prod(t, x)])), [UN]);
  return crudaSuma(...sumandos.map((t) => { const [n, d] = partes(t); return div(C.arbol(C.leer(n)), d); }));
}
function desarrollada(C: Cuerpo, e: E): E {
  const f = C.leer(e);
  if (C.A.esConstante(f.d)) return C.arbolPoli(C.A.escala(f.n, cociente(UNO, f.d[0].c)));
  const grupos = new Map<string, { d: E; ns: E[] }>();
  for (const t of e.t === "sum" ? e.xs : [e]) {
    const [n, d] = partes(t), id = clave(d), g = grupos.get(id);
    if (g) g.ns.push(n); else grupos.set(id, { d, ns: [n] });
  }
  return sum(...[...grupos.values()].map(({ d, ns }) => div(C.arbol(C.leer(sum(...ns))), d)));
}
export function expandirLeida(l: Leida): Transformada {
  return intentar(() => {
    const { C } = Cuerpo.de([l.e], hechosEn(l), { abrir: false }), pasos: PasoE[] = [], uno = abrirPotencias(C, l.e), dos = repartir(C, uno), fin = desarrollada(C, l.e);
    pasos.push({ e: uno, regla: "binomio" }, ...(C.A.esConstante(C.leer(l.e).d) ? [{ e: dos, regla: "distributiva" as const }] : []), { e: fin, regla: "reducirTerminos" });
    return comprobada(l, fin, pasos);
  }) ?? comprobada(l, l.e, [], ["incompleta"]);
}
export const expandir = (tex: string): Transformada => expandirLeida(leer(tex));

// ── Completar el cuadrado ──
export function completarCuadrado(tex: string, letra?: string): Transformada {
  const l = leer(tex);
  return intentar(() => {
    const { C, fs: [f] } = Cuerpo.de([l.e], hechosEn(l), { abrir: false }), { A } = C;
    if (!A.esConstante(f.d)) return null;
    const p = A.escala(f.n, cociente(UNO, f.d[0].c)), vivas = C.nucleos.map((_, i) => i).filter((i) => C.nucleos[i].origen.tipo === "letra" && A.grado(p, i) === 2);
    const fijos = (i: number): boolean => A.coeficientes(p, i).slice(1).every((c) => A.esConstante(c)), pedida = vivas.filter((i) => letrasDe(C.nucleos[i].e)[0] === letra);
    const preferida = porIncognita(vivas.map((i) => letrasDe(C.nucleos[i].e)[0]))[0];
    const usan = letra ? pedida : vivas.some(fijos) ? vivas.filter(fijos) : vivas.filter((i) => letrasDe(C.nucleos[i].e)[0] === preferida);
    if (!usan.length) return null;
    const supuestos: Condicion[] = [], sacados: E[] = [], sumados: E[] = [], cuadrados: E[] = [];
    let resto: Frac = { n: p, d: A.uno() };
    for (const i of usan) {
      const [, b, a] = A.coeficientes(p, i), x = C.nucleos[i].e, uno = A.uno(), entre = (n: Poli, d: Poli): Frac => C.frac(n, d);
      if (!A.esConstante(a)) supuestos.push({ tipo: "noNulo", e: C.arbolPoli(a) });
      const m = entre(b, a), h = entre(b, A.escala(a, rac(2n))), aE = C.arbolPoli(a), hE = C.arbol(h);
      resto = C.resta(resto, { n: A.producto(a, A.variable(i, 2)), d: uno });
      resto = C.resta(resto, { n: A.producto(b, A.variable(i)), d: uno });
      resto = C.resta(resto, C.por({ n: a, d: uno }, C.potencia(h, 2)));
      const lineal = sum(pot(x, num(2)), prod(C.arbol(m), x));
      sacados.push(prod(aE, lineal));
      sumados.push(b.length ? prod(aE, crudaSuma(pot(x, num(2)), prod(C.arbol(m), x), pot(hE, num(2)), neg(pot(hE, num(2))))) : prod(aE, pot(x, num(2))));
      cuadrados.push(prod(aE, pot(sum(x, hE), num(2))));
    }
    const sueltos = usan.reduce((q, i) => A.normal(q.filter((t) => t.e[i] === 0)), p), cola = sueltos.length ? [C.arbolPoli(sueltos)] : [], fin = C.arbol(resto);
    const r = sum(...cuadrados, fin);
    return comprobada(l, r, [
      ...(sacados.some((x) => x.t === "prod") ? [{ e: crudaSuma(...sacados, ...cola), regla: "sacarCoeficiente" as const }] : []), { e: crudaSuma(...sumados, ...cola), regla: "sumarYRestar" }, { e: r, regla: "trinomioCuadrado" },
    ], [], supuestos);
  }) ?? noAplica(l);
}

// ── Una sola fracción ──
export function juntarFraccion(tex: string): Transformada {
  const l = leer(tex), pasos = deFraccion(l.e, hechosEn(l));
  return pasos.length ? comprobada(l, pasos[pasos.length - 1].e, pasos) : noAplica(l);
}

// ── Fracciones simples ──
const INCOGNITAS = ["A", "B", "C", "D", "F", "G", "H", "K", "L", "M", "N", "P", "Q", "R", "S", "T"];
/** `M·x = b` con coeficientes en el cuerpo; `null` si no hay una solución única. */
function resolverLineal(C: Cuerpo, M: Frac[][], b: Frac[]): Frac[] | null {
  const n = b.length, m = M.map((fila, i) => [...fila, b[i]]);
  for (let j = 0; j < n; j++) {
    const i = m.findIndex((fila, k) => k >= j && fila[j].n.length > 0);
    if (i < 0) return null;
    [m[i], m[j]] = [m[j], m[i]];
    const piv = m[j][j];
    m[j] = m[j].map((x) => C.entre(x, piv));
    for (let k = 0; k < n; k++) if (k !== j && m[k][j].n.length) { const q = m[k][j]; m[k] = m[k].map((x, c) => C.resta(x, C.por(q, m[j][c]))); }
  }
  return m.map((fila) => fila[n]);
}
export function fraccionesSimples(tex: string, letra?: string): Transformada {
  const l = leer(tex);
  return intentar(() => {
    const { C, fs: [f] } = Cuerpo.de([l.e], hechosEn(l), { abrir: false }), { A } = C;
    const candidatas = C.nucleos.map((_, i) => i).filter((i) => C.nucleos[i].origen.tipo === "letra" && A.grado(f.d, i) > 0), nombre = (i: number): string => letrasDe(C.nucleos[i].e)[0];
    const x = letra ?? porIncognita(candidatas.map(nombre))[0], i = candidatas.find((j) => nombre(j) === x);
    if (i === undefined) return null;
    const X = C.nucleos[i].e, { c, fs } = deFactores(C, f.d), factores = ordenar(fs.filter((q) => A.grado(q.p, i) > 0)), fuera = fs.filter((q) => A.grado(q.p, i) === 0).reduce((q, y) => A.producto(q, A.potencia(y.p, y.k)), A.constante(c));
    if (factores.length === 1 && factores[0].k === 1 && A.grado(f.n, i) < A.grado(f.d, i)) return null;
    // División larga en la letra, con coeficientes en el cuerpo.
    const D = A.coeficientes(factores.reduce((q, y) => A.producto(q, A.potencia(y.p, y.k)), A.uno()), i), g = D.length - 1, uno = A.uno(), fr = (p: Poli): Frac => C.frac(p, uno);
    let R: Frac[] = A.coeficientes(f.n, i).map((p) => C.frac(p, fuera));
    const Q: Frac[] = [];
    while (R.length > g) {
      const q = C.entre(R[R.length - 1], fr(D[g])), k = R.length - 1 - g;
      Q[k] = q;
      R = R.map((r, j) => (j >= k ? C.resta(r, C.por(q, fr(D[j - k] ?? []))) : r)).slice(0, -1);
    }
    while (R.length < g) R.push(C.numero(0));
    const enX = (cs: readonly (E | null)[]): E => sum(...cs.map((e, k) => (e ? prod(e, k ? pot(X, num(k)) : UN) : num(0))).reverse());
    const bases = factores.flatMap(({ p, k }) => Array.from({ length: k }, (_, j) => ({ p, j: j + 1, k })).flatMap((b) => Array.from({ length: A.grado(p, i) }, (_, s) => ({ ...b, s: A.grado(p, i) - 1 - s }))));
    const entero = factores.reduce((q, y) => A.producto(q, A.potencia(y.p, y.k)), uno), columna = bases.map(({ p, j, s }) => A.producto(A.divide(entero, A.potencia(p, j))!, A.variable(i, s)));
    const cols = columna.map((p) => A.coeficientes(p, i)), v = resolverLineal(C, R.map((_, fila) => cols.map((col) => fr(col[fila] ?? []))), R);
    if (!v) return null;
    const usadas = new Set(letrasDe(l.e)), letras = INCOGNITAS.filter((q) => !usadas.has(q)).slice(0, bases.length);
    if (letras.length < bases.length) return null;
    const trozos = (de: (n: number) => E): E[] => {
      const m = new Map<string, { d: E; cs: E[] }>();
      bases.forEach(({ p, j, s }, n) => { const d = pot(C.arbolPoli(p), num(j)), id = clave(d), y = m.get(id) ?? { d, cs: [] }; y.cs.push(prod(de(n), s ? pot(X, num(s)) : UN)); m.set(id, y); });
      return [...m.values()].map(({ d, cs }) => ({ n: sum(...cs), d })).filter(({ n }) => !esNum(n, 0)).map(({ n, d }) => div(n, d));
    };
    const abajo = prod(...factores.map(({ p, k }) => pot(C.arbolPoli(p), num(k)))), cocienteE = Q.length ? enX(Array.from({ length: Q.length }, (_, k) => (Q[k] ? C.arbol(Q[k]) : null))) : null, restoE = enX(R.map((r) => (r.n.length ? C.arbol(r) : null)));
    const sobre = (n: E): E => div(n, abajo), con = (...es: E[]): E => sum(...(cocienteE ? [cocienteE] : []), ...es), pasos: PasoE[] = [];
    const sinPartir = div(C.arbolPoli(f.n), prod(C.arbolPoli(fuera), abajo));
    pasos.push({ e: sinPartir, regla: "factores" });
    if (cocienteE) pasos.push({ e: con(sobre(restoE)), regla: "dividirPolinomios" });
    const fin = con(...trozos((n) => C.arbol(v[n]))), previa = cocienteE ? con(sobre(restoE)) : sinPartir;
    if (!esNum(restoE, 0)) {
      const ajenos = trozos((n) => sim(letras[n])), porFactor = new Map<string, { q: Poli; cs: E[] }>();
      bases.forEach(({ p, j, s }, n) => { const q = A.divide(entero, A.potencia(p, j))!, id = clave(C.arbolPoli(q)), y = porFactor.get(id) ?? { q, cs: [] }; y.cs.push(prod(sim(letras[n]), s ? pot(X, num(s)) : UN)); porFactor.set(id, y); });
      const productos = [...porFactor.values()].map(({ q, cs }) => prod(sum(...cs), ...deFactores(C, q).fs.map((y) => pot(C.arbolPoli(y.p), num(y.k)))));
      pasos.push({ e: previa, regla: "coeficientesIndeterminados", tex: `${latex(sobre(restoE))}=${ajenos.map(latex).join("+")}` });
      pasos.push({ e: previa, regla: "coeficientesIndeterminados", tex: `${latex(restoE)}=${productos.map(latex).join("+")}` });
      pasos.push({ e: previa, regla: "igualarCoeficientes", tex: letras.map((q, n) => `${q}=${latex(C.arbol(v[n]))}`).join(",\\;") });
    }
    pasos.push({ e: fin, regla: "coeficientesIndeterminados" });
    // El resultado puede dividir por algo que lo escrito no exige: `1/((x−a)(x−b))` pide `a ≠ b`.
    const supuestos = condicionesDe(fin).filter((y) => !letrasDe(y.e).includes(x));
    return comprobada(l, fin, pasos, [], supuestos);
  }) ?? noAplica(l);
}

// ── Trigonometría ──
export function pasarASenosYCosenos(tex: string): Transformada {
  const l = leer(tex), uno = aSenosYCosenos(l.e);
  if (clave(uno) === clave(l.e)) return noAplica(l);
  const pasos: PasoE[] = [{ e: uno, regla: "senosYCosenos" }, ...deFraccion(uno, hechosEn(l))];
  const fin = pasos[pasos.length - 1].e, [n, d] = partes(fin), corta = div(simple(n), d);
  if (costo(corta) < costo(fin) && !hay(corta, (x) => x.t === "fun" && ["tan", "cot", "sec", "csc"].includes(x.f))) pasos.push({ e: corta, regla: "identidadTrigonometrica" });
  return comprobada(l, pasos[pasos.length - 1].e, pasos);
}
/** Para escribir `cos 2x` con `cos x` hace falta tener `cos x` a mano. */
function angulosSueltos(e: E): E[] {
  const sale: E[] = [];
  recorrer(e, (x) => { if (x.t === "fun" && ["sin", "cos", "tan"].includes(x.f)) for (const u of x.xs[0].t === "sum" ? x.xs[0].xs : x.xs) if (u.t === "prod" && u.xs[0].t === "num" && u.xs[0].v.d === 1n) sale.push(fun("cos", prod(...u.xs.slice(1)))); });
  return sale;
}
const conNumeroSuelto = (u: E): boolean => { const v = simple(sum(u)); return v.t === "num" || (v.t === "sum" && v.xs.some((x) => x.t === "num")); };
export function abrirAngulos(tex: string): Transformada {
  const l = leer(tex);
  // cos(x−3) pediría escribir cos 3, y un número suelto se lee en grados.
  if (hay(l.e, (x) => x.t === "fun" && ["sin", "cos", "tan"].includes(x.f) && conNumeroSuelto(x.xs[0]))) return noAplica(l);
  return deUnPaso(l, hay(l.e, (x) => x.t === "fun" && (x.f === "sin" || x.f === "cos" || x.f === "tan")) ? intentar(() => { const { C, fs: [f] } = Cuerpo.de([aSenosYCosenos(l.e), ...angulosSueltos(l.e)], hechosEn(l), { abrir: true }); return C.arbol(f); }) : null, "anguloSuma");
}
export function productoASuma(tex: string): Transformada {
  const l = leer(tex);
  return deUnPaso(l, intentar(() => { const { C, fs: [f] } = Cuerpo.de([l.e], hechosEn(l), { abrir: false }), n = plegar(C, f.n); return n && div(n, C.arbolPoli(f.d)); }), "productoASuma");
}
export function sumaAProducto(tex: string): Transformada {
  const l = leer(tex), { e } = l;
  if (e.t !== "sum" || e.xs.length !== 2) return noAplica(l);
  const onda = (x: E): { k: Racional; f: string; u: E } | null => {
    const [k, y] = x.t === "prod" && x.xs.length === 2 && x.xs[0].t === "num" ? [x.xs[0].v, x.xs[1]] : [UNO, x];
    return y.t === "fun" && (y.f === "sin" || y.f === "cos") ? { k, f: y.f, u: y.xs[0] } : null;
  };
  const a = onda(e.xs[0]), b = onda(e.xs[1]);
  if (!a || !b || a.f !== b.f || a.k.d !== b.k.d || (a.k.n !== b.k.n && a.k.n !== -b.k.n)) return noAplica(l);
  const media = num(1, 2), s = simple(prod(sum(a.u, b.u), media)), d = simple(prod(menos(a.u, b.u), media)), igual = a.k.n === b.k.n, dos = num(rac(2n * a.k.n, a.k.d));
  const r = a.f === "sin" ? (igual ? prod(dos, fun("sin", s), fun("cos", d)) : prod(dos, fun("cos", s), fun("sin", d)))
    : igual ? prod(dos, fun("cos", s), fun("cos", d)) : prod(neg(dos), fun("sin", s), fun("sin", d));
  const [k, ...ondas] = r.t === "prod" ? r.xs : [UN, r];
  return deUnPaso(l, prod(k, ...ondas.map(simple)), "sumaAProducto");
}

// ── Logaritmos ──
function separado(C: Cuerpo, u: E): E | null {
  const f = C.leer(u), n = deFactores(C, f.n), d = deFactores(C, f.d), c = cociente(n.c, d.c);
  const fs = [...ordenar(n.fs), ...ordenar(d.fs).map(({ p, k }) => ({ p, k: -k }))], impares = fs.filter((x) => x.k % 2 && !["+", ">=0"].includes(C.signo(x.p) ?? ""));
  if (fs.length + (c.n === 1n && c.d === 1n ? 0 : 1) + (fs.some((x) => x.k !== 1) ? 1 : 0) < 2 && !fs.some(({ p }) => C.nucleos.some((o, i) => C.A.igual(p, C.A.variable(i)) && (o.origen.tipo === "radical" || o.origen.tipo === "exp")))) return null;
  const ts: E[] = [], positivo = rac(c.n < 0n ? -c.n : c.n, c.d);
  if (positivo.n !== 1n) ts.push(fun("ln", num(positivo.n)));
  if (positivo.d !== 1n) ts.push(neg(fun("ln", num(positivo.d))));
  for (const { p, k } of fs) {
    const o = C.nucleos.find((_, i) => C.A.igual(p, C.A.variable(i)))?.origen;
    if (o?.tipo === "radical") { ts.push(prod(num(rac(BigInt(k), BigInt(o.q))), fun("ln", o.base))); continue; }
    if (o?.tipo === "exp" && o.base.t === "sim" && o.base.s === "e") { ts.push(prod(num(k), C.arbol(o.ex))); continue; }
    const seguro = C.signo(p) === "+", solo = impares.length === 1 && impares[0].p === p;
    // Con un único factor de signo dudoso, que el producto sea positivo ya fija el suyo.
    const arg = seguro ? C.arbolPoli(p) : solo ? C.arbolPoli(c.n < 0n ? C.A.escala(p, rac(-1n)) : p) : fun("abs", C.arbolPoli(p));
    ts.push(prod(num(k), fun("ln", arg)));
  }
  return sum(...ts);
}
export function separarLogaritmos(tex: string): Transformada {
  const l = leer(tex);
  let cambia = false;
  const r = intentar(() => {
    const { C } = Cuerpo.de([l.e], hechosEn(l), { abrir: false });
    const baja = (e: E): E => {
      const x = conHijos(e, baja);
      if (x.t !== "fun" || (x.f !== "ln" && x.f !== "log")) return x;
      const s = separado(C, x.xs[0]);
      if (!s) return x;
      cambia = true;
      if (x.f === "ln") return s;
      return sum(...(s.t === "sum" ? s.xs : [s]).map((t) => { const y = enBase(t, x.xs[1]); return letrasDe(y).length ? y : simple(y); }));
    };
    return baja(l.e);
  });
  return deUnPaso(l, cambia ? r : null, "separarLogaritmo");
}
const enBase = (t: E, base: E): E => (t.t === "fun" && t.f === "ln" ? fun("log", t.xs[0], base) : t.t === "prod" && t.xs.some((y) => y.t === "fun" && y.f === "ln") ? prod(...t.xs.map((y) => (y.t === "fun" && y.f === "ln" ? enBase(y, base) : y))) : prod(t, inv(fun("ln", base))));
export function juntarEnUnLogaritmo(tex: string): Transformada {
  const l = leer(tex);
  return deUnPaso(l, intentar(() => {
    const { C, fs: [f] } = Cuerpo.de([l.e], hechosEn(l), { abrir: false }), js = juntarLogaritmos(C, f.n), j = js[js.length - 1];
    if (!j || !C.A.esConstante(f.d)) return null;
    const k = cociente(j.coef, f.d[0].c);
    return sum(prod(num(k), fun("ln", simple(j.arg))), j.resto.length ? C.arbol(C.frac(j.resto, f.d)) : num(0));
  }), "logaritmos");
}
