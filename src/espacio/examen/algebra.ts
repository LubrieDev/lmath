import type { Programa } from "../programa";
import { desdeDecimal, esCero, type Racional } from "../../math/racional";
import {
  aproximar, cocienteX, conCoeficiente, deFraccion, E, entero, funcionX, igualesX, mas, negadoX, numero, PI, por, potenciaX, productoX, soloFraccion, sumandos,
  sumaX, UNIDAD, agrupar, seAnula, type Exacto, type Numero,
} from "./numero";

/** Lo que un monomio puede llevar elevado: una variable o una función de otro polinomio. `pol` es un polinomio que divide. */
export interface Atomo { readonly clave: string; readonly clase: "var" | "pol" | "raiz" | "exp" | "sin" | "cos" | "tan" | "ln" | "atan" | "asin"; readonly de: Poli }
export interface Factor { readonly a: Atomo; readonly k: number }
export interface Termino { readonly c: Exacto; readonly m: readonly Factor[] }
/** Suma de monomios con exponentes enteros, también negativos. Sin repetidos ni nulos: vacía es cero. */
export type Poli = readonly Termino[];

const claveX = (x: Exacto): string => x.map((g) => `${g.s.map((t) => `${t.c.n}/${t.c.d}r${t.r}`).join("&")}p${g.p}e${g.q.n}/${g.q.d}`).join("+");
const claveM = (m: readonly Factor[]): string => m.map((f) => `${f.a.clave}^${f.k}`).join("*");
export const claveP = (p: Poli): string => p.map((t) => `${claveX(t.c)}:${claveM(t.m)}`).join(";");

const gradoDe = (t: Termino): number => t.m.reduce((g, f) => g + (f.a.clase === "var" ? f.k : 0), 0);
const atomosDe = (t: Termino): number => t.m.filter((f) => f.a.clase !== "var").length;
const exponente = (t: Termino, clave: string): number => t.m.find((f) => f.a.clave === clave)?.k ?? 0;

/** El orden en que se escriben; las demás van detrás. */
const VARIABLES = ["x", "y", "z", "rho", "r", "t", "u", "v"] as const;
function reunir(terminos: readonly Termino[]): Poli {
  const m = new Map<string, Termino>();
  for (const t of terminos) {
    const k = claveM(t.m), previo = m.get(k);
    m.set(k, previo ? { ...t, c: sumaX(previo.c, t.c) } : t);
  }
  return [...m.values()].filter((t) => t.c.length > 0).sort((a, b) =>
    gradoDe(b) - gradoDe(a) || atomosDe(a) - atomosDe(b) || VARIABLES.reduce((d, v) => d || exponente(b, v) - exponente(a, v), 0) || (claveM(a.m) < claveM(b.m) ? -1 : 1));
}

export const constanteP = (c: Exacto): Poli => c.length ? [{ c, m: [] }] : [];
export const atomo = (clase: Atomo["clase"], de: Poli, clave = `${clase}(${claveP(de)})`): Atomo => ({ clase, de, clave });
export const elevado = (a: Atomo, k = 1): Poli => [{ c: UNIDAD, m: [{ a, k }] }];
export const variable = (v: string): Poli => elevado(atomo("var", [], v));
export const sumaP = (a: Poli, b: Poli): Poli => reunir([...a, ...b]);
export const negadoP = (a: Poli): Poli => a.map((t) => ({ ...t, c: negadoX(t.c) }));
export const restaP = (a: Poli, b: Poli): Poli => sumaP(a, negadoP(b));

