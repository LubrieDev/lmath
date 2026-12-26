import type { ReglaComun } from "../../desarrollo/contratos";
import {
  atomo, constanteDe, constanteP, derivarP, elevado, escalarP, inversoP, negadoP, potenciaP, productoP, restaP, sacarComun, sumaP, valorP, variable, variablesP,
  type Atomo, type Factor, type Poli, type Termino, entreP } from "./algebra";
import { aproximar, deFraccion, funcionX, numero, productoX, raizX, soloFraccion, soloSurdo, cocienteX, UNIDAD, type Exacto } from "./numero";

const fr = (n: number, d = 1): Exacto => deFraccion({ n: BigInt(n), d: BigInt(d) });
const UNO = constanteP(UNIDAD);
const suelta = (f: readonly Factor[], c: Exacto = UNIDAD): Poli => [{ c, m: f }];
const NOMBRE: Readonly<Partial<Record<Atomo["clase"], string>>> = { raiz: "sqrt", ln: "log" };

/** `ln 12` como `2 ln 2 + ln 3`: escrito siempre igual, lo que se cancela se cancela. */
function lnConstante(c: Exacto): Poli {
  const f = soloFraccion(c), surdo = soloSurdo(c);
  if (!f && surdo?.length === 1 && surdo[0].c.n > 0n) return sumaP(lnConstante(deFraccion(surdo[0].c)), escalarP(lnConstante(deFraccion({ n: surdo[0].r, d: 1n })), fr(1, 2)));
  if (!f || f.n <= 0n) return elevado(atomo("ln", constanteP(c)));
  let suma: Poli = [];
  for (const [entero, signo] of [[f.n, 1], [f.d, -1]] as const) {
    let n = entero;
    if (n > 1_000_000n) return elevado(atomo("ln", constanteP(c)));
    for (let p = 2n; n > 1n; p = p * p > n ? n : p + 1n) for (; n % p === 0n; n /= p) suma = sumaP(suma, escalarP(elevado(atomo("ln", constanteP(deFraccion({ n: p, d: 1n })))), fr(signo)));
  }
  return suma;
}

const mcd = (a: bigint, b: bigint): bigint => b === 0n ? (a < 0n ? -a : a) : mcd(b, a % b);
/** `A ± B` si `g = (A ± B)²`. */
export function cuadradoDe(g: Poli, signo: 1 | -1): Poli | null {
  if (g.length !== 3) return null;
  const raices = g.map((t): Poli | null => {
    const c = raizX(t.c);
    return c && t.m.every((f) => f.a.clase === "exp" || f.k % 2 === 0) ? suelta(t.m.map((f) => f.a.clase === "exp" ? { a: atomo("exp", escalarP(f.a.de, fr(f.k, 2))), k: 1 } : { a: f.a, k: f.k / 2 }), c) : null;
  });
  for (const [i, j, k] of [[0, 1, 2], [0, 2, 1], [1, 2, 0]]) {
    const [a, b] = [raices[i], raices[j]];
    if (a && b && restaP(escalarP(juntarExp(productoP(a, b)), fr(2 * signo)), [g[k]]).length === 0) return sumaP(a, escalarP(b, fr(signo)));
  }
  return null;
}
/** `√(2 - 2cos t) = 2 sin(t/2)` y `√(9cos²t - 9cos⁴t) = 3 sin t cos t`, salvo el signo. */
export function cuadradoTrigonometrico(g: Poli): Poli | null {
  const a = g.flatMap((t) => t.m).find((f) => f.a.clase === "cos")?.a;
  if (!a || g.length !== 2) return null;
  const c = elevado(a), s = elevado(atomo("sin", a.de)), mitad = escalarP(a.de, fr(1, 2)), base = g.find((t) => t.m.length === 0);
  const pruebas: [Poli, Poli, Exacto][] = base ? [[elevado(atomo("sin", mitad)), restaP(UNO, c), productoX(base.c, fr(2))], [elevado(atomo("cos", mitad)), sumaP(UNO, c), productoX(base.c, fr(2))]]
    : g.flatMap((t): [Poli, Poli, Exacto][] => aproximar(t.c) > 0 ? [[productoP(s, c), restaP(productoP(c, c), potenciaP(c, 4)!), t.c]] : []);
  for (const [raiz, cuadrado, k] of pruebas) {
    const r = raizX(k), medio = base ? fr(1, 2) : UNIDAD;
    if (r && restaP(escalarP(cuadrado, productoX(k, medio)), g).length === 0) return escalarP(raiz, r);
  }
  return null;
}
/** `e^a·e^b = e^(a+b)`. */
const juntarExp = (p: Poli): Poli => p.reduce<Poli>((s, t) => {
  const suyas = t.m.filter((f) => f.a.clase === "exp");
  if (suyas.length < 2) return sumaP(s, [t]);
  const total = suyas.reduce<Poli>((e, f) => sumaP(e, escalarP(f.a.de, fr(f.k))), []);
  return sumaP(s, productoP(suelta(t.m.filter((f) => f.a.clase !== "exp"), t.c), total.length ? elevado(atomo("exp", total)) : UNO));
}, []);

