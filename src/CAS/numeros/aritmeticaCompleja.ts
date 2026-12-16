import {type Racional,negado} from "../../math/racional";
import {RecursosExactos,FalloProveedor} from "../transformar/exactos/recursos";
import {type IntervaloReal,intervalo,suma,producto,inverso,positivo,redondear,Refinar} from "./intervalosReales";
import {argumentoRealEnIntervalos} from "./argumentoReal";
import {type PeticionNumeroAlgebraico} from "./cotasAlgebraico";
import {type EncierroSenoCoseno} from "./cotasTrigonometrico";
export interface RectanguloComplejo {readonly real:IntervaloReal;readonly imaginaria:IntervaloReal}
export interface OraculoComplejo {
 pi():IntervaloReal;exp(q:Racional):IntervaloReal;ln(q:Racional):IntervaloReal;
 atan(q:Racional):IntervaloReal;trig(q:Racional):EncierroSenoCoseno;
 algebraico(p:PeticionNumeroAlgebraico):IntervaloReal;
}
const CERO:Racional=/* @__PURE__ */Object.freeze({n:0n,d:1n});
const UNO:Racional=/* @__PURE__ */Object.freeze({n:1n,d:1n});
export const iguales=(a:Racional,b:Racional):boolean=>a.n===b.n&&a.d===b.d;
export const realCero=(a:IntervaloReal):boolean=>!a.inferior.n&&!a.superior.n;
export const complejoCero=(z:RectanguloComplejo):boolean=>realCero(z.real)&&realCero(z.imaginaria);
export const complejoRacional=(a:Racional,b:Racional=CERO):RectanguloComplejo=>({real:intervalo(a),imaginaria:intervalo(b)});
export const negarIntervalo=(a:IntervaloReal):IntervaloReal=>({inferior:negado(a.superior),superior:negado(a.inferior)});
const fuera=(motivo:string):never=>{throw new FalloProveedor("no-soportado",motivo);};
/** Rectangular interval arithmetic, with explicit principal Log Arg in (-pi,pi].
 * All primitive enclosures come from the caller's source-bound witness oracle.
 * Outward rounding is never used to prove equality or to erase a domain hole. */
