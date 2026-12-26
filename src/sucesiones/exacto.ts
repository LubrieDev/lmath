import { parse, type ConstantNode, type FunctionNode, type MathNode, type OperatorNode, type ParenthesisNode, type SymbolNode } from "mathjs";
import { igual, type Escrito } from "../complejos/latex";
import { cocienteS, deRacional, productoS, raizS, sumaS, surdoLatex, valor, type Surdo, type Valor } from "../geometria/surdo";
import { desdeDecimal, rac, type Racional } from "../math/racional";
import { decimalLatex, racionalLatex, reconocerValor } from "../solver/valorExacto";

const MENOS_UNO: Surdo = deRacional(rac(-1n));
export const NADA: Surdo = [];
export const deEntero = (n: number): Surdo => deRacional(rac(BigInt(n)));
export const UNIDAD: Surdo = deEntero(1);
export const negarS = (a: Surdo): Surdo => productoS(a, MENOS_UNO);
export const restaS = (a: Surdo, b: Surdo): Surdo => sumaS(a, negarS(b));
export const numeroS = (a: Surdo): number => valor(0, a).n;
export const racionalDe = (a: Surdo): Racional | null => a.length === 0 ? rac(0n) : a.length === 1 && a[0].r === 1n ? a[0].c : null;
export const enteroDe = (a: Surdo): number | null => { const q = racionalDe(a); return q && q.d === 1n && Number.isSafeInteger(Number(q.n)) ? Number(q.n) : null; };

/** Más allá, una recurrencia como la de Newton dobla sus cifras en cada paso sin aportar nada. */
const TOPE = 1n << 2048n;
const cabe = (a: Surdo): boolean => a.every(({ c }) => c.d < TOPE && c.n < TOPE && -c.n < TOPE);
const EXPONENTE_MAXIMO = 4096, FACTORIAL_MAXIMO = 300;

export function potenciaS(a: Surdo, k: number): Surdo | null {
  if (Math.abs(k) > EXPONENTE_MAXIMO) return null;
  let r = UNIDAD, base = a;
  for (let e = Math.abs(k); e; e >>= 1) {
    if (e & 1) r = productoS(r, base);
    if (e > 1) base = productoS(base, base);
    if (!cabe(r) || !cabe(base)) return null;
  }
  return k < 0 ? cocienteS(UNIDAD, r) : r;
}
function raizEnesima(a: Surdo, k: number): Surdo | null {
  if (k === 2) return raizS(a);
  const q = racionalDe(a);
  if (!q || k < 1 || k > 60 || (q.n < 0n && k % 2 === 0)) return null;
  const de = (m: bigint): bigint | null => { const s = m < 0n, r = BigInt(Math.round(Math.pow(Number(s ? -m : m), 1 / k))); return r ** BigInt(k) === (s ? -m : m) ? s ? -r : r : null; };
  const n = de(q.n), d = de(q.d);
  return n === null || d === null ? null : deRacional(rac(n, d));
}

export const pelar = (n: MathNode): MathNode => n.type === "ParenthesisNode" ? pelar((n as ParenthesisNode).content) : n;
export const nombreDe = (n: MathNode): string | null => n.type === "SymbolNode" ? (n as SymbolNode).name : null;
export function simbolosDe(nodo: MathNode): Set<string> {
  const s = new Set<string>();
  nodo.traverse((n, camino) => { const x = nombreDe(n); if (x && camino !== "fn") s.add(x); });
  return s;
}
export const sustituir = (nodo: MathNode, cambios: ReadonlyMap<string, MathNode>): MathNode =>
  nodo.transform((n, camino) => camino === "fn" ? n : cambios.get(nombreDe(n) ?? "") ?? n);
export const desplazado = (nodo: MathNode, k: number): MathNode => k === 0 ? nodo : sustituir(nodo, new Map([["n", parse(k > 0 ? `(n + ${k})` : `(n - ${-k})`)]]));

/** El valor de la expresión como suma de radicales, o `null` si no lo es. */
export function exacto(nodo: MathNode, ambito: ReadonlyMap<string, Surdo>): Surdo | null {
  const m = pelar(nodo);
  if (m.type === "ConstantNode") { const q = desdeDecimal(String((m as ConstantNode).value)); return q && deRacional(q); }
  if (m.type === "SymbolNode") return ambito.get((m as SymbolNode).name) ?? null;
  if (m.type !== "OperatorNode" && m.type !== "FunctionNode") return null;
  const v: Surdo[] = [];
  for (const h of (m as OperatorNode | FunctionNode).args) { const x = exacto(h, ambito); if (!x) return null; v.push(x); }
  const [a, b] = v, r = m.type === "FunctionNode" ? deFuncion((m as FunctionNode).fn.name) : deOperador((m as OperatorNode).op);
  return r && cabe(r) ? r : null;

  function deFuncion(f: string): Surdo | null {
    if (f === "sqrt" && v.length === 1) return raizS(a);
    if (f === "cbrt") return raizEnesima(a, 3);
    if (f === "nthRoot") { const k = b ? enteroDe(b) : 2; return k === null ? null : raizEnesima(a, k); }
    return f === "abs" ? numeroS(a) < 0 ? negarS(a) : a : null;
  }
  function deOperador(op: string): Surdo | null {
    if (v.length === 1) {
      if (op === "-") return negarS(a);
      const k = op === "!" ? enteroDe(a) : null;
      if (k === null || k < 0 || k > FACTORIAL_MAXIMO) return op === "+" ? a : null;
      let f = 1n;
      for (let i = 2; i <= k; i++) f *= BigInt(i);
      return deRacional(rac(f));
    }
    if (op === "+") return v.reduce(sumaS);
    if (op === "*") return v.reduce(productoS);
    if (op === "-") return restaS(a, b);
    if (op === "/") return cocienteS(a, b);
    if (op !== "^") return null;
    const k = enteroDe(b), q = racionalDe(b);
    if (k !== null) return potenciaS(a, k);
    const raiz = q && q.d < 60n ? raizEnesima(a, Number(q.d)) : null;
    return raiz && potenciaS(raiz, Number(q!.n));
  }
}

const CIFRAS_FRACCION = 14, CIFRAS_ENTERO = 13, LARGO_RADICAL = 60;
/** Un valor como se escribe en un libro: entero, fracción o radical mientras quepa, y si no, su decimal. */
export function escrito(v: Valor): Escrito {
  const q = v.x && racionalDe(v.x);
  if (q) {
    const cifras = String(q.n).length + String(q.d).length;
    if (q.d === 1n ? cifras <= CIFRAS_ENTERO : cifras <= CIFRAS_FRACCION) return { tex: racionalLatex(q), exacto: true };
  } else if (v.x) {
    const tex = surdoLatex(v);
    if (tex && tex.length <= LARGO_RADICAL) return { tex, exacto: true };
  } else {
    const { tex } = reconocerValor(v.n);
    if (tex) return { tex, exacto: true };
  }
  return { tex: decimalLatex(v.n), exacto: false };
}
export const texDe = (v: Valor): string => escrito(v).tex;
export const igualA = (v: Valor): string => igual(escrito(v));
/** `= 1/3 ≈ 0.333333`: el decimal solo cuando la forma exacta no lo deja ver. */
export function igualYDecimal(v: Valor): string {
  const e = escrito(v);
  return `${igual(e)}${e.exacto && !/^-?\d+$/.test(e.tex) ? ` \\approx ${decimalLatex(v.n)}` : ""}`;
}
