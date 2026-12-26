import { desdeDecimal, rac, type Racional } from "../math/racional";
import { deRacional, entero, esNulo, valor } from "../geometria/surdo";
import {
  I, NULO, anguloDe, anguloExacto, conjugar, cosenoDe, deReal, dePolar, dividir, esCero, esFinito, esReal, exponencial,
  multiplicarC, opuesto, potencia, raices, restar, senoDe, sumar, type Angulo, type Complejo,
} from "./numero";

export type Funcion = "conj" | "re" | "im" | "abs" | "arg" | "raiz" | "cos" | "sin" | "cis" | "exp" | "ln";
export type Nodo =
  | { readonly t: "num"; readonly v: string }
  | { readonly t: "i" } | { readonly t: "pi" } | { readonly t: "e" }
  | { readonly t: "nombre"; readonly n: string }
  | { readonly t: "neg"; readonly a: Nodo }
  | { readonly t: "op"; readonly op: "+" | "-" | "*" | "/"; readonly a: Nodo; readonly b: Nodo }
  | { readonly t: "pot"; readonly a: Nodo; readonly b: Nodo }
  | { readonly t: "fn"; readonly f: Funcion; readonly a: Nodo; readonly indice?: number }
  | { readonly t: "grados"; readonly a: Nodo }
  | { readonly t: "polar"; readonly a: Nodo; readonly b: Nodo };

const FUNCIONES: ReadonlyMap<string, Funcion> = new Map(Object.entries<Funcion>({
  conj: "conj", overline: "conj", bar: "conj", re: "re", im: "im", abs: "abs", mod: "abs", arg: "arg", sqrt: "raiz",
  cos: "cos", sin: "sin", sen: "sin", cis: "cis", exp: "exp", ln: "ln", log: "ln",
}));
export const GRIEGAS: ReadonlySet<string> = new Set(["alpha", "beta", "gamma", "delta", "zeta", "eta", "xi", "omega", "lambda", "mu", "rho", "sigma", "theta", "phi", "varphi", "psi"]);
const SUPERINDICES = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const FICHA = /_(?:\d{1,2}|[a-zA-Z])|\d+(?:\.\d+)?|\.\d+|\\[a-zA-Z]+|[a-zA-Z]+|[-+*/^(){}[\]|°∠=,:]|√|\S/g;

