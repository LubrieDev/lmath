import { parse, type MathNode, type OperatorNode } from "mathjs";
import { compilarExpresion, comandosNoSoportados, exprALatex } from "../CAS/api-legado";
import { nombreLatex } from "../complejos/latex";
import { normalizar } from "../engine/parsing/operadorCalculo";
import { sustituirParametros, type Parametro } from "../engine/parsing/parametros";
import { cocienteS, productoS, raizS, sumaS, valor, type Surdo, type Valor } from "../geometria/surdo";
import { deEntero, desplazado, enteroDe, exacto, NADA, nombreDe, numeroS, pelar, potenciaS, racionalDe, restaS, simbolosDe, sustituir, UNIDAD } from "./exacto";
import { constante, evaluarF, evaluarNum, formaDe, geometrica, polinomica, resolverLineal, type Forma } from "./forma";
import { hallarRegla, type Hallada } from "./hallar";
import { noTras } from "../algebra/patronAislado";

export type Origen = "explicita" | "recurrente" | "lista" | "aritmetica" | "geometrica";
/** Un primer término escrito con un número suelto: su punto se puede arrastrar. */
export interface Escrita { readonly texto: string; readonly ini: number; readonly fin: number }
export interface Inicial { readonly n: number; readonly v: Valor; readonly escrita: Escrita | null }
export interface Lineal { readonly coef: readonly Surdo[]; /** El término que no depende de los anteriores, como polinomio en `n`. */ readonly q: readonly Surdo[] }

export interface Sucesion {
  readonly clase: "sucesion";
  readonly fila: number;
  readonly nombre: string;
  readonly origen: Origen;
  readonly desde: number;
  /** El último término conocido; `Infinity` si hay regla. */
  readonly hasta: number;
  /** El lado derecho tal como se escribió, y el índice del izquierdo: `a_{n+1}` es 1. */
  readonly tex: string;
  readonly indice: number;
  /** La fórmula en función de `n`, si se conoce. */
  readonly nodo: MathNode | null;
  readonly forma: Forma | null;
  readonly iniciales: readonly Inicial[];
  /** En una lista, los términos que se dieron. */
  readonly dados: readonly Surdo[];
  readonly hallada: Hallada | null;
  readonly lineal: Lineal | null;
  /** `aₙ₊₁ = f(aₙ)`, cuando la regla solo mira el término anterior. */
  readonly mapa: ((x: number) => number) | null;
  /** El lado derecho con los términos anteriores sustituidos por sus valores. */
  readonly sustituido: ((n: number) => string) | null;
  readonly valor: (n: number) => Valor;
  readonly numero: (n: number) => number;
}
export interface ConsultaTermino { readonly clase: "termino"; readonly fila: number; readonly de: Sucesion; readonly n: number }
export interface ConsultaSuma { readonly clase: "suma"; readonly fila: number; readonly de: Sucesion; readonly n: number }
export interface ConsultaCual { readonly clase: "cual"; readonly fila: number; readonly de: Sucesion; readonly v: Valor; readonly n: number | null }
export type Pieza = Sucesion | ConsultaTermino | ConsultaSuma | ConsultaCual;

export type Falla =
  | { readonly tipo: "ilegible" | "cantidad" | "progresion" | "indice" }
  | { readonly tipo: "sinInicial" | "desconocida" | "simbolo" | "repetida"; readonly nombre: string }
  | { readonly tipo: "sinTermino"; readonly nombre: string; readonly n: number };
export interface ErrorBloque { readonly falla: Falla; readonly linea: string }
export interface BloqueSucesiones { readonly piezas: readonly Pieza[]; readonly epsilon: number | null; readonly error: ErrorBloque | null }

class ErrorSucesion extends Error { constructor(readonly falla: Falla) { super(falla.tipo); } }
const fallar = (falla: Falla): never => { throw new ErrorSucesion(falla); };

export const MAX_PIEZAS = 16;
/** Una recurrencia no se calcula más allá de aquí. */
export const INDICE_MAXIMO = 20_000;
const SUBINDICES: Readonly<Record<string, string>> = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9", "₊": "+", "₋": "-", "ₙ": "n", "∞": "\\infty" };
const REF = noTras(/[a-zA-Z\\]/, /([a-zA-Z])\s*_\s*(?:\{([^{}]*)\}|(\d+)|([a-zA-Z])(?![a-zA-Z])|(\\infty))/g);
/** `\cos a_n`: sin llaves, el argumento de la función se quedaría en la letra. */
const ARGUMENTO_SUELTO = new RegExp(`(\\\\(?:sqrt|ln|log|exp|(?:arc)?(?:sin|cos|tan)h?|sec|csc|cot)(?:\\^(?:\\d|\\{[^{}]*\\})|(?=\\s)))\\s*(${REF.source})`, "g");
const AUSENTES = ["\\xi", "\\zeta", "\\eta", "\\kappa", "\\chi", "\\psi"];