/** `√g²` es `g`, y un polinomio que divide deja de ser un átomo al pasar arriba. */
function abrir(t: Termino): Poli {
  const f = t.m.find(({ a, k }) => a.clase === "raiz" && Math.abs(k) > 1 || a.clase === "pol" && k > 0);
  if (!f) return [t];
  const vueltas = f.a.clase === "pol" ? f.k : Math.trunc(f.k / 2), queda = f.a.clase === "pol" ? 0 : f.k - 2 * vueltas;
  const resto: Poli = [{ c: t.c, m: t.m.flatMap((g) => g !== f ? [g] : queda ? [{ a: f.a, k: queda }] : []) }];
  const p = potenciaP(f.a.de, vueltas);
  return p ? productoP(resto, p) : [t];
}
export function productoP(a: Poli, b: Poli): Poli {
  return reunir(a.flatMap((s) => b.flatMap((t) => {
    const m = new Map(s.m.map((f) => [f.a.clave, f] as const));
    for (const f of t.m) m.set(f.a.clave, { a: f.a, k: (m.get(f.a.clave)?.k ?? 0) + f.k });
    return abrir({ c: productoX(s.c, t.c), m: [...m.values()].filter((f) => f.k !== 0).sort((f, g) => f.a.clave < g.a.clave ? -1 : 1) });
  })));
}
const mcd = (a: bigint, b: bigint): bigint => b === 0n ? (a < 0n ? -a : a) : mcd(b, a % b);
function contenido(p: Poli): Exacto {
  const r = fraccionesDe(p);
  if (!r?.length) return UNIDAD;
  const d = r.reduce((s, k) => s / mcd(s, k.d) * k.d, 1n);
  return deFraccion({ n: r.reduce((s, k) => mcd(s, k.n * (d / k.d)), 0n), d });
}
export function inversoP(p: Poli): Poli | null {
  if (p.length === 0) return null;
  if (p.length > 1) {
    const { nucleo: g, fuera } = sacarComun(p), k = contenido(g), nucleo = escalarP(g, cocienteX(UNIDAD, k)!);
    return productoP([{ c: cocienteX(UNIDAD, k)!, m: fuera.map((f) => ({ a: f.a, k: -f.k })) }], elevado(atomo("pol", nucleo), -1));
  }
  const c = cocienteX(UNIDAD, p[0].c);
  return c && reunir(abrir({ c, m: p[0].m.map((f) => ({ ...f, k: -f.k })) }));
}
export const entreP = (a: Poli, b: Poli): Poli | null => { const i = inversoP(b); return i && productoP(a, i); };
export function potenciaP(p: Poli, k: number): Poli | null {
  const base = k < 0 ? inversoP(p) : p;
  if (!base || Math.abs(k) > 24) return null;
  let r = constanteP(UNIDAD);
  for (let i = Math.abs(k); i > 0; i--) { r = productoP(r, base); if (r.length > 400) return null; }
  return r;
}
export const constanteDe = (p: Poli): Exacto | null => p.length === 0 ? [] : p.length === 1 && p[0].m.length === 0 ? p[0].c : null;
export const escalarP = (p: Poli, c: Exacto): Poli => productoP(p, constanteP(c));

function funcionP(nombre: string, args: readonly Poli[]): Poli | null {
  const [g, base] = args, fijos = args.map(constanteDe);
  if (fijos.every((c): c is Exacto => c !== null)) { const v = funcionX(nombre, fijos); return v && constanteP(v); }
  switch (nombre) {
    case "sqrt": return elevado(atomo("raiz", g));
    case "exp": case "sin": case "cos": case "tan": case "atan": case "asin": return elevado(atomo(nombre, g));
    case "log": return fijos[1] && base && igualesX(fijos[1], E) ? elevado(atomo("ln", g)) : null;
    case "nthRoot": { const i = fijos[1] && soloFraccion(fijos[1]); return i && i.n === 2n && i.d === 1n ? elevado(atomo("raiz", g)) : null; }
    case "sec": return elevado(atomo("cos", g), -1);
    case "csc": return elevado(atomo("sin", g), -1);
    default: return null;
  }
}

/** Una expresión como suma de monomios, o `null` si lleva algo que no se sabe derivar aquí. */
export function polinomioDe(p: Programa, variables: readonly string[]): Poli | null {
  const ver = (n: Programa): Poli | null => polinomioDe(n, variables);
  if (p.clase === "numero") {
    const r = desdeDecimal(String(Math.abs(p.valor)));
    return r && constanteP(deFraccion(p.valor < 0 ? { n: -r.n, d: r.d } : r));
  }
  if (p.clase === "nombre") return variables.includes(p.nombre) ? variable(p.nombre) : p.nombre === "pi" ? constanteP(PI) : p.nombre === "e" ? constanteP(E) : null;
  if (p.clase === "unaria") { const a = ver(p.argumento); return a && (p.operador === "-" ? negadoP(a) : a); }
  if (p.clase === "funcion") {
    const [g] = p.argumentos;
    if (p.nombre === "sqrt" && g.clase === "binaria" && g.operador === "^" && g.derecha.clase === "numero" && g.derecha.valor % 2 === 1 && g.derecha.valor < 24) {
      const base = ver(g.izquierda);
      if (base && !constanteDe(base)) return potenciaP(elevado(atomo("raiz", base)), g.derecha.valor);
    }
    const args = p.argumentos.map(ver);
    return args.every((a): a is Poli => a !== null) ? funcionP(p.nombre, args) : null;
  }
  const a = ver(p.izquierda), b = ver(p.derecha);
  if (!a || !b) return null;
  switch (p.operador) {
    case "+": return sumaP(a, b);
    case "-": return restaP(a, b);
    case "*": return a.length * b.length > 400 ? null : productoP(a, b);
    case "/": { const i = inversoP(b); return i && productoP(a, i); }
    case "^": {
      const k = constanteDe(b), f = k && soloFraccion(k), fijo = constanteDe(a);
      if (fijo && k) { const v = potenciaX(fijo, f ?? { n: 0n, d: 1n }); return f && v ? constanteP(v) : igualesX(fijo, E) ? constanteP(funcionX("exp", [k]) ?? []) : null; }
      if (fijo) return igualesX(fijo, E) ? elevado(atomo("exp", b)) : null;
      if (!f || f.d > 2n || f.n > 48n || f.n < -48n) return null;
      return f.d === 1n ? potenciaP(a, Number(f.n)) : potenciaP(elevado(atomo("raiz", a)), Number(f.n));
    }
    default: return null;
  }
}

