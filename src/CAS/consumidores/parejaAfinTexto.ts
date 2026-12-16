import {leerEntradaSimbolica} from "../io/leer/latex";
import {tokenizar} from "../io/leer/lexico";
import {racional,simbolo,suma,producto,resta,type Expresion} from "../nucleo/expresion";
import {iguales} from "../nucleo/igualdad";
import {terminoEscalar,sustituirLibres,ErrorAmbito} from "../transformar/ambitos";
import {extraerSistemaLineal} from "../algebra/lineal";
import {resolverRelacionRacional,verificarRelacionRacional,type ConjuntoRacionalReal} from "../algebra/desigualdadRacional";
import {reducirCerosElementales,verificarCerosElementales,type ReduccionCerosElementales} from "./cerosElementales";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {FalloProveedor,bits,type OpcionesExactas} from "../transformar/exactos/recursos";
import type {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {racionalDe} from "../numeros/algebraico";
import {refinarRaizAlgebraicaConRecursos} from "../numeros/cotasAlgebraico";
import {raizRacional} from "../../math/simbolico/aritmeticaConstante";
import {LimiteExacto} from "../numeros/error";
import type {PuntoAlgebraicoReal} from "./puntoAlgebraico";
import {negado,type Racional} from "../../math/racional";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

export const LIMITES_PAREJA_AFIN=/* @__PURE__ */Object.freeze({caracteres:2048,operaciones:40000,celdas:24000,bits:2048,nodos:512,profundidad:48,grado:16,milisegundos:plazoSeguridad(24)});
export interface ParejaAfinExacta {
 readonly alcance:"todos-los-reales-del-dominio-original";
 readonly indiceAfin:0|1;
 readonly sustituida:Expresion;
 readonly reduccion:ReduccionCerosElementales;
 readonly conjunto:ConjuntoRacionalReal;
 readonly puntos:readonly {readonly x:Racional;readonly y:Racional}[];
}
function opcionesAcotadas(o:OpcionesExactas):OpcionesExactas {
 const {caracteres:_,...limites}=LIMITES_PAREJA_AFIN;
 return {...o,presupuesto:Object.fromEntries(Object.entries(limites).map(([k,v])=>[k,Math.min(v,o.presupuesto?.[k as keyof typeof limites]??v)]))};
}
const fuera=(m:string):never=>{throw new FalloProveedor("no-soportado",m);};
function leer(texto:string,p:PolinomiosExactos):Expresion {
 const partes=texto.split("=");if(partes.length>2)return fuera("no es una ecuación escalar");
 const lado=(s:string)=>{
  // Reuse the exact lexer to cap literals BEFORE the existing reader allocates
  // powers of ten. This is admission/budgeting, not another expression grammar.
  let ts;try{ts=tokenizar(s,true);}catch(e){if(e instanceof SyntaxError)return fuera("notación no admitida");throw e;}
  if(ts.length>p.r.p.nodos)p.r.limite("tokens de pareja afín");
  let profundidad=0;
  for(const t of ts){p.r.paso();if(t.tipo==="abre"&&++profundidad>p.r.p.profundidad)p.r.limite("agrupación de pareja afín");if(t.tipo==="cierra")profundidad--;
   if(t.tipo==="numero"){const n=t.texto.split(/[eE]/),e=Number(n[1]??0);if(!Number.isSafeInteger(e)||Math.abs(e)>p.r.p.bits||n[0].length>p.r.p.bits)p.r.limite("literal de pareja afín");}}
  const r=leerEntradaSimbolica(s,"lmath");if(!r)return fuera("lectura fuera del fragmento");p.r.paso(0);return r.expresion;
 };
 return partes.length===1?resta(simbolo("y"),lado(partes[0])):resta(lado(partes[0]),lado(partes[1]));
}
function preparar(a:string,b:string,i:0|1,p:PolinomiosExactos){
 if(typeof a!=="string"||typeof b!=="string"||a.length+b.length>LIMITES_PAREJA_AFIN.caracteres)return fuera("fuente de pareja afín fuera de límites");
 const es=[leer(a,p),leer(b,p)],lineal=extraerSistemaLineal([es[i]],["x","y"],{recursos:p.r});
 if(lineal.estado!=="extraido")throw new FalloProveedor(lineal.estado,lineal.motivo);
 const [A,B]=lineal.matriz[0],C=lineal.independientes[0];
 if(!A.n&&!B.n)return fuera("la relación afín no determina una coordenada");
 const libre=B.n?"x":"y",m=B.n?p.r.cociente(negado(A),B):p.r.racional(0n),c=p.r.cociente(C,B.n?B:A);
 const t=simbolo("x"),dependiente=!m.n?racional(c):!c.n?producto([racional(m),t]):suma([producto([racional(m),t]),racional(c)]);
 const x=libre==="x"?t:dependiente,y=libre==="x"?dependiente:t;
 let u;
 try{u=sustituirLibres(terminoEscalar(es[1-i]),new Map([["x",terminoEscalar(x)],["y",terminoEscalar(y)]]),{nodos:p.r.p.nodos,profundidad:p.r.p.profundidad});}
 catch(e){if(e instanceof ErrorAmbito){if(e.motivo==="presupuesto")p.r.limite("sustitución afín");return fuera(e.message);}throw e;}
 if(u.tipo!=="escalar")return fuera("sustitución no escalar");
 p.r.paso(0);return {sustituida:u.expresion,libre,m,c};
}
function puntosDe(c:ConjuntoRacionalReal,a:ReturnType<typeof preparar>,p:PolinomiosExactos):ParejaAfinExacta["puntos"] {
 if(c.intervalos.some(Boolean))return fuera("conjunto continuo fuera del contrato de puntos");
 const puntos=[];
 for(let k=0;k<c.criticos.length;k++)if(c.puntos[k]){
  const z=c.criticos[k];let t:Racional;
  // Only an exact root witness is admitted. Interval overlap or a midpoint
  // never becomes a rational value. Wider algebraics retain their old route.
  if(z.polinomio.length===2)t=p.r.cociente(negado(z.polinomio[0]),z.polinomio[1]);
  else if(!p.evaluar(z.polinomio,z.b).n)t=p.r.entrada(z.b);
  else {
   if(z.polinomio.length>17||z.polinomio.some(q=>q.n.toString(2).length>128||q.d.toString(2).length>128))return fuera("reconstrucción racional fuera del fragmento");
   // Reuse the existing bounded algebraic rational reconstruction as a proposal;
   // independently check exact polynomial zero AND the selected-root interval.
   p.r.paso();let propuesta;
   // Reuse exact binomial roots before rational reconstruction's expensive
   // denominator-bound refinement (notably abs(x)=a with very small a).
   if(z.polinomio.slice(1,-1).every(q=>!q.n)){
    const q=p.r.cociente(negado(z.polinomio[0]),z.polinomio[z.polinomio.length-1]);
    const u=raizRacional(q,z.polinomio.length-1,()=>p.r.paso(),(n,k)=>p.r.comprobarBits(bits(n)*k));
    if(u)propuesta=[u,negado(u)].find(t=>p.r.comparar(z.a,t)<0&&p.r.comparar(t,z.b)<=0);
   }
   try{propuesta??=racionalDe(z,{polinomios:p,refinar:(v,tol)=>{
    const q=refinarRaizAlgebraicaConRecursos(v,tol,p);return{polinomio:v.polinomio,a:q.inferior,b:q.superior};
   }});}catch(e){if(e instanceof LimiteExacto)p.r.limite("reconstrucción racional");throw e;}
   p.r.paso(0);if(!propuesta)return fuera("coordenada algebraica no racional");t=p.r.entrada(propuesta);
   if(p.evaluar(z.polinomio,t).n||p.r.comparar(z.a,t)>=0||p.r.comparar(t,z.b)>0)return fuera("testigo racional rechazado");
  }
  const d=p.r.suma(p.r.producto(a.m,t),a.c);
  puntos.push(a.libre==="x"?{x:t,y:d}:{x:d,y:t});
 }
 return puntos.sort((a,b)=>p.r.comparar(a.x,b.x)||p.r.comparar(a.y,b.y));
}
function puntosAlgebraicos(c:ConjuntoRacionalReal,a:ReturnType<typeof preparar>,p:PolinomiosExactos):PuntoAlgebraicoReal[]{
 if(c.intervalos.some(Boolean))return fuera("conjunto continuo fuera del contrato de puntos");
 const t=[p.r.racional(0n),p.r.racional(1n)],d=p.normal([a.c,a.m]);
 return c.criticos.filter((_,k)=>c.puntos[k]).map(raiz=>({raiz,coordenadas:a.libre==="x"?[t,d]:[d,t]}));
}
export interface ParejaAfinAlgebraica extends Omit<ParejaAfinExacta,"puntos"> {readonly puntos:readonly PuntoAlgebraicoReal[]}
function comprobar(a:string,b:string,v:ParejaAfinExacta|ParejaAfinAlgebraica,p:PolinomiosExactos,algebraica=false):boolean {
 if(!v||v.alcance!=="todos-los-reales-del-dominio-original"||(v.indiceAfin!==0&&v.indiceAfin!==1)||!Array.isArray(v.puntos)||v.puntos.length>p.r.p.grado)return false;
 const e=preparar(a,b,v.indiceAfin,p);
 if(!iguales(e.sustituida,v.sustituida)||!verificarCerosElementales(e.sustituida,v.reduccion,{recursos:p.r}))return false;
 const req={expresion:v.reduccion.reducida,variable:"x",operador:"=" as const};
 if(!verificarRelacionRacional(req,v.conjunto,{recursos:p.r}))return false;
 if(algebraica){
  const puntos=puntosAlgebraicos(v.conjunto,e,p),ofrecidos=(v as ParejaAfinAlgebraica).puntos;
  return puntos.length===ofrecidos.length&&puntos.every((q,i)=>{
   const z=ofrecidos[i];return z&&p.iguales(q.raiz.polinomio,p.entrada(z.raiz.polinomio))&&p.r.comparar(q.raiz.a,z.raiz.a)===0&&p.r.comparar(q.raiz.b,z.raiz.b)===0&&z.coordenadas.length===2&&q.coordenadas.every((c,k)=>p.iguales(c,p.entrada(z.coordenadas[k])));
  });
 }
 const puntos=puntosDe(v.conjunto,e,p),ofrecidos=(v as ParejaAfinExacta).puntos;
 return puntos.length===ofrecidos.length&&puntos.every((q,i)=>p.r.comparar(q.x,ofrecidos[i].x)===0&&p.r.comparar(q.y,ofrecidos[i].y)===0);
}
export function verificarParejaAfinTexto(a:string,b:string,v:ParejaAfinExacta,o:OpcionesExactas={}):boolean {
 const r=conRecursos(opcionesAcotadas(o),p=>comprobar(a,b,v,p));return r.estado==="calculado"&&r.valor;
}
export function verificarParejaAfinAlgebraicaTexto(a:string,b:string,v:ParejaAfinAlgebraica,o:OpcionesExactas={}):boolean {
 const r=conRecursos(opcionesAcotadas(o),p=>comprobar(a,b,v,p,true));return r.estado==="calculado"&&r.valor;
}
function generar(a:string,b:string,o:OpcionesExactas,algebraica:boolean):ResultadoExacto<ParejaAfinExacta|ParejaAfinAlgebraica>{
 return conRecursos(opcionesAcotadas(o),p=>{
  let e:ReturnType<typeof preparar>|undefined,indiceAfin:0|1=0;
  for(const i of [0,1] as const){try{e=preparar(a,b,i,p);indiceAfin=i;break;}catch(e){if(!(e instanceof FalloProveedor)||e.estado!=="no-soportado")throw e;p.r.paso(0);}}
  if(!e)return fuera("ninguna ecuación es afín total");
  const red=reducirCerosElementales(e.sustituida,{recursos:p.r});if(red.estado!=="calculado")throw new FalloProveedor(red.estado,red.motivo);
  const c=resolverRelacionRacional({expresion:red.valor.reducida,variable:"x",operador:"="},{recursos:p.r});if(c.estado!=="calculado")throw new FalloProveedor(c.estado,c.motivo);
  const valor={alcance:"todos-los-reales-del-dominio-original" as const,indiceAfin,sustituida:e.sustituida,reduccion:red.valor,conjunto:c.valor,
   puntos:algebraica?puntosAlgebraicos(c.valor,e,p):puntosDe(c.valor,e,p)} as ParejaAfinExacta|ParejaAfinAlgebraica;
  if(!comprobar(a,b,valor,p,algebraica)){p.r.paso(0);throw Error("certificado de pareja afín generado rechazado");}return valor;
 });
}
/** Rational compatibility contract: never omit an untransportable root. */
export function resolverParejaAfinTexto(a:string,b:string,o:OpcionesExactas={}):ResultadoExacto<ParejaAfinExacta>{return generar(a,b,o,false) as ResultadoExacto<ParejaAfinExacta>;}
/** Same provider/checker with the existing selected-root coordinate maps. */
export function resolverParejaAfinAlgebraicaTexto(a:string,b:string,o:OpcionesExactas={}):ResultadoExacto<ParejaAfinAlgebraica>{return generar(a,b,o,true) as ResultadoExacto<ParejaAfinAlgebraica>;}