export const alPlano = (s: string): string => s.replace(/[₀-₉₊₋ₙ]+/g, (m) => `_{${[...m].map((c) => SUBINDICES[c]).join("")}}`)
  .replace(/∞/g, "\\infty ").replace(/[ε]/g, "\\varepsilon ").replace(/…/g, "\\ldots ").replace(/−/g, "-").replace(/\\left|\\right|\\,|\\;|\\quad|\\!/g, (m) => m.length > 3 && !m.startsWith("\\q") ? "" : " ");

type Indice = { readonly tipo: "n"; readonly k: number } | { readonly tipo: "fijo"; readonly n: number };
function leerIndice(s: string): Indice | null {
  const t = s.replace(/\s+/g, ""), m = /^n(?:([+-])(\d+))?$/.exec(t);
  if (m) return { tipo: "n", k: m[1] ? Number(`${m[1]}${m[2]}`) : 0 };
  return /^\d+$/.test(t) ? { tipo: "fijo", n: Number(t) } : t === "\\infty" ? { tipo: "fijo", n: Infinity } : null;
}
interface Ref { readonly nombre: string; readonly indice: Indice }
function refSola(s: string): Ref | null {
  const m = new RegExp(`^${REF.source}$`).exec(s.trim()), i = m && leerIndice(m[2] ?? m[3] ?? m[4] ?? m[5]);
  return m && i ? { nombre: m[1], indice: i } : null;
}
/** Parte por comas, puntos y comas o espacios anchos que no estén dentro de un paréntesis. */
export function partir(s: string, separadores = ",;"): { readonly texto: string; readonly ini: number }[] {
  const r: { texto: string; ini: number }[] = [];
  let nivel = 0, ini = 0;
  for (let i = 0; i <= s.length; i++) {
    if (i < s.length && "([{".includes(s[i])) nivel++;
    else if (i < s.length && ")]}".includes(s[i])) nivel--;
    if (i === s.length || (nivel === 0 && separadores.includes(s[i]))) { r.push({ texto: s.slice(ini, i), ini }); ini = i + 1; }
  }
  return r;
}

export function constanteDe(s: string): Valor | null {
  if (!s.trim() || /_|\\ldots|\\infty/.test(s)) return null;
  try {
    const nodo = parse(normalizar(s)), x = exacto(nodo, new Map());
    if (x) return valor(0, x);
    const v = simbolosDe(nodo).has("n") ? NaN : compilarExpresion(nodo.toString())({});
    return typeof v === "number" && Number.isFinite(v) ? valor(v) : null;
  } catch { return null; }
}
const NUMERO_SUELTO = /^\s*-?\d+(?:\.\d+)?\s*$/;

type Crudo =
  | { readonly t: "inicial"; readonly nombre: string; readonly n: number; readonly v: Valor; readonly escrita: Escrita | null }
  | { readonly t: "regla"; readonly nombre: string; readonly k: number; readonly derecha: string; readonly desde: number | null }
  | { readonly t: "lista"; readonly nombre: string | null; readonly v: readonly Valor[]; readonly desde: number | null }
  | { readonly t: "progresion"; readonly nombre: string | null; readonly geometrica: boolean; readonly datos: readonly string[] }
  | { readonly t: "termino"; readonly nombre: string; readonly n: number }
  | { readonly t: "suma"; readonly nombre: string | null; readonly n: number }
  | { readonly t: "cual"; readonly nombre: string; readonly v: Valor };
interface Linea { readonly fila: number; readonly texto: string; readonly crudos: readonly Crudo[] }

const PROGRESION = /^\\?(arithmetic|geometric)\s*(?:([a-zA-Z])(?:_n|_\{n\})?)?\s*:\s*(.*)$/i;
const CONDICION = /[,;]?\s*\{?\s*n\s*(?:\\geqslant|\\geq|\\ge|>=|≥)\s*(\d+)\s*\}?\s*$/;
const RESTO = /\s*(?:[,;]\s*)?(?:\\ldots|\\dots|\\cdots|\.\.\.)\s*$/;

