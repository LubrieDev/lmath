import type { Nodo } from '../algebra/formato';

/** Presupuesto previo para las nuevas rutas de extracción. La extracción legada
 * expande potencias; validar antes evita pagar una expansión enorme por una pista
 * opcional del renderer. Si no se reconoce, se conserva la ruta anterior. */
export function racionalDentroDePresupuesto(raiz: Nodo): boolean {
  let nodos=0;
  interface Coste { num: number; den: number; bits: number }
  const visitar=(n: Nodo, profundidad: number): Coste | null => {
    if (++nodos>256 || profundidad>32) return null;
    if (n.type==='ParenthesisNode') return visitar(n.content,profundidad+1);
    if (n.type==='ConstantNode' && typeof n.value==='number' && Number.isFinite(n.value))
      return { num:0, den:0, bits:n.value===0 ? 1 : Math.ceil(Math.abs(Math.log2(Math.abs(n.value))))+64 };
    if (n.type==='SymbolNode' && (n.name==='x'||n.name==='y')) return { num:1,den:0,bits:1 };
    if (n.type!=='OperatorNode') return null;
    const a=visitar(n.args[0],profundidad+1);
    if (!a) return null;
    if (n.args.length===1 && (n.op==='-'||n.op==='+')) return a;
    if (n.args.length!==2) return null;
    let coste: Coste;
    if (n.op==='^') {
      let e=n.args[1];
      for(let i=0;e.type==='ParenthesisNode'&&i<32;i++) e=e.content;
      const negativo=e.type==='OperatorNode'&&e.op==='-'&&e.args.length===1;
      if(negativo) e=e.args[0];
      const k=e.type==='ConstantNode'&&typeof e.value==='number' ? (negativo ? -e.value : e.value) : NaN;
      if(!Number.isInteger(k)||Math.abs(k)>16) return null;
      coste={num:(k<0?a.den:a.num)*Math.abs(k),den:(k<0?a.num:a.den)*Math.abs(k),bits:(a.bits+7)*Math.abs(k)+1};
    } else {
      const b=visitar(n.args[1],profundidad+1);
      if(!b) return null;
      if(n.op==='+'||n.op==='-') coste={num:Math.max(a.num+b.den,b.num+a.den),den:a.den+b.den,bits:a.bits+b.bits+8};
      else if(n.op==='*') coste={num:a.num+b.num,den:a.den+b.den,bits:a.bits+b.bits+7};
      else if(n.op==='/') coste={num:a.num+b.den,den:a.den+b.num,bits:a.bits+b.bits+7};
      else return null;
    }
    return coste.num<=8 && coste.den<=8 && coste.bits<=4096 ? coste : null;
  };
  return visitar(raiz,0)!==null;
}