/** `√g` con los cuadrados fuera. Da por hecho que lo que sale es positivo: quien integra lo contrasta con números. */
export function raizP(g: Poli): Poli {
  const c = constanteDe(g), entera = g.length === 3 && g.some((t) => t.m.some((f) => f.a.clase === "exp")) ? cuadradoDe(g, 1) : null;
  if (entera) return entera;
  if (c) { const r = raizX(c); return r ? constanteP(r) : elevado(atomo("raiz", g)); }
  const { nucleo, fuera } = g.length > 1 ? sacarComun(g) : { nucleo: constanteP(g[0].c), fuera: g[0].m };
  const comunes = g.length > 1 ? variablesComunes(nucleo) : [];
  let dentro = comunes.length ? productoP(nucleo, suelta(comunes.map((f) => ({ a: f.a, k: -f.k })))) : nucleo, sale: Poli = UNO;
  for (const f of [...fuera, ...comunes]) {
    const mitad = f.a.clase === "exp" ? elevado(atomo("exp", escalarP(f.a.de, fr(f.k, 2)))) : f.a.clase === "pol" ? potenciaP(raizP(f.a.de), f.k) : potenciaP(elevado(f.a), Math.trunc(f.k / 2));
    if (!mitad) return elevado(atomo("raiz", g));
    sale = productoP(sale, mitad);
    if (f.a.clase !== "exp" && f.a.clase !== "pol" && f.k % 2 !== 0) dentro = productoP(dentro, potenciaP(elevado(f.a), f.k % 2)!);
  }
  const r = dentro.map((t) => soloFraccion(t.c));
  if (r.every((k) => k !== null)) {
    const m = r.reduce((s, k) => s / mcd(s, k!.d) * k!.d, 1n), n = r.reduce((s, k) => mcd(s, k!.n * (m / k!.d)), 0n), s = soloSurdo(raizX(deFraccion({ n, d: m })) ?? []);
    if (s?.length === 1) {
      dentro = escalarP(dentro, deFraccion({ n: m * s[0].r, d: n }));
      sale = escalarP(sale, deFraccion(s[0].c));
    }
  }
  const fijo = constanteDe(dentro), cerrada = fijo && raizX(fijo);
  return productoP(sale, cerrada ? constanteP(cerrada) : elevado(atomo("raiz", dentro)));
}
function variablesComunes(p: Poli): Factor[] {
  const [primero, ...resto] = p;
  return primero.m.flatMap((f): Factor[] => {
    if (f.a.clase !== "var") return [];
    const k = 2 * Math.trunc(Math.min(f.k, ...resto.map((t) => t.m.find((g) => g.a.clave === f.a.clave)?.k ?? 0)) / 2);
    return k > 0 ? [{ a: f.a, k }] : [];
  });
}

/** Una función de `g` en su forma más corta: valores notables, paridad y raíces simplificadas. */
function funcionDe(clase: Atomo["clase"], g: Poli): Poli {
  if (clase === "pol") return g;
  if (clase === "raiz") return raizP(g);
  const c = constanteDe(g), v = c && funcionX(NOMBRE[clase] ?? clase, [c]);
  if (v) return constanteP(v);
  if (c && clase === "ln") return lnConstante(c);
  if (g.length && ["sin", "cos", "tan", "atan", "asin"].includes(clase) && aproximar(g[0].c) < 0) {
    const s = elevado(atomo(clase, negadoP(g)));
    return clase === "cos" ? s : negadoP(s);
  }
  return elevado(atomo(clase, g));
}

