import {type Algebraico} from "./algebraico";
import {type IntervaloReal} from "./intervalosReales";
import {type EncierroNumeroAlgebraico,encerrarNumeroAlgebraicoConRecursos,verificarEncierroNumeroAlgebraico} from "./cotasAlgebraico";
import {resolverRelacionRacional,verificarRelacionRacional,type ConjuntoRacionalReal} from "../algebra/desigualdadRacional";
import {extraerFraccion} from "../transformar/exactos/proveedores";
import {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {type Racional,negado} from "../../math/racional";
import {type Polinomio} from "../../math/polinomio";
import {RecursosExactos,FalloProveedor} from "../transformar/exactos/recursos";
import {type PeticionRaicesReales} from "./raicesReales";

export interface RaizRacionalRefinada {
  readonly indice:number;readonly encierro:EncierroNumeroAlgebraico;
  /** Multiplicity of the normalized rational numerator at a domain-admitted
   * root. Original denominator holes remain excluded by the exact set proof. */
  readonly multiplicidad:number;
}
export interface RaicesRacionalesCertificadas {
  readonly dominio:"real";readonly alcance:"intervalo-cerrado-solicitado";
  readonly metodo:"racional-sturm";readonly completitud:"completa-en-intervalo";
  /** The exact full real set is retained, including intervals of zeros and
   * original holes. Numerical root enclosures below are restricted to I. */
  readonly conjunto:ConjuntoRacionalReal;
  readonly refinadas:readonly RaizRacionalRefinada[];
  readonly raices:readonly IntervaloReal[];
}
function comparar(a:Algebraico,q:Racional,p:PolinomiosExactos):number {
  const r=p.r;
  if(r.comparar(q,a.a)<=0)return 1;
  const hi=r.comparar(q,a.b);
  if(hi>0)return -1;
  if(!p.evaluar(a.polinomio,q).n)return 0;
  if(hi===0)return -1;
  const s=p.sturm(a.polinomio);
  return p.variaciones(s,a.a)-p.variaciones(s,q)===1?-1:1;
}
function ceroEn(a:Algebraico,f:Polinomio,p:PolinomiosExactos):boolean {
  if(!f.length)return true;if(f.length<2)return false;
  const s=p.sturm(p.mcd(f,a.polinomio));return p.variaciones(s,a.a)-p.variaciones(s,a.b)===1;
}
function multiplicidad(a:Algebraico,n:Polinomio,p:PolinomiosExactos):number {
  let m=0,f=n;
  while(f.length&&ceroEn(a,f,p)){p.r.paso();m++;f=p.derivada(f);}
  return m;
}
function cumple(s:PeticionRaicesReales,i:IntervaloReal,r:RecursosExactos):boolean {
  const w=r.suma(i.superior,negado(i.inferior));if(!w.n)return true;
  if(s.bitsAbsolutos!==undefined&&r.comparar(w,r.racional(1n,1n<<BigInt(s.bitsAbsolutos)))<=0)return true;
  const m=i.inferior.n>0n?i.inferior:i.superior.n<0n?negado(i.superior):{n:0n,d:1n};
  return s.bitsRelativos!==undefined&&m.n>0n&&r.comparar(w,r.producto(m,r.racional(1n,1n<<BigInt(s.bitsRelativos))))<=0;
}
function indices(s:PeticionRaicesReales,v:ConjuntoRacionalReal,p:PolinomiosExactos):number[] {
  const ks:number[]=[];
  for(let k=0;k<v.criticos.length;k++)if(v.puntos[k]&&comparar(v.criticos[k],s.intervalo.inferior,p)>=0&&comparar(v.criticos[k],s.intervalo.superior,p)<=0)ks.push(k);
  return ks;
}
export function resolverRaicesRacionalesConRecursos(s:PeticionRaicesReales,r:RecursosExactos):RaicesRacionalesCertificadas {
  const q={expresion:s.expresion,variable:s.variable,operador:"=" as const},p=new PolinomiosExactos(r),f=extraerFraccion(s.expresion,s.variable,p);
  const resultado=resolverRelacionRacional(q,{recursos:r});
  if(resultado.estado!=="calculado")throw new FalloProveedor(resultado.estado,resultado.motivo);
  const conjunto=resultado.valor,refinadas:RaizRacionalRefinada[]=[];
  // An identically zero rational function is represented by its exact domain,
  // never by a finite list of selected critical points.
  for(const indice of f.numerador.length?indices(s,conjunto,p):[]) {
    const a=conjunto.criticos[indice];let bits=Math.max(s.bitsAbsolutos??1,s.bitsRelativos??1)+16;
    let encierro:EncierroNumeroAlgebraico;
    for(;;) {
      encierro=encerrarNumeroAlgebraicoConRecursos({tipo:"aislada",raiz:a},bits,r);
      if(cumple(s,encierro,r)&&r.comparar(encierro.inferior,s.intervalo.inferior)>=0&&r.comparar(encierro.superior,s.intervalo.superior)<=0)break;
      if(bits===2048)r.limite("raíces racionales: precisión o extremo sin resolver");bits=Math.min(2048,Math.max(bits+32,bits*2));
    }
    r.reservar(1);refinadas.push({indice,encierro,multiplicidad:multiplicidad(a,f.numerador,p)});
  }
  return {dominio:"real",alcance:"intervalo-cerrado-solicitado",metodo:"racional-sturm",completitud:"completa-en-intervalo",conjunto,refinadas,
    raices:refinadas.map(v=>({inferior:v.encierro.inferior,superior:v.encierro.superior}))};
}
export function verificarRaicesRacionalesConRecursos(s:PeticionRaicesReales,v:RaicesRacionalesCertificadas,r:RecursosExactos):boolean {
  if(v.dominio!=="real"||v.alcance!=="intervalo-cerrado-solicitado"||v.metodo!=="racional-sturm"||v.completitud!=="completa-en-intervalo"||
    !v.conjunto||!Array.isArray(v.refinadas)||!Array.isArray(v.raices))return false;
  const q={expresion:s.expresion,variable:s.variable,operador:"=" as const};
  if(!verificarRelacionRacional(q,v.conjunto,{recursos:r}))return false;
  const p=new PolinomiosExactos(r),f=extraerFraccion(s.expresion,s.variable,p),ks=f.numerador.length?indices(s,v.conjunto,p):[];
  if(v.refinadas.length!==ks.length||v.raices.length!==ks.length)return false;
  return ks.every((k,j)=>{
    r.paso();const a=v.refinadas[j],b=v.raices[j],raiz=v.conjunto.criticos[k];
    if(!a||!a.encierro||!b||!b.inferior||!b.superior)return false;const c=a.encierro;
    return a.indice===k&&Number.isSafeInteger(a.multiplicidad)&&a.multiplicidad>0&&a.multiplicidad===multiplicidad(raiz,f.numerador,p)&&
      verificarEncierroNumeroAlgebraico({tipo:"aislada",raiz},c,{recursos:r})&&cumple(s,c,r)&&
      r.comparar(c.inferior,s.intervalo.inferior)>=0&&r.comparar(c.superior,s.intervalo.superior)<=0&&
      b.inferior.n===c.inferior.n&&b.inferior.d===c.inferior.d&&b.superior.n===c.superior.n&&b.superior.d===c.superior.d;
  });
}
