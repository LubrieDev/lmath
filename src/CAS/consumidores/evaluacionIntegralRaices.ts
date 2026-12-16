import { esLista } from "../nucleo/lista";
import {type Expresion,racional,simbolo,producto,resta,aplicacion,constante} from "../nucleo/expresion";
import {polinomioComoExpresion} from "../algebra/operacionesExpresion";
import {type Racional,negado} from "../../math/racional";
import {type PeticionConvergenciaRacional} from "./convergenciaRacional";
import {integralDefinidaRaices,verificarIntegralDefinidaRaices,type IntegralDefinidaRaices,type SumaLogaritmicaConstante} from "./integralDefinidaRaices";
import {type PrecisionEvaluacionReal,construirRangoRealConRecursos,verificarEvaluacionIntervaloReal,type PeticionIntervaloReal,type EvaluacionIntervaloReal} from "../numeros/evaluacionReal";
import {construirRangoComplejoConRecursos,verificarEvaluacionIntervaloComplejo,type PeticionIntervaloComplejo,type EvaluacionIntervaloComplejo} from "../numeros/evaluacionCompleja";
import {construirRaicesComplejasConRecursos,verificarRaicesComplejas,type PeticionRaicesComplejas,type RaicesComplejasCertificadas,type DiscoRaizCompleja} from "../numeros/raicesComplejas";
import {intervalo,suma,redondear,siguientePrecision,Refinar,type IntervaloReal} from "../numeros/intervalosReales";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {FalloProveedor,type OpcionesExactas,type RecursosExactos} from "../transformar/exactos/recursos";

/** The integral stays real. Permission for internal complex logarithms is
 * explicit and cannot change the real curve/domain or ordinary convergence. */
export type PeticionEvaluacionIntegralRaices=PrecisionEvaluacionReal & {
 readonly dominio:"real";readonly integral:PeticionConvergenciaRacional;
 readonly complejo:{readonly dominio:"complejo";readonly rama:"principal";readonly norma:"maximo"};
};
export type ClasificacionRaiz="real-por-conjugacion-y-unicidad"|"semiplano-superior"|"semiplano-inferior";
export type ContribucionIntegralRaices=
 | {readonly tipo:"real-por-conjugacion-y-unicidad";readonly terminos:readonly EvaluacionIntervaloReal[]}
 | {readonly tipo:"semiplano-superior";readonly terminos:readonly EvaluacionIntervaloComplejo[];readonly fase:EvaluacionIntervaloComplejo|null}
 | {readonly tipo:"semiplano-inferior"};
export type EvaluacionIntegralRaices=
 | {readonly tipo:"divergente";readonly integral:Extract<IntegralDefinidaRaices,{tipo:"divergente"}>}
 | (IntervaloReal & PrecisionEvaluacionReal & {readonly tipo:"valor";readonly dominio:"real";
    readonly metodo:"suma-de-raices-con-rangos-y-fases-verificados";readonly bitsTrabajo:number;
    readonly integral:Extract<IntegralDefinidaRaices,{tipo:"valor"}>;
    readonly raices:RaicesComplejasCertificadas|null;readonly contribuciones:readonly ContribucionIntegralRaices[]});
const cero:Racional=Object.freeze({n:0n,d:1n});
/** The exact subcertificate comes from older providers that may share mutable
 * rational constants. Publish owned plain data, including EVERY nested proof
 * and witness. Copies and traversal consume the same resource session. */