const MAX_TERMINOS = 300;
function rehacer(p: Poli, nuevo: (a: Atomo) => Poli | null): Poli | null {
  let suma: Poli = [];
  for (const t of p) {
    let q: Poli = constanteP(t.c);
    for (const f of t.m) {
      const base = nuevo(f.a), w = base && potenciaP(base, f.k);
      if (!w || q.length * w.length > MAX_TERMINOS) return null;
      q = productoP(q, w);
    }
    suma = sumaP(suma, q);
  }
  return suma;
}

/** `sin² = 1 - cos²` (o al revés), para que lo igual se escriba igual. */
function pitagoras(p: Poli, quita: "sin" | "cos" = "sin"): Poli {
  const queda = quita === "sin" ? "cos" : "sin";
  return p.reduce<Poli>((s, t) => {
    let q: Poli = suelta(t.m.filter((f) => f.a.clase !== quita || f.k < 2), t.c);
    for (const f of t.m) if (f.a.clase === quita && f.k >= 2) {
      q = productoP(q, potenciaP(restaP(UNO, elevado(atomo(queda, f.a.de), 2)), Math.trunc(f.k / 2))!);
      if (f.k % 2) q = productoP(q, elevado(f.a));
    }
    return sumaP(s, q);
  }, []);
}

/** `(2x²+2y²)/(x²+y²)² = 2/(x²+y²)`; y `x²/(x²+y²)² + …` puede ser cero sin que lo parezca hasta ponerlo todo sobre lo mismo. */
function reducida(p: Poli): Poli {
  const { nucleo, fuera } = sacarComun(p);
  if (nucleo.length < 2) return nucleo.length ? p : [];
  for (const f of fuera) {
    if (f.k >= 0 || f.a.clase !== "pol" && f.a.clase !== "raiz" || f.a.de.length !== nucleo.length) continue;
    const c = cocienteX(nucleo[0].c, f.a.de[0].c);
    if (c && restaP(nucleo, escalarP(f.a.de, c)).length === 0) return productoP(suelta(fuera.filter((g) => g !== f), c), elevado(f.a, f.k + (f.a.clase === "pol" ? 1 : 2)));
  }
  return p;
}

/** Pone `q` en el lugar de `v` y simplifica; `null` si allí no existe. */
export function sustituirP(p: Poli, v: string, q: Poli): Poli | null {
  const dentro = (g: Poli): Poli | null => {
    const r = rehacer(g, (a) => {
      if (a.clase === "var") return a.clave === v ? q : elevado(a);
      const h = dentro(a.de);
      return h && funcionDe(a.clase, h);
    });
    return r && juntarExp(pitagoras(r));
  };
  const r = dentro(p);
  return r && r.length > 1 ? reducida(r) : r;
}
export const simplificarP = (p: Poli): Poli => sustituirP(p, "", []) ?? p;

const depende = (a: Atomo, v: string): boolean => a.clase === "var" ? a.clave === v : variablesP(a.de).has(v);
const potenciaDe = (t: Termino, v: string): number => t.m.find((f) => f.a.clase === "var" && f.a.clave === v)?.k ?? 0;
const sinV = (t: Termino, v: string): Poli => suelta(t.m.filter((f) => !(f.a.clase === "var" && f.a.clave === v)), t.c);
const esLibre = (p: Poli, v: string): boolean => !variablesP(p).has(v);

/** `g = a·v^m + c`, con `a` y `c` sin `v`. */
function binomio(g: Poli, v: string): { a: Poli; c: Poli; m: number } | null {
  const con = g.filter((t) => potenciaDe(t, v) !== 0), sin = g.filter((t) => potenciaDe(t, v) === 0);
  if (!con.length || !esLibre(sin, v)) return null;
  const m = potenciaDe(con[0], v), a = con.reduce<Poli>((s, t) => sumaP(s, sinV(t, v)), []);
  return m > 0 && con.every((t) => potenciaDe(t, v) === m) && esLibre(a, v) ? { a, c: sin, m } : null;
}

