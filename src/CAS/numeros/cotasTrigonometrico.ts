import {type Racional,negado} from '../../math/racional';
import {RecursosExactos,FalloProveedor,type OpcionesExactas} from '../transformar/exactos/recursos';
import {ejecutarConRecursos,type ResultadoOperacionExacta as ResultadoExacto} from '../ejecucion/operacionExacta';

export interface IntervaloTrigonometrico {readonly inferior:Racional;readonly superior:Racional}
export interface EncierroSenoCoseno {
  readonly argumento:Racional;
  readonly seno:IntervaloTrigonometrico;
  readonly coseno:IntervaloTrigonometrico;
  readonly bitsAbsolutos:number;
  readonly certificado:{readonly reducciones:number;readonly terminos:number;readonly bitsTrabajo:number};
}
type I=readonly [bigint,bigint];
const piso=(n:bigint,d:bigint):bigint=>n/d-(n%d<0n?1n:0n);
const techo=(n:bigint,d:bigint):bigint=>n/d+(n%d>0n?1n:0n);
function precision(bits:number,maximo=2048):void {
  if(!Number.isSafeInteger(bits)||bits<1||bits>maximo)
    throw new FalloProveedor('entrada-invalida',`precisión binaria trigonométrica 1..${maximo}`);
}
function reducir(x:Racional,r:RecursosExactos):{u:Racional;k:number} {
  let u=x.n<0n?negado(x):x,k=0;const mitad=r.racional(1n,2n),dos=r.racional(2n);
  while(r.comparar(u,mitad)>0){r.paso();u=r.cociente(u,dos);k++;}
  return {u,k};
}
function multiplicar(a:I,b:I,s:bigint,r:RecursosExactos):I {
  r.reservar(4);const vs=[r.multiplicarEnteros(a[0],b[0]),r.multiplicarEnteros(a[0],b[1]),
    r.multiplicarEnteros(a[1],b[0]),r.multiplicarEnteros(a[1],b[1])];
  let lo=vs[0],hi=vs[0];for(const v of vs){r.paso();if(v<lo)lo=v;if(v>hi)hi=v;}
  return [piso(lo,s),techo(hi,s)];
}
function cuadrado(a:I,s:bigint,r:RecursosExactos):I {
  const u=r.multiplicarEnteros(a[0],a[0]),v=r.multiplicarEnteros(a[1],a[1]);
  return [a[0]<=0n&&a[1]>=0n?0n:piso(u<v?u:v,s),techo(u>v?u:v,s)];
}
const recortar=(a:I,s:bigint):I=>[a[0]< -s?-s:a[0],a[1]>s?s:a[1]];
function duplicar(seno:I,coseno:I,k:number,s:bigint,r:RecursosExactos):{seno:I;coseno:I} {
  seno=recortar(seno,s);coseno=recortar(coseno,s);
  for(let i=0;i<k;i++) {
    r.paso();const sc=multiplicar(seno,coseno,s,r),ss=cuadrado(seno,s,r),cc=cuadrado(coseno,s,r);
    seno=recortar([r.multiplicarEnteros(2n,sc[0]),r.multiplicarEnteros(2n,sc[1])],s);
    coseno=recortar([cc[0]-ss[1],cc[1]-ss[0]],s);
  }
  return {seno,coseno};
}
function desdeRacional(u:Racional,s:bigint,r:RecursosExactos):I {
  const n=r.multiplicarEnteros(u.n,s);return [piso(n,u.d),techo(n,u.d)];
}
function congelar(a:I,s:bigint,r:RecursosExactos):IntervaloTrigonometrico {
  return Object.freeze({inferior:Object.freeze(r.racional(a[0],s)),superior:Object.freeze(r.racional(a[1],s))});
}
/** Exact dyadic argument reduction to |u|<=1/2, alternating Maclaurin bounds,
 * and directed double-angle interval transport. No floating pi/remainder or
 * machine trigonometry decides a quadrant, sign, equality or pole. */
