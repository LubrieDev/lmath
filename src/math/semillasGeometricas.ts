import { parse } from 'mathjs';
import type { Nodo } from '../algebra/formato';
import { restriccionesDe, variablesLibresDe } from './dominio';
import { fraccionDe } from './extraerNodo';
import { gradoX, gradoY } from './polinomio2';
import { derivada, raicesReales } from './polinomio';
import { racionalDentroDePresupuesto } from './limiteExtraccion';

const DOMINIO = new Map<string, readonly number[]>();
const EXPONENCIALES = new Map<string, readonly number[]>();
function guardar(cache: Map<string, readonly number[]>, expr: string, out: number[]): readonly number[] {
  const puntos = Object.freeze([...new Set(out.filter(Number.isFinite))].slice(0, 64));
  if (cache.size >= 256) cache.clear();
  cache.set(expr, puntos);
  return puntos;
}

/** Candidatos, nunca valores ni garantías de dominio. Cada consumidor debe
 * evaluar la función original. La extracción se valida ANTES de expandir. */
export function semillasDeDominioPolinomico(expr: string): readonly number[] {
  const anterior = DOMINIO.get(expr);
  if (anterior) return anterior;
  const out: number[] = [];
  try {
    const restricciones = restriccionesDe(expr) ?? [];
    if (restricciones.length <= 32) for (const r of restricciones) {
      if (r.tipo !== 'noNegativo' && r.tipo !== 'noCero') continue;
      const vars = variablesLibresDe(r.expr);
      if (vars.length !== 1 || vars[0] !== 'x') continue;
      const n = parse(r.expr) as unknown as Nodo;
      if (!racionalDentroDePresupuesto(n)) continue;
      const f = fraccionDe(n);
      if (!f || gradoY(f.num) > 0 || gradoX(f.den) !== 0 || gradoY(f.den) !== 0) continue;
      const roots = raicesReales(f.num[0] ?? []).map(r => r.valor).filter(Number.isFinite).sort((a,b) => a-b);
      for (let i=0; i<roots.length; i++) {
        out.push(roots[i]);
        if (i) out.push(roots[i-1]+(roots[i]-roots[i-1])/2);
      }
      if (out.length >= 64) break;
    }
  } catch { /* Una pista opcional no invalida una expresión compilable. */ }
  return guardar(DOMINIO, expr, out);
}

/** Los ceros de p' permiten descubrir exp(p(x)) aunque todas las muestras
 * ordinarias sean cero por underflow. No se evalúa un polinomio expandido:
 * los puntos se entregan al evaluador original, con sus recortes originales. */
export function semillasDeExtremosExponenciales(expr: string): readonly number[] {
  const anterior = EXPONENCIALES.get(expr);
  if (anterior) return anterior;
  const out: number[] = [];
  try {
    const pendientes: { n: Nodo; profundidad: number }[] = [{n: parse(expr) as unknown as Nodo, profundidad: 0}];
    let visitados = 0, llamadas = 0;
    while (pendientes.length && visitados++ < 256 && out.length < 64) {
      const {n, profundidad} = pendientes.pop()!;
      if (profundidad > 32) continue;
      if (n.type === 'FunctionNode' && n.fn.name === 'exp' && n.args.length === 1 && llamadas++ < 16) {
        const argumento = n.args[0];
        if (racionalDentroDePresupuesto(argumento)) {
          const f = fraccionDe(argumento);
          if (f && gradoY(f.num) <= 0 && gradoX(f.den) === 0 && gradoY(f.den) === 0)
            out.push(...raicesReales(derivada(f.num[0] ?? [])).map(r => r.valor));
        }
      }
      if (n.type === 'ParenthesisNode') pendientes.push({n:n.content, profundidad:profundidad+1});
      else if (n.type === 'FunctionNode' || n.type === 'OperatorNode')
        for (const hijo of n.args) pendientes.push({n:hijo, profundidad:profundidad+1});
    }
  } catch { /* Mantener la ruta numérica cuando no se reconoce una pista. */ }
  return guardar(EXPONENCIALES, expr, out);
}
