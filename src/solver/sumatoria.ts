import { parse, type MathNode, type OperatorNode, type ParenthesisNode, type ConstantNode, type SymbolNode, type FunctionNode } from "mathjs";
import { compilarFuncion } from "../algebra/evaluador";
import { type Racional, rac, suma, producto, cociente, negado, potencia, desdeDecimal, esEntero, esCero, aNumero, UNO, CERO } from "../math/racional";
import { decaimiento } from "./serieLocal";
import { racionalLatex, reconocerValor } from "./valorExacto";

export type Criterio = "geometrica" | "factorial" | "alternada" | "comparacion" | "exponencial" | "termino";

export type ValorSuma =
  /** `tex` es la forma cerrada; sin ella, `valor` es decimal. */
  | { readonly tipo: "finito"; readonly valor: number; readonly tex: string | null }
  /** Converge, pero su valor no se ha podido calcular con garantías. */
  | { readonly tipo: "converge" }
  | { readonly tipo: "infinito"; readonly signo: 1 | -1 }
  | { readonly tipo: "diverge" }
  | { readonly tipo: "sin-termino"; readonly n: number }
  | { readonly tipo: "indeterminado" };

export interface Paso { readonly n: number; readonly termino: number; readonly parcial: number }

export interface ResultadoSuma {
  readonly valor: ValorSuma;
  readonly criterio: Criterio | null;
  /** Los primeros términos con su acumulado, para dibujarlos. */
  readonly pasos: readonly Paso[];
}

const MAX_PASOS = 400;
const MAX_TERMINOS = 1_000_000;
const MAX_EXACTOS = 20_000;
const MAX_BITS = 20_000;
const MAX_CIFRAS = 24;
const MAX_DENOMINADOR = 1n << 512n;

const pelar = (n: MathNode): MathNode => (n.type === "ParenthesisNode" ? pelar((n as ParenthesisNode).content) : n);

/** El término en aritmética racional, o `null` si no es racional en ese índice. */
function terminoExacto(nodo: MathNode, variable: string, n: bigint): Racional | null {
  const m = pelar(nodo);
  if (m.type === "ConstantNode") return desdeDecimal(String((m as ConstantNode).value));
  if (m.type === "SymbolNode") return (m as SymbolNode).name === variable ? rac(n) : null;
  if (m.type === "FunctionNode") {
    const f = m as FunctionNode;
    const u = f.fn.name === "abs" ? terminoExacto(f.args[0], variable, n) : null;
    return u && (u.n < 0n ? negado(u) : u);
  }
  if (m.type !== "OperatorNode") return null;
  const { op, args } = m as OperatorNode;
  const v = args.map((a) => terminoExacto(a, variable, n));
  if (v.some((x) => x === null)) return null;
  const [a, b] = v as Racional[];
  if (args.length === 1) {
    if (op === "-") return negado(a);
    if (op !== "!" || !esEntero(a) || a.n < 0n || a.n > 2000n) return op === "+" ? a : null;
    let f = 1n;
    for (let i = 2n; i <= a.n; i++) f *= i;
    return rac(f);
  }
  if (op === "+") return (v as Racional[]).reduce(suma);
  if (op === "*") return (v as Racional[]).reduce(producto);
  if (op === "-") return suma(a, negado(b));
  if (op === "/") return esCero(b) ? null : cociente(a, b);
  if (op !== "^" || !esEntero(b)) return null;
  const k = Number(b.n);
  const bits = Math.max(a.n.toString(2).length, a.d.toString(2).length);
  if (Math.abs(k) * bits > MAX_BITS || (k < 0 && esCero(a))) return null;
  const p = potencia(a, Math.abs(k));
  return k < 0 ? cociente(UNO, p) : p;
}

const cerrado = (r: Racional): ValorSuma => {
  const cifras = String(r.n).length + String(r.d).length;
  return { tipo: "finito", valor: aNumero(r), tex: cifras <= MAX_CIFRAS ? racionalLatex(r) : null };
};

