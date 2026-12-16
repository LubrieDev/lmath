import { esLista } from "../nucleo/lista";
import {type Expresion} from "../nucleo/expresion";
import {type Racional,negado} from "../../math/racional";
import {type IntervaloReal,intervalo,producto,suma,inverso,siguientePrecision} from "./intervalosReales";
import {encerrarPiConRecursos,verificarEncierroPi,type EncierroPi} from "./cotasPi";
import {RecursosExactos,FalloProveedor} from "../transformar/exactos/recursos";
import {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {extraerFraccion} from "../transformar/exactos/proveedores";
import {type PeticionRaicesReales} from "./raicesReales";

export interface RaicesPeriodicasCertificadas {
  readonly dominio:"real";readonly alcance:"intervalo-cerrado-solicitado";
  readonly metodo:"periodica-elemental";readonly completitud:"completa-en-intervalo";
  readonly funcion:"sin"|"cos";readonly multiplicidad:number;
  readonly residuoEnRaiz:"cero-exacto-por-identidad-periodica";
  readonly pi:EncierroPi;
  /** Roots are B + (k+delta)*A*pi, A>0; consecutive outside neighbours prove
   * coverage, even for an empty interval of roots or a singleton request. */
  readonly primero:bigint;readonly indices:readonly bigint[];
  readonly anterior:IntervaloReal;readonly posterior:IntervaloReal;
  readonly raices:readonly IntervaloReal[];
}
interface Familia {funcion:"sin"|"cos";multiplicidad:number;B:Racional;A:Racional}
const cero:Racional={n:0n,d:1n},uno:Racional={n:1n,d:1n};
const fuera=():never=>{throw new FalloProveedor("no-soportado","raíces periódicas: potencia positiva de seno/coseno afín total requerida");};
/** Admission only: exact rational nonzero factors, positive integer powers
 * 1..32 and total affine arguments. A canceled hole is never admitted here. */
function familia(e:Expresion,variable:string,r:RecursosExactos):Familia {
  let nodos=0;
  const contar=(nivel:number)=>{r.paso();if(++nodos>r.p.nodos||nivel>r.p.profundidad)r.limite("admisión de raíz periódica");};
  function cerrado(e:Expresion,nivel:number):boolean {
    contar(nivel);
    return e.clase==="literal"?e.numero.clase==="racional":e.clase==="suma"?e.sumandos.every(h=>cerrado(h,nivel+1)):
      e.clase==="producto"?e.factores.every(h=>cerrado(h,nivel+1)):e.clase==="potencia"?cerrado(e.base,nivel+1)&&cerrado(e.exponente,nivel+1):false;
  }
  function coeficiente(e:Expresion,nivel:number):Racional|undefined {
    if(!cerrado(e,nivel))return;
    const f=extraerFraccion(e,variable,new PolinomiosExactos(r));
    if(f.exclusiones.some(a=>a.length!==1||!a[0].n)||f.denominador.length!==1||f.numerador.length>1)return;
    return r.cociente(f.numerador[0]??cero,f.denominador[0]);
  }
  function visitar(e:Expresion,m:number,nivel:number):Familia {
    contar(nivel);
    if(!e||typeof e!=="object")throw new FalloProveedor("entrada-invalida","expresión periódica requerida");
    if(e.clase==="producto") {
      let u:Expresion|undefined;
      for(const h of e.factores) {
        const q=coeficiente(h,nivel+1);
        if(q) {if(!q.n)return fuera();}
        else if(u)return fuera();else u=h;
      }
      return u?visitar(u,m,nivel+1):fuera();
    }
    if(e.clase==="potencia") {
      const q=coeficiente(e.exponente,nivel+1);if(!q)return fuera();
      if(q.d!==1n||q.n<1n||q.n>32n||m*Number(q.n)>32)return fuera();
      return visitar(e.base,m*Number(q.n),nivel+1);
    }
    if(e.clase!=="aplicacion"||(e.funcion!=="sin"&&e.funcion!=="cos")||e.args.length!==1)return fuera();
    const f=extraerFraccion(e.args[0],variable,new PolinomiosExactos(r));
    if(f.exclusiones.some(a=>a.length!==1||!a[0].n)||f.denominador.length!==1||f.numerador.length!==2)return fuera();
    const a=r.cociente(f.numerador[1],f.denominador[0]),b=r.cociente(f.numerador[0]??cero,f.denominador[0]);
    if(!a.n)return fuera();
    return {funcion:e.funcion,multiplicidad:m,B:negado(r.cociente(b,a)),A:r.cociente(uno,a.n<0n?negado(a):a)};
  }
  return visitar(e,1,1);
}
function raiz(f:Familia,k:bigint,pi:EncierroPi,r:RecursosExactos):IntervaloReal {
  const t=f.funcion==="sin"?r.racional(k):r.racional(2n*k+1n,2n);
  return suma(intervalo(f.B),producto(intervalo(r.producto(t,f.A)),pi,r),r);
}
function precision(p:PeticionRaicesReales,i:IntervaloReal,r:RecursosExactos):boolean {
  const w=r.suma(i.superior,negado(i.inferior));if(!w.n)return true;
  if(p.bitsAbsolutos!==undefined&&r.comparar(w,r.racional(1n,1n<<BigInt(p.bitsAbsolutos)))<=0)return true;
  const m=i.inferior.n>0n?i.inferior:i.superior.n<0n?negado(i.superior):cero;
  return p.bitsRelativos!==undefined&&m.n>0n&&r.comparar(w,r.producto(m,r.racional(1n,1n<<BigInt(p.bitsRelativos))))<=0;
}
function piso(q:Racional):bigint {const a=q.n/q.d;return a-(q.n<0n&&q.n%q.d!==0n?1n:0n);}
function techo(q:Racional):bigint {return -piso(negado(q));}
export function resolverRaicesPeriodicasConRecursos(p:PeticionRaicesReales,r:RecursosExactos):RaicesPeriodicasCertificadas {
  const f=familia(p.expresion,p.variable,r),I=p.intervalo;
  let bits=Math.max(64,Math.max(p.bitsAbsolutos??1,p.bitsRelativos??1)+32);
  for(;;) {
    const pi=encerrarPiConRecursos(bits,r),paso=producto(intervalo(f.A),pi,r),delta=f.funcion==="cos"?r.racional(-1n,2n):cero;
    const indice=(q:Racional)=>suma(producto(intervalo(r.suma(q,negado(f.B))),inverso(paso,r),r),intervalo(delta),r);
    const bajo=piso(indice(I.inferior).inferior)-1n,alto=techo(indice(I.superior).superior)+1n;
    if(alto-bajo>260n)r.limite("raíces periódicas: demasiados índices para el presupuesto de 256 raíces");
    const indices:bigint[]=[],raices:IntervaloReal[]=[];
    let primero:bigint|undefined,anterior:IntervaloReal|undefined,posterior:IntervaloReal|undefined,refinar=false;
    for(let k=bajo;k<=alto;k++) {
      r.paso();const a=raiz(f,k,pi,r);
      if(r.comparar(a.superior,I.inferior)<0){anterior=a;continue;}
      if(r.comparar(a.inferior,I.superior)>0){posterior=a;primero??=k;break;}
      if(r.comparar(a.inferior,I.inferior)<0||r.comparar(a.superior,I.superior)>0||!precision(p,a,r)) {refinar=true;break;}
      primero??=k;r.reservar(2);indices.push(k);raices.push(a);
      if(indices.length>256)r.limite("raíces periódicas: 256 raíces");
    }
    if(!refinar&&primero!==undefined&&anterior&&posterior)return {
      dominio:"real",alcance:"intervalo-cerrado-solicitado",metodo:"periodica-elemental",completitud:"completa-en-intervalo",
      funcion:f.funcion,multiplicidad:f.multiplicidad,residuoEnRaiz:"cero-exacto-por-identidad-periodica",pi,primero,indices,anterior,posterior,raices,
    };
    if(bits===2048)r.limite("raíces periódicas: precisión o extremo sin resolver");
    bits=siguientePrecision(bits,p,raices,r);
  }
}
function contiene(a:IntervaloReal,b:IntervaloReal,r:RecursosExactos):boolean {
  if(!a)return false;const lo=r.entrada(a.inferior),hi=r.entrada(a.superior);
  return r.comparar(lo,hi)<=0&&r.comparar(lo,b.inferior)<=0&&r.comparar(hi,b.superior)>=0;
}
/** No search or trigonometric sampling. The exact real zero families, their
 * simple zeros and a nonzero rational factor establish multiplicity. Independent
 * pi verification, consecutive indices and two outside neighbours prove no
 * roots were omitted, even with negative affine slope. */
export function verificarRaicesPeriodicasConRecursos(p:PeticionRaicesReales,v:RaicesPeriodicasCertificadas,r:RecursosExactos):boolean {
  if(!v||v.dominio!=="real"||v.alcance!=="intervalo-cerrado-solicitado"||v.metodo!=="periodica-elemental"||v.completitud!=="completa-en-intervalo"||
    v.residuoEnRaiz!=="cero-exacto-por-identidad-periodica"||!v.pi||typeof v.primero!=="bigint"||!esLista(v.indices)||
    !esLista(v.raices)||v.indices.length!==v.raices.length||v.raices.length>256)return false;
  const f=familia(p.expresion,p.variable,r);
  if(v.funcion!==f.funcion||v.multiplicidad!==f.multiplicidad||!verificarEncierroPi(v.pi,{recursos:r}))return false;
  r.entrada({n:v.primero,d:1n});
  if(!contiene(v.anterior,raiz(f,v.primero-1n,v.pi,r),r)||r.comparar(v.anterior.superior,p.intervalo.inferior)>=0||
    !contiene(v.posterior,raiz(f,v.primero+BigInt(v.raices.length),v.pi,r),r)||r.comparar(v.posterior.inferior,p.intervalo.superior)<=0)return false;
  return v.raices.every((a,j)=>{
    r.paso();const k=v.primero+BigInt(j);
    return v.indices[j]===k&&contiene(a,raiz(f,k,v.pi,r),r)&&r.comparar(a.inferior,p.intervalo.inferior)>=0&&
      r.comparar(a.superior,p.intervalo.superior)<=0&&precision(p,a,r);
  });
}
