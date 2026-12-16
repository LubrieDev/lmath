import {type Racional,negado} from "../../math/racional";
import {RecursosExactos,FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import {ejecutarConRecursos,type ResultadoOperacionExacta as ResultadoExacto} from "../ejecucion/operacionExacta";
import {encerrarPiConRecursos,verificarEncierroPi,type EncierroPi} from "./cotasPi";

export interface EncierroArcotangente {
  readonly argumento:Racional;readonly inferior:Racional;readonly superior:Racional;readonly bitsAbsolutos:number;
  readonly certificado:{readonly reciproco:boolean;readonly desplazado:boolean;readonly terminos:number;
    readonly bitsTrabajo:number;readonly pi?:EncierroPi};
}
type I=readonly [bigint,bigint];
const piso=(n:bigint,d:bigint)=>n/d-(n%d<0n?1n:0n);
const techo=(n:bigint,d:bigint)=>n/d+(n%d>0n?1n:0n);
function precision(bits:number,maximo=2048):void {
  if(!Number.isSafeInteger(bits)||bits<1||bits>maximo)
    throw new FalloProveedor("entrada-invalida",`precisión binaria de atan 1..${maximo}`);
}
/** atan(x)=pi/2-atan(1/x) for x>1; atan(u)=pi/4+atan((u-1)/(u+1))
 * for 1/2<u<=1. After odd symmetry, the series argument lies in [0,1/2]. */
function reducir(x:Racional,r:RecursosExactos) {
  let u=x.n<0n?negado(x):x;const reciproco=u.n>u.d;
  if(reciproco)u=r.racional(u.d,u.n);
  const desplazado=r.comparar(u,r.racional(1n,2n))>0;
  if(desplazado) {r.comprobarBits(Math.max(u.n.toString(2).length,u.d.toString(2).length)+1);u=r.racional(u.d-u.n,u.d+u.n);}
  return {u,reciproco,desplazado,cuartos:reciproco?(desplazado?1:2):(desplazado?1:0),
    signo:(reciproco?-1:1)*(desplazado?-1:1)};
}
function desde(q:Racional,s:bigint,r:RecursosExactos):I {
  const n=r.multiplicarEnteros(q.n,s);return [piso(n,q.d),techo(n,q.d)];
}
function producto(a:I,b:I,s:bigint,r:RecursosExactos):I {
  r.reservar(4);const vs=[r.multiplicarEnteros(a[0],b[0]),r.multiplicarEnteros(a[0],b[1]),
    r.multiplicarEnteros(a[1],b[0]),r.multiplicarEnteros(a[1],b[1])];
  let lo=vs[0],hi=vs[0];for(const v of vs){r.paso();if(v<lo)lo=v;if(v>hi)hi=v;}
  return [piso(lo,s),techo(hi,s)];
}
function generarSerie(u:Racional,s:bigint,r:RecursosExactos):{v:I;n:number} {
  if(!u.n)return {v:[0n,0n],n:0};
  const ui=desde(u,s,r),y=producto(ui,ui,s,r);let p=ui,lo=0n,hi=0n,n=0;
  for(;;) {
    r.paso();const d=BigInt(2*n+1),a=piso(p[0],d),b=techo(p[1],d);
    if(b<=1n){lo-=b;hi+=b;break;}
    if(n%2){lo-=b;hi-=a;}else{lo+=a;hi+=b;}
    n++;p=producto(p,y,s,r);
  }
  const margen=BigInt(n+8);return {v:[lo-margen,hi+margen],n};
}
/** Independent finite alternating Horner polynomial and an omitted-term bound
 * by binary powering. This never calls adaptive generation or its stopping rule. */
function comprobarSerie(u:Racional,n:number,s:bigint,r:RecursosExactos):I {
  if(!u.n)return [0n,0n];
  const ui=desde(u,s,r),y=producto(ui,ui,s,r);let v:I=[0n,0n];
  for(let j=n-1;j>=0;j--) {
    r.paso();const q=j%2?-s:s,d=BigInt(2*j+1),a=producto(v,y,s,r);
    v=[a[0]+piso(q,d),a[1]+techo(q,d)];
  }
  v=producto(v,ui,s,r);let a=s,b=ui[1],k=2*n+1;
  while(k){r.paso();if(k%2)a=techo(r.multiplicarEnteros(a,b),s);k=Math.floor(k/2);if(k)b=techo(r.multiplicarEnteros(b,b),s);}
  const error=techo(a,BigInt(2*n+1));return [v[0]-error,v[1]+error];
}
function combinar(x:Racional,d:ReturnType<typeof reducir>,v:I,pi:EncierroPi|undefined,s:bigint,r:RecursosExactos):I {
  if(d.signo<0)v=[-v[1],-v[0]];
  if(d.cuartos) {
    if(!pi)throw new FalloProveedor("entrada-invalida","atan: testigo de pi ausente");
    const a=desde(pi.inferior,s,r),b=desde(pi.superior,s,r),k=BigInt(d.cuartos);
    v=[v[0]+piso(r.multiplicarEnteros(k,a[0]),4n),v[1]+techo(r.multiplicarEnteros(k,b[1]),4n)];
  }
  return x.n<0n?[-v[1],-v[0]]:v;
}
export function encerrarArcotangenteConRecursos(x:Racional,bits:number,r:RecursosExactos):EncierroArcotangente {
  r.paso();precision(bits);x=r.entrada(x);
  if(!x.n) {
    const cero=Object.freeze({n:0n,d:1n});return Object.freeze({argumento:Object.freeze({...x}),inferior:cero,superior:cero,
      bitsAbsolutos:bits,certificado:Object.freeze({reciproco:false,desplazado:false,terminos:0,bitsTrabajo:0})});
  }
  const d=reducir(x,r),b=bits+64;r.comprobarBits(b+18);r.reservar(20);
  const s=1n<<BigInt(b),serie=generarSerie(d.u,s,r),p=d.cuartos?encerrarPiConRecursos(bits,r):undefined;
  const pi=p?Object.freeze({...p,inferior:Object.freeze({...p.inferior}),superior:Object.freeze({...p.superior})}):undefined;
  const [lo,hi]=combinar(x,d,serie.v,pi,s,r);
  if(hi-lo>(s>>BigInt(bits)))r.limite("atan: anchura solicitada");
  const v:EncierroArcotangente=Object.freeze({argumento:Object.freeze({...x}),inferior:Object.freeze(r.racional(lo,s)),
    superior:Object.freeze(r.racional(hi,s)),bitsAbsolutos:bits,certificado:Object.freeze({reciproco:d.reciproco,
      desplazado:d.desplazado,terminos:serie.n,bitsTrabajo:b,...(pi?{pi}:{})})});
  if(!verificarConRecursos(x,v,r)){r.paso(0);throw new Error("atan: encierro generado rechazado");}
  return v;
}
export function encerrarArcotangente(x:Racional,bitsAbsolutos=64,opciones:OpcionesExactas={}):ResultadoExacto<EncierroArcotangente> {
  return ejecutarConRecursos(opciones,r=>{precision(bitsAbsolutos,1024);return encerrarArcotangenteConRecursos(x,bitsAbsolutos,r);});
}
function verificarConRecursos(x:Racional,v:EncierroArcotangente,r:RecursosExactos):boolean {
  r.paso();x=r.entrada(x);precision(v.bitsAbsolutos);
  const q=r.entrada(v.argumento),lo=r.entrada(v.inferior),hi=r.entrada(v.superior),c=v.certificado;
  if(x.n!==q.n||x.d!==q.d||r.comparar(lo,hi)>0)return false;
  if(!x.n)return !lo.n&&!hi.n&&c.reciproco===false&&c.desplazado===false&&c.terminos===0&&c.bitsTrabajo===0&&!c.pi;
  const d=reducir(x,r),n=c.terminos,b=c.bitsTrabajo;
  if(c.reciproco!==d.reciproco||c.desplazado!==d.desplazado||!Number.isSafeInteger(n)||n<0||n>4096||
    b!==v.bitsAbsolutos+64||(!d.u.n&&n!==0)||!!c.pi!==!!d.cuartos)return false;
  if(c.pi&&(c.pi.bitsAbsolutos!==v.bitsAbsolutos||!verificarEncierroPi(c.pi,{recursos:r})))return false;
  if(r.comparar(r.suma(hi,negado(lo)),r.racional(1n,1n<<BigInt(v.bitsAbsolutos)))>0)return false;
  r.comprobarBits(b+18);const s=1n<<BigInt(b+16),a=combinar(x,d,comprobarSerie(d.u,n,s,r),c.pi,s,r);
  return r.multiplicarEnteros(lo.n,s)<=r.multiplicarEnteros(a[0],lo.d)&&
    r.multiplicarEnteros(hi.n,s)>=r.multiplicarEnteros(a[1],hi.d);
}
export function verificarEncierroArcotangente(x:Racional,v:EncierroArcotangente,opciones:OpcionesExactas={}):boolean {
  const r=ejecutarConRecursos(opciones,recursos=>verificarConRecursos(x,v,recursos));return r.estado==="calculado"&&r.valor;
}