/** Suma con compensación de Neumaier: el error no crece con el número de términos. */
class Acumulador {
  private s = 0;
  private c = 0;
  mas(x: number): void {
    const t = this.s + x;
    this.c += Math.abs(this.s) >= Math.abs(x) ? (this.s - t) + x : (x - t) + this.s;
    this.s = t;
  }
  get valor(): number { return this.s + this.c; }
}

const numero = (v: unknown): number => (typeof v === "number" ? v : NaN);

function calcularPasos(f: (n: number) => number, esProducto: boolean, desde: number, hasta: number): Paso[] {
  const pasos: Paso[] = [];
  const s = new Acumulador();
  let p = 1;
  for (let n = desde; n <= hasta && pasos.length < MAX_PASOS; n++) {
    const termino = f(n);
    if (!Number.isFinite(termino)) break;
    s.mas(termino); p *= termino;
    pasos.push({ n, termino, parcial: esProducto ? p : s.valor });
  }
  return pasos;
}

function sumaFinita(expr: string, variable: string, esProducto: boolean, desde: number, hasta: number): ValorSuma {
  const neutro = esProducto ? UNO : CERO;
  if (hasta < desde) return cerrado(neutro);
  if (hasta - desde >= MAX_TERMINOS) return { tipo: "indeterminado" };
  if (hasta - desde < MAX_EXACTOS) {
    const nodo = parse(expr);
    let r: Racional | null = neutro;
    for (let n = desde; r && n <= hasta; n++) {
      const t = terminoExacto(nodo, variable, BigInt(n));
      r = t && (esProducto ? producto(r, t) : suma(r, t));
      if (r && r.d > MAX_DENOMINADOR) r = null;
    }
    if (r) return cerrado(r);
  }
  const f = compilarFuncion(expr, variable), s = new Acumulador();
  let p = 1;
  for (let n = desde; n <= hasta; n++) {
    const t = numero(f(n));
    if (Number.isNaN(t)) return { tipo: "sin-termino", n };
    s.mas(t); p *= t;
  }
  const v = esProducto ? p : s.valor;
  if (Number.isNaN(v)) return { tipo: "indeterminado" };
  return Number.isFinite(v) ? { tipo: "finito", ...reconocerValor(v) } : { tipo: "infinito", signo: v > 0 ? 1 : -1 };
}

/** Un sumando del término general: `razonⁿ · (n!)^factorial · resto(n)`. */
interface Forma { readonly razon: number; readonly factorial: number; readonly resto: string }

const MAX_FORMAS = 16;

function valorSinVariable(m: MathNode, variable: string): number | null {
  let libre = true;
  m.traverse((h) => { if (h.type === "SymbolNode" && (h as SymbolNode).name === variable) libre = false; });
  if (!libre) return null;
  const v = numero(compilarFuncion(m.toString(), variable)(0));
  return Number.isFinite(v) ? v : null;
}

/** `p·n + q`, o `null`. */
function lineal(nodo: MathNode, variable: string): { p: number; q: number } | null {
  const m = pelar(nodo);
  const c = valorSinVariable(m, variable);
  if (c !== null) return { p: 0, q: c };
  if (m.type === "SymbolNode") return { p: 1, q: 0 };
  if (m.type !== "OperatorNode") return null;
  const { op, args } = m as OperatorNode;
  const v = args.map((a) => lineal(a, variable));
  if (v.some((x) => x === null)) return null;
  const [a, b] = v as { p: number; q: number }[];
  if (args.length === 1) return op === "-" ? { p: -a.p, q: -a.q } : null;
  if (op === "+") return (v as { p: number; q: number }[]).reduce((x, y) => ({ p: x.p + y.p, q: x.q + y.q }));
  if (op === "-") return { p: a.p - b.p, q: a.q - b.q };
  if (op === "*" && args.length === 2) return a.p === 0 ? { p: a.q * b.p, q: a.q * b.q } : b.p === 0 ? { p: b.q * a.p, q: b.q * a.q } : null;
  return op === "/" && b.p === 0 && b.q !== 0 ? { p: a.p / b.q, q: a.q / b.q } : null;
}

