import { parse } from 'mathjs';
import type { Nodo } from '../../algebra/formato';
import { normalizarEntrada } from '../../algebra/parser';
import { fraccionDe } from '../../math/extraerNodo';
import { restriccionesDe } from '../../math/dominio';
import { racionalDentroDePresupuesto } from '../../math/limiteExtraccion';
import { gradoX, gradoY } from '../../math/polinomio2';
import { aNumero, CERO, cociente } from '../../math/racional';
import { insertarProductoImplicito } from '../parsing/productoImplicito';
import { separarRestriccion, type RestriccionDominio } from '../parsing/restriccionDominio';

export interface CerosTrigAfines {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  /** a*x+b*y+c = desfase+2*pi*k. */
  readonly desfase: number;
  readonly restriccion: RestriccionDominio | null;
}
const CACHE = new Map<string, CerosTrigAfines | null>();
function desParen(n: Nodo): Nodo {
  for (let i=0; i<32 && n.type==='ParenthesisNode'; i++) n=n.content;
  return n;
}
function literal(n: Nodo): number | null {
  n=desParen(n);
  if (n.type==='ConstantNode' && Number.isFinite(n.value)) return n.value;
  if (n.type==='OperatorNode' && n.op==='-' && n.args.length===1) {
    const hijo=desParen(n.args[0]);
    if (hijo.type==='ConstantNode' && Number.isFinite(hijo.value)) return -hijo.value;
  }
  return null;
}

/** Reconocimiento estructural, sin sondas numéricas: sin(u)=±1 y cos(u)=±1,
 * posiblemente elevados a potencias positivas. Solo u afín racional y total.
 * El objeto y su evaluador original nunca se sustituyen. */
export function detectarCerosTrigAfines(source: string): CerosTrigAfines | null {
  if (!/\b(?:sin|cos)\b/.test(source) || !source.includes('=')) return null;
  if (CACHE.has(source)) return CACHE.get(source)!;
  let resultado: CerosTrigAfines | null=null;
  try {
    const entrada=separarRestriccion(source), partes=entrada.expr.split('=');
    if (entrada.ilegible || partes.length!==2 ||
        (entrada.restriccion && !['x','y'].includes(entrada.restriccion.variable))) return null;
    const ns=partes.map(s=>desParen(parse(insertarProductoImplicito(normalizarEntrada(s))) as unknown as Nodo));
    let n=literal(ns[1])===0 ? ns[0] : literal(ns[0])===0 ? ns[1] : null;
    let objetivo: number | null=null, trig: Nodo | null=null;
    if (n) {
      for (let i=0; i<8; i++) {
        n=desParen(n);
        if (n.type!=='OperatorNode' || n.op!=='^' || n.args.length!==2) break;
        const k=literal(n.args[1]);
        if (k===null || !Number.isInteger(k) || k<1 || k>16) { n=null; break; }
        n=n.args[0];
      }
      if (n) {
        n=desParen(n);
        if (n.type==='OperatorNode' && n.args.length===2 && (n.op==='+' || n.op==='-')) {
          const izquierda=literal(n.args[0]), derecha=literal(n.args[1]);
          if (derecha!==null) { trig=desParen(n.args[0]); objetivo=n.op==='-'?derecha:-derecha; }
          else if (izquierda!==null) { trig=desParen(n.args[1]); objetivo=n.op==='-'?izquierda:-izquierda; }
        }
      }
    } else {
      if (literal(ns[1])!==null) { trig=ns[0]; objetivo=literal(ns[1]); }
      else if (literal(ns[0])!==null) { trig=ns[1]; objetivo=literal(ns[0]); }
    }
    if (trig?.type==='FunctionNode' && ['sin','cos'].includes(trig.fn.name) &&
        trig.args.length===1 && (objetivo===1 || objetivo===-1)) {
      const fase=trig.args[0];
      if (racionalDentroDePresupuesto(fase) && (restriccionesDe(fase.toString())?.length ?? 1)===0) {
        const f=fraccionDe(fase);
        if (f && gradoX(f.den)===0 && gradoY(f.den)===0 &&
            f.num.every((fila,y)=>fila.every((v,x)=>x+y<=1 || v.n===0n))) {
          const den=f.den[0][0];
          const a=aNumero(cociente(f.num[0]?.[1] ?? CERO,den));
          const b=aNumero(cociente(f.num[1]?.[0] ?? CERO,den));
          const c=aNumero(cociente(f.num[0]?.[0] ?? CERO,den));
          if ([a,b,c].every(Number.isFinite) && (a!==0 || b!==0)) resultado={a,b,c,
            desfase:trig.fn.name==='sin' ? objetivo*Math.PI/2 : objetivo===1 ? 0 : Math.PI,
            restriccion:entrada.restriccion};
        }
      }
    }
  } catch { /* La entrada no reconocida conserva el proveedor existente. */ }
  if (CACHE.size>=128) CACHE.clear();
  CACHE.set(source,resultado);
  return resultado;
}
