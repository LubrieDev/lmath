import { parse } from 'mathjs';
import type { Nodo } from '../../algebra/formato';
import { desParen } from '../../algebra/expr/nodo';
import { normalizarEntrada } from '../../algebra/parser';
import { fraccionDe } from '../../math/extraerNodo';
import { gradoX, gradoY } from '../../math/polinomio2';
import { restriccionesDe } from '../../math/dominio';
import { racionalDentroDePresupuesto } from '../../math/limiteExtraccion';
import { insertarProductoImplicito } from '../parsing/productoImplicito';
import { separarRestriccion } from '../parsing/restriccionDominio';

const CACHE = new Map<string, string | null>();

/** Ecuación auxiliar SOLO para geometría: p^n=0 ↔ p=0. No es una
 * simplificación de funciones ni sustituye el evaluador del objeto original. */
export function reducirPotenciaNula(source: string): string | null {
  if (CACHE.has(source)) return CACHE.get(source)!;
  let resultado: string | null = null;
  try {
    const entrada = separarRestriccion(source), partes = entrada.expr.split('=');
    if (entrada.ilegible || partes.length !== 2 || !entrada.expr.includes('^')) return null;
    const nodos = partes.map(s => desParen(parse(insertarProductoImplicito(normalizarEntrada(s))) as unknown as Nodo));
    const cero = (n: Nodo) => n.type === 'ConstantNode' && n.value === 0;
    let n = cero(nodos[1]) ? nodos[0] : cero(nodos[0]) ? nodos[1] : null;
    if (n) {
      let reducido = false;
      for (let i=0; i<8; i++) {
        n = desParen(n);
        if (n.type !== 'OperatorNode' || n.op !== '^' || n.args.length !== 2) break;
        const exponente = desParen(n.args[1]);
        const k = exponente.type === 'ConstantNode' ? Number(exponente.value) : NaN;
        if (!Number.isInteger(k) || k < 1 || k > 16) break;
        n = n.args[0]; reducido = true;
      }
      if (reducido && racionalDentroDePresupuesto(n)) {
        const texto = n.toString(), f = fraccionDe(n);
        // No cancelar bases con denominadores ni excluir el 0^0 de una base.
        if (f && gradoX(f.den) === 0 && gradoY(f.den) === 0 &&
            (restriccionesDe(texto)?.length ?? 1) === 0)
          resultado = `(${texto})=0${entrada.restriccion ? ' '+entrada.restriccion.texto : ''}`;
      }
    }
  } catch { /* Una entrada no certificada sigue la ruta existente. */ }
  if (CACHE.size >= 128) CACHE.clear();
  CACHE.set(source, resultado);
  return resultado;
}