interface Hallada { readonly F: Poli; readonly usos: ReadonlySet<ReglaComun> }
const hallada = (F: Poli | null, ...usos: ReglaComun[]): Hallada | null => F && { F, usos: new Set(usos) };
const conUso = (h: Hallada | null, uso: ReglaComun): Hallada | null => h && { F: h.F, usos: new Set([...h.usos, uso]) };
const MAX_HONDO = 5;

function buscar(p: Poli, v: string, hondo: number): Hallada | null {
  if (hondo > MAX_HONDO) return null;
  if (esLibre(p, v)) return hallada(productoP(p, variable(v)));
  const junta = p.reduce<Poli>((s, t) => sumaP(s, reescribir(t, v)), []);
  p = junta;
  const grupos = new Map<string, { A: Factor[]; q: Poli }>();
  for (const t of p) {
    const A = t.m.filter((f) => f.a.clase !== "var" && depende(f.a, v)), clave = A.map((f) => `${f.a.clave}^${f.k}`).join("*"), g = grupos.get(clave) ?? { A, q: [] };
    grupos.set(clave, { A, q: sumaP(g.q, suelta(t.m.filter((f) => !A.includes(f)), t.c)) });
  }
  let F: Poli = [];
  const usos = new Set<ReglaComun>();
  for (const { A, q } of grupos.values()) {
    const h = deGrupo(q, A, v, hondo);
    if (!h) return null;
    F = sumaP(F, h.F);
    h.usos.forEach((u) => usos.add(u));
  }
  return { F, usos };
}

/** `√a·√b = √(ab)`, `tan = sin/cos` y un cuadrado perfecto que divide, como cuadrado. */
function reescribir(t: Termino, v: string): Poli {
  const raices = t.m.filter((f) => f.a.clase === "raiz" && depende(f.a, v));
  let q: Poli = suelta(t.m.filter((f) => raices.length < 2 || !raices.includes(f)), t.c);
  if (raices.length > 1) {
    const dentro = raices.reduce<Poli>((g, f) => productoP(g, f.a.de), UNO), abajo = raices.filter((f) => f.k < 0).reduce<Poli | null>((g, f) => g && entreP(g, f.a.de), UNO);
    q = abajo ? simplificarP(productoP(productoP(q, abajo), raizP(simplificarP(dentro)))) : [t];
  }
  return q.reduce<Poli>((s, w) => {
    let cambiado: Poli = suelta(w.m.filter((f) => f.a.clase !== "tan" && f.a.clase !== "pol"), w.c);
    for (const f of w.m) {
      if (f.a.clase === "tan") cambiado = productoP(cambiado, f.k > 0 ? suelta([{ a: atomo("cos", f.a.de), k: -f.k }, { a: atomo("sin", f.a.de), k: f.k }]) : elevado(f.a, f.k));
      if (f.a.clase === "pol") { const c = trinomio(f.a.de, v), raiz = c && c.resto.length === 0 ? c : null, abajo = raiz && potenciaP(raiz.base, 2 * f.k), a = raiz && potenciaP(raiz.a, f.k); cambiado = productoP(cambiado, abajo && a ? productoP(abajo, a) : elevado(f.a, f.k)); }
    }
    return sumaP(s, pitagoras(cambiado));
  }, []);
}

/** `a·v² + b·v + c = a·base² + resto`, con `base = v + b/2a`; `null` si no tiene término en `v`. */
function trinomio(g: Poli, v: string): { a: Poli; base: Poli; resto: Poli } | null {
  const de = (k: number): Poli => g.filter((t) => potenciaDe(t, v) === k).reduce<Poli>((s, t) => sumaP(s, sinV(t, v)), []);
  if (!g.every((t) => [0, 1, 2].includes(potenciaDe(t, v)) && esLibre(sinV(t, v), v))) return null;
  const [c, b, a] = [de(0), de(1), de(2)], corre = b.length && a.length ? entreP(b, escalarP(a, fr(2))) : null;
  return corre && { a, base: sumaP(variable(v), corre), resto: restaP(c, productoP(a, productoP(corre, corre))) };
}

