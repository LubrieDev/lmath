import { GRIEGAS, limpiarTexto } from "../complejos/expresion";
import { deRacional, entero, entre, esNulo, mas, menos, por, raiz, valor, type Valor } from "../geometria/surdo";
import { desdeDecimal } from "../math/racional";
import { extraerLiterales, fallar, formaDe, type Contexto, type Cosa, type Literal } from "./literal";
import {
  adjunta, altoDe, anchoDe, cofactores, determinante, elevarM, esCuadrada, escalarM, identidad, mismaForma, multiplicarM,
  rango, reducir, restarM, sumarM, transponer, traza, type Matriz,
} from "./matriz";

export type Funcion = "det" | "tr" | "rango" | "tras" | "ref" | "rref" | "adj" | "cof" | "propios" | "raiz";
export type Nodo =
  | { readonly t: "num"; readonly v: string }
  | { readonly t: "pi" }
  | { readonly t: "lit"; readonly l: Literal }
  | { readonly t: "nombre"; readonly n: string }
  | { readonly t: "identidad"; readonly n: number | null }
  | { readonly t: "neg"; readonly a: Nodo }
  | { readonly t: "op"; readonly op: "+" | "-" | "*" | "/"; readonly a: Nodo; readonly b: Nodo }
  | { readonly t: "pot"; readonly a: Nodo; readonly n: number }
  | { readonly t: "fn"; readonly f: Funcion; readonly a: Nodo };

type Palabra = Funcion | "inversa";
const PALABRAS: ReadonlyMap<string, Palabra> = new Map(Object.entries<Palabra>({
  det: "det", determinant: "det", tr: "tr", trace: "tr", rank: "rango", rg: "rango", transpose: "tras", ref: "ref", rref: "rref",
  adj: "adj", adjugate: "adj", cof: "cof", cofactors: "cof", eigen: "propios", eigenvalues: "propios", eigenvectors: "propios", sqrt: "raiz", inv: "inversa", inverse: "inversa",
}));
/** Las que, sin paréntesis, se quedan con todo lo que sigue: `rref A + B`. */
const ORDENES: ReadonlySet<Palabra> = new Set<Palabra>(["tras", "ref", "rref", "adj", "cof", "propios", "inversa"]);
const EXPONENTE_MAXIMO = 20;
const FICHA = /§\d+§|_\w+|\d+(?:\.\d+)?|\.\d+|\\[a-zA-Z]+|[a-zA-Z]+|\S/g;

/** El nombre de una matriz o de un número: `A`, `B_1`, `lambda`. */
export function leerNombre(texto: string): string | null {
  const m = /^\\?([a-zA-Z]+)(?:_(\w{1,2}))?$/.exec(limpiarTexto(texto).replace(/\\(?:vec|mathbf|mathbb)(?![a-zA-Z])|[{}\s]/g, ""));
  return !m || (m[1].length > 1 && !GRIEGAS.has(m[1])) ? null : m[2] ? `${m[1]}_${m[2]}` : m[1];
}