const n = (k: number): Poli => constanteP(deFraccion({ n: BigInt(k), d: 1n }));
const UNO_P = constanteP(UNIDAD);

function derivadaDeAtomo({ clase, de, clave }: Atomo, v: string): Poli | null {
  if (clase === "var") return clave === v ? UNO_P : [];
  const d = derivarP(de, v);
  if (!d || d.length === 0) return d;
  const por = (q: Poli | null): Poli | null => q && productoP(d, q);
  switch (clase) {
    case "pol": return d;
    case "exp": return por(elevado(atomo("exp", de)));
    case "sin": return por(elevado(atomo("cos", de)));
    case "cos": return por(negadoP(elevado(atomo("sin", de))));
    case "tan": return por(elevado(atomo("cos", de), -2));
    case "ln": return por(inversoP(de));
    case "atan": return por(inversoP(sumaP(UNO_P, productoP(de, de))));
    case "asin": return por(inversoP(elevado(atomo("raiz", restaP(UNO_P, productoP(de, de))))));
    case "raiz": return por(escalarP(elevado(atomo("raiz", de), -1), deFraccion({ n: 1n, d: 2n })));
  }
}
export function derivarP(p: Poli, v: string): Poli | null {
  let suma: Poli = [];
  for (const t of p) for (const f of t.m) {
    const d = derivadaDeAtomo(f.a, v);
    if (!d) return null;
    if (d.length === 0) continue;
    const resto: Termino = { c: t.c, m: t.m.flatMap((g) => g !== f ? [g] : f.k === 1 ? [] : [{ a: f.a, k: f.k - 1 }]) };
    suma = sumaP(suma, productoP(productoP([resto], n(f.k)), d));
  }
  return suma;
}

function valorDeAtomo(a: Atomo, en: ReadonlyMap<string, Numero>): Numero {
  if (a.clase === "var") return en.get(a.clave) ?? numero(NaN);
  const g = valorP(a.de, en), { clase } = a;
  if (clase === "pol") return g;
  const nombre = clase === "raiz" ? "sqrt" : clase === "ln" ? "log" : clase, f = clase === "raiz" ? Math.sqrt : clase === "ln" ? Math.log : Math[clase];
  return numero(f(g.n), g.x && funcionX(nombre, [g.x]));
}
/** El valor en un punto; exacto si lo son todas sus partes. */
export function valorP(p: Poli, en: ReadonlyMap<string, Numero>): Numero {
  return p.reduce<Numero>((s, t) => mas(s, t.m.reduce<Numero>((q, f) => {
    const v = valorDeAtomo(f.a, en);
    // `x/√(x²+y²)` en el origen no vale 0: no existe.
    if (f.k < 0 && seAnula(v)) return numero(NaN);
    const x = v.x && (f.k > 0 || v.x.length > 0) ? potenciaX(v.x, { n: BigInt(f.k), d: 1n }) : null;
    const w = numero(v.n ** f.k, x);
    return Number.isFinite(w.n) ? por(q, w) : numero(NaN);
  }, numero(aproximar(t.c), t.c))), entero(0));
}

export const variablesP = (p: Poli): ReadonlySet<string> => new Set(p.flatMap((t) => t.m.flatMap((f) => f.a.clase === "var" ? [f.a.clave] : [...variablesP(f.a.de)])));
export const esPolinomio = (p: Poli): boolean => p.every((t) => t.m.every((f) => f.a.clase === "var" && f.k > 0));
export const gradoP = (p: Poli): number => Math.max(0, ...p.map(gradoDe));
export function coeficiente(p: Poli, exponentes: Readonly<Record<string, number>>): Numero {
  const t = p.find(({ m }) => m.length === Object.keys(exponentes).length && m.every((f) => exponentes[f.a.clave] === f.k));
  return t ? numero(0, t.c) : entero(0);
}
export const fraccionesDe = (p: Poli): readonly Racional[] | null => {
  const r = p.map((t) => soloFraccion(t.c));
  return r.every((c): c is Racional => c !== null && !esCero(c)) ? r : null;
};