function multiplicarFormas(a: readonly Forma[], b: readonly Forma[]): Forma[] {
  return a.flatMap((x) => b.map((y) => ({
    razon: x.razon * y.razon, factorial: x.factorial + y.factorial,
    resto: x.resto === "1" ? y.resto : y.resto === "1" ? x.resto : `(${x.resto})*(${y.resto})`,
  })));
}

const inversa = (f: Forma): Forma => ({ razon: 1 / f.razon, factorial: -f.factorial, resto: f.resto === "1" ? "1" : `1/(${f.resto})` });

function formasDe(nodo: MathNode, variable: string): Forma[] {
  const m = pelar(nodo);
  const entera: Forma[] = [{ razon: 1, factorial: 0, resto: m.toString() }];
  const potenciaDe = (base: number, e: { p: number; q: number }): Forma[] | null => {
    const razon = Math.pow(base, e.p), resto = Math.pow(base, e.q);
    return Number.isFinite(razon) && razon !== 0 && Number.isFinite(resto) ? [{ razon, factorial: 0, resto: `(${resto})` }] : null;
  };
  if (m.type === "FunctionNode" && (m as FunctionNode).fn.name === "exp") {
    const e = lineal((m as FunctionNode).args[0], variable);
    return (e && potenciaDe(Math.E, e)) ?? entera;
  }
  if (m.type !== "OperatorNode") return entera;
  const { op, args } = m as OperatorNode;
  if (op === "!") {
    const e = lineal(args[0], variable);
    if (!e || e.p !== 1 || !Number.isInteger(e.q) || e.q < 0 || e.q > 8) return entera;
    const factores = Array.from({ length: e.q }, (_, i) => `(${variable}+${i + 1})`);
    return [{ razon: 1, factorial: 1, resto: factores.join("*") || "1" }];
  }
  if (op === "^") {
    const base = valorSinVariable(args[0], variable), e = lineal(args[1], variable);
    if (base !== null && e && e.p !== 0) return potenciaDe(base, e) ?? entera;
    const u = e && e.p === 0 && Number.isInteger(e.q) && Math.abs(e.q) <= 8 ? formasDe(args[0], variable) : null;
    if (!u || u.length !== 1 || (u[0].razon === 1 && u[0].factorial === 0)) return entera;
    return [{ razon: Math.pow(u[0].razon, e!.q), factorial: u[0].factorial * e!.q, resto: `(${u[0].resto})^(${e!.q})` }];
  }
  const partes = args.map((a) => formasDe(a, variable));
  if (args.length === 1) return op === "-" ? partes[0].map((f) => ({ ...f, resto: `-(${f.resto})` })) : entera;
  let r: Forma[] = entera;
  if (op === "+") r = partes.flat();
  else if (op === "-") r = [...partes[0], ...partes[1].map((f) => ({ ...f, resto: `-(${f.resto})` }))];
  else if (op === "*") r = partes.reduce(multiplicarFormas);
  else if (op === "/" && partes[1].length === 1) r = multiplicarFormas(partes[0], partes[1].map(inversa));
  if (r.length > MAX_FORMAS) return entera;
  const grupos: Forma[] = [];
  for (const f of r) {
    const i = grupos.findIndex((g) => g.razon === f.razon && g.factorial === f.factorial);
    if (i < 0) grupos.push(f); else grupos[i] = { ...f, resto: `(${grupos[i].resto})+(${f.resto})` };
  }
  return grupos;
}

function generador(f: Forma, variable: string, desde: number): (n: number) => number {
  const g = compilarFuncion(f.resto, variable);
  let i = desde, factor = Math.pow(f.razon, desde);
  for (let k = 2; k <= desde; k++) factor *= Math.pow(k, f.factorial);
  return (n) => {
    for (; i < n; i++) factor *= f.razon * Math.pow(i + 1, f.factorial);
    return factor * numero(g(n));
  };
}

function sumarDirecto(a: (n: number) => number, desde: number): number | null {
  const s = new Acumulador();
  let pequenos = 0;
  for (let n = desde; n < desde + 60_000; n++) {
    const t = a(n);
    if (!Number.isFinite(t)) return null;
    s.mas(t);
    pequenos = Math.abs(t) <= 1e-18 * Math.abs(s.valor) || t === 0 ? pequenos + 1 : 0;
    if (pequenos >= 6) return s.valor;
  }
  return null;
}

