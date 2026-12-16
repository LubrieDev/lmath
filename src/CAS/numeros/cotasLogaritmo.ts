import {type Racional,negado} from "../../math/racional";
import {RecursosExactos,FalloProveedor,bits as numeroBits,type OpcionesExactas} from "../transformar/exactos/recursos";
import {ejecutarConRecursos,type ResultadoOperacionExacta as ResultadoExacto} from "../ejecucion/operacionExacta";

export interface EncierroLogaritmo {
  readonly argumento:Racional;
  readonly inferior:Racional;
  readonly superior:Racional;
  readonly bitsAbsolutos:number;
  readonly certificado:{readonly reciproco:boolean;readonly exponenteBinario:number;
    readonly terminosMantisa:number;readonly terminosDos:number;readonly bitsTrabajo:number};
}
// Pure numeric proofs can be reused across callers: keys bind the canonical
// rational and accuracy, and every cached endpoint/certificate is frozen.
// The bound prevents source retention from growing with edits in the host.
const cache=new Map<string,EncierroLogaritmo>();
const techo=(n:bigint,d:bigint):bigint=>n/d+(n%d?1n:0n);
/** Internal guard precision for composed evaluation; public requests remain <=1024. */
function precision(bits:number,techo=2048):void {
  if(!Number.isSafeInteger(bits)||bits<1||bits>techo)
    throw new FalloProveedor("entrada-invalida",`precisión binaria de ln (1..${techo})`);
}
function reducir(x:Racional,r:RecursosExactos):{t:Racional;k:number;reciproco:boolean} {
  if(x.n<=0n)throw new FalloProveedor("no-soportado","ln real requiere argumento positivo");
  const reciproco=x.n<x.d,a=reciproco?r.racional(x.d,x.n):x;
  // At most one correction is needed after subtracting integer bit lengths.
  let k=numeroBits(a.n)-numeroBits(a.d);
  r.comprobarBits(k+1);
  let d=r.multiplicarEnteros(a.d,1n<<BigInt(k));
  if(a.n<d){d/=2n;k--;}
  // a/2^k is in [1,2); t=(mantissa-1)/(mantissa+1) is in [0,1/3).
  r.comprobarBits(Math.max(numeroBits(a.n),numeroBits(d))+1);
  return {t:r.racional(a.n-d,a.n+d),k,reciproco};
}
interface Serie {lo:bigint;hi:bigint;n:number}
/** ln((1+t)/(1-t))=2 sum t^(2j+1)/(2j+1), 0<=t<=1/3.
 * The omitted tail is <=(9/4) t^(2n+1)/(2n+1), hence <=3 times
 * that term. DLMF 4.6.4; all fixed-point rounding is directed. */
function generarSerie(t:Racional,escala:bigint,r:RecursosExactos):Serie {
  if(!t.n)return {lo:0n,hi:0n,n:0};
  const tn=r.multiplicarEnteros(t.n,escala),tl=tn/t.d,th=techo(tn,t.d);
  const vl=r.multiplicarEnteros(tl,tl)/escala,vh=techo(r.multiplicarEnteros(th,th),escala);
  let pl=tl,ph=th,lo=0n,hi=0n,n=0;
  for(;;) {
    r.paso();const impar=BigInt(2*n+1),omitido=techo(ph,impar);
    if(omitido<=1n){hi+=3n*omitido;break;}
    lo+=r.multiplicarEnteros(2n,pl)/impar;
    hi+=techo(r.multiplicarEnteros(2n,ph),impar);n++;
    pl=r.multiplicarEnteros(pl,vl)/escala;ph=techo(r.multiplicarEnteros(ph,vh),escala);
  }
  const margen=BigInt(8*(n+1));return {lo:lo>margen?lo-margen:0n,hi:hi+margen,n};
}
function combinar(a:Serie,b:Serie,k:number,reciproco:boolean,r:RecursosExactos):[bigint,bigint] {
  const lo=a.lo+r.multiplicarEnteros(BigInt(k),b.lo),hi=a.hi+r.multiplicarEnteros(BigInt(k),b.hi);
  return reciproco?[-hi,-lo]:[lo,hi];
}
/** Checked enclosure of the real natural logarithm; absolute binary width.
 * Rational input and bounds stay exact. No Math.log or floating value is used. */