export function limpiarTexto(s: string): string {
  return s.replace(/\\(?:left|right|big|Big|displaystyle)(?![a-zA-Z])/g, "").replace(/\\[,;:!]|\\q?quad(?![a-zA-Z])|\$/g, " ")
    .replace(/\\(?:operatorname|mathrm|text|mathbf)\s*\{\s*([a-zA-Z]+)\s*\}/g, " $1 ")
    .replace(/\\d?t?frac(?![a-zA-Z])/g, "\\frac").replace(/\^\s*\{?\s*\\circ\s*\}?|\\degree(?![a-zA-Z])/g, "°").replace(/\\angle(?![a-zA-Z])/g, "∠")
    .replace(/\\(?:cdot|times)(?![a-zA-Z])|[·×]/g, "*").replace(/\\div(?![a-zA-Z])|÷/g, "/").replace(/[−–]/g, "-").replace(/\\pi(?![a-zA-Z])|π/g, " pi ")
    .replace(/\\(?:l|r)?vert(?![a-zA-Z])/g, "|").replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^{${[...m].map((c) => SUPERINDICES.indexOf(c)).join("")}}`)
    .replace(/_\s*(?:\{\s*(\w+)\s*\}|(\w))/g, (_, a?: string, b?: string) => `_${a ?? b} `);
}

/** El nombre de un número, sin barra y con su subíndice: `z`, `z_1`, `omega`. */
export function leerNombre(texto: string): string | null {
  const m = /^\\?([a-zA-Z]+)(?:_?(\d{1,2})|_([a-zA-Z]))?$/.exec(limpiarTexto(texto).replace(/\s+/g, ""));
  if (!m || (m[1].length > 1 && !GRIEGAS.has(m[1])) || /^[ie]$/.test(m[1])) return null;
  const sub = m[2] ?? m[3];
  return sub ? `${m[1]}_${sub}` : m[1];
}

/** Las letras seguidas se separan: funciones y griegas enteras, y el resto una a una. */
function partirPalabra(p: string): string[] {
  const sale: string[] = [];
  let resto = p;
  while (resto) {
    const larga = [...FUNCIONES.keys(), "pi", ...[...GRIEGAS].filter((g) => g.length > 2)].filter((c) => resto.toLowerCase().startsWith(c) && (c.length > 2 || c === "pi" || resto.length === c.length))
      .sort((a, b) => b.length - a.length)[0];
    const corte = larga?.length ?? 1;
    sale.push(larga ?? resto[0]);
    resto = resto.slice(corte);
  }
  return sale;
}

function fichar(texto: string): string[] {
  const sale: string[] = [];
  for (const f of limpiarTexto(texto).match(FICHA) ?? []) {
    if (/^\\?[a-zA-Z]+$/.test(f)) {
      const limpia = f.replace("\\", "");
      if (f.startsWith("\\") && !FUNCIONES.has(limpia.toLowerCase()) && !GRIEGAS.has(limpia) && limpia !== "frac") sale.push("?");
      else sale.push(...f.startsWith("\\") ? [limpia.toLowerCase()] : partirPalabra(f));
    } else sale.push(f);
  }
  return sale;
}

const NUMERO = /^[\d.]/;
const op = (o: "+" | "-" | "*" | "/", a: Nodo, b: Nodo): Nodo => ({ t: "op", op: o, a, b });

/** Lee una expresión compleja escrita en LaTeX o a mano; `null` si no lo es. */
export function leerExpresion(texto: string): Nodo | null {
  const f = fichar(texto);
  let i = 0, barras = 0;
  class Ilegible extends Error {}
  const falla = (): never => { throw new Ilegible(); };
  const exigir = (c: string): void => { if (f[i++] !== c) falla(); };
  const suma = (): Nodo => {
    let a = producto();
    while (f[i] === "+" || f[i] === "-") { const o = f[i++] as "+" | "-"; a = op(o, a, producto()); }
    return a;
  };
  const empieza = (c: string | undefined): boolean =>
    c !== undefined && (NUMERO.test(c) || /^[a-zA-Z]/.test(c) || c === "(" || c === "{" || c === "√" || (c === "|" && barras === 0));
  const producto = (): Nodo => {
    let a = unario();
    for (;;) {
      if (f[i] === "*" || f[i] === "/") { const o = f[i++] as "*" | "/"; a = op(o, a, unario()); }
      else if (empieza(f[i])) a = op("*", a, polar());
      else return a;
    }
  };
  const unario = (): Nodo => {
    if (f[i] === "-") { i++; return { t: "neg", a: unario() }; }
    if (f[i] === "+") { i++; return unario(); }
    return polar();
  };
  const polar = (): Nodo => {
    const a = elevado();
    if (f[i] !== "∠") return a;
    i++;
    return { t: "polar", a, b: argumento() };
  };
  const elevado = (): Nodo => {
    let a = atomo();
    if (f[i] === "^") { i++; a = { t: "pot", a, b: grupoCorto() }; }
    while (f[i] === "°") { i++; a = { t: "grados", a }; }
    return a;
  };
  const grupoCorto = (): Nodo => {
    if (f[i] === "-") { i++; return { t: "neg", a: grupoCorto() }; }
    return f[i] === "{" ? entreLlaves() : atomo();
  };
  const entreLlaves = (): Nodo => { exigir("{"); const a = suma(); exigir("}"); return a; };
  /** Lo que sigue a `cos` o `∠` sin paréntesis: `\frac{\pi}{3}`, `2\pi/5`, `-30°`. */
  const argumento = (): Nodo => {
    if (f[i] === "-") { i++; return { t: "neg", a: argumento() }; }
    if (f[i] === "+") i++;
    let a = elevado();
    for (;;) {
      const c = f[i];
      if (c === "/") { i++; a = op("/", a, elevado()); }
      else if (c !== undefined && c !== "i" && (NUMERO.test(c) || c === "frac" || c === "pi" || (/^[a-zA-Z]/.test(c) && !FUNCIONES.has(c)))) a = op("*", a, elevado());
      else return a;
    }
  };
  const atomo = (): Nodo => {
    const c = f[i++];
    if (c === undefined) return falla();
    if (NUMERO.test(c)) return { t: "num", v: c };
    if (c === "(") { const guardadas = barras; barras = 0; const a = suma(); exigir(")"); barras = guardadas; return a; }
    if (c === "{") { i--; return entreLlaves(); }
    if (c === "|") { barras++; const a = suma(); exigir("|"); barras--; return { t: "fn", f: "abs", a }; }
    if (c === "√") return { t: "fn", f: "raiz", a: elevado() };
    if (c === "i" || c === "e" || c === "pi") return { t: c };
    if (c === "frac") { const a = grupoCorto(), b = grupoCorto(); return op("/", a, b); }
    const fn = FUNCIONES.get(c);
    if (fn) {
      let indice: number | undefined;
      if (fn === "raiz" && f[i] === "[") {
        i++;
        indice = Number(f[i++]);
        exigir("]");
        if (!Number.isInteger(indice) || indice < 2 || indice > 24) falla();
      }
      return { t: "fn", f: fn, a: f[i] === "(" || f[i] === "{" || f[i] === "|" ? atomo() : argumento(), ...(indice ? { indice } : {}) };
    }
    if (!/^[a-zA-Z]/.test(c)) return falla();
    const sub = f[i]?.startsWith("_") ? f[i++].slice(1) : c.length === 1 && /^\d{1,2}$/.test(f[i] ?? "") ? f[i++] : "";
    return { t: "nombre", n: sub ? `${c}_${sub}` : c };
  };
  try {
    const a = suma();
    return i === f.length ? a : null;
  } catch (e) {
    if (e instanceof Ilegible) return null;
    throw e;
  }
}

export function nombresDe(n: Nodo): ReadonlySet<string> {
  const s = new Set<string>(), ver = (x: Nodo): void => {
    if (x.t === "nombre") s.add(x.n);
    if ("a" in x) ver(x.a);
    if ("b" in x) ver(x.b);
  };
  ver(n);
  return s;
}

export type Contexto = ReadonlyMap<string, Complejo>;
export type Falla = { readonly tipo: "desconocido"; readonly nombre: string } | { readonly tipo: "division" } | { readonly tipo: "incalculable" };
export class ErrorComplejo extends Error { constructor(readonly falla: Falla) { super(falla.tipo); } }
const fallar = (falla: Falla): never => { throw new ErrorComplejo(falla); };

export const enteroDe = (z: Complejo): number | null => esReal(z) && Number.isInteger(z.re.n) && Math.abs(z.re.n) <= 1000 ? z.re.n : null;
const racionalDe = (z: Complejo): Racional | null => z.re.x && esNulo(z.im) && z.re.x.length <= 1 && (z.re.x[0]?.r ?? 1n) === 1n ? z.re.x[0]?.c ?? rac(0n) : null;

/** El valor con π valiendo 180 y `°` sin efecto: el ángulo en grados, exacto si es racional. */
function enGrados(n: Nodo, ctx: Contexto): Racional | null {
  try {
    const g = racionalDe(evaluar(n, ctx, true)), r = evaluar(n, ctx);
    return g && Math.abs(Number(g.n) / Number(g.d) * Math.PI / 180 - r.re.n) < 1e-9 * Math.max(1, Math.abs(r.re.n)) ? g : null;
  } catch { return null; }
}
/** Tras `∠` un número suelto son grados, que es como se escribe; tras `cos`, radianes. */
function leerAngulo(n: Nodo, ctx: Contexto, sueltoEnGrados: boolean): Angulo {
  const z = evaluar(n, ctx);
  if (!esReal(z)) return fallar({ tipo: "incalculable" });
  if (sueltoEnGrados && !conUnidad(n)) { const q = racionalDe(z); return q ? anguloExacto(q) : anguloDe(z.re.n); }
  const g = enGrados(n, ctx);
  return g ? anguloExacto(g) : anguloDe(z.re.n * 180 / Math.PI);
}
const conUnidad = (n: Nodo): boolean => n.t === "pi" || n.t === "grados" || ("a" in n && conUnidad(n.a)) || ("b" in n && conUnidad(n.b));

const mismo = (a: Nodo, b: Nodo): boolean => JSON.stringify(a) === JSON.stringify(b);
/** `cos θ ± i sen θ`: se reconoce entero para no perder el ángulo escrito. */
function trigonometrica(n: Nodo): { readonly angulo: Nodo; readonly signo: 1 | -1 } | null {
  if (n.t !== "op" || (n.op !== "+" && n.op !== "-") || n.a.t !== "fn" || n.a.f !== "cos" || n.b.t !== "op" || n.b.op !== "*") return null;
  const seno = [n.b.a, n.b.b].find((x) => x.t === "fn" && x.f === "sin"), i = [n.b.a, n.b.b].some((x) => x.t === "i");
  return i && seno?.t === "fn" && mismo(seno.a, n.a.a) ? { angulo: n.a.a, signo: n.op === "+" ? 1 : -1 } : null;
}

export function evaluar(n: Nodo, ctx: Contexto, grados = false): Complejo {
  const ver = (x: Nodo): Complejo => evaluar(x, ctx, grados), z = calcular();
  return esFinito(z) ? z : fallar({ tipo: "incalculable" });
  function calcular(): Complejo {
    switch (n.t) {
      case "num": { const q = desdeDecimal(n.v); return deReal(q ? valor(0, deRacional(q)) : valor(Number(n.v))); }
      case "i": return I;
      case "e": return deReal(valor(Math.E));
      case "pi": return deReal(grados ? entero(180) : valor(Math.PI));
      case "grados": return grados ? ver(n.a) : multiplicarC(ver(n.a), deReal(valor(Math.PI / 180)));
      case "nombre": return ctx.get(n.n) ?? fallar({ tipo: "desconocido", nombre: n.n });
      case "neg": return opuesto(ver(n.a));
      case "polar": {
        const r = ver(n.a);
        return esReal(r) ? dePolar(r.re, leerAngulo(n.b, ctx, true)) : fallar({ tipo: "incalculable" });
      }
      case "op": {
        const par = trigonometrica(n);
        if (par) { const w = dePolar(entero(1), leerAngulo(par.angulo, ctx, false)); return par.signo > 0 ? w : conjugar(w); }
        const a = ver(n.a), b = ver(n.b);
        return n.op === "+" ? sumar(a, b) : n.op === "-" ? restar(a, b) : n.op === "*" ? multiplicarC(a, b) : dividir(a, b) ?? fallar({ tipo: "division" });
      }
      case "pot": return elevar(n.a, n.b);
      case "fn": return aplicar(n.f, n.a, n.indice);
    }
  }
  function elevar(base: Nodo, exponente: Nodo): Complejo {
    const b = ver(exponente);
    if (base.t === "e") return exponencial(b, gradosImaginarios(exponente, b));
    const a = ver(base), k = enteroDe(b), q = racionalDe(b);
    if (k !== null) return potencia(a, k) ?? fallar({ tipo: "division" });
    if (q && q.d <= 24n && (q.n < 0n ? -q.n : q.n) <= 100n) return potencia(raices(a, Number(q.d))[0], Number(q.n)) ?? fallar({ tipo: "division" });
    if (esCero(a)) return b.re.n > 0 ? NULO : fallar({ tipo: "division" });
    const ln = logaritmo(a);
    return exponencial(multiplicarC(b, ln), null);
  }
  function gradosImaginarios(x: Nodo, z: Complejo): Racional | null {
    try {
      const g = evaluar(x, ctx, true), sin = racionalDe(deReal(g.im));
      return sin && esNulo(g.im) === esNulo(z.im) && Math.abs(g.im.n * Math.PI / 180 - z.im.n) < 1e-9 * Math.max(1, Math.abs(z.im.n)) ? sin : null;
    } catch { return null; }
  }
  function logaritmo(a: Complejo): Complejo {
    if (esCero(a)) return fallar({ tipo: "incalculable" });
    const re = a.mod.x && a.mod.n === 1 ? entero(0) : valor(Math.log(a.mod.n)), g = a.arg!;
    return sumar(deReal(re), multiplicarC(I, deReal(g.grados === 0 ? entero(0) : valor(g.grados * Math.PI / 180))));
  }
  function aplicar(fn: Funcion, a: Nodo, indice = 2): Complejo {
    if (fn === "cis") return dePolar(entero(1), leerAngulo(a, ctx, false));
    if (fn === "exp") { const w = ver(a); return exponencial(w, gradosImaginarios(a, w)); }
    if (fn === "cos" || fn === "sin") return deReal((fn === "cos" ? cosenoDe : senoDe)(leerAngulo(a, ctx, false)));
    const w = ver(a);
    switch (fn) {
      case "conj": return conjugar(w);
      case "re": return deReal(w.re);
      case "im": return deReal(w.im);
      case "abs": return deReal(w.mod);
      case "arg": return w.arg ? deReal(w.arg.grados === 0 ? entero(0) : valor(w.arg.grados * Math.PI / 180)) : fallar({ tipo: "incalculable" });
      case "raiz": return raices(w, indice)[0];
      case "ln": return logaritmo(w);
    }
  }
}