function potencias(q: Poli, v: string, raiz = 0): Poli {
  return q.reduce<Poli>((s, t) => {
    const e = 2 * potenciaDe(t, v) + raiz + 2, resto = sinV(t, v);
    if (e === 0) return sumaP(s, productoP(resto, elevado(atomo("ln", variable(v)))));
    const signo = Math.sign(e), base = productoP(potenciaP(variable(v), raiz ? (e - signo) / 2 : e / 2)!, raiz ? elevado(atomo("raiz", variable(v)), signo) : UNO);
    return sumaP(s, escalarP(productoP(resto, base), fr(2, e)));
  }, []);
}
const esNatural = (q: Poli, v: string): boolean => q.every((t) => potenciaDe(t, v) >= 0) && q.every((t) => t.m.every((f) => f.a.clase === "var" || !depende(f.a, v)));

/** `∫ q·f(g)` con `g` lineal: tantas veces por partes como grado tenga `q`. */
function porPartes(q: Poli, a: Atomo, lineal: Poli, v: string): Hallada | null {
  let F: Poli = [], u: Poli | null = q, w: Poli = elevado(a), veces = 0;
  const integra = (p: Poli): Poli | null => {
    const [t] = p, f = t.m[0].a, s = f.clase === "exp" ? p : f.clase === "sin" ? negadoP(suelta([{ a: atomo("cos", f.de), k: 1 }], t.c)) : suelta([{ a: atomo("sin", f.de), k: 1 }], t.c);
    return s;
  };
  for (let signo = 1; u && u.length; signo = -signo, veces++) {
    const s = integra(w);
    if (!s || veces > 12) return null;
    w = s;
    const parte = productoP(u, w), entre = potenciaP(lineal, veces + 1), cociente: Poli | null = entre && entreP(parte, entre);
    if (!cociente) return null;
    F = signo > 0 ? sumaP(F, cociente) : restaP(F, cociente);
    u = derivarP(u, v);
  }
  return u ? hallada(F, ...(veces > 1 ? ["porPartes" as const] : [])) : null;
}

/** Cuadráticas `a·v² + c` que dividen o van dentro de una raíz. */
function cuadratica(q: Poli, { a: at, k }: Factor, v: string): Hallada | null {
  const b = binomio(at.de, v);
  if (!b || b.m !== 2 || !b.c.length) return null;
  const x = variable(v), sa = aproximar(b.a[0].c) > 0, sc = aproximar(b.c[0].c) > 0, G = elevado(at);
  const ra = raizP(sa ? b.a : negadoP(b.a)), rc = raizP(sc ? b.c : negadoP(b.c)), entreRaices = entreP(ra, rc), inverso = inversoP(ra);
  if (!entreRaices || !inverso) return null;
  if (at.clase === "pol" && k === -1) {
    const escala = inversoP(productoP(ra, rc));
    if (!q.every((t) => potenciaDe(t, v) === 0) || !escala) return null;
    if (sa === sc) return hallada(productoP(q, productoP(elevado(atomo("atan", productoP(x, entreRaices))), sa ? escala : negadoP(escala))));
    const ln = (g: Poli): Poli => elevado(atomo("ln", g)), ax = productoP(x, ra), mas = ln(sumaP(ax, rc));
    return hallada(productoP(q, productoP(sa ? restaP(ln(restaP(ax, rc)), mas) : restaP(mas, ln(restaP(rc, ax))), escalarP(escala, fr(1, 2)))), "fraccionesSimples");
  }
  if (at.clase !== "raiz" || Math.abs(k) !== 1 || !sa && !sc) return null;
  /** `∫ 1/√(av²+c)`. */
  const base = productoP(sa ? elevado(atomo("ln", sumaP(productoP(x, ra), G))) : elevado(atomo("asin", productoP(x, entreRaices))), inverso), entreA = entreP(b.c, b.a), unoEntreA = inversoP(b.a);
  if (!entreA || !unoEntreA) return null;
  /** `I_m = ∫ v^m/√`, por la recurrencia `m·a·I_m = v^(m-1)·√ - (m-1)·c·I_(m-2)`. */
  const I = (m: number): Poli => m === 0 ? base : restaP(escalarP(productoP(productoP(potenciaP(x, m - 1)!, G), unoEntreA), fr(1, m)), escalarP(productoP(I(m - 2), entreA), fr(m - 1, m)));
  let F: Poli = [];
  for (const t of q) {
    const n = potenciaDe(t, v), resto = sinV(t, v);
    if (n < 0 || n % 2) return null;
    F = sumaP(F, productoP(resto, k === -1 ? I(n) : sumaP(productoP(I(n + 2), b.a), productoP(I(n), b.c))));
  }
  return hallada(F, "cambio");
}

