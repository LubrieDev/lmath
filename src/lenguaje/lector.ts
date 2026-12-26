import { type Racional, desdeDecimal } from "../math/racional";
import { type Celda, type Nodo, type Operador, indiceColumna } from "./arbol";
import { Falla } from "./fallas";

export interface Contexto {
  readonly esFuncion: (nombre: string) => boolean;
  readonly esNombre: (nombre: string) => boolean;
  readonly celdas?: boolean;
  /** Una letra sin valor es una incógnita y no un error. */
  readonly libres?: boolean;
}
type Ficha =
  | { readonly t: "num"; readonly v: Racional; readonly s: string; readonly i: number; readonly j: number }
  | { readonly t: "id" | "texto" | "sig"; readonly s: string; readonly i: number; readonly j: number };

const SIGNOS: Readonly<Record<string, string>> = {
  "−": "-", "–": "-", "·": "*", "×": "*", "⋅": "*", "÷": "/", "≤": "<=", "≥": ">=", "≠": "!=", "==": "=", "<>": "!=", "[": "(", "]": ")", "{": "(", "}": ")", ";": ",", "**": "^",
};
const DE_LATEX: Readonly<Record<string, string>> = {
  cdot: "*", times: "*", div: "/", le: "<=", leq: "<=", ge: ">=", geq: ">=", ne: "!=", neq: "!=", lt: "<", gt: ">", circ: "°", lvert: "|", rvert: "|", vert: "|", land: "and", lor: "or",
  arcsin: "asin", arccos: "acos", arctan: "atan", arcsinh: "asinh", arccosh: "acosh", arctanh: "atanh", arsinh: "asinh", arcosh: "acosh", artanh: "atanh",
};
const MUDAS: ReadonlySet<string> = new Set(["left", "right", "quad", "qquad", "displaystyle", "limits", "big", "Big", "bigl", "bigr"]);
const ELEVADOS = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const LARGO_MAXIMO = 4096;

export function fichas(texto: string): Ficha[] {
  if (texto.length > LARGO_MAXIMO) throw new Falla("limite");
  const fs: Ficha[] = [];
  let i = 0;
  const pon = (t: "id" | "texto" | "sig", s: string, j: number): void => { fs.push({ t, s, i, j }); i = j; };
  while (i < texto.length) {
    const resto = texto.slice(i);
    let m = /^\s+|^\\[,;:! ]/.exec(resto);
    if (m) { i += m[0].length; continue; }
    if ((m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+(?![A-Za-z]))?/.exec(resto))) {
      const v = desdeDecimal(m[0]);
      if (!v) throw new Falla("limite", m[0]);
      fs.push({ t: "num", v, s: m[0], i, j: i + m[0].length });
      i += m[0].length;
      continue;
    }
    if ((m = /^"([^"]*)"/.exec(resto))) { pon("texto", m[1], i + m[0].length); continue; }
    if ((m = /^\\(?:operatorname\*?|mathrm|text)\s*\{\s*([A-Za-z]+)\s*\}/.exec(resto))) { pon("id", DE_LATEX[m[1]] ?? m[1], i + m[0].length); continue; }
    if ((m = /^\\([A-Za-z]+)/.exec(resto))) {
      const s = m[1], fin = i + m[0].length;
      if (MUDAS.has(s)) { i = fin; continue; }
      const o = DE_LATEX[s] ?? s, sub = o === "log" ? null : /^_(?:([A-Za-z0-9])|\{\s*([A-Za-z0-9]+)\s*\})/.exec(texto.slice(fin));
      if (sub) pon("id", `${o}_${sub[1] ?? sub[2]}`, fin + sub[0].length); else pon(/^[a-zA-Z]/.test(o) ? "id" : "sig", o, fin);
      continue;
    }
    if ((m = /^\$?[A-Za-zÀ-ɏͰ-Ͽ]\p{M}*(?:[A-Za-z0-9À-ɏͰ-Ͽ$]|_(?=[A-Za-z0-9])|_\{[A-Za-z0-9]+\})*/u.exec(resto))) {
      const log = /^log(?=_)/.exec(m[0]);
      if (log) { pon("id", "log", i + 3); continue; }
      pon("id", m[0].replace(/_\{(\w+)\}/g, "_$1").replace(/π/g, "pi").replace(/θ/g, "theta"), i + m[0].length);
      continue;
    }
    if (ELEVADOS.includes(resto[0])) {
      const n = [...resto].findIndex((c) => !ELEVADOS.includes(c)), largo = n < 0 ? resto.length : n, s = [...resto.slice(0, largo)].map((c) => ELEVADOS.indexOf(c)).join("");
      fs.push({ t: "sig", s: "^", i, j: i }, { t: "num", v: desdeDecimal(s)!, s, i, j: i + largo });
      i += largo;
      continue;
    }
    if ((m = /^(?:<=|>=|!=|<>|==|\*\*|[-+*/^=<>!%°|()[\]{},;:_√−–·×⋅÷≤≥≠])/.exec(resto))) { pon("sig", SIGNOS[m[0]] ?? m[0], i + m[0].length); continue; }
    throw new Falla("sintaxis", [...resto][0]);
  }
  return fs;
}