function fichar(resto: string): string[] {
  const texto = limpiarTexto(resto.replace(/\\(?:vec|mathbf|mathbb|boldsymbol)(?![a-zA-Z])/g, " ").replace(/\\(?:top|intercal)(?![a-zA-Z])/g, "T").replace(/⁻¹/g, "^{-1}").replace(/ᵀ|'/g, "^{T}"));
  return (texto.match(FICHA) ?? []).flatMap((f) => {
    if (!/^\\?[a-zA-Z]+$/.test(f)) return [f];
    const palabra = f.replace("\\", "");
    if (PALABRAS.has(palabra.toLowerCase()) || palabra === "frac" || palabra === "pi" || GRIEGAS.has(palabra)) return [PALABRAS.has(palabra.toLowerCase()) ? palabra.toLowerCase() : palabra];
    return f.startsWith("\\") ? ["?"] : [...palabra];
  });
}

/** Lee una expresión de matrices escrita en LaTeX o a mano. */
export function leerExpresion(texto: string, ctx: Contexto): Nodo {
  const { resto, literales } = extraerLiterales(texto, ctx), f = fichar(resto);
  let i = 0, barras = 0;
  const falla = (): never => fallar({ tipo: "ilegible" });
  const exigir = (c: string): void => { if (f[i++] !== c) falla(); };
  const op = (o: "+" | "-" | "*" | "/", a: Nodo, b: Nodo): Nodo => ({ t: "op", op: o, a, b });
  const suma = (): Nodo => {
    let a = producto();
    while (f[i] === "+" || f[i] === "-") { const o = f[i++] as "+" | "-"; a = op(o, a, producto()); }
    return a;
  };
  const empieza = (c: string | undefined): boolean => c !== undefined && (/^[\d.§a-zA-Z]/.test(c) || c === "(" || c === "{" || (c === "|" && barras === 0));
  const producto = (): Nodo => {
    let a = unario();
    for (;;) {
      if (f[i] === "*" || f[i] === "/") { const o = f[i++] as "*" | "/"; a = op(o, a, unario()); }
      else if (empieza(f[i])) a = op("*", a, elevado());
      else return a;
    }
  };
  const unario = (): Nodo => {
    if (f[i] === "-") { i++; return { t: "neg", a: unario() }; }
    if (f[i] === "+") { i++; return unario(); }
    return elevado();
  };
  const elevado = (): Nodo => {
    let a = atomo();
    while (f[i] === "^") {
      i++;
      const llaves = f[i] === "{";
      if (llaves) i++;
      const negativo = f[i] === "-";
      if (negativo) i++;
      const e = f[i++] ?? "";
      if (llaves) exigir("}");
      if (/^[Tt]$/.test(e)) { a = { t: "fn", f: "tras", a: negativo ? { t: "pot", a, n: -1 } : a }; continue; }
      if (!/^\d+$/.test(e)) falla();
      if (Number(e) > EXPONENTE_MAXIMO) return fallar({ tipo: "potencia" });
      a = { t: "pot", a, n: negativo ? -Number(e) : Number(e) };
    }
    return a;
  };
  const grupo = (abre: string, cierra: string): Nodo => { exigir(abre); const guardadas = barras; barras = 0; const a = suma(); exigir(cierra); barras = guardadas; return a; };
  const corto = (): Nodo => f[i] === "{" ? grupo("{", "}") : atomo();
  const atomo = (): Nodo => {
    const c = f[i++];
    if (c === undefined) return falla();
    if (/^[\d.]/.test(c)) return { t: "num", v: c };
    if (c.startsWith("§")) {
      const l = literales[Number(c.slice(1, -1))];
      return l.barras ? { t: "fn", f: "det", a: { t: "lit", l } } : { t: "lit", l };
    }
    if (c === "(" || c === "{") { i--; return grupo(c, c === "(" ? ")" : "}"); }
    if (c === "|") { barras++; const a = suma(); exigir("|"); barras--; return { t: "fn", f: "det", a }; }
    if (c === "pi") return { t: "pi" };
    if (c === "frac") { const a = corto(), b = corto(); return op("/", a, b); }
    const palabra = PALABRAS.get(c);
    if (palabra) {
      let a: Nodo;
      if (f[i] === "(" || f[i] === "{" || f[i] === "|") a = atomo();
      else if (ORDENES.has(palabra)) { a = suma(); }
      else { a = elevado(); while (palabra !== "raiz" && empieza(f[i])) a = op("*", a, elevado()); }
      return palabra === "inversa" ? { t: "pot", a, n: -1 } : { t: "fn", f: palabra, a };
    }
    if (!/^[a-zA-Z]/.test(c)) return falla();
    const sub = f[i]?.startsWith("_") ? f[i++].slice(1) : "", n = sub ? `${c}_${sub}` : c;
    if (c === "I" && !ctx.has(n) && (!sub || /^[1-8n]$/.test(sub))) return { t: "identidad", n: /^\d$/.test(sub) ? Number(sub) : null };
    return { t: "nombre", n };
  };
  const a = suma();
  return i === f.length ? a : falla();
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
export const conLiterales = (n: Nodo): boolean => n.t === "lit" || ("a" in n && conLiterales(n.a)) || ("b" in n && conLiterales(n.b));

const UNO = entero(1);
const cuadradaDe = (m: Matriz): Matriz => esCuadrada(m) ? m : fallar({ tipo: "cuadrada" });
export const enMatriz = (c: Cosa, lado = 2): Matriz => c.t === "matriz" ? c.m : c.t === "identidad" ? identidad(lado, c.k) : fallar({ tipo: "incalculable" });
const escalar = (v: Valor): Cosa => Number.isFinite(v.n) ? { t: "escalar", v } : fallar({ tipo: "incalculable" });
const matriz = (m: Matriz): Cosa => m.filas.every((f) => f.every((v) => Number.isFinite(v.n))) ? { t: "matriz", m } : fallar({ tipo: "incalculable" });

export function evaluar(n: Nodo, ctx: Contexto): Cosa {
  const ver = (x: Nodo): Cosa => evaluar(x, ctx);
  switch (n.t) {
    case "num": { const q = desdeDecimal(n.v); return escalar(q ? valor(0, deRacional(q)) : valor(Number(n.v))); }
    case "pi": return escalar(valor(Math.PI));
    case "lit": return matriz(n.l.m);
    case "nombre": return ctx.get(n.n) ?? fallar({ tipo: "desconocido", nombre: n.n });
    case "identidad": return n.n ? matriz(identidad(n.n)) : { t: "identidad", k: UNO };
    case "neg": return multiplicar({ t: "escalar", v: entero(-1) }, ver(n.a));
    case "pot": return elevar(ver(n.a), n.n);
    case "fn": return aplicar(n.f, ver(n.a));
    case "op": {
      const a = ver(n.a), b = ver(n.b);
      if (n.op === "*") return multiplicar(a, b);
      if (n.op === "/") return b.t !== "escalar" ? fallar({ tipo: "incalculable" }) : esNulo(b.v) || b.v.n === 0 ? fallar({ tipo: "division" }) : a.t === "escalar" ? escalar(entre(a.v, b.v)) : multiplicar({ t: "escalar", v: entre(UNO, b.v) }, a);
      return sumarCosas(a, b, n.op === "-");
    }
  }
}
function sumarCosas(a: Cosa, b: Cosa, resta: boolean): Cosa {
  const v = resta ? menos : mas;
  if (a.t === "escalar" && b.t === "escalar") return escalar(v(a.v, b.v));
  if (a.t === "escalar" || b.t === "escalar") return fallar({ tipo: "suma", a: a.t === "matriz" ? formaDe(a.m) : "1", b: b.t === "matriz" ? formaDe(b.m) : "1" });
  if (a.t === "identidad" && b.t === "identidad") return { t: "identidad", k: v(a.k, b.k) };
  const lado = altoDe((a.t === "matriz" ? a : b as { m: Matriz }).m), x = enMatriz(a, lado), y = enMatriz(b, lado);
  return mismaForma(x, y) ? matriz(resta ? restarM(x, y) : sumarM(x, y)) : fallar({ tipo: "suma", a: formaDe(x), b: formaDe(y) });
}
function multiplicar(a: Cosa, b: Cosa): Cosa {
  if (a.t === "escalar" && b.t === "escalar") return escalar(por(a.v, b.v));
  if (a.t === "matriz" && b.t === "matriz") return anchoDe(a.m) === altoDe(b.m) ? matriz(multiplicarM(a.m, b.m)) : fallar({ tipo: "producto", a: formaDe(a.m), b: formaDe(b.m) });
  const [k, x] = a.t === "matriz" ? [b, a] : [a, b], v = k.t === "escalar" ? k.v : (k as { k: Valor }).k;
  return x.t === "matriz" ? matriz(escalarM(v, x.m)) : { t: "identidad", k: por(v, x.t === "escalar" ? x.v : x.k) };
}
function elevar(a: Cosa, n: number): Cosa {
  if (a.t === "matriz") { const p = elevarM(cuadradaDe(a.m), n); return p ? matriz(p) : fallar({ tipo: "singular" }); }
  const base = a.t === "escalar" ? a.v : a.k;
  if (n < 0 && base.n === 0) return fallar({ tipo: "division" });
  let p = UNO;
  for (let k = 0; k < Math.abs(n); k++) p = por(p, base);
  const v = n < 0 ? entre(UNO, p) : p;
  return a.t === "escalar" ? escalar(v) : { t: "identidad", k: v };
}
function aplicar(f: Funcion, a: Cosa): Cosa {
  if (f === "raiz") return a.t === "escalar" && a.v.n >= 0 ? escalar(raiz(a.v)) : fallar({ tipo: "incalculable" });
  const m = enMatriz(a);
  switch (f) {
    case "det": return escalar(determinante(cuadradaDe(m)));
    case "tr": return escalar(traza(cuadradaDe(m)));
    case "rango": return escalar(entero(rango(m)));
    case "tras": return matriz(transponer(m));
    case "ref": return matriz(reducir(m, "escalonada").matriz);
    case "rref": return matriz(reducir(m, "reducida").matriz);
    case "adj": return matriz(adjunta(cuadradaDe(m)));
    case "cof": return matriz(cofactores(cuadradaDe(m)));
    case "propios": return fallar({ tipo: "incalculable" });
  }
}
