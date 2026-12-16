import { esLista } from "../nucleo/lista";
import {type Expresion,type Condicion} from "../nucleo/expresion";
import {type Racional,negado} from "../../math/racional";
import {RecursosExactos,FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {derivarGeneral,type DiferencialGeneral} from "../consumidores/diferencialGeneral";
import {verificarDerivadaGeneral,verificarDominioDiferencialGeneral} from "../consumidores/verificarDiferencial";
import {admitirRangoRealConRecursos,construirRangoRealConRecursos,verificarEvaluacionIntervaloReal,type EvaluacionIntervaloReal,type IntervaloReal,type PrecisionEvaluacionReal} from "./evaluacionReal";
import {producto,inverso,suma,intervalo,redondear,siguientePrecision} from "./intervalosReales";
import {resolverRaicesRacionalesConRecursos,verificarRaicesRacionalesConRecursos,type RaicesRacionalesCertificadas} from "./raicesRacionales";
import {resolverRaicesPeriodicasConRecursos,verificarRaicesPeriodicasConRecursos,type RaicesPeriodicasCertificadas} from "./raicesPeriodicas";

/** Complete only in the explicitly requested CLOSED finite interval. No search
 * outside it, heuristic residual, or floating candidate establishes absence.
 * Precision concerns root location, not function residual or working bits. */
export type PeticionRaicesReales=PrecisionEvaluacionReal & {
  readonly dominio:"real";readonly expresion:Expresion;readonly variable:string;
  readonly intervalo:IntervaloReal;
  readonly profundidad?:number;readonly regiones?:number;
};
export interface ContraccionRaizReal {
  readonly intervalo:IntervaloReal;
  readonly valorMedio:EvaluacionIntervaloReal;
  readonly pendiente:EvaluacionIntervaloReal;
  readonly siguiente:IntervaloReal;
}
export interface MonotoniaRaizReal {
  readonly pendiente:EvaluacionIntervaloReal;
  readonly condiciones:readonly EvaluacionIntervaloReal[];
  readonly izquierda:EvaluacionIntervaloReal;readonly derecha:EvaluacionIntervaloReal;
}
export type RegionRaicesReales = {readonly intervalo:IntervaloReal} & (
  | {readonly tipo:"sin-raices";readonly prueba:EvaluacionIntervaloReal}
  | {readonly tipo:"intervalo-de-ceros";readonly prueba:EvaluacionIntervaloReal}
  | {readonly tipo:"monotona-sin-raices";readonly prueba:MonotoniaRaizReal}
  | {readonly tipo:"raiz-unica";readonly prueba:MonotoniaRaizReal;readonly raiz:IntervaloReal;
      readonly contracciones:readonly ContraccionRaizReal[];readonly residual:EvaluacionIntervaloReal;
      readonly multiplicidad:1}
  | {readonly tipo:"no-resuelta";readonly motivo:"dominio-o-monotonia"|"precision-de-raiz"}
);
export interface RaicesRealesCertificadas {
  readonly dominio:"real";readonly alcance:"intervalo-cerrado-solicitado";
  readonly metodo:"intervalos-monotonia";
  readonly completitud:"completa-en-intervalo"|"parcial";
  readonly diferencial:DiferencialGeneral;
  /** A checked partition of the original search interval. Adjacent cells may
   * share an endpoint; equal singleton roots at that endpoint count once. */
  readonly regiones:readonly RegionRaicesReales[];
  readonly raices:readonly IntervaloReal[];
  readonly intervalosDeCeros:readonly IntervaloReal[];
}
export type BusquedaRaicesReales=RaicesRealesCertificadas|RaicesRacionalesCertificadas|RaicesPeriodicasCertificadas;
const cero:Racional=Object.freeze({n:0n,d:1n}),uno:Racional=Object.freeze({n:1n,d:1n});
const igual=(a:Racional,b:Racional)=>a.n===b.n&&a.d===b.d;
const igualI=(a:IntervaloReal,b:IntervaloReal)=>igual(a.inferior,b.inferior)&&igual(a.superior,b.superior);
const signo=(v:IntervaloReal):number|undefined=>v.inferior.n>0n?1:v.superior.n<0n?-1:!v.inferior.n&&!v.superior.n?0:undefined;
function datos(p:PeticionRaicesReales,r:RecursosExactos):{profundidad:number;regiones:number;intervalo:IntervaloReal} {
  if(!p||p.dominio!=="real"||!p.expresion||typeof p.expresion!=="object"||typeof p.variable!=="string"||p.variable.length>128||
    !/^[_\p{L}][_\p{L}\p{N}]*$/u.test(p.variable)||["pi","e","tau","phi","i"].includes(p.variable)||
    (p.bitsAbsolutos===undefined&&p.bitsRelativos===undefined)||
    [p.bitsAbsolutos,p.bitsRelativos].some(b=>b!==undefined&&(!Number.isSafeInteger(b)||b<1||b>1024)))
    throw new FalloProveedor("entrada-invalida","raíces reales: dominio, variable y precisión binaria 1..1024 requeridos");
  const profundidad=p.profundidad??8,regiones=p.regiones??64;
  if(!Number.isSafeInteger(profundidad)||profundidad<0||profundidad>16||!Number.isSafeInteger(regiones)||regiones<1||regiones>256)
    throw new FalloProveedor("entrada-invalida","raíces reales: profundidad 0..16 y regiones 1..256 requeridas");
  const intervalo=validarI(p.intervalo,r);
  return {profundidad,regiones,intervalo};
}
function validarI(a:IntervaloReal,r:RecursosExactos):IntervaloReal {
  if(!a||!a.inferior||!a.superior)throw new FalloProveedor("entrada-invalida","intervalo de raíces requerido");
  const inferior=r.entrada(a.inferior),superior=r.entrada(a.superior);
  if(r.comparar(inferior,superior)>0)throw new FalloProveedor("entrada-invalida","intervalo de raíces invertido");
  return {inferior,superior};
}
function dentro(a:IntervaloReal,b:IntervaloReal,r:RecursosExactos):boolean {
  return r.comparar(a.inferior,b.inferior)>=0&&r.comparar(a.superior,b.superior)<=0;
}
function precision(p:PeticionRaicesReales,v:IntervaloReal,r:RecursosExactos):boolean {
  const ancho=r.suma(v.superior,negado(v.inferior));if(!ancho.n)return true;
  if(p.bitsAbsolutos!==undefined&&r.comparar(ancho,r.racional(1n,1n<<BigInt(p.bitsAbsolutos)))<=0)return true;
  const m=v.inferior.n>0n?v.inferior:v.superior.n<0n?negado(v.superior):cero;
  return p.bitsRelativos!==undefined&&m.n>0n&&r.comparar(ancho,r.producto(m,r.racional(1n,1n<<BigInt(p.bitsRelativos))))<=0;
}
function rango(p:PeticionRaicesReales,e:Expresion,i:IntervaloReal,bits:number,r:RecursosExactos):EvaluacionIntervaloReal {
  return construirRangoRealConRecursos({dominio:"real",expresion:e,variable:p.variable,intervalo:i,bitsTrabajo:bits},r);
}
function comprobarRango(p:PeticionRaicesReales,e:Expresion,i:IntervaloReal,v:EvaluacionIntervaloReal,r:RecursosExactos):boolean {
  if(!v||!Number.isSafeInteger(v.bitsTrabajo))return false;
  return verificarEvaluacionIntervaloReal({dominio:"real",expresion:e,variable:p.variable,intervalo:i,bitsTrabajo:v.bitsTrabajo},v,{recursos:r});
}
function satisface(c:Condicion,v:IntervaloReal,r:RecursosExactos):boolean {
  return c.tipo==="positivo"?v.inferior.n>0n:c.tipo==="noNegativo"?v.inferior.n>=0n:
    c.tipo==="noCero"?v.inferior.n>0n||v.superior.n<0n:c.tipo==="acotado"?
    r.comparar(v.inferior,negado(uno))>=0&&r.comparar(v.superior,uno)<=0:false;
}
function monotonia(p:PeticionRaicesReales,d:DiferencialGeneral,i:IntervaloReal,bits:number,r:RecursosExactos):MonotoniaRaizReal|undefined {
  const pendiente=rango(p,d.derivada,i,bits,r);if(!signo(pendiente))return;
  const condiciones:EvaluacionIntervaloReal[]=[];r.reservar(d.condiciones.length);
  for(const c of d.condiciones){if(c.tipo==="y")return;const v=rango(p,c.expr,i,bits,r);if(!satisface(c,v,r))return;condiciones.push(v);}
  return {pendiente,condiciones,izquierda:rango(p,p.expresion,intervalo(i.inferior),bits,r),derecha:rango(p,p.expresion,intervalo(i.superior),bits,r)};
}
function comprobarMonotonia(p:PeticionRaicesReales,d:DiferencialGeneral,i:IntervaloReal,m:MonotoniaRaizReal,r:RecursosExactos):boolean {
  if(!m||!esLista(m.condiciones)||m.condiciones.length!==d.condiciones.length||
    !comprobarRango(p,d.derivada,i,m.pendiente,r)||!signo(m.pendiente))return false;
  for(let k=0;k<d.condiciones.length;k++) {
    const c=d.condiciones[k],v=m.condiciones[k];
    if(c.tipo==="y"||!comprobarRango(p,c.expr,i,v,r)||!satisface(c,v,r))return false;
  }
  return comprobarRango(p,p.expresion,intervalo(i.inferior),m.izquierda,r)&&
    comprobarRango(p,p.expresion,intervalo(i.superior),m.derecha,r);
}
function imagenNewton(i:IntervaloReal,f:EvaluacionIntervaloReal,d:EvaluacionIntervaloReal,r:RecursosExactos):IntervaloReal {
  const medio=r.cociente(r.suma(i.inferior,i.superior),r.racional(2n));
  const paso=producto(f,inverso(d,r),r),n=redondear(suma(intervalo(medio),{inferior:negado(paso.superior),superior:negado(paso.inferior)},r),Math.max(f.bitsTrabajo,d.bitsTrabajo)+32,r);
  return {inferior:r.comparar(i.inferior,n.inferior)>0?i.inferior:n.inferior,superior:r.comparar(i.superior,n.superior)<0?i.superior:n.superior};
}
function localizar(p:PeticionRaicesReales,d:DiferencialGeneral,i:IntervaloReal,m:MonotoniaRaizReal,bits:number,r:RecursosExactos):RegionRaicesReales {
  const a=signo(m.izquierda),b=signo(m.derecha);
  let raiz=a===0?intervalo(i.inferior):b===0?intervalo(i.superior):i;
  const contracciones:ContraccionRaizReal[]=[];
  for(let k=0;!precision(p,raiz,r)&&k<24;k++) {
    r.paso();const medio=r.cociente(r.suma(raiz.inferior,raiz.superior),r.racional(2n));
    const valorMedio=rango(p,p.expresion,intervalo(medio),bits,r),pendiente=rango(p,d.derivada,raiz,bits,r);
    if(!signo(pendiente))break;
    const siguiente=imagenNewton(raiz,valorMedio,pendiente,r);
    if(r.comparar(siguiente.inferior,siguiente.superior)>0)throw new Error("raíces: contracción excluye una raíz demostrada");
    r.reservar(1);contracciones.push({intervalo:raiz,valorMedio,pendiente,siguiente});
    if(igualI(siguiente,raiz))bits=siguientePrecision(bits,p,[raiz],r);
    raiz=siguiente;
  }
  if(!precision(p,raiz,r))return {tipo:"no-resuelta",intervalo:i,motivo:"precision-de-raiz"};
  const residual=rango(p,p.expresion,raiz,bits,r);
  return {tipo:"raiz-unica",intervalo:i,prueba:m,raiz,contracciones,residual,multiplicidad:1};
}
function listas(regiones:readonly RegionRaicesReales[]):{raices:IntervaloReal[];intervalosDeCeros:IntervaloReal[]} {
  const raices:IntervaloReal[]=[],intervalosDeCeros:IntervaloReal[]=[];
  for(const v of regiones) {
    if(v.tipo==="raiz-unica"&&!raices.some(a=>igualI(a,v.raiz)))raices.push(v.raiz);
    if(v.tipo==="intervalo-de-ceros") {
      if(igual(v.intervalo.inferior,v.intervalo.superior)) {
        if(!raices.some(a=>igualI(a,v.intervalo)))raices.push(v.intervalo);
      }else intervalosDeCeros.push(v.intervalo);
    }
  }
  return {raices,intervalosDeCeros};
}
function generar(p:PeticionRaicesReales,r:RecursosExactos):RaicesRealesCertificadas {
  const lim=datos(p,r);
  admitirRangoRealConRecursos({dominio:"real",expresion:p.expresion,variable:p.variable,intervalo:lim.intervalo,bitsTrabajo:16},r);
  const dr=derivarGeneral(p.expresion,p.variable,1,{recursos:r});
  if(dr.estado!=="calculado")throw new FalloProveedor(dr.estado,dr.motivo);
  const d=dr.valor;
  if(!verificarDerivadaGeneral(p.expresion,p.variable,1,d,{recursos:r})||!verificarDominioDiferencialGeneral(p.expresion,d.condiciones,{recursos:r})) {
    r.paso(0);throw new FalloProveedor("no-soportado","raíces: dominio diferencial no certificado");
  }
  const regiones:RegionRaicesReales[]=[],pila=[{i:lim.intervalo,n:0}];
  const bits=16,refinamiento=Math.max(64,Math.max(p.bitsAbsolutos??1,p.bitsRelativos??1)+32);
  while(pila.length) {
    r.paso();const {i,n}=pila.shift()!;let v:RegionRaicesReales|undefined;
    try {
      const f=rango(p,p.expresion,i,bits,r),s=signo(f);
      if(s===0)v={tipo:"intervalo-de-ceros",intervalo:i,prueba:f};
      else if(s)v={tipo:"sin-raices",intervalo:i,prueba:f};
      else {
        const m=monotonia(p,d,i,bits,r);
        if(m) {
          const a=signo(m.izquierda),b=signo(m.derecha);
          if(a!==undefined&&b!==undefined)v=a!==0&&a===b?{tipo:"monotona-sin-raices",intervalo:i,prueba:m}:localizar(p,d,i,m,refinamiento,r);
        }
      }
    }catch(e){if(!(e instanceof FalloProveedor)||e.estado!=="no-soportado")throw e;r.paso(0);}
    if(v&&v.tipo!=="no-resuelta")regiones.push(v);
    else if(n<lim.profundidad&&regiones.length+pila.length+2<=lim.regiones&&!igual(i.inferior,i.superior)) {
      const medio=r.cociente(r.suma(i.inferior,i.superior),r.racional(2n));r.reservar(2);
      pila.push({i:{inferior:i.inferior,superior:medio},n:n+1},{i:{inferior:medio,superior:i.superior},n:n+1});
    }else regiones.push(v??{tipo:"no-resuelta",intervalo:i,motivo:"dominio-o-monotonia"});
  }
  regiones.sort((a,b)=>r.comparar(a.intervalo.inferior,b.intervalo.inferior));
  return {dominio:"real",alcance:"intervalo-cerrado-solicitado",metodo:"intervalos-monotonia",completitud:regiones.some(v=>v.tipo==="no-resuelta")?"parcial":"completa-en-intervalo",diferencial:d,regiones,...listas(regiones)};
}
/** Independent checker: no differentiation generator, search, sampling, or
 * Newton iteration. It proves source/derivative/domain, every leaf and the
 * exact closed partition. Newton witnesses only narrow an already proved
 * unique root; overlap with zero is never an existence certificate. */
function verificar(p:PeticionRaicesReales,v:RaicesRealesCertificadas,r:RecursosExactos):boolean {
  const lim=datos(p,r);
  admitirRangoRealConRecursos({dominio:"real",expresion:p.expresion,variable:p.variable,intervalo:lim.intervalo,bitsTrabajo:16},r);
  if(!v||v.dominio!=="real"||v.alcance!=="intervalo-cerrado-solicitado"||v.metodo!=="intervalos-monotonia"||!esLista(v.regiones)||
    !v.regiones.length||v.regiones.length>lim.regiones||!esLista(v.raices)||!esLista(v.intervalosDeCeros))return false;
  const d=v.diferencial;
  if(!d||!esLista(d.condiciones))return false;
  if(!verificarDerivadaGeneral(p.expresion,p.variable,1,d,{recursos:r})||!verificarDominioDiferencialGeneral(p.expresion,d.condiciones,{recursos:r}))return false;
  let extremo=lim.intervalo.inferior;
  for(const a of v.regiones) {
    r.paso();if(!a)return false;const i=validarI(a.intervalo,r);
    if(!igual(i.inferior,extremo)||!dentro(i,lim.intervalo,r))return false;extremo=i.superior;
    if(a.tipo==="no-resuelta") {if(!["dominio-o-monotonia","precision-de-raiz"].includes(a.motivo))return false;continue;}
    if(a.tipo==="sin-raices"||a.tipo==="intervalo-de-ceros") {
      if(!comprobarRango(p,p.expresion,i,a.prueba,r)|| (a.tipo==="sin-raices"?!signo(a.prueba):signo(a.prueba)!==0))return false;continue;
    }
    if(a.tipo!=="raiz-unica"&&a.tipo!=="monotona-sin-raices")return false;
    if(!comprobarMonotonia(p,d,i,a.prueba,r))return false;
    const sa=signo(a.prueba.izquierda),sb=signo(a.prueba.derecha);
    if(sa===undefined||sb===undefined)return false;
    if(a.tipo==="monotona-sin-raices"){if(!sa||sa!==sb)return false;continue;}
    if(sa!==0&&sb!==0&&sa===sb||a.multiplicidad!==1||!esLista(a.contracciones)||a.contracciones.length>24)return false;
    let raiz=sa===0?intervalo(i.inferior):sb===0?intervalo(i.superior):i;
    for(const c of a.contracciones) {
      r.paso();if(!c||!igualI(raiz,validarI(c.intervalo,r)))return false;
      const medio=r.cociente(r.suma(raiz.inferior,raiz.superior),r.racional(2n));
      if(!comprobarRango(p,p.expresion,intervalo(medio),c.valorMedio,r)||!comprobarRango(p,d.derivada,raiz,c.pendiente,r)||!signo(c.pendiente))return false;
      const n=imagenNewton(raiz,c.valorMedio,c.pendiente,r),ofrecida=validarI(c.siguiente,r);
      if(r.comparar(n.inferior,n.superior)>0||!dentro(n,ofrecida,r)||!dentro(ofrecida,raiz,r))return false;raiz=ofrecida;
    }
    const final=validarI(a.raiz,r);
    if(!dentro(raiz,final,r)||!dentro(final,i,r)||!precision(p,final,r)||!comprobarRango(p,p.expresion,final,a.residual,r)||
      a.residual.inferior.n>0n||a.residual.superior.n<0n)return false;
  }
  const l=listas(v.regiones);
  return igual(extremo,lim.intervalo.superior)&&v.completitud===(v.regiones.some(a=>a.tipo==="no-resuelta")?"parcial":"completa-en-intervalo")&&
    v.raices.length===l.raices.length&&v.raices.every((a,k)=>igualI(validarI(a,r),l.raices[k]))&&
    v.intervalosDeCeros.length===l.intervalosDeCeros.length&&v.intervalosDeCeros.every((a,k)=>igualI(validarI(a,r),l.intervalosDeCeros[k]));
}
export function resolverRaicesReales(p:PeticionRaicesReales,opciones:OpcionesExactas={}):ResultadoExacto<BusquedaRaicesReales> {
  return conRecursos(opciones,q=>{
    datos(p,q.r);let v:BusquedaRaicesReales;
    try{v=resolverRaicesRacionalesConRecursos(p,q.r);}catch(e){
      if(!(e instanceof FalloProveedor)||e.estado!=="no-soportado")throw e;q.r.paso(0);
      try{v=resolverRaicesPeriodicasConRecursos(p,q.r);}catch(e){
        if(!(e instanceof FalloProveedor)||e.estado!=="no-soportado")throw e;q.r.paso(0);v=generar(p,q.r);
      }
    }
    if(!comprobar(p,v,q.r)){q.r.paso(0);throw new Error("raíces reales: certificado generado rechazado");}return v;
  });
}
export function verificarRaicesReales(p:PeticionRaicesReales,v:BusquedaRaicesReales,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,q=>{datos(p,q.r);return comprobar(p,v,q.r);});return r.estado==="calculado"&&r.valor;
}
function comprobar(p:PeticionRaicesReales,v:BusquedaRaicesReales,r:RecursosExactos):boolean {
  return v?.metodo==="racional-sturm"?verificarRaicesRacionalesConRecursos(p,v,r):
    v?.metodo==="periodica-elemental"?verificarRaicesPeriodicasConRecursos(p,v,r):verificar(p,v,r);
}
