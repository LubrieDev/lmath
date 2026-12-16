import { type Expresion, aplicacion, potencia, producto, suma } from "../nucleo/expresion";
import { type PresupuestoSimbolico } from "./contrato";
import { rac } from "../../math/racional";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

export const LIMITES_SIMBOLICOS: PresupuestoSimbolico = /* @__PURE__ */ Object.freeze({
  milisegundos: plazoSeguridad(50), candidatos: 256, expansiones: 48, profundidad: 8, ancho: 8,
  nodos: 512, profundidadAST: 48, bits: 4096, estados: 128, crecimiento: 4, bytesRetenidos: 8388608,
});

export function presupuestoAdmisible(p: PresupuestoSimbolico): boolean {
  for (const k of Object.keys(LIMITES_SIMBOLICOS) as Array<keyof PresupuestoSimbolico>) {
    const v = p[k];
    if (!Number.isFinite(v) || v < 0 || (k !== "milisegundos" && k !== "crecimiento" && !Number.isSafeInteger(v))) return false;
  }
  return p.ancho >= 1 && p.estados >= 1 && p.nodos >= 1 && p.profundidadAST >= 1 && p.bits >= 2 && p.crecimiento >= 1 &&
    p.nodos <= 2048 && p.profundidadAST <= 64 && p.bits <= 16384 && p.estados <= 4096 && p.candidatos <= 100000 &&
    p.bytesRetenidos <= 64 * 1024 * 1024;
}

export function bits(n: bigint): number { return (n < 0n ? -n : n).toString(2).length; }
export function funcionEscalarAdmitida(funcion: string, aridad: number): boolean {
  return (["sqrt", "abs", "sin", "cos", "exp", "expm1", "cbrt", "tan", "cot", "sec", "csc", "asin", "acos", "atan", "acot", "asec", "acsc",
    "sinh", "cosh", "tanh", "sech", "csch", "coth", "asinh", "acosh", "atanh", "acoth", "asech", "acsch"].includes(funcion) && aridad === 1) ||
    (["log", "potenciaReal", "atan2"].includes(funcion) && aridad === 2);
}
export function hijosEscalares(e: Expresion): readonly Expresion[] {
  switch (e.clase) {
    case "suma": return e.sumandos;
    case "producto": return e.factores;
    case "potencia": return [e.base, e.exponente];
    case "aplicacion": return e.args;
    default: return [];
  }
}

/** Control ANTES de recursión, hashing adicional o álgebra. El tamaño es de árbol,
 * también para DAG compartido: acota el trabajo real de las rutinas recursivas. */
export function inspeccionar(e: Expresion, p: PresupuestoSimbolico):
  { readonly valida: true; readonly nodos: number } | { readonly valida: false; readonly motivo: string } {
  const pila: Array<{ e: Expresion; profundidad: number }> = [{ e, profundidad: 1 }];
  let nodos = 0;
  while (pila.length) {
    const { e: n, profundidad } = pila.pop()!;
    if (++nodos > p.nodos) return { valida: false, motivo: "nodos" };
    if (profundidad > p.profundidadAST) return { valida: false, motivo: "profundidadAST" };
    switch (n.clase) {
      case "literal": {
        if (n.numero.clase !== "racional") return { valida: false, motivo: "literal-no-racional" };
        const { n: a, d: b } = n.numero.valor;
        if (b <= 0n) return { valida: false, motivo: "racional-invalido" };
        if (bits(a) + bits(b) > p.bits) return { valida: false, motivo: "bits" };
        const reducido = rac(a, b);
        if (reducido.n !== a || reducido.d !== b) return { valida: false, motivo: "racional-no-reducido" };
        break;
      }
      case "aplicacion":
        if (!funcionEscalarAdmitida(n.funcion, n.args.length))
          return { valida: false, motivo: "funcion-no-soportada" };
        break;
      case "simbolo": case "constante": case "suma": case "producto": case "potencia": break;
      default: return { valida: false, motivo: "clase-no-soportada" };
    }
    const hs = hijosEscalares(n);
    if (hs.length + nodos + pila.length > p.nodos) return { valida: false, motivo: "nodos" };
    for (let i = hs.length - 1; i >= 0; i--) pila.push({ e: hs[i], profundidad: profundidad + 1 });
  }
  return { valida: true, nodos };
}

export function enRuta(e: Expresion, ruta: readonly number[]): Expresion | null {
  let n = e;
  for (const i of ruta) {
    if (!Number.isSafeInteger(i) || i < 0) return null;
    const h = hijosEscalares(n)[i];
    if (!h) return null;
    n = h;
  }
  return n;
}

export function reemplazar(e: Expresion, ruta: readonly number[], por: Expresion): Expresion {
  if (ruta.length === 0) return por;
  const hs = hijosEscalares(e).map((h, i) => i === ruta[0] ? reemplazar(h, ruta.slice(1), por) : h);
  switch (e.clase) {
    case "suma": return suma(hs);
    case "producto": return producto(hs);
    case "potencia": return potencia(hs[0], hs[1]);
    case "aplicacion": return aplicacion(e.funcion, hs);
    default: return e;
  }
}

export function* posiciones(e: Expresion, ruta: readonly number[] = []): Generator<readonly number[]> {
  yield ruta;
  const hs = hijosEscalares(e);
  for (let i = 0; i < hs.length; i++) yield* posiciones(hs[i], [...ruta, i]);
}
