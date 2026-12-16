import { parse } from "mathjs";
import { leerEntradaSimbolica, verificarEquivalenciaReal, producto, entero, encerrarExpresionReal, simbolo, opuesto, iguales, type Condicion } from "../../CAS/api";
import { conConstantesExactas } from "./constantesExactas";
import type { Nodo } from "./nodo";
import { plazoSeguridad } from "../../CAS/api";

// Only proved immutable string identities enter this bounded cache. A failed or
// exhausted proof is never cached as an inequality.
const verificadas = new Map<string, true>();

/** Exact presentation proposal, including both original domains. The existing
 * rational/radical constant normalizer runs without any mathjs simplify call. */
export function equivalenciaExactaPresentacion(a: string, b: string, intervalo?: {variable:string; inferior:string; superior:string}): boolean {
  if (a === b) return true;
  if (a.length > 2048 || b.length > 2048) return false;
  const clave=JSON.stringify([a,b,intervalo?.variable,intervalo?.inferior,intervalo?.superior]);
  if(verificadas.has(clave))return true;
  // The interval path must also bound both endpoints before the value proof.
  // Large radical coefficients need more than the default operation cap, and
  // the endpoint enclosures consume wall time, so give this path its own budget.
  // The non-interval callers keep the tighter 24 ms / 24k-operation guard.
  const operaciones = intervalo ? 48000 : 24000;
  const limiteMs = plazoSeguridad(intervalo ? 80 : 24);
  const inicio = performance.now(), opciones = () => ({ presupuesto: {
    operaciones, celdas: 12000, nodos: 256, bits: 1024,
    milisegundos: Math.max(0, Math.floor(limiteMs - (performance.now() - inicio))),
  } });
  try {
    const A = leerEntradaSimbolica(a, "lmath"), B = leerEntradaSimbolica(b, "lmath");
    if (!A || !B) return false;
    let condiciones: Condicion[] = [];
    if(intervalo){
      const limites=[intervalo.inferior,intervalo.superior].map(s=>leerEntradaSimbolica(s,"lmath"));
      const cotas=limites.map(e=>e?encerrarExpresionReal({dominio:"real",expresion:e.expresion,bitsAbsolutos:8},opciones()):null);
      if(cotas.every(c=>c?.estado==="calculado"&&c.valor.inferior.n>0n))condiciones=[{tipo:"positivo",expr:simbolo(intervalo.variable)}];
      else if(cotas.every(c=>c?.estado==="calculado"&&c.valor.superior.n<0n))condiciones=[{tipo:"positivo",expr:opuesto(simbolo(intervalo.variable))}];
    }
    const verificar=(x:typeof A.expresion,y:typeof A.expresion)=>iguales(x,y)||verificarEquivalenciaReal(x,y,opciones(),condiciones);
    const guardar=()=>{if(verificadas.size>=128)verificadas.delete(verificadas.keys().next().value!);verificadas.set(clave,true);return true;};
    if(verificar(A.expresion,B.expresion))return guardar();
    // Multiplication by zero preserves partial-domain operands in this AST.
    // It isolates the domain obligation before any constant normalization.
    if (!verificar(producto([entero(0), A.expresion]), producto([entero(0), B.expresion]))) return false;
    const exacta = (s: string, original: NonNullable<typeof A>) => {
      const nodo = parse(s) as unknown as Nodo, vuelta = leerEntradaSimbolica(nodo.toString(), "lmath");
      // A compatibility parse may round a large integer before normalization.
      if (!vuelta || !verificar(original.expresion, vuelta.expresion)) return null;
      return leerEntradaSimbolica(conConstantesExactas(nodo, n => n).toString(), "lmath");
    };
    const x = exacta(a, A), y = exacta(b, B);
    const valida=!!x && !!y && verificar(x.expresion, y.expresion);
    return valida?guardar():false;
  } catch { return false; }
}