const CELDA = /^(\$?)([A-Z]{1,2})(\$?)([1-9]\d{0,3})$/;
function celdaDe(f: Ficha): Celda | null {
  const m = f.t === "id" ? CELDA.exec(f.s) : null;
  return m && { fijaCol: m[1] !== "", col: indiceColumna(m[2]), fijaFila: m[3] !== "", fila: Number(m[4]) - 1, desde: f.i, hasta: f.j };
}

const CIRCULARES = /^(?:sin|cos|tan|cot|sec|csc|sinh|cosh|tanh)$/;
const COMPARA: ReadonlySet<string> = new Set(["=", "!=", "<", "<=", ">", ">="]);
const HONDURA = 200;

export function leerExpresion(texto: string, cx: Contexto): Nodo {
  const fs = partirNombres(fichas(texto), cx);
  let k = 0, hondo = 0, barras = 0, enLlamada = 0;
  const mira = (s: string): boolean => fs[k]?.t === "sig" && fs[k].s === s;
  const palabra = (s: string): boolean => fs[k]?.t === "id" && fs[k].s.toLowerCase() === s;
  const come = (s: string): boolean => mira(s) && (k++, true);
  const exige = (s: string): void => { if (!come(s)) throw fs[k] ? new Falla("sintaxis", fs[k].s) : new Falla("incompleta", s); };
  const op = (o: Operador, a: Nodo, b: Nodo): Nodo => ({ t: "op", op: o, a, b });

  const disyuncion = (): Nodo => { let a = conjuncion(); while (palabra("or")) { k++; a = op("or", a, conjuncion()); } return a; };
  const conjuncion = (): Nodo => { let a = negacion(); while (palabra("and")) { k++; a = op("and", a, negacion()); } return a; };
  const negacion = (): Nodo => palabra("not") ? (k++, { t: "no", a: negacion() }) : comparacion();
  const comparacion = (): Nodo => {
    let a = suma(), todas: Nodo | null = null;
    while (fs[k]?.t === "sig" && COMPARA.has(fs[k].s)) {
      const o = fs[k++].s as Operador, b = suma(), c = op(o, a, b);
      todas = todas ? op("and", todas, c) : c;
      a = b;
    }
    return todas ?? a;
  };
  const suma = (): Nodo => {
    if (++hondo > HONDURA) throw new Falla("limite");
    let a = termino();
    while (mira("+") || mira("-")) { const o = fs[k++].s as Operador; a = op(o, a, termino()); }
    hondo--;
    return a;
  };
  const empiezaFactor = (): boolean => {
    const f = fs[k];
    if (!f) return false;
    if (f.t === "sig") return f.s === "(" || f.s === "√" || (f.s === "|" && barras === 0);
    return !(f.t === "id" && /^(?:and|or|not|mod)$/i.test(f.s));
  };
  const termino = (): Nodo => {
    let a = signo();
    for (;;) {
      if (mira("*") || mira("/")) { const o = fs[k++].s as Operador; a = op(o, a, signo()); }
      else if (palabra("mod") && !(fs[k + 1]?.s === "(" && a.t !== "num")) { k++; a = { t: "llama", f: "mod", xs: [a, signo()] }; }
      else if (empiezaFactor()) a = op("*", a, potencia());
      else return a;
    }
  };
  const signo = (): Nodo => { if (++hondo > HONDURA) throw new Falla("limite"); try { return come("-") ? { t: "neg", a: signo() } : come("+") ? signo() : potencia(); } finally { hondo--; } };
  const posfijos = (a: Nodo): Nodo => {
    for (;;) {
      if (come("!")) a = { t: "fact", a };
      else if (come("%")) a = { t: "porcentaje", a };
      else if (come("°")) a = { t: "grados", a };
      else if (mira("^") && (fs[k + 1]?.s === "°" || (fs[k + 1]?.s === "(" && fs[k + 2]?.s === "°"))) { k += fs[k + 1].s === "°" ? 2 : 4; a = { t: "grados", a }; }
      else return a;
    }
  };
  const potencia = (): Nodo => { const a = posfijos(primario()); return come("^") ? op("^", a, signo()) : a; };
  const entre = (): Nodo => { exige("("); const a = disyuncion(); exige(")"); return a; };
  const argumentos = (): Nodo[] => {
    exige("(");
    const xs: Nodo[] = [];
    enLlamada++;
    if (!mira(")")) do xs.push(disyuncion()); while (come(","));
    enLlamada--;
    exige(")");
    return xs;
  };
  /** `sin 2x`: lo que va pegado, hasta un signo u otra función. */
  const pegado = (): Nodo => {
    let a = signo();
    while (empiezaFactor() && !(fs[k].t === "id" && cx.esFuncion(fs[k].s))) a = op("*", a, potencia());
    return a;
  };
  const llamada = (f: string): Nodo => {
    if (f === "log" && come("_")) {
      const base = mira("(") ? entre() : primario();
      return { t: "llama", f, xs: [mira("(") ? entre() : pegado(), base] };
    }
    let elevado: Nodo | null = null;
    if (mira("^") && (CIRCULARES.test(f) || f === "ln" || f === "log")) { k++; elevado = mira("(") ? entre() : signo(); }
    const inversa = elevado?.t === "neg" && elevado.a.t === "num" && elevado.a.escrito === "1" && CIRCULARES.test(f);
    if (!mira("(") && !empiezaFactor() && !mira("-")) throw new Falla("incompleta", f);
    const n: Nodo = { t: "llama", f: inversa ? `a${f}` : f, xs: mira("(") ? argumentos() : [pegado()] };
    return elevado && !inversa ? op("^", n, elevado) : n;
  };
  const primario = (): Nodo => {
    const f = fs[k];
    if (!f) throw new Falla("incompleta");
    if (f.t === "num") {
      k++;
      const coma = fs[k], detras = fs[k + 1];
      // Fuera de una función la coma no separa nada: `3,5` es el número.
      if (enLlamada === 0 && coma?.s === "," && texto[coma.i] === "," && detras?.t === "num" && coma.i === f.j && detras.i === coma.j && /^\d+$/.test(f.s) && /^\d+$/.test(detras.s)) {
        k += 2;
        return { t: "num", v: desdeDecimal(`${f.s}.${detras.s}`)!, escrito: `${f.s}.${detras.s}` };
      }
      return { t: "num", v: f.v, escrito: f.s };
    }
    if (f.t === "texto") { k++; return { t: "texto", v: f.s }; }
    if (f.t === "id") {
      k++;
      if (f.s === "frac" || f.s === "dfrac" || f.s === "tfrac") return op("/", entre(), entre());
      if (f.s === "sqrt" && mira("(") && texto[fs[k].i] === "[") { const n = entre(); return { t: "llama", f: "root", xs: [entre(), n] }; }
      const c = cx.celdas ? celdaDe(f) : null;
      if (c && !cx.esNombre(f.s)) {
        const b = mira(":") && fs[k + 1] ? celdaDe(fs[k + 1]) : null;
        if (b) { k += 2; return { t: "rango", a: c, b }; }
        return { t: "celda", c };
      }
      if (cx.esFuncion(f.s) && !(cx.esNombre(f.s) && !mira("("))) return llamada(f.s);
      if (cx.esNombre(f.s) || cx.libres) return { t: "nombre", n: f.s };
      throw new Falla(mira("(") ? "funcion" : "nombre", f.s);
    }
    if (mira("√")) { k++; return { t: "llama", f: "sqrt", xs: [mira("(") ? entre() : posfijos(primario())] }; }
    if (mira("(")) { const llama = enLlamada; enLlamada = 0; const a = entre(); enLlamada = llama; return a; }
    if (come("|")) { barras++; const a = suma(); barras--; exige("|"); return { t: "llama", f: "abs", xs: [a] }; }
    throw new Falla("sintaxis", f.s);
  };

  if (!fs.length) throw new Falla("incompleta");
  const n = disyuncion();
  if (k < fs.length) throw new Falla("sintaxis", fs[k].s);
  return n;
}