/** `v^k/(a·v^m + c)` sin parte entera. */
function dividir(q: Poli, g: Poli, v: string): { entera: Poli; resto: Poli } | null {
  const b = binomio(g, v), a = b && inversoP(b.a);
  if (!b || !a || !q.some((t) => potenciaDe(t, v) >= b.m)) return null;
  let entera: Poli = [], resto = q;
  for (let i = 0; i < 24; i++) {
    const t = resto.find((w) => potenciaDe(w, v) >= b.m);
    if (!t) return { entera, resto };
    const c = productoP(productoP(sinV(t, v), a), potenciaP(variable(v), potenciaDe(t, v) - b.m)!);
    entera = sumaP(entera, c); resto = restaP(resto, productoP(c, g));
  }
  return null;
}

function deGrupo(q: Poli, A: readonly Factor[], v: string, hondo: number): Hallada | null {
  if (A.length === 0) return hallada(potencias(q, v));
  const [uno] = A, x = variable(v), entero = productoP(q, suelta(A)), [cl] = [uno.a.clase];
  const mismo = A.length === 1 && uno.a.de.length === 1 && uno.a.de[0].m.length === 1 && uno.a.de[0].m[0].a.clave === v && uno.a.de[0].m[0].k === 1;
  if (A.length === 1) {
    if (mismo && cl === "raiz" && constanteDe(entreP(uno.a.de, x) ?? x)) {
      const c = raizX(uno.a.de[0].c);
      if (c && uno.a.clave === atomo("raiz", x).clave) return hallada(potencias(q, v, uno.k));
    }
    const b = binomio(uno.a.de, v);
    if (cl === "exp" && uno.k !== 1) return buscar(productoP(q, elevado(atomo("exp", escalarP(uno.a.de, fr(uno.k))))), v, hondo + 1);
    if (b?.m === 1 && uno.k === 1 && (cl === "exp" || cl === "sin" || cl === "cos") && esNatural(q, v)) return porPartes(q, uno.a, b.a, v);
    if (cl === "cos" && uno.k === -2 && b?.m === 1 && esLibre(q, v)) return hallada(entreP(productoP(q, elevado(atomo("tan", uno.a.de))), b.a));
    if (cl === "cos" && uno.k > 1 && uno.k % 2 === 0) {
      const doble = escalarP(sumaP(UNO, elevado(atomo("cos", escalarP(uno.a.de, fr(2))))), fr(1, 2)), w = potenciaP(doble, uno.k / 2);
      return w && conUso(buscar(productoP(q, w), v, hondo + 1), "identidad");
    }
    if ((cl === "ln" || cl === "atan" || cl === "asin") && (uno.k === 1 || cl === "ln" && uno.k > 1)) {
      const Q = buscar(q, v, hondo + 1), d = derivarP(uno.a.de.length ? elevado(uno.a, uno.k) : [], v), resto = Q && d && buscar(simplificarP(productoP(Q.F, d)), v, hondo + 1);
      if (Q && resto) return conUso(hallada(restaP(productoP(Q.F, elevado(uno.a, uno.k)), resto.F), ...Q.usos, ...resto.usos), "porPartes");
    }
    const d = cl === "pol" && uno.k === -1 && esNatural(q, v) ? dividir(q, uno.a.de, v) : null;
    if (d) return conUso(buscar(sumaP(d.entera, productoP(d.resto, elevado(uno.a, -1))), v, hondo + 1), "division");
    const c = cuadratica(q, uno, v);
    if (c) return c;
  }
  if (A.length === 2 && A.every((f) => (f.a.clase === "sin" || f.a.clase === "cos") && f.k === 1)) {
    const [f, g] = A[0].a.clase === "sin" ? A : [A[1], A[0]], menos = restaP(f.a.de, g.a.de), mas = sumaP(f.a.de, g.a.de);
    if (menos.length || !esLibre(q, v)) {
      const de = (c: "sin" | "cos", h: Poli): Poli => funcionDe(c, h), w = f.a.clase !== g.a.clase ? sumaP(de("sin", mas), de("sin", menos)) : f.a.clase === "sin" ? restaP(de("cos", menos), de("cos", mas)) : sumaP(de("cos", menos), de("cos", mas));
      return conUso(buscar(escalarP(productoP(q, w), fr(1, 2)), v, hondo + 1), "identidad");
    }
  }
  const u = `u${hondo}`, U = variable(u);
  const intentar = (cambio: Poli, enU: (r: Poli) => Poli | null, lineal: boolean): Hallada | null => {
    const d = derivarP(cambio, v), r = d && d.length ? entreP(entero, d) : null, s = r && enU(r);
    if (!s || !esLibre(s, v)) return null;
    const h = buscar(simplificarP(s), u, hondo + 1), F = h && sustituirP(h.F, u, cambio);
    return F && lineal ? hallada(F, ...h.usos) : conUso(hallada(F, ...h?.usos ?? []), "cambio");
  };
  // Los cuadrados del seno se escriben con cosenos, así que en `cos³` el seno que sirve de cambio no aparece.
  const senos = A.filter((f) => f.a.clase === "cos" && f.k > 1 && f.k % 2 === 1).map((f) => ({ a: atomo("sin", f.a.de) }));
  for (const { a } of [...A, ...senos]) {
    if (a.clase === "sin" || a.clase === "cos" || a.clase === "tan" || a.clase === "exp" || a.clase === "ln" || a.clase === "atan" || a.clase === "asin") {
      const h = intentar(elevado(a), (r) => rehacer(pitagoras(r, a.clase === "sin" ? "cos" : "sin"), (o) => o.clave === a.clave ? U : elevado(o)), false);
      if (h) return h;
    }
    const tri = trinomio(a.de, v), corrido = tri && restaP(U, restaP(tri.base, x));
    if (corrido) { const h = intentar(tri.base, (r) => sustituirP(r, v, corrido), true); if (h) return conUso(h, "completarCuadrado"); }
    const b = binomio(a.de, v), trivial = b?.m === 1 && b.c.length === 0 && constanteDe(b.a) !== null && soloFraccion(constanteDe(b.a)!)?.n === 1n && soloFraccion(constanteDe(b.a)!)?.d === 1n;
    if (trivial || a.de.length === 0) continue;
    const base = b && entreP(restaP(U, b.c), b.a), h = intentar(a.de, (r) => {
      const conU = rehacer(r, (o) => o.clase !== "var" && restaP(o.de, a.de).length === 0 ? funcionDe(o.clase, U) : elevado(o));
      if (!conU || !b || !base) return conU;
      return conU.reduce<Poli | null>((s, t) => { const k = potenciaDe(t, v) / b.m, w = Number.isInteger(k) ? potenciaP(base, k) : null; return s && w && sumaP(s, productoP(sinV(t, v), w)); }, []);
    }, b?.m === 1);
    if (h) return h;
  }
  for (const a of [...A.map((f) => f.a).filter((f) => f.clase === "exp"), ...interiores(A, v)]) {
    const h = intentar(elevado(a), (r) => enFuncionDe(r, a, U), false);
    if (h) return h;
  }
  return null;
}