/** Qué dice cada línea. Las que piden algo solo se entienden si la sucesión ya está definida. */
function clasificar(original: string, definidas: ReadonlySet<string>): readonly Crudo[] {
  const ilegible = (): never => fallar({ tipo: "ilegible" });
  let s = alPlano(original).trim();
  const prog = PROGRESION.exec(s);
  if (prog) return [{ t: "progresion", nombre: prog[2] ?? null, geometrica: /^g/i.test(prog[1]), datos: partir(prog[3]).map((p) => p.texto.trim()).filter(Boolean) }];
  const suma = /^\\?S\s*_\s*(?:\{([^{}]*)\}|(\d+)|(\\infty))\s*(?:\(\s*([a-zA-Z])(?:_n|_\{n\})?\s*\))?\s*=?\s*$/.exec(s);
  if (suma && !definidas.has("S")) { const i = leerIndice(suma[1] ?? suma[2] ?? suma[3]); return i?.tipo === "fijo" ? [{ t: "suma", nombre: suma[4] ?? null, n: i.n }] : fallar({ tipo: "indice" }); }
  const cond = CONDICION.exec(s), desde = cond ? Number(cond[1]) : null;
  if (cond) s = s.slice(0, cond.index).trim();
  const igualdad = s.indexOf("=");
  if (igualdad < 0 || !s.slice(igualdad + 1).trim()) {
    const r = refSola(igualdad < 0 ? s : s.slice(0, igualdad));
    if (r) return r.indice.tipo === "fijo" && Number.isFinite(r.indice.n) ? [{ t: "termino", nombre: r.nombre, n: r.indice.n }] : fallar({ tipo: "indice" });
    return igualdad < 0 ? [lista(null, s)] : ilegible();
  }
  const trozos = partir(s), iniciales = trozos.map(({ texto }) => { const p = texto.split("="), r = p.length === 2 ? refSola(p[0]) : null; return r?.indice.tipo === "fijo" ? { r, derecha: p[1] } : null; });
  if (iniciales.every((x) => x !== null)) return iniciales.map(({ r, derecha }, i): Crudo => {
    const n = (r.indice as { n: number }).n, v = constanteDe(derecha);
    if (!v || !Number.isFinite(n)) return ilegible();
    const suelto = NUMERO_SUELTO.test(derecha) && alPlano(original).trim() === original.trim(), hueco = derecha.length - derecha.trimStart().length, ini = trozos[i].ini + trozos[i].texto.indexOf("=") + 1 + hueco;
    return { t: "inicial", nombre: r.nombre, n, v, escrita: suelto ? { texto: original.trim(), ini, fin: ini + derecha.trim().length } : null };
  });
  const izquierda = s.slice(0, igualdad).trim(), derecha = s.slice(igualdad + 1).trim();
  if (derecha.includes("=")) return ilegible();
  const ref = refSola(izquierda), nombre = ref?.nombre ?? (/^[a-zA-Z]$/.test(izquierda) ? izquierda : null);
  if (!nombre || (ref && ref.indice.tipo !== "n")) return ilegible();
  if (partir(derecha).length > 1) return [lista(nombre, derecha)];
  if (!ref) return ilegible();
  const k = (ref.indice as { k: number }).k, fija = k === 0 && definidas.has(nombre) ? constanteDe(derecha) : null;
  return [fija ? { t: "cual", nombre, v: fija } : { t: "regla", nombre, k, derecha, desde }];

  function lista(nombre: string | null, texto: string): Crudo {
    const v = partir(texto.replace(RESTO, "")).map((p) => constanteDe(p.texto));
    if (v.length < 2 || v.some((x) => x === null)) return ilegible();
    return { t: "lista", nombre, v: v as Valor[], desde };
  }
}

export interface Renglon { readonly texto: string; readonly fila: number }
export const renglones = (source: string): readonly Renglon[] =>
  source.split(/\r?\n/).map((l, fila) => ({ texto: l.trim(), fila })).filter((r) => r.texto && !r.texto.startsWith("%"));

const memoria = <T>(f: (n: number) => T): ((n: number) => T) => { const m = new Map<number, T>(); return (n) => { let v = m.get(n); if (v === undefined) { v = f(n); m.set(n, v); } return v; }; };
const real = (v: unknown): number => typeof v === "number" ? v : NaN;
const enN = (n: number): ReadonlyMap<string, Surdo> => new Map([["n", deEntero(n)]]);

