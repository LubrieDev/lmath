import { esEntero, rac } from "../math/racional";
import { type E, clave, conHijos, div, fun, hijos, inv, menos, num, prod, recorrer } from "./arbol";
import { Cuerpo, type Hechos } from "./cuerpo";
import { latex, partes } from "./escribir";
import { type Contexto, angulosDe, costo, deFactores, intentar, mejorForma, ordenar, potenciaDe, vale } from "./formas";
import type { Poli } from "./polinomios";

export const REGLAS_ALGEBRA = [
  "reducirTerminos", "comunDenominador", "factorizarAmbos", "cancelar", "conjugado", "radicales", "potencias", "logaritmos", "factoriales", "valorAbsoluto",
  "senosYCosenos", "identidadTrigonometrica", "hiperbolicas",
  "factorComun", "diferenciaCuadrados", "sumaCubos", "diferenciaCubos", "trinomioCuadrado", "trinomio", "agrupar", "raizRacional", "potenciaBinomio", "formarCuadrado", "factores", "formulaCuadratica",
  "binomio", "distributiva", "desarrollar", "sacarCoeficiente", "sumarYRestar", "dividirPolinomios", "coeficientesIndeterminados", "igualarCoeficientes", "separarLogaritmo", "sumaAProducto", "productoASuma", "anguloSuma",
] as const;
export type ReglaAlgebra = typeof REGLAS_ALGEBRA[number];
export interface PasoE {
  readonly e: E;
  readonly regla: ReglaAlgebra;
  /** Un renglón auxiliar que no es igual a la expresión: `3x+5 = A(x+1)+B(x−1)`. */
  readonly tex?: string;
  /** Lo que se usó: la raíz hallada. */
  readonly dato?: string;
}

const HIPERBOLICAS = new Set(["sinh", "cosh", "tanh", "coth", "sech", "csch", "asinh", "acosh", "atanh"]), TRIG = new Set(["sin", "cos", "tan", "cot", "sec", "csc"]), COCIENTES = new Set(["tan", "cot", "sec", "csc"]);
export function hay(e: E, f: (x: E) => boolean): boolean { let si = false; recorrer(e, (x) => { si ||= f(x); }); return si; }
const funcion = (e: E, s: ReadonlySet<string>): boolean => hay(e, (x) => x.t === "fun" && s.has(x.f));
const radical = (e: E): boolean => hay(e, (x) => x.t === "pot" && x.e.t === "num" && !esEntero(x.e.v));

function reglaDe(antes: E, despues: E): ReglaAlgebra {
  if (hay(antes, (x) => x.t === "fun" && x.f === "fact")) return "factoriales";
  if (hay(antes, (x) => x.t === "fun" && (x.f === "ln" || x.f === "log"))) return "logaritmos";
  if (funcion(antes, TRIG)) return "identidadTrigonometrica";
  if (funcion(antes, HIPERBOLICAS)) return "hiperbolicas";
  if (radical(partes(antes)[1]) && !radical(partes(despues)[1])) return "conjugado";
  if (radical(antes)) return "radicales";
  if (hay(antes, (x) => x.t === "fun" && x.f === "abs")) return "valorAbsoluto";
  if (hay(antes, (x) => x.t === "pot" && x.e.t !== "num")) return "potencias";
  return antes.t === "prod" && despues.t !== "sum" && !hay(antes, (x) => x.t === "sum") ? "potencias" : "reducirTerminos";
}

export const aSenosYCosenos = (e: E): E => {
  const x = conHijos(e, aSenosYCosenos);
  if (x.t !== "fun") return x;
  const [u] = x.xs, s = fun("sin", u), c = fun("cos", u);
  switch (x.f) { case "tan": return div(s, c); case "cot": return div(c, s); case "sec": return inv(c); case "csc": return inv(s); }
  return x;
};