/** `r` escrito en `U = a`, también por dentro de una raíz: allí `e^(2x)` es `U²` y `sin²`, `1 - U²`. */
function enFuncionDe(r: Poli, a: Atomo, U: Poli): Poli | null {
  const limpio = a.clase === "sin" || a.clase === "cos" ? pitagoras(r, a.clase === "sin" ? "cos" : "sin") : r;
  return rehacer(limpio, (o) => {
    if (o.clave === a.clave) return U;
    if (o.clase === "exp" && a.clase === "exp") {
      const k = entreP(o.de, a.de), c = k && constanteDe(k), n = c && soloFraccion(c);
      return n?.d === 1n ? potenciaP(U, Number(n.n)) : elevado(o);
    }
    if (o.clase !== "raiz" && o.clase !== "pol" && o.clase !== "ln") return elevado(o);
    const h = enFuncionDe(o.de, a, U);
    return h && funcionDe(o.clase, h);
  });
}
/** Las funciones que hay dentro de raíces y denominadores. */
const interiores = (A: readonly Factor[], v: string): Atomo[] => [...new Map(A.filter((f) => f.a.clase === "raiz" || f.a.clase === "pol").flatMap((f) => f.a.de.flatMap((t) => t.m)).filter((f) => ["sin", "cos", "exp", "ln"].includes(f.a.clase) && depende(f.a, v)).map((f) => [f.a.clave, f.a] as const)).values()];