export function encerrarLogaritmoConRecursos(x:Racional,bits:number,r:RecursosExactos):EncierroLogaritmo {
  r.paso();precision(bits);x=r.entrada(x);
  if(x.n===x.d) {
    const cero=Object.freeze({n:0n,d:1n});
    return Object.freeze({argumento:Object.freeze({...x}),inferior:cero,superior:cero,bitsAbsolutos:bits,
      certificado:Object.freeze({reciproco:false,exponenteBinario:0,terminosMantisa:0,terminosDos:0,bitsTrabajo:0})});
  }
  r.reservar(1);
  const clave=x.n.toString()+"/"+x.d.toString()+":"+bits,previo=cache.get(clave);
  if(previo) {
    // A cache hit is still resource-checked; it cannot bypass cancellation,
    // deadlines, input validation or the caller's endpoint bit budget.
    r.entrada(previo.inferior);r.entrada(previo.superior);r.paso();return previo;
  }
  const {t,k,reciproco}=reducir(x,r),trabajo=bits+64+numeroBits(BigInt(k+1));
  r.comprobarBits(trabajo+17);r.reservar(24);
  const escala=1n<<BigInt(trabajo),a=generarSerie(t,escala,r);
  const b=k?generarSerie(r.racional(1n,3n),escala,r):{lo:0n,hi:0n,n:0};
  const [lo,hi]=combinar(a,b,k,reciproco,r);
  if(hi-lo>(escala>>BigInt(bits)))r.limite("ln: anchura solicitada");
  const valor:EncierroLogaritmo=Object.freeze({argumento:Object.freeze({...x}),inferior:Object.freeze(r.racional(lo,escala)),
    superior:Object.freeze(r.racional(hi,escala)),bitsAbsolutos:bits,
    certificado:Object.freeze({reciproco,exponenteBinario:k,terminosMantisa:a.n,terminosDos:b.n,bitsTrabajo:trabajo})});
  if(!verificarLogaritmoConRecursos(x,valor,r))throw new Error("ln: encierro generado sin comprobación independiente");
  r.paso();if(cache.size>=32)cache.delete(cache.keys().next().value!);cache.set(clave,valor);
  return valor;
}
export function encerrarLogaritmo(x:Racional,bitsAbsolutos=64,opciones:OpcionesExactas={}):ResultadoExacto<EncierroLogaritmo> {
  return ejecutarConRecursos(opciones,r=>{precision(bitsAbsolutos,1024);return encerrarLogaritmoConRecursos(x,bitsAbsolutos,r);});
}
/** Independent finite Horner polynomial in t^2 and a binary-power remainder.
 * It never invokes the adaptive generator or its stopping criterion. */
function comprobarSerie(t:Racional,n:number,escala:bigint,r:RecursosExactos):Serie {
  if(!t.n)return {lo:0n,hi:0n,n};
  const tn=r.multiplicarEnteros(t.n,escala),tl=tn/t.d,th=techo(tn,t.d);
  const vl=r.multiplicarEnteros(tl,tl)/escala,vh=techo(r.multiplicarEnteros(th,th),escala);
  let a=0n,b=0n;
  for(let j=n-1;j>=0;j--) {
    r.paso();const den=BigInt(2*j+1);
    a=r.multiplicarEnteros(a,vl)/escala+escala/den;
    b=techo(r.multiplicarEnteros(b,vh),escala)+techo(escala,den);
  }
  a=r.multiplicarEnteros(2n,r.multiplicarEnteros(a,tl))/escala;
  b=techo(r.multiplicarEnteros(2n,r.multiplicarEnteros(b,th)),escala);
  let potencia=escala,base=th,exponente=2*n+1;
  while(exponente) {
    r.paso();if(exponente%2)potencia=techo(r.multiplicarEnteros(potencia,base),escala);
    exponente=Math.floor(exponente/2);
    if(exponente)base=techo(r.multiplicarEnteros(base,base),escala);
  }
  b+=r.multiplicarEnteros(3n,techo(potencia,BigInt(2*n+1)));
  return {lo:a,hi:b,n};
}
function verificarLogaritmoConRecursos(x:Racional,v:EncierroLogaritmo,r:RecursosExactos):boolean {
  r.paso();x=r.entrada(x);precision(v.bitsAbsolutos);
  const fuente=r.entrada(v.argumento),lo=r.entrada(v.inferior),hi=r.entrada(v.superior);
  if(fuente.n!==x.n||fuente.d!==x.d||r.comparar(lo,hi)>0)return false;
  const {reciproco,exponenteBinario:k,terminosMantisa:n,terminosDos:m,bitsTrabajo:b}=v.certificado;
  if(x.n===x.d)return !lo.n&&!hi.n&&reciproco===false&&k===0&&n===0&&m===0&&b===0;
  if(typeof reciproco!=="boolean"||!Number.isSafeInteger(k)||k<0||k>8191||
    !Number.isSafeInteger(n)||n<0||n>4096||!Number.isSafeInteger(m)||m<0||m>4096||
    !Number.isSafeInteger(b)||b<1||b>8192)return false;
  const d=reducir(x,r);if(k!==d.k||reciproco!==d.reciproco||(!d.t.n&&n!==0)||(!k&&m!==0))return false;
  if(r.comparar(r.suma(hi,negado(lo)),r.racional(1n,1n<<BigInt(v.bitsAbsolutos)))>0)return false;
  const trabajo=b+16;r.comprobarBits(trabajo+1);r.reservar(24);
  const escala=1n<<BigInt(trabajo),a=comprobarSerie(d.t,n,escala,r);
  const dos=k?comprobarSerie(r.racional(1n,3n),m,escala,r):{lo:0n,hi:0n,n:0};
  const [l,h]=combinar(a,dos,k,reciproco,r);
  return r.multiplicarEnteros(lo.n,escala)<=r.multiplicarEnteros(l,lo.d)&&
    r.multiplicarEnteros(hi.n,escala)>=r.multiplicarEnteros(h,hi.d);
}
export function verificarEncierroLogaritmo(x:Racional,v:EncierroLogaritmo,opciones:OpcionesExactas={}):boolean {
  const c=ejecutarConRecursos(opciones,r=>verificarLogaritmoConRecursos(x,v,r));
  return c.estado==="calculado"&&c.valor;
}
