import {type Racional,CERO,UNO,negado} from "../../math/racional";
import {RecursosExactos,FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import {ejecutarConRecursos,type ResultadoOperacionExacta as ResultadoExacto} from "../ejecucion/operacionExacta";

export interface EncierroPi {readonly inferior:Racional;readonly superior:Racional;readonly bitsAbsolutos:number}
/** Ordered additive constants a+b*pi. Products/divisions by pi are deliberately
 * absent: variable coefficients and DBM scales remain rational. */
export interface CotaPi {readonly racional:Racional;readonly pi:Racional}
export const cotaRacional=(racional:Racional):CotaPi=>({racional,pi:CERO});
export const CERO_COTA:CotaPi=/* @__PURE__ */ Object.freeze({racional:CERO,pi:CERO});
export const PI_COTA:CotaPi=/* @__PURE__ */ Object.freeze({racional:CERO,pi:UNO});
export const negarCota=(a:CotaPi):CotaPi=>({racional:negado(a.racional),pi:negado(a.pi)});
export function sumarCotas(a:CotaPi,b:CotaPi,r:RecursosExactos):CotaPi {
  return {racional:r.suma(a.racional,b.racional),pi:a.pi.n||b.pi.n?r.suma(a.pi,b.pi):CERO};
}
export function escalarCota(a:CotaPi,k:Racional,r:RecursosExactos):CotaPi {
  return {racional:r.producto(a.racional,k),pi:a.pi.n?r.producto(a.pi,k):CERO};
}
export function dividirCota(a:CotaPi,k:Racional,r:RecursosExactos):CotaPi {
  return {racional:r.cociente(a.racional,k),pi:a.pi.n?r.cociente(a.pi,k):CERO};
}
const cache=new WeakMap<RecursosExactos,Map<number,EncierroPi>>();
/** Machin's identity, with directed integer rounding and the alternating-series
 * remainder: pi=16*atan(1/5)-4*atan(1/239). No floating arithmetic or decimal
 * pi literal is used. The width is checked, not inferred from term count. */
export function encerrarPiConRecursos(bits:number,r:RecursosExactos):EncierroPi {
  r.paso();
  if(!Number.isSafeInteger(bits)||bits<1||bits>2048)throw new FalloProveedor("entrada-invalida","precisión interna binaria de pi (1..2048)");
  const previo=cache.get(r)?.get(bits);if(previo)return previo;
  const trabajo=bits+16;r.comprobarBits(trabajo+20);r.reservar(12);
  const escala=1n<<BigInt(trabajo);
  const arco=(q:bigint):[bigint,bigint]=>{
    let potencia=q,lo=0n,hi=0n,k=0;
    const cuadrado=r.multiplicarEnteros(q,q);
    for(;;k++) {
      r.paso();const den=r.multiplicarEnteros(potencia,BigInt(2*k+1));
      const piso=escala/den,techo=piso+(escala%den?1n:0n);
      // The unconsumed tail has the current sign and magnitude at most this
      // term. Once it is below one fixed-point unit, enclose the whole tail.
      if(piso===0n){if(k%2)lo-=techo;else hi+=techo;break;}
      if(k%2){lo-=techo;hi-=piso;}else{lo+=piso;hi+=techo;}
      potencia=r.multiplicarEnteros(potencia,cuadrado);
    }
    return [lo,hi];
  };
  const [a,b]=arco(5n),[c,d]=arco(239n);
  const inferior=r.racional(r.multiplicarEnteros(16n,a)-r.multiplicarEnteros(4n,d),escala);
  const superior=r.racional(r.multiplicarEnteros(16n,b)-r.multiplicarEnteros(4n,c),escala);
  const anchura=r.suma(superior,negado(inferior)),tolerancia=r.racional(1n,1n<<BigInt(bits));
  if(r.comparar(anchura,tolerancia)>0)r.limite("anchura del encierro de pi");
  const valor=Object.freeze({inferior,superior,bitsAbsolutos:bits});
  let mapa=cache.get(r);if(!mapa){mapa=new Map();cache.set(r,mapa);}mapa.set(bits,valor);return valor;
}
export function encerrarPi(bitsAbsolutos=64,opciones:OpcionesExactas={}):ResultadoExacto<EncierroPi> {
  return ejecutarConRecursos(opciones,r=>{
    if(!Number.isSafeInteger(bitsAbsolutos)||bitsAbsolutos<1||bitsAbsolutos>1024)
      throw new FalloProveedor("entrada-invalida","precisión pública binaria de pi (1..1024)");
    return encerrarPiConRecursos(bitsAbsolutos,r);
  });
}
/** Independent check: exact rational partial sums and their next-term bounds.
 * This path uses neither the fixed-point summation nor its cached enclosures. */
export function verificarEncierroPi(v:EncierroPi,opciones:OpcionesExactas={}):boolean {
  const comprobacion=ejecutarConRecursos(opciones,r=>{
    const bits=v.bitsAbsolutos;
    if(!Number.isSafeInteger(bits)||bits<1||bits>2048)return false;
    const lo=r.entrada(v.inferior),hi=r.entrada(v.superior),tol=r.racional(1n,1n<<BigInt(bits));
    if(r.comparar(lo,hi)>=0||r.comparar(r.suma(hi,negado(lo)),tol)>0)return false;
    const objetivo=r.racional(1n,1n<<BigInt(bits+32));
    const arco=(q:bigint):[Racional,Racional]=>{
      let potencia=q,total=CERO,k=0;const cuadrado=r.multiplicarEnteros(q,q);
      for(;;k++) {
        const term=r.racional(1n,r.multiplicarEnteros(potencia,BigInt(2*k+1)));
        if(r.comparar(term,objetivo)<0)return k%2?[r.suma(total,negado(term)),total]:[total,r.suma(total,term)];
        total=r.suma(total,k%2?negado(term):term);potencia=r.multiplicarEnteros(potencia,cuadrado);
      }
    };
    const [a,b]=arco(5n),[c,d]=arco(239n),q16=r.racional(16n),q4=r.racional(-4n);
    const inferior=r.suma(r.producto(q16,a),r.producto(q4,d)),superior=r.suma(r.producto(q16,b),r.producto(q4,c));
    return r.comparar(lo,inferior)<=0&&r.comparar(hi,superior)>=0;
  });
  return comprobacion.estado==="calculado"&&comprobacion.valor;
}
function intervalo(a:CotaPi,bits:number,r:RecursosExactos):[Racional,Racional] {
  const p=encerrarPiConRecursos(bits,r),b=a.pi;
  return [r.suma(a.racional,r.producto(b,b.n<0n?p.superior:p.inferior)),
    r.suma(a.racional,r.producto(b,b.n<0n?p.inferior:p.superior))];
}
export function compararCotas(a:CotaPi,b:CotaPi,r:RecursosExactos):number {
  if(a.pi.n===b.pi.n&&a.pi.d===b.pi.d)return r.comparar(a.racional,b.racional);
  const d=sumarCotas(a,negarCota(b),r);
  if(!d.pi.n)return d.racional.n<0n?-1:d.racional.n>0n?1:0;
  if(!d.racional.n||(d.racional.n>0n)===(d.pi.n>0n))return d.pi.n<0n?-1:1;
  for(let bits=16;bits<=1024;bits*=2) {
    const [lo,hi]=intervalo(d,bits,r);
    if(lo.n>0n)return 1;if(hi.n<0n)return -1;
  }
  return r.limite("separación de constantes con pi");
}
const piso=(q:Racional):bigint=>q.n/q.d-(q.n<0n&&q.n%q.d?1n:0n);
export function pisoCota(a:CotaPi,r:RecursosExactos):bigint {
  if(!a.pi.n){r.paso();return piso(a.racional);}
  for(let bits=16;bits<=1024;bits*=2){const [lo,hi]=intervalo(a,bits,r),n=piso(lo);if(n===piso(hi))return n;}
  return r.limite("parte entera de constante con pi");
}