const MUESTRAS = [0.37, 0.83, 1.29, 1.71, 2.23, -0.61];
/** Una primitiva en `v`, con las demás letras como constantes, y lo que hizo falta para hallarla; se comprueba derivando. */
export function primitivaP(p: Poli, v: string, valores: readonly number[] = MUESTRAS): Hallada | null {
  const h = buscar(simplificarP(p), v, 0), d = h && derivarP(h.F, v);
  if (!h || !d) return null;
  const otras = [...variablesP(p)].filter((o) => o !== v);
  let vistos = 0;
  for (const [i, x] of valores.entries()) {
    const en = new Map([[v, numero(x)], ...otras.map((o, j) => [o, numero(0.45 + 0.31 * ((i + 2 * j) % 4))] as const)]), a = valorP(p, en).n, b = valorP(d, en).n;
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (Math.abs(a - b) > 1e-7 * (1 + Math.abs(a))) return null;
    vistos++;
  }
  return vistos >= 2 ? { F: h.F.filter((t) => t.m.some((f) => depende(f.a, v))), usos: h.usos } : null;
}

export interface Tramo { readonly v: string; readonly desde: Poli; readonly hasta: Poli }
export interface Barrow { readonly F: Poli; readonly valor: Poli; readonly usos: ReadonlySet<ReglaComun> }
/** `∫ p dv` entre dos extremos que pueden llevar las otras letras. */
export function definidaP(p: Poli, { v, desde, hasta }: Tramo): Barrow | null {
  const h = primitivaP(p, v), b = h && sustituirP(h.F, v, hasta), a = h && sustituirP(h.F, v, desde);
  return h && a && b ? { F: h.F, usos: h.usos, valor: restaP(b, a) } : null;
}

/** `ln 5 + ln 2` se lee mejor como `ln 10`: solo para enseñarlo. */
export function juntarLn(p: Poli): Poli {
  const de = (t: Termino): { c: ReturnType<typeof soloFraccion>; n: ReturnType<typeof soloFraccion> } | null => {
    const [f] = t.m, k = t.m.length === 1 && f.a.clase === "ln" && f.k === 1 ? constanteDe(f.a.de) : null, n = k && soloFraccion(k), c = n && soloFraccion(t.c);
    return n && c ? { c, n } : null;
  };
  const suyos = p.flatMap((t) => { const d = de(t); return d ? [{ t, c: d.c!, n: d.n!.n }] : []; });
  if (suyos.length < 2) return p;
  const m = suyos.reduce((s, { c }) => s / mcd(s, c.d) * c.d, 1n), g = suyos.reduce((s, { c }) => mcd(s, c.n * (m / c.d)), 0n);
  let [n, d] = [1n, 1n];
  for (const { c, n: base } of suyos) {
    const k = c.n * (m / c.d) / g;
    if (k > 20n || k < -20n) return p;
    if (k > 0n) n *= base ** k; else d *= base ** -k;
  }
  if (n > 9999n || d > 9999n) return p;
  const signo = n > d ? 1n : -1n;
  return [...p.filter((t) => !suyos.some((s) => s.t === t)), ...escalarP(elevado(atomo("ln", constanteP(deFraccion(signo > 0n ? { n, d } : { n: d, d: n })))), deFraccion({ n: signo * g, d: m }))];
}
