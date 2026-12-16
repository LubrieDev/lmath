import {type Racional,negado} from "../../math/racional";
import {RecursosExactos,FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import {ejecutarConRecursos,type ResultadoOperacionExacta as ResultadoExacto} from "../ejecucion/operacionExacta";

export interface EncierroExponencial {
  readonly argumento:Racional;
  readonly inferior:Racional;
  readonly superior:Racional;
  readonly bitsAbsolutos:number;
  readonly certificado:{readonly reducciones:number;readonly terminos:number;readonly bitsTrabajo:number};
}
const techo=(n:bigint,d:bigint):bigint=>n/d+(n%d?1n:0n);
/** Internal guard precision for composed evaluation; public requests remain <=1024. */
function precision(bits:number,techo=2048):void {
  if(!Number.isSafeInteger(bits)||bits<1||bits>techo)
    throw new FalloProveedor("entrada-invalida",`precisión binaria de exp (1..${techo})`);
}
function reducir(x:Racional,r:RecursosExactos):{u:Racional;k:number;magnitud:number} {
  const a=x.n<0n?negado(x):x;
  if(r.comparar(a,r.racional(1024n))>0)throw new FalloProveedor("no-soportado","exp: argumento fuera de [-1024,1024]");
  let u=a,k=0;
  while(r.comparar(u,r.racional(1n,2n))>0){u=r.cociente(u,r.racional(2n));k++;}
  return {u,k,magnitud:Number(techo(a.n,a.d))}; // bounded integer, never the evaluation
}
function elevarIntervalo(lo:bigint,hi:bigint,k:number,escala:bigint,r:RecursosExactos):[bigint,bigint] {
  for(let i=0;i<k;i++) {
    lo=r.multiplicarEnteros(lo,lo)/escala;
    hi=techo(r.multiplicarEnteros(hi,hi),escala);
  }
  return [lo,hi];
}
function invertirIntervalo(lo:bigint,hi:bigint,escala:bigint,r:RecursosExactos):[bigint,bigint] {
  if(lo<=0n)r.limite("exp: separación de cero antes del recíproco");
  const cuadrado=r.multiplicarEnteros(escala,escala);
  return [cuadrado/hi,techo(cuadrado,lo)];
}
/** exp(x): real rational input, absolute binary width <= 2^-bits. All rounding
 * is directed integer arithmetic. Reduction |x|/2^k <= 1/2 makes the positive
 * Taylor remainder at most twice its first omitted term (DLMF 4.2.19).
 * This returns an enclosure, not a decimal approximation or an exact exp value. */
export function encerrarExponencialConRecursos(x:Racional,bits:number,r:RecursosExactos):EncierroExponencial {
  r.paso();precision(bits);x=r.entrada(x);
  if(!x.n) {
    // Never expose the mutable shared rational constants through a public result.
    const uno=Object.freeze({n:1n,d:1n});
    return Object.freeze({argumento:Object.freeze({...x}),inferior:uno,superior:uno,bitsAbsolutos:bits,
      certificado:Object.freeze({reducciones:0,terminos:0,bitsTrabajo:0})});
  }
  const {u,k,magnitud}=reducir(x,r),trabajo=bits+3*magnitud+64;
  r.comprobarBits(trabajo+17);r.reservar(16);
  const escala=1n<<BigInt(trabajo),un=r.multiplicarEnteros(escala,u.n);
  const ul=un/u.d,uh=techo(un,u.d);
  let tl=escala,th=escala,lo=escala,hi=escala,n=0;
  for(;;) {
    r.paso();const den=r.multiplicarEnteros(escala,BigInt(n+1));
    tl=r.multiplicarEnteros(tl,ul)/den;th=techo(r.multiplicarEnteros(th,uh),den);
    if(th<=1n){hi+=2n*th;break;}
    lo+=tl;hi+=th;n++;
  }
  // Extra units allow the independent, finer Horner enclosure to fit inside
  // the offered one. The checker, not this margin, decides acceptance.
  const margen=BigInt(n+8);lo=lo>escala+margen?lo-margen:escala;hi+=margen;
  [lo,hi]=elevarIntervalo(lo,hi,k,escala,r);
  if(x.n<0n)[lo,hi]=invertirIntervalo(lo,hi,escala,r);
  if(hi-lo>(escala>>BigInt(bits)))r.limite("exp: anchura solicitada");
  const valor:EncierroExponencial=Object.freeze({argumento:Object.freeze({...x}),inferior:Object.freeze(r.racional(lo,escala)),
    superior:Object.freeze(r.racional(hi,escala)),bitsAbsolutos:bits,
    certificado:Object.freeze({reducciones:k,terminos:n,bitsTrabajo:trabajo})});
  if(!verificarExponencialConRecursos(x,valor,r))throw new Error("exp: el encierro generado no pasa su comprobación independiente");
  return valor;
}
export function encerrarExponencial(x:Racional,bitsAbsolutos=64,opciones:OpcionesExactas={}):ResultadoExacto<EncierroExponencial> {
  return ejecutarConRecursos(opciones,r=>{precision(bitsAbsolutos,1024);return encerrarExponencialConRecursos(x,bitsAbsolutos,r);});
}
/** Independent certificate check: finite Taylor polynomial evaluated by Horner
 * at a finer scale, plus a bound from binary powering and factorial. It does
 * not regenerate a candidate, use the adaptive term loop, or trust its width.
 * Both the certificate and the offered interval are bound to the source x. */
function verificarExponencialConRecursos(x:Racional,v:EncierroExponencial,r:RecursosExactos):boolean {
  r.paso();x=r.entrada(x);precision(v.bitsAbsolutos);
  const fuente=r.entrada(v.argumento),lo=r.entrada(v.inferior),hi=r.entrada(v.superior);
  if(fuente.n!==x.n||fuente.d!==x.d||r.comparar(lo,hi)>0)return false;
  const {reducciones:k,terminos:n,bitsTrabajo:b}=v.certificado;
  if(!x.n)return lo.n===lo.d&&hi.n===hi.d&&k===0&&n===0&&b===0;
  if(!Number.isSafeInteger(k)||k<0||k>11||!Number.isSafeInteger(n)||n<0||n>4096||
    !Number.isSafeInteger(b)||b<1||b>8192)return false;
  const reducido=reducir(x,r);if(k!==reducido.k)return false;
  if(r.comparar(r.suma(hi,negado(lo)),r.racional(1n,1n<<BigInt(v.bitsAbsolutos)))>0)return false;
  const trabajo=b+16;r.comprobarBits(trabajo+1);r.reservar(16);
  const escala=1n<<BigInt(trabajo),u=reducido.u,un=r.multiplicarEnteros(escala,u.n);
  const ul=un/u.d,uh=techo(un,u.d);
  let a=escala,c=escala;
  for(let j=n;j>=1;j--) {
    const den=r.multiplicarEnteros(escala,BigInt(j));
    a=escala+r.multiplicarEnteros(a,ul)/den;
    c=escala+techo(r.multiplicarEnteros(c,uh),den);
  }
  let potencia=escala,base=uh,exponente=n+1,factorial=1n;
  while(exponente) {
    r.paso();if(exponente%2)potencia=techo(r.multiplicarEnteros(potencia,base),escala);
    exponente=Math.floor(exponente/2);
    if(exponente)base=techo(r.multiplicarEnteros(base,base),escala);
  }
  for(let j=2;j<=n+1;j++)factorial=r.multiplicarEnteros(factorial,BigInt(j));
  c+=2n*techo(potencia,factorial);
  [a,c]=elevarIntervalo(a,c,k,escala,r);
  if(x.n<0n)[a,c]=invertirIntervalo(a,c,escala,r);
  // Compare by cross multiplication, with checked operand sizes throughout.
  return r.multiplicarEnteros(lo.n,escala)<=r.multiplicarEnteros(a,lo.d)&&
    r.multiplicarEnteros(hi.n,escala)>=r.multiplicarEnteros(c,hi.d);
}
export function verificarEncierroExponencial(x:Racional,v:EncierroExponencial,opciones:OpcionesExactas={}):boolean {
  const c=ejecutarConRecursos(opciones,r=>verificarExponencialConRecursos(x,v,r));
  return c.estado==="calculado"&&c.valor;
}