export class AritmeticaCompleja {
 constructor(readonly bits:number,readonly r:RecursosExactos,readonly o:OraculoComplejo){}
 rnd(a:IntervaloReal):IntervaloReal{return redondear(a,this.bits+32,this.r);}
 mas(a:IntervaloReal,b:IntervaloReal):IntervaloReal{return this.rnd(suma(a,b,this.r));}
 por(a:IntervaloReal,b:IntervaloReal):IntervaloReal{return this.rnd(producto(a,b,this.r));}
 dividir(a:IntervaloReal,b:IntervaloReal):IntervaloReal{return this.por(a,inverso(b,this.r));}
 escala(z:RectanguloComplejo,q:Racional):RectanguloComplejo{return {real:this.por(z.real,intervalo(q)),imaginaria:this.por(z.imaginaria,intervalo(q))};}
 sumar(a:RectanguloComplejo,b:RectanguloComplejo):RectanguloComplejo{return {real:this.mas(a.real,b.real),imaginaria:this.mas(a.imaginaria,b.imaginaria)};}
 negar(z:RectanguloComplejo):RectanguloComplejo{return {real:negarIntervalo(z.real),imaginaria:negarIntervalo(z.imaginaria)};}
 restar(a:RectanguloComplejo,b:RectanguloComplejo):RectanguloComplejo{return this.sumar(a,this.negar(b));}
 multiplicar(a:RectanguloComplejo,b:RectanguloComplejo):RectanguloComplejo{
  return {real:this.mas(this.por(a.real,b.real),negarIntervalo(this.por(a.imaginaria,b.imaginaria))),
   imaginaria:this.mas(this.por(a.real,b.imaginaria),this.por(a.imaginaria,b.real))};
 }
 cuadrado(a:IntervaloReal):IntervaloReal{
  const r=this.r,u=r.producto(a.inferior,a.inferior),v=r.producto(a.superior,a.superior);
  return this.rnd({inferior:a.inferior.n<=0n&&a.superior.n>=0n?CERO:r.comparar(u,v)<0?u:v,superior:r.comparar(u,v)>0?u:v});
 }
 normaCuadrada(z:RectanguloComplejo):IntervaloReal{return this.mas(this.cuadrado(z.real),this.cuadrado(z.imaginaria));}
 noCero(z:RectanguloComplejo):void{
  if(z.real.inferior.n>0n||z.real.superior.n<0n||z.imaginaria.inferior.n>0n||z.imaginaria.superior.n<0n)return;
  if(complejoCero(z))return fuera("operación compleja indefinida en cero");
  throw new Refinar();
 }
 invertir(z:RectanguloComplejo):RectanguloComplejo{
  this.noCero(z);const d=this.normaCuadrada(z);
  return {real:this.dividir(z.real,d),imaginaria:this.dividir(negarIntervalo(z.imaginaria),d)};
 }
 cociente(a:RectanguloComplejo,b:RectanguloComplejo):RectanguloComplejo{return this.multiplicar(a,this.invertir(b));}
 creciente(a:IntervaloReal,f:(q:Racional)=>IntervaloReal):IntervaloReal{
  const lo=f(a.inferior),hi=iguales(a.inferior,a.superior)?lo:f(a.superior);
  return this.rnd({inferior:lo.inferior,superior:hi.superior});
 }
 raizReal(a:IntervaloReal):IntervaloReal{
  if(a.superior.n<0n)return fuera("radicando interno complejo negativo");
  if(a.inferior.n<0n)throw new Refinar();
  return this.creciente(a,q=>this.o.algebraico({tipo:"radical",radicando:q,indice:2}));
 }
 logReal(a:IntervaloReal):IntervaloReal{positivo(a);return this.creciente(a,q=>this.o.ln(q));}
 trigReal(a:IntervaloReal):{seno:IntervaloReal;coseno:IntervaloReal}{
  const r=this.r,dos=r.racional(2n),m=r.cociente(r.suma(a.inferior,a.superior),dos),
   radio=r.cociente(r.suma(a.superior,negado(a.inferior)),dos),v=this.o.trig(m);
  // Global Lipschitz constants |sin'|,|cos'| <=1 justify the whole interval.
  const ampliar=(h:IntervaloReal):IntervaloReal=>{
   const lo=r.suma(h.inferior,negado(radio)),hi=r.suma(h.superior,radio);
   return this.rnd({inferior:r.comparar(lo,negado(UNO))<0?negado(UNO):lo,superior:r.comparar(hi,UNO)>0?UNO:hi});
  };
  return {seno:ampliar(v.seno),coseno:ampliar(v.coseno)};
 }
 exp(z:RectanguloComplejo,cuarto?:number):RectanguloComplejo{
  const a=this.creciente(z.real,q=>this.o.exp(q)),t=cuarto===undefined?this.trigReal(z.imaginaria):this.cuarto(cuarto);
  return {real:this.por(a,t.coseno),imaginaria:this.por(a,t.seno)};
 }
 cuarto(k:number):{seno:IntervaloReal;coseno:IntervaloReal}{
  return {seno:intervalo(this.r.racional(BigInt([0,1,0,-1][k]))),coseno:intervalo(this.r.racional(BigInt([1,0,-1,0][k])))};
 }
 log(z:RectanguloComplejo):RectanguloComplejo{
  this.noCero(z);
  return {real:this.por(this.logReal(this.normaCuadrada(z)),intervalo(this.r.racional(1n,2n))),
   imaginaria:argumentoRealEnIntervalos(z.imaginaria,z.real,this.bits,this.r,this.o)};
 }
 raiz(z:RectanguloComplejo):RectanguloComplejo{
  if(realCero(z.imaginaria)){
   if(z.real.inferior.n>=0n)return {real:this.raizReal(z.real),imaginaria:intervalo(CERO)};
   if(z.real.superior.n<0n)return {real:intervalo(CERO),imaginaria:this.raizReal(negarIntervalo(z.real))};
   throw new Refinar();
  }
  const x=z.real,y=z.imaginaria,mitad=intervalo(this.r.racional(1n,2n)),dos=intervalo(this.r.racional(2n)),rho=this.raizReal(this.normaCuadrada(z));
  if(x.inferior.n>=0n){
   const u=this.raizReal(this.por(this.mas(rho,x),mitad));
   return {real:u,imaginaria:this.dividir(y,this.por(dos,u))};
  }
  if(y.inferior.n<=0n&&y.superior.n>=0n)throw new Refinar();
  if(x.superior.n<0n){
   const t=this.raizReal(this.por(this.mas(rho,negarIntervalo(x)),mitad)),neg=y.superior.n<0n;
   return {real:this.dividir(neg?negarIntervalo(y):y,this.por(dos,t)),imaginaria:neg?negarIntervalo(t):t};
  }
  const u=this.raizReal(this.por(this.mas(rho,x),mitad)),v=this.raizReal(this.por(this.mas(rho,negarIntervalo(x)),mitad));
  return {real:u,imaginaria:y.superior.n<0n?negarIntervalo(v):v};
 }
 potenciaEntera(z:RectanguloComplejo,n:number):RectanguloComplejo{
  if(n<=0)this.noCero(z);let v=complejoRacional(UNO),b=z,k=Math.abs(n);
  while(k){this.r.paso();if(k%2)v=this.multiplicar(v,b);k=Math.floor(k/2);if(k)b=this.multiplicar(b,b);}
  return n<0?this.invertir(v):v;
 }
 potencia(z:RectanguloComplejo,w:RectanguloComplejo):RectanguloComplejo{
  if(realCero(w.imaginaria)&&iguales(w.real.inferior,w.real.superior)&&w.real.inferior.d===1n){
   const k=w.real.inferior.n;if(k< -4096n||k>4096n)return fuera("potencia compleja entera fuera de -4096..4096");
   return this.potenciaEntera(z,Number(k));
  }
  return this.exp(this.multiplicar(w,this.log(z)));
 }
 funcion(f:string,hs:readonly RectanguloComplejo[],cuarto?:number):RectanguloComplejo{
  const z=hs[0],r=this.r,uno=complejoRacional(UNO),i=complejoRacional(CERO,UNO),mitad=r.racional(1n,2n);
  if(f==="exp")return this.exp(z,cuarto);
  if(f==="abs")return {real:this.raizReal(this.normaCuadrada(z)),imaginaria:intervalo(CERO)};
  if(f==="log")return this.cociente(this.log(z),this.log(hs[1]));
  if(f==="ln")return this.log(z);
  if(f==="sqrt")return this.raiz(z);
  if(f==="cbrt"||f==="nthRoot"){
   const v=f==="cbrt"?complejoRacional(r.racional(3n)):hs[1];
   if(!realCero(v.imaginaria)||!iguales(v.real.inferior,v.real.superior)||v.real.inferior.d!==1n||v.real.inferior.n<1n||v.real.inferior.n>128n)
    return fuera("raíz compleja: índice entero positivo 1..128 requerido");
   const k=Number(v.real.inferior.n);r.grado(k);if(k===1||complejoCero(z))return z;
   if(k===2)return this.raiz(z);return this.exp(this.escala(this.log(z),r.racional(1n,BigInt(k))));
  }
  if(f==="atan2"){
   if(!realCero(z.imaginaria)||!realCero(hs[1].imaginaria))return fuera("atan2 requiere dos argumentos reales demostrados");
   return {real:argumentoRealEnIntervalos(z.real,hs[1].real,this.bits,r,this.o),imaginaria:intervalo(CERO)};
  }
  if(["sin","cos","tan","cot","sec","csc"].includes(f)){
   const t=cuarto===undefined?this.trigReal(z.real):this.cuarto(cuarto),ey=this.creciente(z.imaginaria,q=>this.o.exp(q)),emy=this.rnd(inverso(ey,r)),
    ch=this.por(this.mas(ey,emy),intervalo(mitad)),sh=this.por(this.mas(ey,negarIntervalo(emy)),intervalo(mitad)),
    sn={real:this.por(t.seno,ch),imaginaria:this.por(t.coseno,sh)},cs={real:this.por(t.coseno,ch),imaginaria:negarIntervalo(this.por(t.seno,sh))};
   return f==="sin"?sn:f==="cos"?cs:f==="tan"?this.cociente(sn,cs):f==="cot"?this.cociente(cs,sn):this.invertir(f==="sec"?cs:sn);
  }
  if(["sinh","cosh","tanh","sech","csch","coth"].includes(f)){
   const a=this.exp(z,cuarto),b=this.invertir(a),sh=this.escala(this.restar(a,b),mitad),ch=this.escala(this.sumar(a,b),mitad);
   return f==="sinh"?sh:f==="cosh"?ch:f==="tanh"?this.cociente(sh,ch):f==="coth"?this.cociente(ch,sh):this.invertir(f==="sech"?ch:sh);
  }
  const mediaPi=():RectanguloComplejo=>({real:this.por(this.o.pi(),intervalo(mitad)),imaginaria:intervalo(CERO)});
  const asin=(v:RectanguloComplejo)=>this.multiplicar(this.negar(i),this.log(this.sumar(this.multiplicar(i,v),this.raiz(this.restar(uno,this.multiplicar(v,v))))));
  const atan=(v:RectanguloComplejo)=>this.escala(this.multiplicar(i,this.restar(this.log(this.restar(uno,this.multiplicar(i,v))),this.log(this.sumar(uno,this.multiplicar(i,v))))),mitad);
  if(f==="asin"||f==="acsc")return asin(f==="acsc"?this.invertir(z):z);
  if(f==="acos"||f==="asec")return this.restar(mediaPi(),asin(f==="asec"?this.invertir(z):z));
  if(f==="atan")return atan(z);
  // Preserve LMath's continuous real acot range (0,pi), explicitly pi/2-atan.
  if(f==="acot")return this.restar(mediaPi(),atan(z));
  if(f==="asinh")return this.log(this.sumar(z,this.raiz(this.sumar(this.multiplicar(z,z),uno))));
  if(f==="acosh")return this.log(this.sumar(z,this.multiplicar(this.raiz(this.restar(z,uno)),this.raiz(this.sumar(z,uno)))));
  if(f==="atanh")return this.escala(this.restar(this.log(this.sumar(uno,z)),this.log(this.restar(uno,z))),mitad);
  return fuera("función compleja no admitida");
 }
}
