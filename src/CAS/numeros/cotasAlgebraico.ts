import {type Algebraico} from "./algebraico";
import {type Racional,negado} from "../../math/racional";
import {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {conRecursos,polinomioRadical,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {RecursosExactos,FalloProveedor,bits as bitsEntero,type OpcionesExactas} from "../transformar/exactos/recursos";

export type PeticionNumeroAlgebraico =
  | {readonly tipo:"aislada";readonly raiz:Algebraico}
  | {readonly tipo:"radical";readonly radicando:Racional;readonly indice:number};
export interface EncierroNumeroAlgebraico {
  readonly inferior:Racional;readonly superior:Racional;readonly bitsAbsolutos:number;
}
export interface IntervaloAlgebraico {readonly inferior:Racional;readonly superior:Racional}
const UNO:Racional=/* @__PURE__ */Object.freeze({n:1n,d:1n});
const CERO:Racional=/* @__PURE__ */Object.freeze({n:0n,d:1n});
function precision(bits:number,techo=2048):void {
  if(!Number.isSafeInteger(bits)||bits<1||bits>techo)
    throw new FalloProveedor("entrada-invalida",`precisión algebraica binaria 1..${techo}`);
}
function preparar(raiz:Algebraico,p:PolinomiosExactos) {
  const original=p.entrada(raiz.polinomio),a=p.r.entrada(raiz.a),b=p.r.entrada(raiz.b);
  if(original.length<2||p.r.comparar(a,b)>=0)throw new FalloProveedor("entrada-invalida","intervalo algebraico original inválido");
  const f=p.libre(original),cadena=p.sturm(f),va=p.variaciones(cadena,a),vb=p.variaciones(cadena,b);
  if(va-vb!==1)throw new FalloProveedor("entrada-invalida","intervalo que no aísla una raíz real distinta");
  return {f,a,b,cadena,va};
}
/** Shared exact refinement of the selected root in (a,b]. The optional internal
 * acceptance rule lets coordinate enclosures request more refinement without
 * duplicating Sturm logic or resetting the caller's resources. */
export function refinarRaizAlgebraicaConRecursos(raiz:Algebraico,tolerancia:Racional,p:PolinomiosExactos,
  aceptar:(v:IntervaloAlgebraico)=>boolean=()=>true):IntervaloAlgebraico {
  const {f,cadena,...original}=preparar(raiz,p),tol=p.r.entrada(tolerancia);
  if(tol.n<=0n)throw new FalloProveedor("entrada-invalida","tolerancia algebraica no positiva");
  let a=original.a,b=original.b,va=original.va;
  const r=p.r,trabajo=bitsEntero(tol.d)+bitsEntero(tol.n)+16;
  r.comprobarBits(trabajo+1);
  const redondear=(q:Racional,alto:boolean,escala:bigint):Racional=>{
    const n=r.multiplicarEnteros(q.n,escala),t=n/q.d,resto=n%q.d;
    return r.racional(t+(alto&&resto>0n?1n:!alto&&resto<0n?-1n:0n),escala);
  };
  const derivada=(lo:Racional,hi:Racional):IntervaloAlgebraico=>{
    const precisionDerivada=Math.max(32,bitsEntero(lo.d),bitsEntero(hi.d))+16;
    r.comprobarBits(precisionDerivada+1);const escala=1n<<BigInt(precisionDerivada);
    let inferior=CERO,superior=CERO;
    for(let i=cadena[1].length-1;i>=0;i--) {
      r.reservar(4);const vs=[r.producto(inferior,lo),r.producto(inferior,hi),r.producto(superior,lo),r.producto(superior,hi)];
      let x=vs[0],y=vs[0];for(const q of vs){if(r.comparar(q,x)<0)x=q;if(r.comparar(q,y)>0)y=q;}
      // Directed Horner rounding bounds derivative denominator growth without
      // changing the polynomial root or trusting a floating derivative estimate.
      inferior=redondear(r.suma(x,cadena[1][i]),false,escala);
      superior=redondear(r.suma(y,cadena[1][i]),true,escala);
    }
    return {inferior,superior};
  };
  for(;;) {
    r.paso();
    // The original left endpoint is excluded, even if it is another root.
    if(!p.evaluar(f,b).n)a=b;
    else if(r.comparar(a,original.a)>0&&!p.evaluar(f,a).n)b=a;
    const v={inferior:a,superior:b},ancho=r.suma(b,negado(a));
    if(r.comparar(ancho,tol)<=0&&aceptar(v))return v;
    const m=f.length===2?negado(f[0]):r.cociente(r.suma(a,b),r.racional(2n)),fm=p.evaluar(f,m);
    if(!fm.n){a=m;b=m;continue;}
    // Interval Newton is valid by the polynomial mean-value theorem. Directed
    // rounding controls denominator growth; Sturm bisection remains the fallback
    // whenever the derivative interval contains zero or contraction is weak.
    const d=derivada(a,b);
    if(d.inferior.n>0n||d.superior.n<0n) {
      // 1/d decreases on either nonzero real branch. Its ordering needs
      // only the sign of f(m), avoiding giant quotient cross products.
      const u=r.cociente(fm,d.inferior),v=r.cociente(fm,d.superior),orden=fm.n>=0n?1:-1;
      // Grow the dyadic grid with the achieved accuracy. Rounding to the final
      // grid from the first iteration needlessly creates degree*precision-sized
      // polynomial quotients before Newton has achieved that accuracy. Coordinate
      // acceptance may request a finer grid than the parameter tolerance alone.
      const lograda=bitsEntero(ancho.d)-bitsEntero(ancho.n)+2;
      const proxima=Math.max(32,2*lograda+16);
      const precisionPaso=r.comparar(ancho,tol)<=0?Math.max(trabajo,proxima):Math.min(trabajo,proxima);
      r.comprobarBits(precisionPaso+1);const escala=1n<<BigInt(precisionPaso);
      const nl=redondear(r.suma(m,negado(orden<=0?v:u)),false,escala),nh=redondear(r.suma(m,negado(orden<=0?u:v)),true,escala);
      const al=r.comparar(nl,a)>0?nl:a,bh=r.comparar(nh,b)<0?nh:b;
      if(r.comparar(al,bh)>0)throw new Error("Newton intervalar perdió la raíz aislada");
      if(r.comparar(r.producto(r.racional(4n),r.suma(bh,negado(al))),r.producto(r.racional(3n),ancho))<0) {
        a=al;b=bh;continue;
      }
    }
    const vm=p.variaciones(cadena,m);
    if(va-vm===1)b=m;else{a=m;va=vm;}
  }
}
function peticion(pet:PeticionNumeroAlgebraico,p:PolinomiosExactos):Algebraico {
  if(pet.tipo==="aislada")return pet.raiz;
  if(pet.tipo!=="radical")throw new FalloProveedor("entrada-invalida","petición algebraica");
  // Same coefficient/degree/domain dispatch as the existing exact radical job.
  const f=polinomioRadical(pet.radicando,pet.indice,p),q=p.r.entrada(pet.radicando);
  if(!q.n)return {polinomio:[CERO,UNO],a:p.r.racional(-1n),b:CERO};
  // A dyadic bound from input bit lengths avoids Cauchy's much larger q+1
  // bound for huge/tiny radicals. Sturm still checks the selected interval.
  const exponente=Math.ceil((bitsEntero(q.n)-bitsEntero(q.d)+1)/pet.indice);
  p.r.comprobarBits(Math.abs(exponente)+1);
  const c=exponente>=0?p.r.racional(1n<<BigInt(exponente)):p.r.racional(1n,1n<<BigInt(-exponente));
  return {polinomio:f,a:q.n<0n?negado(c):CERO,b:q.n<0n?CERO:c};
}
function potencia(q:Racional,n:number,r:RecursosExactos):Racional {
  let v=UNO,b=q,k=n;
  while(k){r.paso();if(k%2)v=r.producto(v,b);k=Math.floor(k/2);if(k)b=r.producto(b,b);}
  return v;
}
function comprobar(pet:PeticionNumeroAlgebraico,v:EncierroNumeroAlgebraico,p:PolinomiosExactos):boolean {
  precision(v.bitsAbsolutos);const r=p.r,a=r.entrada(v.inferior),b=r.entrada(v.superior);
  if(r.comparar(a,b)>0||r.comparar(r.suma(b,negado(a)),r.racional(1n,1n<<BigInt(v.bitsAbsolutos)))>0)return false;
  if(pet.tipo==="radical") {
    // Monotonicity on the declared real branch independently checks the final
    // bounds, without isolating or refining a candidate again.
    polinomioRadical(pet.radicando,pet.indice,p);const q=r.entrada(pet.radicando);
    if(pet.indice%2===0&&a.n<0n)return false;
    return r.comparar(potencia(a,pet.indice,r),q)<=0&&r.comparar(potencia(b,pet.indice,r),q)>=0;
  }
  if(pet.tipo!=="aislada")return false;
  const s=preparar(pet.raiz,p);
  if(r.comparar(a,s.a)<0||r.comparar(b,s.b)>0)return false;
  if(r.comparar(a,b)===0)return r.comparar(a,s.a)>0&&!p.evaluar(s.f,a).n;
  // A rational selected root may coincide with the offered closed lower bound,
  // but may never be confused with the excluded original left endpoint.
  return (r.comparar(a,s.a)>0&&!p.evaluar(s.f,a).n)||
    p.variaciones(s.cadena,a)-p.variaciones(s.cadena,b)===1;
}
/** Integer Newton iteration recognizes perfect rational roots before isolation.
 * Every integer product uses the caller's counters; a possible overlarge trial
 * is skipped before allocation, so an optional exact shortcut cannot exhaust an
 * otherwise admissible request merely by testing a candidate. */
function raizEnteraExacta(n:bigint,k:number,r:RecursosExactos):bigint|undefined {
 r.paso();if(n<2n||k===1)return n;
 const b=bitsEntero(n);if(k>=b)return undefined;
 const e=Math.ceil(b/k);if(e*(k-1)+1>r.p.bits||e+bitsEntero(BigInt(k))+1>r.p.bits)return undefined;
 r.comprobarBits(e+1);let x=1n<<BigInt(e);
 const elevar=(a:bigint,j:number):bigint=>{let v=1n;for(let i=0;i<j;i++){r.paso();v=r.multiplicarEnteros(v,a);}return v;};
 for(;;){
  const d=elevar(x,k-1);r.paso();const m=r.multiplicarEnteros(BigInt(k-1),x),t=n/d;
  r.comprobarBits(Math.max(bitsEntero(m),bitsEntero(t))+1);const y=(m+t)/BigInt(k);
  if(y>=x)break;x=y;
 }
 // x is the integer floor root; this final multiplication cannot exceed n.
 return elevar(x,k)===n?x:undefined;
}
function raizRacionalExacta(pet:PeticionNumeroAlgebraico,r:RecursosExactos):Racional|undefined {
 if(pet.tipo!=="radical")return;
 const q=r.entrada(pet.radicando),n=raizEnteraExacta(q.n<0n?-q.n:q.n,pet.indice,r);if(n===undefined)return;
 const d=raizEnteraExacta(q.d,pet.indice,r);if(d===undefined)return;
 return r.racional(q.n<0n?-n:n,d);
}
export function encerrarNumeroAlgebraicoConRecursos(pet:PeticionNumeroAlgebraico,bits:number,r:RecursosExactos):EncierroNumeroAlgebraico {
  precision(bits);r.comprobarBits(bits+1);const p=new PolinomiosExactos(r),tol=r.racional(1n,1n<<BigInt(bits));
  const raiz=peticion(pet,p),exacta=raizRacionalExacta(pet,r),v=exacta?{inferior:exacta,superior:exacta}:refinarRaizAlgebraicaConRecursos(raiz,tol,p);
  const resultado=Object.freeze({inferior:Object.freeze({...v.inferior}),superior:Object.freeze({...v.superior}),bitsAbsolutos:bits});
  if(!comprobar(pet,resultado,p))throw new Error("encierro algebraico generado rechazado");
  return resultado;
}
export function encerrarNumeroAlgebraico(pet:PeticionNumeroAlgebraico,bitsAbsolutos=64,opciones:OpcionesExactas={}):ResultadoExacto<EncierroNumeroAlgebraico> {
  return conRecursos(opciones,p=>{precision(bitsAbsolutos,1024);return encerrarNumeroAlgebraicoConRecursos(pet,bitsAbsolutos,p.r);});
}
export function verificarEncierroNumeroAlgebraico(pet:PeticionNumeroAlgebraico,v:EncierroNumeroAlgebraico,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>comprobar(pet,v,p));return r.estado==="calculado"&&r.valor;
}