export function encerrarSenoCosenoConRecursos(x:Racional,bits:number,r:RecursosExactos):EncierroSenoCoseno {
  r.paso();precision(bits);x=r.entrada(x);
  if(!x.n) {
    const cero=Object.freeze({n:0n,d:1n}),uno=Object.freeze({n:1n,d:1n});
    return Object.freeze({argumento:Object.freeze({...x}),seno:Object.freeze({inferior:cero,superior:cero}),
      coseno:Object.freeze({inferior:uno,superior:uno}),bitsAbsolutos:bits,
      certificado:Object.freeze({reducciones:0,terminos:0,bitsTrabajo:0})});
  }
  const {u,k}=reducir(x,r),b=bits+2*k+64;r.comprobarBits(b+18);r.reservar(20);
  const s=1n<<BigInt(b),ui=desdeRacional(u,s,r),y=cuadrado(ui,s,r);
  let ts:I=ui,tc:I=[s,s],sn:I=ts,cs:I=tc,n=0;
  for(;;) {
    r.paso();const a=multiplicar(ts,y,s,r),c=multiplicar(tc,y,s,r);
    const ds=r.multiplicarEnteros(BigInt(2*n+2),BigInt(2*n+3)),dc=r.multiplicarEnteros(BigInt(2*n+1),BigInt(2*n+2));
    ts=[piso(a[0],ds),techo(a[1],ds)];tc=[piso(c[0],dc),techo(c[1],dc)];
    const negativo=(n+1)%2===1;
    if(ts[1]<=1n&&tc[1]<=1n) {
      sn=negativo?[sn[0]-ts[1],sn[1]]:[sn[0],sn[1]+ts[1]];
      cs=negativo?[cs[0]-tc[1],cs[1]]:[cs[0],cs[1]+tc[1]];break;
    }
    sn=negativo?[sn[0]-ts[1],sn[1]-ts[0]]:[sn[0]+ts[0],sn[1]+ts[1]];
    cs=negativo?[cs[0]-tc[1],cs[1]-tc[0]]:[cs[0]+tc[0],cs[1]+tc[1]];n++;
  }
  // Allow the independent finer Horner enclosure to nest inside the offer.
  const margen=BigInt(n+8);sn=[sn[0]-margen,sn[1]+margen];cs=[cs[0]-margen,cs[1]+margen];
  ({seno:sn,coseno:cs}=duplicar(sn,cs,k,s,r));
  if(x.n<0n)sn=[-sn[1],-sn[0]];
  if(sn[1]-sn[0]>(s>>BigInt(bits))||cs[1]-cs[0]>(s>>BigInt(bits)))r.limite('trigonometría: anchura solicitada');
  const v=Object.freeze({argumento:Object.freeze({...x}),seno:congelar(sn,s,r),coseno:congelar(cs,s,r),bitsAbsolutos:bits,
    certificado:Object.freeze({reducciones:k,terminos:n,bitsTrabajo:b})});
  if(!verificarConRecursos(x,v,r))throw new Error('trigonometría: encierro generado rechazado');
  return v;
}
export function encerrarSenoCoseno(x:Racional,bitsAbsolutos=64,opciones:OpcionesExactas={}):ResultadoExacto<EncierroSenoCoseno> {
  return ejecutarConRecursos(opciones,r=>{precision(bitsAbsolutos,1024);return encerrarSenoCosenoConRecursos(x,bitsAbsolutos,r);});
}
/** Independent finite Horner polynomial at a finer scale plus first-omitted-
 * term bounds by binary powering/factorials. Never re-runs adaptive summation. */
function comprobarSerie(u:Racional,n:number,s:bigint,r:RecursosExactos):{seno:I;coseno:I} {
  const ui=desdeRacional(u,s,r),y=cuadrado(ui,s,r),f:bigint[]=[1n];r.reservar(2*n+4);
  for(let j=1;j<=2*n+3;j++)f.push(r.multiplicarEnteros(f[j-1],BigInt(j)));
  let sn:I=[0n,0n],cs:I=[0n,0n];
  for(let j=n;j>=0;j--) {
    const numerador=j%2?-s:s,a=multiplicar(sn,y,s,r),c=multiplicar(cs,y,s,r);
    sn=[a[0]+piso(numerador,f[2*j+1]),a[1]+techo(numerador,f[2*j+1])];
    cs=[c[0]+piso(numerador,f[2*j]),c[1]+techo(numerador,f[2*j])];
  }
  sn=multiplicar(sn,ui,s,r);
  const potencia=(exponente:number):bigint=>{
    let a=s,b=ui[1],k=exponente;
    while(k){r.paso();if(k%2)a=techo(r.multiplicarEnteros(a,b),s);k=Math.floor(k/2);if(k)b=techo(r.multiplicarEnteros(b,b),s);}
    return a;
  };
  const es=techo(potencia(2*n+3),f[2*n+3]),ec=techo(potencia(2*n+2),f[2*n+2]);
  return {seno:[sn[0]-es,sn[1]+es],coseno:[cs[0]-ec,cs[1]+ec]};
}
function verificarConRecursos(x:Racional,v:EncierroSenoCoseno,r:RecursosExactos):boolean {
  r.paso();x=r.entrada(x);precision(v.bitsAbsolutos);const fuente=r.entrada(v.argumento);
  if(fuente.n!==x.n||fuente.d!==x.d)return false;
  const sin={inferior:r.entrada(v.seno.inferior),superior:r.entrada(v.seno.superior)},
    cos={inferior:r.entrada(v.coseno.inferior),superior:r.entrada(v.coseno.superior)};
  const {reducciones:k,terminos:n,bitsTrabajo:b}=v.certificado;
  // Exact zero needs no manufactured 2^bits denominator to prove zero width.
  if(!x.n)return !sin.inferior.n&&!sin.superior.n&&cos.inferior.n===cos.inferior.d&&cos.superior.n===cos.superior.d&&k===0&&n===0&&b===0;
  const tol=r.racional(1n,1n<<BigInt(v.bitsAbsolutos));
  for(const q of [sin,cos])if(r.comparar(q.inferior,q.superior)>0||r.comparar(r.suma(q.superior,negado(q.inferior)),tol)>0)return false;
  if(!Number.isSafeInteger(k)||k<0||k>8192||!Number.isSafeInteger(n)||n<0||n>4096||!Number.isSafeInteger(b)||b<1||b>8192)return false;
  const reducido=reducir(x,r);if(k!==reducido.k)return false;
  r.comprobarBits(b+18);const s=1n<<BigInt(b+16);
  let {seno,coseno}=comprobarSerie(reducido.u,n,s,r);
  ({seno,coseno}=duplicar(seno,coseno,k,s,r));if(x.n<0n)seno=[-seno[1],-seno[0]];
  const contiene=(q:IntervaloTrigonometrico,a:I)=>r.multiplicarEnteros(q.inferior.n,s)<=r.multiplicarEnteros(a[0],q.inferior.d)&&
    r.multiplicarEnteros(q.superior.n,s)>=r.multiplicarEnteros(a[1],q.superior.d);
  return contiene(sin,seno)&&contiene(cos,coseno);
}
export function verificarEncierroSenoCoseno(x:Racional,v:EncierroSenoCoseno,opciones:OpcionesExactas={}):boolean {
  const r=ejecutarConRecursos(opciones,recursos=>verificarConRecursos(x,v,recursos));return r.estado==='calculado'&&r.valor;
}