/** Extrapola S desde S(N), S(2N)…: el resto es N^(1−p)·(c₀ + c₁/N + …), y se anula término a término. */
function extrapolar(a: (n: number) => number, desde: number, p: number): number | null {
  const s = new Acumulador(), tabla: number[] = [];
  let n = desde;
  for (let k = 0; k <= 9; k++) {
    for (const hasta = Math.max(desde, 1) * 8 * 2 ** k; n <= hasta; n++) {
      const t = a(n);
      if (!Number.isFinite(t)) return null;
      s.mas(t);
    }
    tabla.push(s.valor);
  }
  let previo = NaN;
  for (let j = 0; tabla.length > 1; j++) {
    const factor = 2 ** (p - 1 + j);
    for (let i = 0; i < tabla.length - 1; i++) tabla[i] = (factor * tabla[i + 1] - tabla[i]) / (factor - 1);
    tabla.pop();
    const ultimo = tabla[tabla.length - 1];
    if (Math.abs(ultimo - previo) <= 4 * Number.EPSILON * Math.abs(ultimo)) return ultimo;
    previo = ultimo;
  }
  return previo;
}

/** Cohen, Rodríguez Villegas y Zagier: 26 términos bastan para la precisión de la máquina. */
function sumarAlternada(abs: (n: number) => number, desde: number): number | null {
  const s = new Acumulador(), corte = desde + 24, N = 26;
  for (let n = desde; n < corte; n++) s.mas((n % 2 ? -1 : 1) * abs(n));
  let d = Math.pow(3 + Math.sqrt(8), N);
  d = (d + 1 / d) / 2;
  let b = -1, c = -d, cola = 0;
  for (let k = 0; k < N; k++) {
    c = b - c;
    cola += c * abs(corte + k);
    b *= (k + N) * (k - N) / ((k + 0.5) * (k + 1));
  }
  const v = s.valor + (corte % 2 ? -1 : 1) * cola / d;
  return Number.isFinite(v) ? v : null;
}

type Parte = { converge: true; valor: number | null; criterio: Criterio }
  | { converge: false; signo: 1 | -1 | 0; criterio: Criterio; forma: Forma } | null;

function analizarForma(f: Forma, variable: string, desde: number): Parte {
  const d = decaimiento(f.resto, variable);
  if (!d) return null;
  const a = generador(f, variable, desde), r = Math.abs(f.razon);
  const nulo = d.tipo === "exponencial" && f.resto.replace(/[()\s-]/g, "") === "0";
  const criterio: Criterio = f.factorial !== 0 ? "factorial" : r !== 1 ? "geometrica" : "comparacion";
  if (nulo) return { converge: true, valor: 0, criterio };
  if (f.factorial < 0 || (f.factorial === 0 && r < 1)) return { converge: true, valor: sumarDirecto(a, desde), criterio };
  if (d.tipo === "exponencial") return f.factorial === 0 && r === 1
    ? { converge: true, valor: sumarDirecto(a, desde), criterio: "exponencial" } : null;
  const signo = (d.signo * (d.log % 2 ? -1 : 1)) as 1 | -1;
  const crece = f.factorial > 0 || r > 1;
  if (crece) return { converge: false, signo: f.razon > 0 ? signo : 0, criterio, forma: f };
  const tiendeACero = d.p > 0 || (d.p === 0 && d.log < 0);
  if (f.razon === -1) {
    if (!tiendeACero) return { converge: false, signo: 0, criterio: "termino", forma: f };
    const g = compilarFuncion(f.resto, variable);
    return { converge: true, valor: sumarAlternada((n) => numero(g(n)), desde), criterio: "alternada" };
  }
  if (d.p > 1 || (d.p === 1 && d.log < -1))
    return { converge: true, valor: d.sinLogaritmos ? extrapolar(a, desde, d.p) : null, criterio };
  return { converge: false, signo, criterio: tiendeACero ? criterio : "termino", forma: f };
}