/** Los renglones de una fracción: denominador común, factores a la vista y lo que se cancela. */
export function deFraccion(h: E, hechos: Hechos): PasoE[] {
  return intentar(() => {
    const { C, fs } = Cuerpo.de([h], hechos, { abrir: false }), f = C.bruta(h), sale: PasoE[] = [], { A } = C;
    const con = (n: E, d: Poli): E => prod(n, ...factoresE(C, d).map(inv));
    if (h.t === "sum" || hay(partes(h)[0], esFraccion) || hay(partes(h)[1], esFraccion)) {
      // 2x/3 + 1 sobre x sigue teniendo una fracción arriba: es (2x + 3)/(3x).
      const m = f.n.reduce((y, t) => y * rac(y, t.c.d).d, 1n);
      sale.push({ e: prod(num(rac(1n, m)), con(C.arbolPoli(A.escala(f.n, rac(m))), f.d)), regla: "comunDenominador" });
    }
    if (!f.n.length) return sale;
    const g = A.mcd(f.n, f.d), { c } = deFactores(C, f.n);
    if (!A.esConstante(g)) {
      sale.push({ e: con(prod(...factoresE(C, f.n)), f.d), regla: "factorizarAmbos" });
      const n = A.divide(f.n, g)!, d = A.divide(f.d, g)!;
      sale.push({ e: con(prod(...factoresE(C, n)), d), regla: "cancelar" });
    } else if (c.n !== 0n && angulosDe(C).length) sale.push({ e: con(prod(...factoresE(C, f.n)), f.d), regla: "identidadTrigonometrica" });
    void fs;
    return sale;
  }) ?? [];
}
const esFraccion = (e: E): boolean => e.t === "pot" && e.e.t === "num" && e.e.v.n < 0n;
const factoresE = (C: Cuerpo, p: Poli): E[] => {
  const { c, fs } = deFactores(C, p), es = ordenar(fs).map(({ p: q, k }) => potenciaDe(C, q, k, (r) => C.arbolPoli(r)));
  return [num(c), ...es];
};

function conjugado(h: E, hechos: Hechos): PasoE[] {
  const [n, d] = partes(h);
  if (d.t !== "sum" || d.xs.length !== 2 || !radical(d)) return [];
  const [a, b] = d.xs, c = menos(a, b);
  const cuadrado = intentar(() => { const { C, fs: [f] } = Cuerpo.de([prod(d, c)], hechos, { abrir: false }); return C.arbol(f); });
  if (!cuadrado || radical(cuadrado)) return [];
  return [{ e: prod(n, c, inv(prod(d, c))), regla: "conjugado" }, { e: prod(n, c, inv(cuadrado)), regla: "reducirTerminos" }];
}

/** El primer trozo, de dentro hacia fuera, que por sí solo se escribe más corto. */
function primero(e: E, x: Contexto, raizE = true): { h: E; m: E } | null {
  for (const h of hijos(e)) { const r = primero(h, x, false); if (r) return r; }
  // «1/cos x» suelto se deja: pasarlo a secante estorba a lo que viene después.
  if (!raizE && esFraccion(e) && funcion(e, TRIG)) return null;
  const m = mejorForma(e, x);
  return costo(m) < costo(e) - 1e-9 ? { h: e, m } : null;
}
const cambia = (e: E, h: E, m: E): E => clave(e) === clave(h) ? m : conHijos(e, (y) => cambia(y, h, m));

const PASOS = 12;
export function pasosHasta(e: E, meta: E, x: Contexto): PasoE[] {
  if (clave(e) === clave(meta)) return [];
  const sale: PasoE[] = [];
  let ahora = e;
  const pon = (n: E, regla: ReglaAlgebra): void => { if (clave(n) !== clave(ahora) && vale(e, n, x.hechos)) { sale.push({ e: n, regla }); ahora = n; } };
  if (e.t !== "fun" && funcion(e, COCIENTES)) pon(aSenosYCosenos(e), "senosYCosenos");
  while (sale.length < PASOS && clave(ahora) !== clave(meta)) {
    const p = primero(ahora, x);
    if (!p) break;
    const base = ahora, en = (n: E): E => cambia(base, p.h, n);
    const trozo = p.h;
    const previos = conjugado(trozo, x.hechos);
    const detalle = previos.length ? previos : hay(trozo, esFraccion) ? deFraccion(trozo, x.hechos) : [];
    for (const d of detalle) if (clave(d.e) !== clave(p.m)) pon(en(d.e), d.regla); else break;
    const ultima = detalle.find((d) => clave(d.e) === clave(p.m))?.regla;
    pon(en(p.m), ultima ?? (previos.length ? (hay(partes(trozo)[1], (y) => y.t === "sim") ? "cancelar" : "reducirTerminos") : reglaDe(trozo, p.m)));
    if (ahora === base) break;
  }
  if (clave(ahora) !== clave(meta)) sale.push({ e: meta, regla: reglaDe(ahora, meta) });
  // Reordenar factores no es un paso: de los dos renglones queda el último.
  const letras = (y: E): string => [...latex(y)].sort().join(""), distintos: PasoE[] = [];
  for (const p of sale) {
    // Volver a algo ya escrito es dar un rodeo: se quita.
    const vuelta = [e, ...distintos.map((d) => d.e)].findIndex((d) => letras(d) === letras(p.e));
    if (vuelta >= 0 && vuelta < distintos.length) { distintos.length = vuelta; continue; }
    const previo = distintos[distintos.length - 1];
    if (letras(previo?.e ?? e) !== letras(p.e)) distintos.push(p);
    else if (previo) distintos[distintos.length - 1] = { e: p.e, regla: previo.regla };
  }
  return distintos;
}