/** `c₁x₁ + c₂x₂ + q(n)` con los `cᵢ` constantes. */
function linealDe(nodo: MathNode, vars: readonly string[]): Lineal | null {
  type L = { c: Surdo[]; q: Forma };
  const cero = (): Surdo[] => vars.map(() => NADA);
  const ver = (x: MathNode): L | null => {
    const m = pelar(x), nombre = nombreDe(m), i = nombre ? vars.indexOf(nombre) : -1;
    if (i >= 0) return { c: vars.map((_, j) => j === i ? UNIDAD : NADA), q: [] };
    if (!vars.some((v) => simbolosDe(m).has(v))) { const q = formaDe(m); return q && { c: cero(), q }; }
    if (m.type !== "OperatorNode") return null;
    const { op, args } = m as OperatorNode, v: L[] = [];
    for (const a of args) { const l = ver(a); if (!l) return null; v.push(l); }
    const escalar = (l: L, k: Surdo): L => ({ c: l.c.map((s) => productoS(s, k)), q: l.q.map((s) => ({ r: s.r, p: s.p.map((t) => productoS(t, k)) })).filter((s) => k.length > 0 && s.p.length > 0) });
    const mas = (a: L, b: L): L => ({ c: a.c.map((s, j) => sumaS(s, b.c[j])), q: sumarFormas(a.q, b.q) });
    const fijo = (l: L): Surdo | null => l.c.some((s) => s.length) ? null : l.q.length === 0 ? NADA : l.q.length === 1 && l.q[0].p.length === 1 && enteroDe(l.q[0].r) === 1 ? l.q[0].p[0] : null;
    if (args.length === 1) return op === "-" ? escalar(v[0], deEntero(-1)) : op === "+" ? v[0] : null;
    if (op === "+") return v.reduce(mas);
    if (op === "-") return mas(v[0], escalar(v[1], deEntero(-1)));
    if (op === "*") return v.reduce<L | null>((a, b) => { const ka = a && fijo(a), kb = fijo(b); return !a ? null : kb ? escalar(a, kb) : ka ? escalar(b, ka) : null; }, { c: cero(), q: constante(UNIDAD) });
    const k = op === "/" ? fijo(v[1]) : null, inv = k?.length ? cocienteS(UNIDAD, k) : null;
    return inv ? escalar(v[0], inv) : null;
  };
  const l = ver(nodo);
  if (!l || (l.q.length > 0 && (l.q.length > 1 || enteroDe(l.q[0].r) !== 1))) return null;
  return { coef: l.c, q: l.q[0]?.p ?? [] };
}
const sumarFormas = (a: Forma, b: Forma): Forma => b.reduce<Forma>((s, x) => {
  const i = s.findIndex((t) => numeroS(t.r) === numeroS(x.r)), junta = i < 0 ? null : polinomica(Array.from({ length: Math.max(s[i].p.length, x.p.length) }, (_, k) => sumaS(s[i].p[k] ?? NADA, x.p[k] ?? NADA)));
  return i < 0 ? [...s, x] : [...s.slice(0, i), ...junta!.map((t) => ({ r: x.r, p: t.p })), ...s.slice(i + 1)];
}, a);

interface Base { readonly fila: number; readonly nombre: string; readonly origen: Origen; readonly desde: number; readonly tex: string; readonly indice: number }
const vacia = { hasta: Infinity, nodo: null, forma: null, iniciales: [], dados: [], hallada: null, lineal: null, mapa: null, sustituido: null };

function deFormula(b: Base, nodo: MathNode | null, forma: Forma | null, extra: Partial<Sucesion> = {}): Sucesion {
  const compilada = nodo && compilarExpresion(nodo.toString());
  const numero = compilada ? (n: number): number => { const x = real(compilada({ n })); return Number.isFinite(x) || !forma ? x : evaluarNum(forma, n); } : (n: number): number => evaluarNum(forma!, n);
  return { clase: "sucesion", ...vacia, ...b, nodo, forma, numero, valor: memoria((n) => { const x = (forma && evaluarF(forma, n)) ?? (nodo && exacto(nodo, enN(n))); return x ? valor(0, x) : valor(numero(n)); }), ...extra };
}