export interface Comun { readonly nucleo: Poli; readonly fuera: readonly Factor[] }
/** Saca de todos los sumandos la función que comparten: `e^g(1-2x^2)`, `-x/√g`. */
export function sacarComun(p: Poli): Comun {
  const todos = new Map(p.flatMap((t) => t.m.map((f) => [f.a.clave, f.a] as const)));
  const fuera = [...todos.values()].flatMap((a): Factor[] => {
    const k = Math.min(...p.map((t) => exponente(t, a.clave)));
    return k < 0 || k > 0 && a.clase !== "var" ? [{ a, k }] : [];
  });
  const quitar: Poli = [{ c: UNIDAD, m: fuera.map((f) => ({ a: f.a, k: -f.k })) }];
  return { nucleo: fuera.length ? productoP(p, quitar) : p, fuera };
}

/** El polinomio cuyos ceros son los de `p`, o `null` si queda alguna función que pueda anularse. */
export function numerador(p: Poli): Poli | null {
  const { nucleo, fuera } = sacarComun(p);
  return fuera.every((f) => f.k < 0 || f.a.clase === "exp") && esPolinomio(nucleo) ? nucleo : null;
}

const FUNCION: Partial<Record<Atomo["clase"], string>> = { sin: "\\sin", cos: "\\cos", tan: "\\tan", ln: "\\ln", atan: "\\arctan", asin: "\\arcsin" };
const LETRAS: Readonly<Record<string, string>> = { theta: "\\theta ", rho: "\\rho ", polar: "\\phi " };
export const letraDe = (v: string): string => LETRAS[v] ?? v;
function factorLatex({ a, k }: Factor): string {
  const e = k === 1 ? "" : `^{${k}}`, f = FUNCION[a.clase];
  if (a.clase === "var") return e ? `${letraDe(a.clave).trim()}${e}` : letraDe(a.clave);
  const g = poliLatex(a.de);
  if (a.clase === "exp") return `e^{${k === 1 ? g : poliLatex(productoP(a.de, n(k)))}}`;
  if (a.clase === "raiz") return `\\sqrt{${g}}`;
  return f ? `${f}${e}${/^(?:[a-z]|\d+|\\[a-z]+ )$/.test(g) ? ` ${g}` : `\\left(${g}\\right)`}` : `\\left(${g}\\right)${e}`;
}
const ORDEN: readonly Atomo["clase"][] = ["var", "pol", "raiz", "exp", "sin", "cos", "tan", "atan", "asin", "ln"];
const productoLatex = (fs: readonly Factor[]): string =>
  [...fs].sort((f, g) => ORDEN.indexOf(f.a.clase) - ORDEN.indexOf(g.a.clase) || (f.a.clave < g.a.clave ? -1 : 1)).map(factorLatex).join("");
const abajoDe = (fs: readonly Factor[]): string => {
  const b = fs.filter((f) => f.k < 0).map((f) => ({ a: f.a, k: -f.k }));
  return b.length === 1 && b[0].a.clase === "pol" && b[0].k === 1 ? poliLatex(b[0].a.de) : productoLatex(b);
};
const terminoLatex = ({ c, m }: Termino): string => {
  const abajo = abajoDe(m), solo = m.length === 1 && m[0].a.clase === "pol";
  const conNumero = solo && conCoeficiente(numero(0, c), "").includes("\\frac") ? productoLatex(m.map((f) => ({ a: f.a, k: -f.k }))) : abajo;
  return conCoeficiente(numero(0, c), productoLatex(m.filter((f) => f.k > 0)), conNumero);
};
export function poliLatex(p: Poli): string {
  const { nucleo, fuera } = p.length > 1 ? sacarComun(p) : { nucleo: p, fuera: [] };
  if (fuera.length === 0) return sumandos(p.map(terminoLatex));
  if (nucleo.length === 1) return terminoLatex({ c: nucleo[0].c, m: [...nucleo[0].m, ...fuera] });
  const arriba = productoLatex(fuera.filter((f) => f.k > 0)), abajo = abajoDe(fuera), dentro = poliLatex(nucleo);
  const num = arriba ? `${agrupar(dentro)}${arriba}` : dentro;
  return abajo ? `\\frac{${num}}{${abajo}}` : num;
}

/** Escrito para el resolvedor de sistemas; `null` si algún coeficiente no es racional. */
export function poliTexto(p: Poli): string | null {
  const r = fraccionesDe(p);
  return r && (p.map((t, i) => [`(${r[i].n}/${r[i].d})`, ...t.m.map((f) => `${f.a.clave}^${f.k}`)].join("*")).join("+") || "0");
}