const MAX_BUSQUEDA_HUECO = 2000;

function serieInfinita(expr: string, variable: string, desde: number): Pick<ResultadoSuma, "valor" | "criterio"> {
  const f = compilarFuncion(expr, variable);
  for (let n = desde; n < desde + MAX_BUSQUEDA_HUECO; n++) {
    const t = numero(f(n));
    if (Number.isFinite(t)) continue;
    // Un factorial desborda mucho antes que su cociente: ahí el término existe aunque no quepa.
    if (/!|\^/.test(expr) && n > desde + 100) break;
    return { valor: { tipo: "sin-termino", n }, criterio: null };
  }
  const partes = formasDe(parse(expr), variable).map((x) => analizarForma(x, variable, desde));
  if (partes.some((p) => p === null)) return { valor: { tipo: "indeterminado" }, criterio: null };
  const vivas = partes as Exclude<Parte, null>[];
  const divergen = vivas.flatMap((p) => (p.converge ? [] : [p]));
  if (divergen.length === 0) {
    const s = new Acumulador();
    let completo = true;
    for (const p of vivas) if (p.converge) { if (p.valor === null) completo = false; else s.mas(p.valor); }
    return {
      valor: completo ? { tipo: "finito", ...reconocerValor(s.valor) } : { tipo: "converge" },
      criterio: vivas[0].criterio,
    };
  }
  const fuerza = (x: Forma): number => x.factorial * 1e6 + Math.abs(x.razon);
  const orden = [...divergen].sort((a, b) => fuerza(b.forma) - fuerza(a.forma));
  if (orden.length > 1 && fuerza(orden[0].forma) === fuerza(orden[1].forma)) return { valor: { tipo: "indeterminado" }, criterio: null };
  const { signo, criterio } = orden[0];
  return { valor: signo === 0 ? { tipo: "diverge" } : { tipo: "infinito", signo }, criterio };
}

/** Hacia dónde va `expr` por sus razones y factoriales; `resto` es la parte que ni crece ni mengua por ellos. */
export type TendenciaFormas = { readonly tipo: "infinito"; readonly signo: 1 | -1 } | { readonly tipo: "oscila" } | { readonly tipo: "resto"; readonly resto: string };
export function tendenciaPorFormas(expr: string, variable: string): TendenciaFormas | null {
  const formas = formasDe(parse(expr), variable), vivas: { f: Forma; signo: number }[] = [], restos: string[] = [];
  for (const f of formas) {
    if (f.factorial === 0 && f.razon === 1) { restos.push(`(${f.resto})`); continue; }
    const d = decaimiento(f.resto, variable), r = Math.abs(f.razon);
    if (!d || d.tipo === "exponencial" || (f.factorial === 0 && r === 1)) return null;
    if (f.factorial > 0 || (f.factorial === 0 && r > 1)) vivas.push({ f, signo: d.signo * (d.log % 2 ? -1 : 1) });
  }
  if (!vivas.length) return { tipo: "resto", resto: restos.join("+") || "0" };
  const [a, b] = vivas.sort((x, y) => y.f.factorial - x.f.factorial || Math.abs(y.f.razon) - Math.abs(x.f.razon));
  if (b && a.f.factorial === b.f.factorial && Math.abs(a.f.razon) === Math.abs(b.f.razon)) return null;
  return a.f.razon < 0 ? { tipo: "oscila" } : { tipo: "infinito", signo: a.signo > 0 ? 1 : -1 };
}

/** `expr` normalizada; `hasta` puede ser `Infinity`. */
export function calcularSuma(expr: string, variable: string, esProducto: boolean, desde: number, hasta: number): ResultadoSuma {
  const f = compilarFuncion(expr, variable);
  const pasos = calcularPasos((n) => numero(f(n)), esProducto, desde, hasta);
  if (Number.isFinite(hasta)) return { valor: sumaFinita(expr, variable, esProducto, desde, hasta), criterio: null, pasos };
  if (esProducto) return { valor: { tipo: "indeterminado" }, criterio: null, pasos };
  return { ...serieInfinita(expr, variable, desde), pasos };
}