export function leerSucesiones(source: string, parametros: readonly Parametro[] = [], valores: ReadonlyMap<string, number> = new Map()): BloqueSucesiones {
  const epsilon = parametros.find((p) => p.nombre === "varepsilon" || p.nombre === "epsilon"), eps = epsilon ? valores.get(epsilon.nombre) ?? epsilon.valor : null;
  const piezas: Pieza[] = [], definidas = new Map<string, Sucesion>(), base = { epsilon: eps !== null && eps > 0 ? eps : null };
  let linea = "";
  try {
    const lineas: Linea[] = [], nombres = new Set<string>();
    for (const { texto, fila } of renglones(source)) {
      linea = texto;
      const crudos = clasificar(texto, nombres);
      for (const c of crudos) if (c.t === "regla" || c.t === "lista" || c.t === "progresion") { const n = c.nombre ?? libre(nombres); nombres.add(n); lineas.push({ fila, texto, crudos: [{ ...c, nombre: n }] }); }
      if (crudos.some((c) => c.t !== "regla" && c.t !== "lista" && c.t !== "progresion")) lineas.push({ fila, texto, crudos });
    }
    const iniciales = new Map<string, Inicial[]>();
    for (const l of lineas) for (const c of l.crudos) if (c.t === "inicial") iniciales.set(c.nombre, [...(iniciales.get(c.nombre) ?? []).filter((i) => i.n !== c.n), { n: c.n, v: c.v, escrita: c.escrita }].sort((a, b) => a.n - b.n));
    for (const l of lineas) {
      linea = l.texto;
      for (const c of l.crudos) {
        if (c.t === "inicial") { if (!nombres.has(c.nombre)) fallar({ tipo: "desconocida", nombre: c.nombre }); continue; }
        if (piezas.length >= MAX_PIEZAS) fallar({ tipo: "cantidad" });
        const p = pieza(c, l.fila, iniciales);
        piezas.push(p);
        if (p.clase === "sucesion") definidas.set(p.nombre, p);
      }
    }
  } catch (e) {
    if (!(e instanceof ErrorSucesion)) throw e;
    return { piezas, ...base, error: { falla: e.falla, linea } };
  }
  return { piezas, ...base, error: null };

  function libre(usados: ReadonlySet<string>): string { return [..."abcduvw"].find((l) => !usados.has(l)) ?? "a"; }

  function pieza(c: Exclude<Crudo, { t: "inicial" }>, fila: number, iniciales: ReadonlyMap<string, readonly Inicial[]>): Pieza {
    if (c.t === "termino" || c.t === "suma" || c.t === "cual") {
      const de = c.nombre === null ? [...definidas.values()].pop() : definidas.get(c.nombre);
      if (!de) return fallar({ tipo: "desconocida", nombre: c.nombre ?? "a" });
      if (c.t === "cual") return { clase: "cual", fila, de, v: c.v, n: buscar(de, c.v) };
      if (c.n < de.desde || (Number.isFinite(c.n) && c.n > Math.min(de.hasta, INDICE_MAXIMO)) || (c.n === Infinity && de.hasta < Infinity)) fallar({ tipo: "indice" });
      return { clase: c.t, fila, de, n: c.n };
    }
    if (definidas.has(c.nombre!)) fallar({ tipo: "repetida", nombre: c.nombre! });
    const s = c.t === "regla" ? deRegla(c, fila, iniciales.get(c.nombre) ?? []) : c.t === "lista" ? deLista(c, fila) : deProgresion(c, fila);
    for (let n = s.desde; n <= Math.min(s.hasta, s.desde + 3); n++) if (!Number.isFinite(s.valor(n).n)) fallar({ tipo: "sinTermino", nombre: s.nombre, n });
    return s;
  }

  function deLista(c: Extract<Crudo, { t: "lista" }>, fila: number): Sucesion {
    const desde = c.desde ?? 1, dados = c.v.map((v) => v.x), exactos = dados.every((x) => x !== null) ? dados : [];
    const hallada = exactos.length ? hallarRegla(exactos, desde) : null, b: Base = { fila, nombre: c.nombre!, origen: "lista", desde, tex: "", indice: 0 };
    if (hallada) return deFormula(b, hallada.expr ? parse(hallada.expr) : null, hallada.forma, { hallada, dados: exactos });
    return { clase: "sucesion", ...vacia, ...b, hasta: desde + c.v.length - 1, dados: exactos, numero: (n) => c.v[n - desde]?.n ?? NaN, valor: (n) => c.v[n - desde] ?? valor(NaN) };
  }

  function deProgresion(c: Extract<Crudo, { t: "progresion" }>, fila: number): Sucesion {
    const mal = (): never => fallar({ tipo: "progresion" }), terminos: { n: number; v: Surdo }[] = [];
    let paso: Surdo | null = null;
    for (const d of c.datos) {
      const [izq, der, sobra] = d.split("="), v = sobra === undefined && der ? constanteDe(sustituirParametros(der, parametros, valores))?.x ?? null : null, r = refSola(izq);
      if (!v) return mal();
      if (r?.indice.tipo === "fijo" && Number.isFinite(r.indice.n)) terminos.push({ n: r.indice.n, v });
      else if (/^\s*[drq]\s*$/.test(izq) && !paso) paso = v;
      else return mal();
    }
    terminos.sort((a, b) => a.n - b.n);
    const [t1, t2] = terminos;
    if (!t1 || terminos.length + (paso ? 1 : 0) !== 2 || (t2 && t2.n === t1.n)) return mal();
    if (!paso) {
      const salto = t2.n - t1.n;
      if (!c.geometrica) paso = cocienteS(restaS(t2.v, t1.v), deEntero(salto));
      else { const q = t1.v.length ? cocienteS(t2.v, t1.v) : null; paso = q && (salto === 1 ? q : raizDe(q, salto)); }
    }
    if (!paso || (c.geometrica && !paso.length)) return mal();
    const desde = t1.n === 0 ? 0 : 1, p = potenciaS(paso, -t1.n);
    const forma: Forma = c.geometrica ? geometrica(p ? productoS(t1.v, p) : NADA, paso) : polinomica([restaS(t1.v, productoS(paso, deEntero(t1.n))), paso]);
    const ini: Inicial[] = terminos.map(({ n, v }) => ({ n, v: valor(0, v), escrita: null }));
    return deFormula({ fila, nombre: c.nombre ?? "a", origen: c.geometrica ? "geometrica" : "aritmetica", desde, tex: "", indice: 0 }, null, forma, { iniciales: ini, lineal: c.geometrica ? { coef: [paso], q: [] } : { coef: [UNIDAD], q: paso.length ? [paso] : [] } });
  }

  function deRegla(c: Extract<Crudo, { t: "regla" }>, fila: number, dados: readonly Inicial[]): Sucesion {
    const { nombre, k } = c, usados = new Map<string, { nombre: string; k: number; letra: string }>();
    const mala = comandosNoSoportados(c.derecha.replace(ARGUMENTO_SUELTO, "$1{$2}").replace(REF, "n"));
    if (mala.length) fallar({ tipo: "simbolo", nombre: mala[0] });
    const letras = AUSENTES.filter((l) => !c.derecha.includes(l));
    const cuerpo = c.derecha.replace(ARGUMENTO_SUELTO, "$1{$2}").replace(REF, (_, nom: string, a?: string, b?: string, d?: string, e?: string) => {
      const i = leerIndice(a ?? b ?? d ?? e ?? "");
      if (!i || i.tipo !== "n") return fallar({ tipo: "indice" });
      const clave = `${nom}${i.k}`;
      if (!usados.has(clave)) usados.set(clave, { nombre: nom, k: i.k, letra: letras.shift() ?? fallar({ tipo: "ilegible" }) });
      return ` ${usados.get(clave)!.letra} `;
    });
    let nodo: MathNode;
    try { nodo = parse(normalizar(sustituirParametros(cuerpo, parametros, valores))); } catch { return fallar({ tipo: "ilegible" }); }
    const refs = [...usados.values()].map((r) => ({ ...r, simbolo: r.letra.slice(1), indiceTex: `${nombreLatex(r.nombre)}_{n${r.k ? (r.k > 0 ? "+" : "") + r.k : ""}}` }));
    const ajeno = [...simbolosDe(nodo)].find((x) => x !== "n" && x !== "pi" && x !== "e" && !refs.some((r) => r.simbolo === x));
    if (ajeno) fallar({ tipo: "simbolo", nombre: ajeno });
    const conRefs = (poner: (r: typeof refs[number]) => string, n?: number): string => {
      const base = n === undefined ? nodo : sustituir(nodo, new Map([["n", parse(`(${n - k})`)]]));
      return sinParentesisDeMas(refs.reduce((s, r) => s.replace(new RegExp(`\\\\${r.simbolo}(?![a-zA-Z])`, "g"), () => poner(r)), exprALatex(base.toString())));
    };
    const propias = refs.filter((r) => r.nombre === nombre), otras = refs.filter((r) => r.nombre !== nombre);
    for (const r of otras) if (!definidas.has(r.nombre)) fallar({ tipo: "desconocida", nombre: r.nombre });
    const b = { fila, nombre, tex: conRefs((r) => r.indiceTex), indice: k };
    // Todo pasa a hablar de aₙ: si se escribió a_{n+1}, el resto retrocede uno.
    const conFormula = new Map(otras.flatMap((r) => { const o = definidas.get(r.nombre)!, m = o.nodo; return m ? [[r.simbolo, desplazado(m, r.k)] as const] : []; }));
    const enlazado = desplazado(sustituir(nodo, conFormula), -k), sueltas = otras.filter((r) => !conFormula.has(r.simbolo));
    const ambito = (n: number, propios: (j: number) => Valor): Map<string, Valor> => new Map([
      ["n", valor(0, deEntero(n))], ...propias.map((r) => [r.simbolo, propios(n - k + r.k)] as const), ...sueltas.map((r) => [r.simbolo, definidas.get(r.nombre)!.valor(n - k + r.k)] as const)]);
    const compilada = compilarExpresion(enlazado.toString());
    const evaluar = (a: Map<string, Valor>): Valor => {
      const exactos = [...a.values()].every((v) => v.x) ? exacto(enlazado, new Map([...a].map(([s, v]) => [s, v.x!]))) : null;
      return exactos ? valor(0, exactos) : valor(real(compilada(Object.fromEntries([...a].map(([s, v]) => [s, v.n])))));
    };
    const pisoAjeno = Math.max(0, ...otras.map((r) => definidas.get(r.nombre)!.desde + k - r.k)), techo = Math.min(Infinity, ...otras.map((r) => definidas.get(r.nombre)!.hasta + k - r.k));
    const sustituido = (n: number): string => conRefs((r) => `\\left(${texCorto((r.nombre === nombre ? salida : definidas.get(r.nombre)!).valor(n - k + r.k))}\\right)`, n);
    let salida: Sucesion;

    if (propias.length === 0) {
      const desde = c.desde ?? Math.max(pisoAjeno, otras.length ? Math.max(...otras.map((r) => definidas.get(r.nombre)!.desde)) : 1), puro = sueltas.length === 0;
      if (desde < pisoAjeno) fallar({ tipo: "indice" });
      const calculo = memoria((n: number) => evaluar(ambito(n, () => valor(NaN))));
      return salida = puro ? deFormula({ ...b, origen: "explicita", desde }, enlazado, formaDe(enlazado), { hasta: techo, sustituido })
        : { clase: "sucesion", ...vacia, ...b, origen: "explicita", desde, hasta: techo, sustituido, valor: calculo, numero: (n) => calculo(n).n };
    }
    const atras = Math.max(...propias.map((r) => k - r.k)), adelante = propias.some((r) => r.k >= k);
    if (adelante || atras > 6) fallar({ tipo: "indice" });
    const primero = dados[0]?.n ?? 1;
    for (let i = 0; i < atras; i++) if (!dados.some((d) => d.n === primero + i)) fallar({ tipo: "sinInicial", nombre: `${nombre}_${primero + i}` });
    if (pisoAjeno > primero + atras) fallar({ tipo: "indice" });
    const iniciales = dados.slice(0, atras), exactos: Valor[] = iniciales.map((i) => i.v), rapidos: number[] = exactos.map((v) => v.n);
    // Los términos exactos que ya no caben siguen en coma flotante.
    const valorDe = (n: number): Valor => {
      if (n > INDICE_MAXIMO + primero || n < primero) return valor(NaN);
      while (exactos.length <= n - primero) exactos.push(evaluar(ambito(primero + exactos.length, (j) => exactos[j - primero])));
      return exactos[n - primero];
    };
    const numeroDe = (n: number): number => {
      if (n > INDICE_MAXIMO + primero || n < primero) return NaN;
      while (rapidos.length <= n - primero) {
        const m = primero + rapidos.length, scope: Record<string, number> = { n: m };
        for (const r of propias) scope[r.simbolo] = rapidos[m - k + r.k - primero];
        for (const r of sueltas) scope[r.simbolo] = definidas.get(r.nombre)!.numero(m - k + r.k);
        rapidos.push(real(compilada(scope)));
      }
      return rapidos[n - primero];
    };
    const vars = Array.from({ length: atras }, (_, i) => propias.find((r) => k - r.k === i + 1)?.simbolo ?? `ausente${i}`);
    const lineal = sueltas.length === 0 ? linealDe(enlazado, vars) : null, xs = iniciales.map((i) => i.v.x);
    const forma = lineal && xs.every((x) => x !== null) ? resolverLineal(lineal.coef, lineal.q, xs, primero) : null;
    const solo = atras === 1 && sueltas.length === 0 && !simbolosDe(enlazado).has("n") ? propias[0].simbolo : null;
    const producto = !forma && atras === 1 && xs[0] ? factorialDe(enlazado, propias[0].simbolo, xs[0], primero) : null;
    return salida = {
      clase: "sucesion", ...vacia, ...b, origen: "recurrente", desde: primero, hasta: techo, iniciales, lineal, forma, nodo: producto ?? (forma ? nodoDeForma(forma) : null),
      mapa: solo ? (x) => real(compilada({ [solo]: x })) : null, sustituido, valor: valorDe, numero: numeroDe,
    };
  }
}
const sinParentesisDeMas = (s: string): string => s
  .replace(/\{\\left\((-?\\frac\{\d+\}\{\d+\}|-?\d+)\\right\)\}(?!\^)/g, "{$1}")
  .replace(/(^|[+\-{(]|\\cdot ?)\\left\((\\frac\{\d+\}\{\d+\}|\d+)\\right\)(?!\^)/g, "$1$2");
const raizDe = (q: Surdo, k: number): Surdo | null => k === 2 ? raizS(q) : exacto(parse(`nthRoot(x, ${k})`), new Map([["x", q]]));
function texCorto(v: Valor): string { const q = v.x && racionalDe(v.x); return q && String(q.n).length + String(q.d).length < 10 ? q.d === 1n ? String(q.n) : `${q.n < 0n ? "-" : ""}\\frac{${q.n < 0n ? -q.n : q.n}}{${q.d}}` : String(Number(v.n.toPrecision(5))); }

/** `aₙ = n·aₙ₋₁` es un factorial. */
function factorialDe(nodo: MathNode, x: string, inicial: Surdo, desde: number): MathNode | null {
  const m = pelar(nodo) as OperatorNode;
  if (m.type !== "OperatorNode" || m.op !== "*" || m.args.length !== 2) return null;
  const otro = m.args.map(pelar).find((a) => nombreDe(a) !== x), q = otro && formaDe(otro);
  if (!m.args.some((a) => nombreDe(pelar(a)) === x) || !q || q.length !== 1 || enteroDe(q[0].r) !== 1 || q[0].p.length !== 2 || q[0].p[0].length || enteroDe(q[0].p[1]) !== 1) return null;
  const f = exacto(parse(`${desde}!`), new Map()), c = f && cocienteS(inicial, f), r = c && racionalDe(c);
  return r ? parse(r.n === 1n && r.d === 1n ? "n!" : r.d === 1n ? `${r.n} * n!` : `${r.n} / ${r.d} * n!`) : null;
}
/** La forma como expresión del motor, si todos sus números son racionales. */
function nodoDeForma(f: Forma): MathNode | null {
  const t = (s: Surdo): string | null => { const q = racionalDe(s); return q && (q.d === 1n ? `(${q.n})` : `(${q.n}/${q.d})`); };
  const partes: string[] = [];
  for (const { r, p } of f) {
    const base = t(r), cs = p.map(t);
    if (!base || cs.some((c) => c === null)) return null;
    const poli = p.flatMap((c, k) => c.length ? [k ? `${cs[k]} * n^${k}` : cs[k]!] : []).join(" + ");
    partes.push(enteroDe(r) === 1 ? poli : `(${poli}) * ${base}^n`);
  }
  return parse(partes.join(" + ") || "0");
}

const BUSQUEDA = 10_000;
function buscar(s: Sucesion, v: Valor): number | null {
  for (let n = s.desde; n <= Math.min(s.hasta, s.desde + BUSQUEDA); n++) {
    const x = s.numero(n);
    if (!Number.isFinite(x)) return null;
    if (Math.abs(x - v.n) > 1e-9 * Math.max(1, Math.abs(v.n))) continue;
    const e = s.valor(n);
    if (!e.x || !v.x || restaS(e.x, v.x).length === 0) return n;
  }
  return null;
}