function copiarCertificado<T>(v:T,r:RecursosExactos):T {
 const vistos=new Map<object,unknown>(),activos=new Set<object>(),techo=1n<<BigInt(r.p.bits);
 const copiar=(a:unknown,nivel:number):unknown=>{
  r.paso();
  if(typeof a==="bigint"){if(a>=techo||a<=-techo)r.limite("bits al copiar certificado");return a;}
  if(typeof a==="string"){r.reservar(a.length);return a;}
  if(a===null||a===undefined||typeof a==="boolean")return a;
  if(typeof a==="number"&&Number.isFinite(a))return a;
  if(typeof a!=="object"||activos.has(a))throw new FalloProveedor("entrada-invalida","certificado no plano o cíclico");
  if(nivel>128)r.limite("profundidad del certificado publicado");
  const anterior=vistos.get(a);if(anterior!==undefined)return anterior;
  if(!esLista(a)&&Object.getPrototypeOf(a)!==Object.prototype&&Object.getPrototypeOf(a)!==null)
   throw new FalloProveedor("entrada-invalida","certificado no plano");
  const claves=Object.keys(a);r.reservar(claves.length+1);
  const salida:Record<string,unknown>|unknown[]=esLista(a)?[]:{};vistos.set(a,salida);activos.add(a);
  for(const k of claves)Object.defineProperty(salida,k,{value:copiar((a as Record<string,unknown>)[k],nivel+1),enumerable:true,writable:true,configurable:true});
  activos.delete(a);return salida;
 };
 return copiar(v,0) as T;
}
function admitir(s:PeticionEvaluacionIntegralRaices):void {
 if(!s||s.dominio!=="real"||!s.integral||!s.complejo||s.complejo.dominio!=="complejo"||
  s.complejo.rama!=="principal"||s.complejo.norma!=="maximo"||
  (s.bitsAbsolutos===undefined&&s.bitsRelativos===undefined)||
  [s.bitsAbsolutos,s.bitsRelativos].some(b=>b!==undefined&&(!Number.isSafeInteger(b)||b<1||b>1024)))
  throw new FalloProveedor("entrada-invalida","integral real: precisión 1..1024 y permiso complejo principal/máximo requeridos");
}
function clasificar(a:DiscoRaizCompleja):ClasificacionRaiz {
 // Real Q coefficients, a conjugation-invariant disk and exactly one factor
 // root imply that root equals its conjugate. An axis-crossing box alone does
 // not establish this. The caller MUST verify the complete disk certificate.
 if(!a.centro.imaginaria.n)return "real-por-conjugacion-y-unicidad";
 if(a.imaginaria.inferior.n>0n)return "semiplano-superior";
 if(a.imaginaria.superior.n<0n)return "semiplano-inferior";
 throw new Refinar();
}
function peticionRaices(L:SumaLogaritmicaConstante,bits:number):PeticionRaicesComplejas {
 return {dominio:"complejo",rama:"principal",norma:"maximo",expresion:polinomioComoExpresion(L.polinomio,"t"),variable:"t",bitsAbsolutos:Math.min(1024,bits)};
}
function expresionTermino(L:SumaLogaritmicaConstante,k:number,real:boolean):Expresion {
 const t=simbolo("t"),v=L.terminos[k],d=resta(racional(v.punto),t);
 return producto([racional(v.coeficiente),polinomioComoExpresion(L.residuos,"t"),aplicacion("log",[real?aplicacion("abs",[d]):d,constante("e")])]);
}
function expresionFase(L:SumaLogaritmicaConstante):Expresion {
 return producto([racional({n:2n,d:1n}),racional(L.fase),constante("pi"),polinomioComoExpresion(L.residuos,"t")]);
}
function peticionReal(e:Expresion,a:DiscoRaizCompleja,bits:number):PeticionIntervaloReal {
 return {dominio:"real",expresion:e,variable:"t",intervalo:a.real,bitsTrabajo:bits};
}
function peticionCompleja(e:Expresion,a:DiscoRaizCompleja,bits:number):PeticionIntervaloComplejo {
 return {dominio:"complejo",rama:"principal",norma:"maximo",expresion:e,variable:"t",intervalo:{real:a.real,imaginaria:a.imaginaria},bitsTrabajo:bits};
}
function anchoCumple(s:PeticionEvaluacionIntegralRaices,v:IntervaloReal,p:PolinomiosExactos):boolean {
 const r=p.r,w=r.suma(v.superior,negado(v.inferior));if(w.n<0n)return false;if(!w.n)return true;
 if(s.bitsAbsolutos!==undefined&&r.comparar(w,r.racional(1n,1n<<BigInt(s.bitsAbsolutos)))<=0)return true;
 const m=v.inferior.n>0n?v.inferior:v.superior.n<0n?negado(v.superior):cero;
 return s.bitsRelativos!==undefined&&m.n>0n&&r.comparar(w,r.producto(m,r.racional(1n,1n<<BigInt(s.bitsRelativos))))<=0;
}
function agregar(v:IntervaloReal,w:IntervaloReal,factor:number,bits:number,p:PolinomiosExactos):IntervaloReal {
 const r=p.r,k=r.racional(BigInt(factor));
 return redondear(suma(v,{inferior:r.producto(k,w.inferior),superior:r.producto(k,w.superior)},r),bits+32,r);
}
function comprobarExacta(s:PeticionConvergenciaRacional,v:IntegralDefinidaRaices,opciones:OpcionesExactas):boolean {
 try{return verificarIntegralDefinidaRaices(s,v,opciones);}catch(e){if(e instanceof TypeError)return false;throw e;}
}
function generar(s:PeticionEvaluacionIntegralRaices,p:PolinomiosExactos,previa?:IntegralDefinidaRaices):EvaluacionIntegralRaices {
 admitir(s);const r=p.r,opt={recursos:r};
 if(previa&&!comprobarExacta(s.integral,previa,opt)){r.paso(0);throw new FalloProveedor("entrada-invalida","valor exacto previo no verificado para esta integral");}
 const I=previa?{estado:"calculado" as const,valor:previa}:integralDefinidaRaices(s.integral,opt);
 if(I.estado!=="calculado")throw new FalloProveedor(I.estado,I.motivo);
 if(I.valor.tipo==="divergente")return {tipo:"divergente",integral:I.valor};
 const exacta=I.valor,L=exacta.valor.logaritmos;
 let bits=Math.max(s.bitsAbsolutos??1,s.bitsRelativos??1)+24;
 for(;;){
  let siguiente=Math.min(2048,Math.max(bits+24,2*bits));
  try {
   const raices=L?construirRaicesComplejasConRecursos(peticionRaices(L,bits),r,Math.min(2048,bits+18)):null;
   const contribuciones:ContribucionIntegralRaices[]=[];let total=intervalo(exacta.valor.racional);
   for(const a of raices?.raices??[]){
    r.paso();const tipo=clasificar(a);
    if(tipo==="semiplano-inferior"){contribuciones.push({tipo});continue;}
    if(tipo==="real-por-conjugacion-y-unicidad"){
     const terminos=L!.terminos.map((_,k)=>construirRangoRealConRecursos(peticionReal(expresionTermino(L!,k,true),a,bits),r));
     for(const v of terminos)total=agregar(total,v,1,bits,p);
     contribuciones.push({tipo,terminos});
    }else{
     const terminos=L!.terminos.map((_,k)=>construirRangoComplejoConRecursos(peticionCompleja(expresionTermino(L!,k,false),a,bits),r));
     const fase=L!.fase.n?construirRangoComplejoConRecursos(peticionCompleja(expresionFase(L!),a,bits),r):null;
     for(const v of terminos)total=agregar(total,v.real,2,bits,p);
     if(fase)total=agregar(total,fase.imaginaria,1,bits,p);
     contribuciones.push({tipo,terminos,fase});
    }
   }
   if(anchoCumple(s,total,p))return {tipo:"valor",dominio:"real",metodo:"suma-de-raices-con-rangos-y-fases-verificados",
    bitsTrabajo:bits,...(s.bitsAbsolutos!==undefined?{bitsAbsolutos:s.bitsAbsolutos,bitsRelativos:s.bitsRelativos}:{bitsRelativos:s.bitsRelativos}),integral:exacta,raices,contribuciones,...total};
   siguiente=siguientePrecision(bits,s,[total],r);
  }catch(e){
   // The admitted root-sum grammar is fixed. Uncertain quantified logarithm
   // domains may need smaller disks. Resource exhaustion is never retried.
   if(!(e instanceof Refinar)&&!(e instanceof FalloProveedor&&e.estado==="no-soportado"&&e.motivo.startsWith("rango ")))throw e;
  }
  if(bits===2048)r.limite("suma de raíces: dominio, clasificación o precisión final sin certificar");bits=siguiente;
 }
}
function comprobar(s:PeticionEvaluacionIntegralRaices,v:EvaluacionIntegralRaices,p:PolinomiosExactos):boolean {
 admitir(s);const r=p.r,opt={recursos:r};
 if(!v||!v.integral||!comprobarExacta(s.integral,v.integral,opt))return false;
 if(v.tipo==="divergente")return v.integral.tipo==="divergente";
 if(v.tipo!=="valor"||v.integral.tipo!=="valor"||v.dominio!=="real"||v.metodo!=="suma-de-raices-con-rangos-y-fases-verificados"||
  v.bitsAbsolutos!==s.bitsAbsolutos||v.bitsRelativos!==s.bitsRelativos||
  !Number.isSafeInteger(v.bitsTrabajo)||v.bitsTrabajo<1||v.bitsTrabajo>2048||!esLista(v.contribuciones)||v.contribuciones.length>16)return false;
 const L=v.integral.valor.logaritmos;
 if(L===null&&(v.raices!==null||v.contribuciones.length))return false;
 if(L!==null&&(!v.raices||!verificarRaicesComplejas(peticionRaices(L,v.bitsTrabajo),v.raices,opt)||v.contribuciones.length!==v.raices.raices.length))return false;
 let total=intervalo(v.integral.valor.racional);
 for(let j=0;j<v.contribuciones.length;j++){
  const a=v.raices!.raices[j],c=v.contribuciones[j],tipo=clasificar(a);
  if(!c||c.tipo!==tipo)return false;
  if(c.tipo==="semiplano-inferior")continue;
  if(!esLista(c.terminos)||c.terminos.length!==L!.terminos.length)return false;
  for(let k=0;k<c.terminos.length;k++){
   if(c.tipo==="real-por-conjugacion-y-unicidad"){
    const w=c.terminos[k];if(!verificarEvaluacionIntervaloReal(peticionReal(expresionTermino(L!,k,true),a,v.bitsTrabajo),w,opt))return false;
    total=agregar(total,w,1,v.bitsTrabajo,p);
   }else{
    const w=c.terminos[k];if(!verificarEvaluacionIntervaloComplejo(peticionCompleja(expresionTermino(L!,k,false),a,v.bitsTrabajo),w,opt))return false;
    total=agregar(total,w.real,2,v.bitsTrabajo,p);
   }
  }
  if(c.tipo==="semiplano-superior"){
   if(!L!.fase.n){if(c.fase!==null)return false;}
   else{if(!c.fase||!verificarEvaluacionIntervaloComplejo(peticionCompleja(expresionFase(L!),a,v.bitsTrabajo),c.fase,opt))return false;
    total=agregar(total,c.fase.imaginaria,1,v.bitsTrabajo,p);}
  }
 }
 const lo=r.entrada(v.inferior),hi=r.entrada(v.superior);
 // A widened enclosure is allowed only when it still meets the final request.
 return r.comparar(lo,total.inferior)<=0&&r.comparar(hi,total.superior)>=0&&anchoCumple(s,{inferior:lo,superior:hi},p);
}
export function evaluarIntegralRaices(s:PeticionEvaluacionIntegralRaices,opciones:OpcionesExactas={}):ResultadoExacto<EvaluacionIntegralRaices> {
 return conRecursos(opciones,p=>{const v=construirEvaluacionIntegralRaicesConRecursos(s,p.r);if(!comprobar(s,v,p)){p.r.paso(0);throw new Error("integral numérica: certificado generado rechazado");}return v;});
}
/** Internal candidate only. The worker owns the independent replay before
 * publication/cache, instead of replaying the same full certificate twice. */
export function construirEvaluacionIntegralRaicesConRecursos(s:PeticionEvaluacionIntegralRaices,r:RecursosExactos,previa?:IntegralDefinidaRaices):EvaluacionIntegralRaices {
 return copiarCertificado(generar(s,new PolinomiosExactos(r),previa),r);
}
/** Replays local range/root/convergence witnesses, without root search,
 * integration, Newton generation or numerical quadrature. */
export function verificarEvaluacionIntegralRaices(s:PeticionEvaluacionIntegralRaices,v:EvaluacionIntegralRaices,opciones:OpcionesExactas={}):boolean {
 const q=conRecursos(opciones,p=>{try{return comprobar(s,v,p);}catch(e){if(e instanceof TypeError||e instanceof Refinar||e instanceof FalloProveedor&&(e.estado==="entrada-invalida"||e.estado==="no-soportado"))return false;throw e;}});
 return q.estado==="calculado"&&q.valor;
}