const PROPIAS = /^(?:frac|dfrac|tfrac|sqrt|and|or|not|mod)$/i;
/** `4ac` y `2pir` son productos cuando cada trozo tiene nombre y el conjunto no. */
function partirNombres(fs: readonly Ficha[], cx: Contexto): Ficha[] {
  const conocido = (s: string): boolean => cx.esNombre(s) || cx.esFuncion(s);
  return fs.flatMap((f): Ficha[] => {
    if (f.t !== "id" || conocido(f.s) || PROPIAS.test(f.s) || (cx.celdas && celdaDe(f))) return [f];
    const trozos: Ficha[] = [];
    let i = 0, sueltas = 0;
    while (i < f.s.length) {
      let j = f.s.length;
      while (j > i && !conocido(f.s.slice(i, j)) && !(j === i + 1 && cx.libres && /[a-zA-Z]/.test(f.s[i]))) j--;
      if (!conocido(f.s.slice(i, j))) sueltas++;
      // `4ax` es un producto; `total`, un nombre sin valor que hay que poder señalar entero.
      if (j === i || (sueltas > 1 && f.s.length > 2)) return [f];
      trozos.push({ t: "id", s: f.s.slice(i, j), i: f.i + i, j: f.i + j });
      i = j;
    }
    return trozos;
  });
}
