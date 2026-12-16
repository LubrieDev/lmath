import { esLista } from "../nucleo/lista";
import {intervalo,suma,producto,sinCero,positivo,inverso,redondear,siguientePrecision,Refinar,type IntervaloReal} from "./intervalosReales";
import {argumentoRealEnIntervalos} from "./argumentoReal";
import {encerrarArcotangenteConRecursos,verificarEncierroArcotangente,type EncierroArcotangente} from "./cotasArcotangente";
import {encerrarSenoCosenoConRecursos,verificarEncierroSenoCoseno,type EncierroSenoCoseno} from "./cotasTrigonometrico";
import {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {type Algebraico} from "./algebraico";
import {encerrarNumeroAlgebraicoConRecursos,verificarEncierroNumeroAlgebraico,type EncierroNumeroAlgebraico,type PeticionNumeroAlgebraico} from "./cotasAlgebraico";
import {type Expresion} from "../nucleo/expresion";
import {type Racional,negado} from "../../math/racional";
// Public interval endpoints must never expose the mutable shared math constants.
const CERO:Racional=/* @__PURE__ */ Object.freeze({n:0n,d:1n});
const UNO:Racional=/* @__PURE__ */ Object.freeze({n:1n,d:1n});
import {RecursosExactos,FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {encerrarPiConRecursos,verificarEncierroPi,type EncierroPi} from "./cotasPi";
import {encerrarExponencialConRecursos,verificarEncierroExponencial,type EncierroExponencial} from "./cotasExponencial";
import {encerrarLogaritmoConRecursos,verificarEncierroLogaritmo,type EncierroLogaritmo} from "./cotasLogaritmo";

/** Final width <= 2^-absolute bits OR <= 2^-relative bits times a proved
 * lower bound for |value|. Supplying both selects the maximum tolerance.
 * A relative-only zero requires an exact singleton; overlap is not equality. */
export type PrecisionEvaluacionReal =
  | {readonly bitsAbsolutos:number;readonly bitsRelativos?:number}
  | {readonly bitsAbsolutos?:never;readonly bitsRelativos:number};
export interface SustitucionReal {readonly simbolo:string;readonly valor:Expresion}
export type PeticionEvaluacionReal = PrecisionEvaluacionReal & {
  readonly dominio:"real";
  readonly expresion:Expresion;
  /** Simultaneous substitution of free symbols by closed admitted real ASTs.
   * Only referenced values are evaluated, before any domain-sensitive folding. */
  readonly sustituciones?:readonly SustitucionReal[];
};
export type {IntervaloReal} from "./intervalosReales";
/** A source-bound tree. Only the independently checked primitive witnesses are
 * trusted; intermediate intervals are recomputed from the original request. */
export interface CertificadoEvaluacionReal extends IntervaloReal {
  readonly hijos:readonly CertificadoEvaluacionReal[];
  readonly exponenciales:readonly EncierroExponencial[];
  readonly logaritmos:readonly EncierroLogaritmo[];
  readonly algebraicos:readonly EncierroNumeroAlgebraico[];
  readonly trigonometricos:readonly EncierroSenoCoseno[];
  readonly arcotangentes:readonly EncierroArcotangente[];
  readonly pi?:EncierroPi;
}
export type EvaluacionReal = IntervaloReal & PrecisionEvaluacionReal & {
  readonly dominio:"real";
  readonly bitsTrabajo:number;
  readonly certificado:CertificadoEvaluacionReal;
};
type FuncionTrigonometrica="sin"|"cos"|"tan"|"cot"|"sec"|"csc";
type FuncionInversa="asin"|"acos"|"atan"|"acot"|"asec"|"acsc";
type FuncionHiperbolica="sinh"|"cosh"|"tanh"|"sech"|"csch"|"coth"|"asinh"|"acosh"|"atanh"|"acoth"|"asech"|"acsch";
type Nodo = {tipo:"racional";q:Racional}|{tipo:"intervalo";valor:IntervaloReal}|{tipo:"pi"}|{tipo:"algebraico";raiz:Algebraico}|
  {tipo:"raiz";h:Nodo;indice:number}|{tipo:"trig";h:Nodo;funcion:FuncionTrigonometrica}|
  {tipo:"inversa";h:Nodo;funcion:FuncionInversa}|{tipo:"hiperbolica";h:Nodo;funcion:FuncionHiperbolica}|
  {tipo:"suma"|"producto"|"exp"|"ln"|"log"|"abs"|"atan2";hs:Nodo[]}|
  {tipo:"potencia";h:Nodo;n:number};

const fuera=(motivo="AST fuera del fragmento real racional/algebraico/raíces/pi/exp/log/trigonometría/inversas/hiperbólicas/abs/potencias enteras"):never=>{
  throw new FalloProveedor("no-soportado",motivo);
};
const igual=(a:Racional,b:Racional):boolean=>a.n===b.n&&a.d===b.d;
const hijos=(n:Nodo):readonly Nodo[]=>n.tipo==="racional"||n.tipo==="intervalo"||n.tipo==="pi"||n.tipo==="algebraico"?[]:n.tipo==="potencia"||n.tipo==="raiz"||n.tipo==="trig"||n.tipo==="inversa"||n.tipo==="hiperbolica"?[n.h]:n.hs;

function potenciaRacional(q:Racional,n:number,r:RecursosExactos):Racional {
  let v=UNO,b=q,k=n;
  while(k){r.paso();if(k%2)v=r.producto(v,b);k=Math.floor(k/2);if(k)b=r.producto(b,b);}
  return v;
}
/** Recognize only proved rational multiples of pi from admitted defined
 * operands. A zero factor never erases a non-admitted/domain-bearing operand. */
function multiploPi(n:Nodo,r:RecursosExactos):Racional|undefined {
  r.paso();
  if(n.tipo==="pi")return UNO;
  if(n.tipo==="racional")return !n.q.n?CERO:undefined;
  if(n.tipo==="potencia"&&n.n===1)return multiploPi(n.h,r);
  if(n.tipo!=="suma"&&n.tipo!=="producto")return undefined;
  let q=n.tipo==="suma"?CERO:UNO,pi=0;
  for(const h of n.hs) {
    if(n.tipo==="producto"&&h.tipo==="racional")q=r.producto(q,h.q);
    else {
      const v=multiploPi(h,r);if(!v)return undefined;
      if(n.tipo==="suma")q=r.suma(q,v);else{q=r.producto(q,v);pi++;}
    }
  }
  return n.tipo==="suma"||pi===1?q:undefined;
}
function cuartoDeVuelta(h:Nodo,f:FuncionTrigonometrica,r:RecursosExactos):Racional|undefined {
  const q=multiploPi(h,r);if(!q)return undefined;
  const k=r.producto(q,r.racional(2n));if(k.d!==1n)return undefined;
  const i=Number((k.n%4n+4n)%4n),sn=r.racional(BigInt([0,1,0,-1][i])),cs=r.racional(BigInt([1,0,-1,0][i]));
  if(f==="sin")return sn;if(f==="cos")return cs;
  const den=f==="tan"||f==="sec"?cs:sn;
  if(!den.n)return fuera("función trigonométrica indefinida en un polo real exacto");
  return r.cociente(f==="tan"?sn:f==="cot"?cs:UNO,den);
}
/** Admission visits every operand before folding. In particular, neither 0*u
 * nor u^0 erases a domain failure in u. No floating literal or free variable is
 * converted into an exact input, and real noninteger powers are not guessed. */
function admitir(e:Expresion,r:RecursosExactos,c:{n:number},profundidad=1,sustituciones?:ReadonlyMap<string,Expresion>,variable?:{nombre:string;valor:IntervaloReal}):Nodo {
  r.paso();if(++c.n>r.p.nodos||profundidad>r.p.profundidad)r.limite("evaluación real: AST");
  r.reservar(1);
  if(!e||typeof e!=="object")throw new FalloProveedor("entrada-invalida","expresión real requerida");
  const hijo=(h:Expresion)=>admitir(h,r,c,profundidad+1,sustituciones,variable);
  const racional=(q:Racional):Nodo=>({tipo:"racional",q});
  if(e.clase==="simbolo") {
    if(e.nombre===variable?.nombre)return {tipo:"intervalo",valor:variable.valor};
    const valor=sustituciones?.get(e.nombre);
    if(!valor)return fuera("evaluación real: símbolo sin sustitución constante");
    // No environment is passed into a value: simultaneous, closed substitutions
    // cannot recurse through each other. Expanded occurrences and their combined
    // depth consume the original shared AST budget, even for a shared DAG.
    return admitir(valor,r,c,profundidad+1);
  }
  if(e.clase==="literal"&&e.numero.clase==="racional")return racional(r.entrada(e.numero.valor));
  if(e.clase==="literal"&&e.numero.clase==="algebraico") {
    // Validate bounded canonical source before structural cache lookup. Unique
    // selected-root isolation is checked independently by the leaf provider.
    const p=new PolinomiosExactos(r),a=r.entrada(e.numero.valor.a),b=r.entrada(e.numero.valor.b);
    const polinomio=p.entrada(e.numero.valor.polinomio);
    if(polinomio.length<2||r.comparar(a,b)>=0)throw new FalloProveedor("entrada-invalida","literal algebraico: intervalo original");
    return {tipo:"algebraico",raiz:{polinomio,a,b}};
  }
  if(e.clase==="constante") {
    if(e.nombre==="pi")return {tipo:"pi"};
    if(e.nombre==="phi") {
      r.reservar(6);r.grado(2);
      return {tipo:"producto",hs:[racional(r.racional(1n,2n)),{tipo:"suma",hs:[racional(UNO),
        {tipo:"raiz",h:racional(r.racional(5n)),indice:2}]}]};
    }
    if(e.nombre==="e"){r.reservar(2);return {tipo:"exp",hs:[racional(UNO)]};}
    if(e.nombre==="tau"){r.reservar(3);return {tipo:"producto",hs:[racional(r.racional(2n)),{tipo:"pi"}]};}
  }
  if(e.clase==="suma"||e.clase==="producto") {
    const originales=e.clase==="suma"?e.sumandos:e.factores;
    if(originales.length>r.p.nodos-c.n)r.limite("evaluación real: hijos");
    r.reservar(originales.length);const hs=originales.map(hijo);
    if(hs.every(h=>h.tipo==="racional")) {
      let q=e.clase==="suma"?CERO:UNO;
      for(const h of hs)if(h.tipo==="racional")q=e.clase==="suma"?r.suma(q,h.q):r.producto(q,h.q);
      return racional(q);
    }
    return {tipo:e.clase,hs};
  }
  if(e.clase==="aplicacion") {
    if(e.funcion==="atan2"&&e.args.length===2)return {tipo:"atan2",hs:e.args.map(hijo)};
    if(["sin","cos","tan","cot","sec","csc"].includes(e.funcion)&&e.args.length===1) {
      const h=hijo(e.args[0]),funcion=e.funcion as FuncionTrigonometrica,q=cuartoDeVuelta(h,funcion,r);
      return q?racional(q):{tipo:"trig",h,funcion};
    }
    if(["asin","acos","atan","acot","asec","acsc"].includes(e.funcion)&&e.args.length===1)
      return {tipo:"inversa",h:hijo(e.args[0]),funcion:e.funcion as FuncionInversa};
    if(["sinh","cosh","tanh","sech","csch","coth","asinh","acosh","atanh","acoth","asech","acsch"].includes(e.funcion)&&e.args.length===1)
      return {tipo:"hiperbolica",h:hijo(e.args[0]),funcion:e.funcion as FuncionHiperbolica};
    if((e.funcion==="sqrt"||e.funcion==="cbrt")&&e.args.length===1) {
      const h=hijo(e.args[0]),indice=e.funcion==="sqrt"?2:3;r.grado(indice);
      return {tipo:"raiz",h,indice};
    }
    if(e.funcion==="nthRoot"&&e.args.length===2) {
      const h=hijo(e.args[0]),k=hijo(e.args[1]);
      if(k.tipo!=="racional"||k.q.d!==1n||k.q.n<1n||k.q.n>128n)return fuera("raíz real: índice entero positivo 1..128 requerido");
      const indice=Number(k.q.n);r.grado(indice);return {tipo:"raiz",h,indice};
    }
    if((e.funcion==="exp"||e.funcion==="abs")&&e.args.length===1)return {tipo:e.funcion,hs:[hijo(e.args[0])]};
    if(e.funcion==="log"&&e.args.length===2) {
      const argumento=hijo(e.args[0]),base=e.args[1];
      if(base.clase==="constante"&&base.nombre==="e")return {tipo:"ln",hs:[argumento]};
      return {tipo:"log",hs:[argumento,hijo(base)]};
    }
  }
  if(e.clase==="potencia") {
    // e^u has an unambiguous real branch for every admitted real u.
    if(e.base.clase==="constante"&&e.base.nombre==="e")return {tipo:"exp",hs:[hijo(e.exponente)]};
    const h=hijo(e.base),ex=hijo(e.exponente);
    if(ex.tipo!=="racional"||ex.q.d!==1n||ex.q.n< -4096n||ex.q.n>4096n)return fuera("potencia real: exponente entero -4096..4096 requerido");
    const n=Number(ex.q.n);
    if(h.tipo==="racional") {
      if(!h.q.n&&n<=0)return fuera("potencia real indefinida en cero");
      const q=potenciaRacional(h.q,Math.abs(n),r);
      return racional(n<0?r.cociente(UNO,q):q);
    }
    return {tipo:"potencia",h,n};
  }
  return fuera();
}
interface Oraculo {
  pi():IntervaloReal;
  exp(q:Racional):IntervaloReal;
  ln(q:Racional):IntervaloReal;
  algebraico(p:PeticionNumeroAlgebraico):IntervaloReal;
  trig(q:Racional):EncierroSenoCoseno;
  atan(q:Racional):IntervaloReal;
}
/** Restrict the whole input enclosure before using endpoint monotonicity.
 * An enclosure crossing a branch boundary triggers refinement, never clipping. */
function enUnidad(h:IntervaloReal,abierto:boolean,r:RecursosExactos):void {
  const a=r.comparar(h.inferior,negado(UNO)),b=r.comparar(h.superior,UNO);
  if((abierto?r.comparar(h.superior,negado(UNO))<=0:r.comparar(h.superior,negado(UNO))<0)||
    (abierto?r.comparar(h.inferior,UNO)>=0:r.comparar(h.inferior,UNO)>0))return fuera("inversa real: argumento fuera del dominio");
  if(abierto?a<=0||b>=0:a<0||b>0)throw new Refinar();
}
function inversaReal(f:FuncionInversa,h:IntervaloReal,bits:number,r:RecursosExactos,o:Oraculo):IntervaloReal {
  const rnd=(a:IntervaloReal)=>redondear(a,bits+32,r),dos=intervalo(r.racional(2n)),uno=intervalo(UNO);
  const menos=(a:IntervaloReal):IntervaloReal=>({inferior:negado(a.superior),superior:negado(a.inferior)});
  const creciente=(a:IntervaloReal,fn:(q:Racional)=>IntervaloReal):IntervaloReal=>{
    const lo=fn(a.inferior),hi=igual(a.inferior,a.superior)?lo:fn(a.superior);
    return {inferior:lo.inferior,superior:hi.superior};
  };
  const arcoSeno=(q:Racional):IntervaloReal=>{
    // Half-angle form is continuous at both closed endpoints: no division by
    // sqrt(1-x^2), and the principal square root fixes the real branch.
    const rad=r.suma(UNO,negado(r.producto(q,q))),raiz=o.algebraico({tipo:"radical",radicando:rad,indice:2});
    const t=rnd(producto(intervalo(q),inverso(rnd(suma(uno,raiz,r)),r),r));
    return rnd(producto(dos,creciente(t,q=>o.atan(q)),r));
  };
  if(f==="asec"||f==="acsc")h=rnd(inverso(h,r));
  if(f!=="atan"&&f!=="acot")enUnidad(h,false,r);
  const v=creciente(h,f==="atan"||f==="acot"?q=>o.atan(q):arcoSeno);
  if(f!=="acos"&&f!=="acot"&&f!=="asec")return rnd(v);
  const mitadPi=rnd(producto(o.pi(),intervalo(r.racional(1n,2n)),r));
  return rnd(suma(mitadPi,menos(v),r));
}
function hiperbolicaReal(f:FuncionHiperbolica,h:IntervaloReal,bits:number,r:RecursosExactos,o:Oraculo):IntervaloReal {
  // The inverse interval reverses its endpoints on each proved nonzero
  // component. The existing principal function then checks its full real
  // domain; no floating reciprocal or discarded original operand is used.
  if(f==="acoth"||f==="asech"||f==="acsch")return hiperbolicaReal(f==="acoth"?"atanh":f==="asech"?"acosh":"asinh",inverso(h,r),bits,r,o);
  if(f==="csch"||f==="coth")sinCero(h);
  if(f==="atanh")enUnidad(h,true,r);
  if(f==="acosh") {
    if(r.comparar(h.superior,UNO)<0)return fuera("acosh real requiere argumento >=1");
    if(r.comparar(h.inferior,UNO)<0)throw new Refinar();
  }
  const rnd=(a:IntervaloReal)=>redondear(a,bits+32,r),uno=intervalo(UNO),dos=intervalo(r.racional(2n)),mitad=intervalo(r.racional(1n,2n));
  const menos=(a:IntervaloReal):IntervaloReal=>({inferior:negado(a.superior),superior:negado(a.inferior)});
  const por=(a:IntervaloReal,b:IntervaloReal)=>rnd(producto(a,b,r));
  const mas=(a:IntervaloReal,b:IntervaloReal)=>rnd(suma(a,b,r));
  const log=(a:IntervaloReal):IntervaloReal=>{
    positivo(a);const lo=o.ln(a.inferior),hi=igual(a.inferior,a.superior)?lo:o.ln(a.superior);
    return rnd({inferior:lo.inferior,superior:hi.superior});
  };
  const punto=(q:Racional):IntervaloReal=>{
    r.paso();const negativo=q.n<0n,a=negativo?negado(q):q;
    if(!q.n)return intervalo(f==="cosh"||f==="sech"?UNO:CERO);
    if(f==="acosh"&&igual(q,UNO))return intervalo(CERO);
    if(f==="atanh")return por(log(intervalo(r.cociente(r.suma(UNO,q),r.suma(UNO,negado(q))))),mitad);
    if(f==="asinh"||f==="acosh") {
      const x=f==="asinh"?a:q,rad=r.suma(r.producto(x,x),f==="asinh"?UNO:negado(UNO));
      const raiz=o.algebraico({tipo:"radical",radicando:rad,indice:2}),v=log(mas(intervalo(x),raiz));
      return f==="asinh"&&negativo?menos(v):v;
    }
    if(f==="sinh"||f==="cosh") {
      const ex=o.exp(a),inv=rnd(inverso(ex,r));
      const v=por(mas(ex,f==="sinh"?menos(inv):inv),mitad);
      return f==="sinh"&&negativo?menos(v):v;
    }
    // exp(-|x|) avoids exponential growth for the bounded tanh/sech and
    // reciprocal coth/csch. These remain defined only on their real domains.
    const u=o.exp(negado(a)),v=por(u,u),den=mas(uno,v),num=mas(uno,menos(v));
    let valor=f==="tanh"?por(num,inverso(den,r)):f==="sech"?por(por(dos,u),inverso(den,r)):
      f==="coth"?por(den,inverso(num,r)):por(por(dos,u),inverso(num,r));
    if(f!=="sech"&&negativo)valor=menos(valor);return valor;
  };
  const a=punto(h.inferior),b=igual(h.inferior,h.superior)?a:punto(h.superior);
  if(f==="cosh"||f==="sech") {
    const cruza=h.inferior.n<=0n&&h.superior.n>=0n;
    return rnd({inferior:cruza&&f==="cosh"?UNO:r.comparar(a.inferior,b.inferior)<0?a.inferior:b.inferior,
      superior:cruza&&f==="sech"?UNO:r.comparar(a.superior,b.superior)>0?a.superior:b.superior});
  }
  return rnd(f==="coth"||f==="csch"?{inferior:b.inferior,superior:a.superior}:{inferior:a.inferior,superior:b.superior});
}
/** Pure interval transfer rules, shared arithmetic rather than shared evidence.
 * The checker supplies independently checked witnesses, never a generator. */
function operar(n:Nodo,hs:readonly IntervaloReal[],bits:number,r:RecursosExactos,o:Oraculo):IntervaloReal {
  r.paso();let v:IntervaloReal;
  if(n.tipo==="racional")return intervalo(n.q);
  if(n.tipo==="intervalo")return n.valor;
  if(n.tipo==="pi")return o.pi();
  if(n.tipo==="algebraico")return o.algebraico({tipo:"aislada",raiz:n.raiz});
  if(n.tipo==="inversa")return inversaReal(n.funcion,hs[0],bits,r,o);
  if(n.tipo==="hiperbolica")return hiperbolicaReal(n.funcion,hs[0],bits,r,o);
  if(n.tipo==="atan2")return argumentoRealEnIntervalos(hs[0],hs[1],bits,r,o);
  if(n.tipo==="trig") {
    const h=hs[0],dos=r.racional(2n),m=r.cociente(r.suma(h.inferior,h.superior),dos);
    const radio=r.cociente(r.suma(h.superior,negado(h.inferior)),dos),testigo=o.trig(m);
    // Both derivatives have absolute value <=1 on all real inputs. Midpoint
    // enclosure plus radius is valid across every stationary point and period.
    const ampliar=(q:IntervaloReal):IntervaloReal=>{
      const a=r.suma(q.inferior,negado(radio)),b=r.suma(q.superior,radio);
      return {inferior:r.comparar(a,negado(UNO))<0?negado(UNO):a,superior:r.comparar(b,UNO)>0?UNO:b};
    };
    const sn=ampliar(testigo.seno),cs=ampliar(testigo.coseno);
    v=n.funcion==="sin"?sn:n.funcion==="cos"?cs:n.funcion==="tan"?producto(sn,inverso(cs,r),r):
      n.funcion==="cot"?producto(cs,inverso(sn,r),r):n.funcion==="sec"?inverso(cs,r):inverso(sn,r);
    return redondear(v,bits+32,r);
  }
  if(n.tipo==="raiz") {
    const h=hs[0];
    if(n.indice%2===0) {
      if(h.superior.n<0n)return fuera("raíz par real requiere radicando no negativo");
      if(h.inferior.n<0n)throw new Refinar();
    }
    const a=o.algebraico({tipo:"radical",radicando:h.inferior,indice:n.indice});
    const b=igual(h.inferior,h.superior)?a:o.algebraico({tipo:"radical",radicando:h.superior,indice:n.indice});
    return redondear({inferior:a.inferior,superior:b.superior},bits+32,r);
  }
  if(n.tipo==="suma"||n.tipo==="producto") {
    v=intervalo(n.tipo==="suma"?CERO:UNO);
    for(const h of hs)v=redondear(n.tipo==="suma"?suma(v,h,r):producto(v,h,r),bits+32,r);
  }else if(n.tipo==="potencia") {
    const h=hs[0],k=Math.abs(n.n);
    if(n.n<=0)sinCero(h);
    if(!k)v=intervalo(UNO);
    else {
      const a=potenciaRacional(h.inferior,k,r),b=potenciaRacional(h.superior,k,r);
      v=k%2?{inferior:a,superior:b}:h.inferior.n<=0n&&h.superior.n>=0n?
        {inferior:CERO,superior:r.comparar(a,b)>0?a:b}:
        r.comparar(a,b)<=0?{inferior:a,superior:b}:{inferior:b,superior:a};
      if(n.n<0)v=inverso(v,r);
    }
  }else if(n.tipo==="abs") {
    const h=hs[0];
    v=h.inferior.n>=0n?h:h.superior.n<=0n?{inferior:negado(h.superior),superior:negado(h.inferior)}:
      {inferior:CERO,superior:r.comparar(negado(h.inferior),h.superior)>0?negado(h.inferior):h.superior};
  }else {
    const evaluar=(h:IntervaloReal,tipo:"exp"|"ln"):IntervaloReal=>{
      if(tipo==="ln")positivo(h);
      const a=o[tipo](h.inferior),b=igual(h.inferior,h.superior)?a:o[tipo](h.superior);
      return {inferior:a.inferior,superior:b.superior}; // both functions are strictly increasing
    };
    if(n.tipo==="exp")v=evaluar(hs[0],"exp");
    else if(n.tipo==="ln")v=evaluar(hs[0],"ln");
    else {
      const base=hs[1];positivo(base);
      if(r.comparar(base.inferior,UNO)<=0&&r.comparar(base.superior,UNO)>=0) {
        if(igual(base.inferior,UNO)&&igual(base.superior,UNO))return fuera("base de logaritmo igual a uno");
        throw new Refinar();
      }
      v=producto(evaluar(hs[0],"ln"),inverso(evaluar(base,"ln"),r),r);
    }
  }
  return redondear(v,bits+32,r);
}
function generar(n:Nodo,bits:number,r:RecursosExactos):CertificadoEvaluacionReal {
  r.paso();const ns=hijos(n);r.reservar(ns.length+8);
  const hs=ns.map(h=>generar(h,bits,r)),exponenciales:EncierroExponencial[]=[],logaritmos:EncierroLogaritmo[]=[],algebraicos:EncierroNumeroAlgebraico[]=[],trigonometricos:EncierroSenoCoseno[]=[],arcotangentes:EncierroArcotangente[]=[];
  let pi:EncierroPi|undefined;
  const v=operar(n,hs,bits,r,{
    pi:()=>pi=encerrarPiConRecursos(bits,r),
    atan:q=>{const v=encerrarArcotangenteConRecursos(q,bits,r);r.reservar(1);arcotangentes.push(v);return v;},
    trig:q=>{const v=encerrarSenoCosenoConRecursos(q,bits,r);r.reservar(1);trigonometricos.push(v);return v;},
    algebraico:p=>{const v=encerrarNumeroAlgebraicoConRecursos(p,bits,r);r.reservar(1);algebraicos.push(v);return v;},
    exp:q=>{const v=encerrarExponencialConRecursos(q,bits,r);r.reservar(1);exponenciales.push(v);return v;},
    ln:q=>{const v=encerrarLogaritmoConRecursos(q,bits,r);r.reservar(1);logaritmos.push(v);return v;},
  });
  return {...v,hijos:hs,exponenciales,logaritmos,algebraicos,trigonometricos,arcotangentes,...(pi?{pi}:{})};
}
/** Independent tree replay: binds every leaf to the supplied source and every
 * transcendental witness to the exact rational endpoint being evaluated. */
function verificarNodo(n:Nodo,c:CertificadoEvaluacionReal,bits:number,r:RecursosExactos):boolean {
  r.paso();const ns=hijos(n);
  if(!c||!esLista(c.hijos)||!esLista(c.exponenciales)||!esLista(c.logaritmos)||!esLista(c.algebraicos)||!esLista(c.trigonometricos)||!esLista(c.arcotangentes)||
    c.hijos.length!==ns.length||c.exponenciales.length>2||c.logaritmos.length>4||c.algebraicos.length>2||c.trigonometricos.length>1||c.arcotangentes.length>4)return false;
  r.reservar(ns.length+8);
  const lo=r.entrada(c.inferior),hi=r.entrada(c.superior);
  if(r.comparar(lo,hi)>0)return false;
  for(let i=0;i<ns.length;i++)if(!verificarNodo(ns[i],c.hijos[i],bits,r))return false;
  let ne=0,nl=0,np=0,na=0,nt=0,nat=0;
  const invalidar=():never=>{
    // A boolean leaf verifier may have exhausted the shared session. Preserve
    // that sticky failure before diagnosing an untrusted certificate.
    r.paso(0);throw new FalloProveedor("entrada-invalida","testigo numérico incorrecto");
  };
  const v=operar(n,c.hijos,bits,r,{
    atan:q=>{const v=c.arcotangentes[nat++];if(!v||v.bitsAbsolutos!==bits||!verificarEncierroArcotangente(q,v,{recursos:r}))return invalidar();return v;},
    trig:q=>{const v=c.trigonometricos[nt++];if(!v||v.bitsAbsolutos!==bits||!verificarEncierroSenoCoseno(q,v,{recursos:r}))return invalidar();return v;},
    algebraico:p=>{const v=c.algebraicos[na++];if(!v||v.bitsAbsolutos!==bits||!verificarEncierroNumeroAlgebraico(p,v,{recursos:r}))return invalidar();return v;},
    pi:()=>{np++;if(!c.pi||c.pi.bitsAbsolutos!==bits||!verificarEncierroPi(c.pi,{recursos:r}))return invalidar();return c.pi;},
    exp:q=>{const v=c.exponenciales[ne++];if(!v||v.bitsAbsolutos!==bits||!verificarEncierroExponencial(q,v,{recursos:r}))return invalidar();return v;},
    ln:q=>{const v=c.logaritmos[nl++];if(!v||v.bitsAbsolutos!==bits||!verificarEncierroLogaritmo(q,v,{recursos:r}))return invalidar();return v;},
  });
  return nat===c.arcotangentes.length&&nt===c.trigonometricos.length&&na===c.algebraicos.length&&ne===c.exponenciales.length&&nl===c.logaritmos.length&&np===(c.pi?1:0)&&
    r.comparar(lo,v.inferior)<=0&&r.comparar(hi,v.superior)>=0;
}
function peticionValida(p:PeticionEvaluacionReal):void {
  if(!p||p.dominio!=="real"||(p.bitsAbsolutos===undefined&&p.bitsRelativos===undefined)||
    [p.bitsAbsolutos,p.bitsRelativos].some(b=>b!==undefined&&(!Number.isSafeInteger(b)||b<1||b>1024)))
    throw new FalloProveedor("entrada-invalida","dominio real y precisión absoluta o relativa binaria 1..1024 requeridos");
}
function preparar(p:PeticionEvaluacionReal,r:RecursosExactos):Nodo {
  const valores=p.sustituciones===undefined?[]:p.sustituciones;
  if(!esLista(valores))throw new FalloProveedor("entrada-invalida","sustituciones: lista requerida");
  if(valores.length>r.p.nodos)r.limite("evaluación real: sustituciones");
  const mapa=new Map<string,Expresion>();r.reservar(valores.length);
  for(const v of valores) {
    r.paso();
    if(!v||typeof v.simbolo!=="string"||v.simbolo.length>128||!/^[_\p{L}][_\p{L}\p{N}]*$/u.test(v.simbolo)||
      ["pi","e","tau","phi"].includes(v.simbolo)||mapa.has(v.simbolo)||!v.valor||typeof v.valor!=="object")
      throw new FalloProveedor("entrada-invalida","sustitución inválida, duplicada o de una constante reservada");
    r.reservar(v.simbolo.length);mapa.set(v.simbolo,v.valor);
  }
  return admitir(p.expresion,r,{n:0},1,mapa);
}
function precisionDe(p:PeticionEvaluacionReal):PrecisionEvaluacionReal {
  return p.bitsAbsolutos===undefined?{bitsRelativos:p.bitsRelativos}:
    {bitsAbsolutos:p.bitsAbsolutos,...(p.bitsRelativos===undefined?{}:{bitsRelativos:p.bitsRelativos})};
}
function magnitudMinima(v:IntervaloReal):Racional {
  return v.inferior.n>0n?v.inferior:v.superior.n<0n?negado(v.superior):CERO;
}
/** Exact integer cross-products prove the final requested width. Relative
 * accuracy uses min |x| on the whole enclosure, never a floating midpoint. */
function cumplePrecision(p:PeticionEvaluacionReal,v:IntervaloReal,r:RecursosExactos):boolean {
  if(igual(v.inferior,v.superior)){r.paso();return true;}
  if(r.comparar(v.inferior,v.superior)>0)return false;
  const ancho=r.suma(v.superior,negado(v.inferior));
  if(!ancho.n)return true;
  if(p.bitsAbsolutos!==undefined) {
    r.comprobarBits(p.bitsAbsolutos+1);
    if(r.multiplicarEnteros(ancho.n,1n<<BigInt(p.bitsAbsolutos))<=ancho.d)return true;
  }
  if(p.bitsRelativos!==undefined) {
    const m=magnitudMinima(v);if(!m.n)return false;r.comprobarBits(p.bitsRelativos+1);
    const a=r.multiplicarEnteros(r.multiplicarEnteros(ancho.n,m.d),1n<<BigInt(p.bitsRelativos));
    return a<=r.multiplicarEnteros(m.n,ancho.d);
  }
  return false;
}
function verificarConRecursos(p:PeticionEvaluacionReal,v:EvaluacionReal,r:RecursosExactos):boolean {
  peticionValida(p);
  if(!v||v.dominio!=="real"||v.bitsAbsolutos!==p.bitsAbsolutos||v.bitsRelativos!==p.bitsRelativos||!Number.isSafeInteger(v.bitsTrabajo)||
    v.bitsTrabajo<Math.max(p.bitsAbsolutos??1,p.bitsRelativos??1)||v.bitsTrabajo>2048)return false;
  const n=preparar(p,r);
  if(!verificarNodo(n,v.certificado,v.bitsTrabajo,r))return false;
  const lo=r.entrada(v.inferior),hi=r.entrada(v.superior);
  return r.comparar(lo,v.certificado.inferior)<=0&&r.comparar(hi,v.certificado.superior)>=0&&
    cumplePrecision(p,{inferior:lo,superior:hi},r);
}
export function encerrarExpresionRealConRecursos(p:PeticionEvaluacionReal,r:RecursosExactos):EvaluacionReal {
  peticionValida(p);const n=preparar(p,r);
  let bits=Math.max(p.bitsAbsolutos??1,p.bitsRelativos??1)+16;
  for(;;) {
    let siguiente=Math.min(2048,Math.max(bits+16,bits*2));
    try {
      const c=generar(n,bits,r);
      if(cumplePrecision(p,c,r)) {
        const v:EvaluacionReal={dominio:"real",...precisionDe(p),bitsTrabajo:bits,
          inferior:c.inferior,superior:c.superior,certificado:c};
        if(!verificarConRecursos(p,v,r)) {
          r.paso(0);throw new Error("evaluación real: certificado generado rechazado");
        }
        return v;
      }
      siguiente=siguientePrecision(bits,p,[c],r);
    }catch(error){if(!(error instanceof Refinar))throw error;}
    if(bits===2048)r.limite("evaluación real: precisión o dominio sin resolver tras refinamiento");
    bits=siguiente;
  }
}
/** Exact rational enclosure of a real AST under closed simultaneous substitutions. No decimal approximation,
 * quadrature estimate or overlap-based equality is returned as a proof. */
export function encerrarExpresionReal(p:PeticionEvaluacionReal,opciones:OpcionesExactas={}):ResultadoExacto<EvaluacionReal> {
  return conRecursos(opciones,q=>encerrarExpresionRealConRecursos(p,q.r));
}
export function verificarEvaluacionReal(p:PeticionEvaluacionReal,v:EvaluacionReal,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,q=>{
    try{return verificarConRecursos(p,v,q.r);}catch(error){if(error instanceof Refinar)return false;throw error;}
  });
  return r.estado==="calculado"&&r.valor;
}
/** A separate range contract: bitsTrabajo bounds primitive rounding, not the
 * width of f(I). A nondegenerate input range never becomes a closed value or
 * an exact equality. All occurrences share the same quantified real variable. */
export interface PeticionIntervaloReal {
  readonly dominio:"real";
  readonly expresion:Expresion;
  readonly variable:string;
  readonly intervalo:IntervaloReal;
  readonly bitsTrabajo:number;
}
export interface EvaluacionIntervaloReal extends IntervaloReal {
  readonly dominio:"real";
  readonly alcance:"rango-en-intervalo-cerrado";
  readonly bitsTrabajo:number;
  readonly certificado:CertificadoEvaluacionReal;
}
function prepararIntervalo(p:PeticionIntervaloReal,r:RecursosExactos):Nodo {
  if(!p||p.dominio!=="real"||typeof p.variable!=="string"||p.variable.length>128||
    !/^[_\p{L}][_\p{L}\p{N}]*$/u.test(p.variable)||["pi","e","tau","phi","i"].includes(p.variable)||
    !Number.isSafeInteger(p.bitsTrabajo)||p.bitsTrabajo<1||p.bitsTrabajo>2048||!p.intervalo)
    throw new FalloProveedor("entrada-invalida","rango real: variable, intervalo cerrado y bits de trabajo 1..2048 requeridos");
  const inferior=r.entrada(p.intervalo.inferior),superior=r.entrada(p.intervalo.superior);
  if(r.comparar(inferior,superior)>0)throw new FalloProveedor("entrada-invalida","rango real: intervalo invertido");
  return admitir(p.expresion,r,{n:0},1,undefined,{nombre:p.variable,valor:{inferior,superior}});
}
function verificarIntervalo(p:PeticionIntervaloReal,v:EvaluacionIntervaloReal,r:RecursosExactos):boolean {
  const n=prepararIntervalo(p,r);
  if(!v||v.dominio!=="real"||v.alcance!=="rango-en-intervalo-cerrado"||v.bitsTrabajo!==p.bitsTrabajo||
    !verificarNodo(n,v.certificado,p.bitsTrabajo,r))return false;
  const lo=r.entrada(v.inferior),hi=r.entrada(v.superior);
  return r.comparar(lo,v.certificado.inferior)<=0&&r.comparar(hi,v.certificado.superior)>=0;
}
/** Internal static admission only. Unsupported syntax/free parameters must not
 * become a subdivision of apparently unresolved domain cells. No value or
 * definedness claim follows from this structural check. */
export function admitirRangoRealConRecursos(p:PeticionIntervaloReal,r:RecursosExactos):void {
  prepararIntervalo(p,r);
}
/** Internal candidate construction for a larger proof. The owning root
 * provider must replay every published witness before returning or caching.
 * Public range requests always use encerrarEnIntervaloRealConRecursos below. */
export function construirRangoRealConRecursos(p:PeticionIntervaloReal,r:RecursosExactos):EvaluacionIntervaloReal {
  const n=prepararIntervalo(p,r);
  try {
    const certificado=generar(n,p.bitsTrabajo,r),v:EvaluacionIntervaloReal={
      dominio:"real",alcance:"rango-en-intervalo-cerrado",bitsTrabajo:p.bitsTrabajo,
      inferior:certificado.inferior,superior:certificado.superior,certificado,
    };
    return v;
  }catch(e){if(e instanceof Refinar)throw new FalloProveedor("no-soportado","rango real: dominio o corte sin demostrar en todo el intervalo");throw e;}
}
export function encerrarEnIntervaloRealConRecursos(p:PeticionIntervaloReal,r:RecursosExactos):EvaluacionIntervaloReal {
  const v=construirRangoRealConRecursos(p,r);
  if(!verificarIntervalo(p,v,r)){r.paso(0);throw new Error("rango real: certificado generado rechazado");}
  return v;
}
export function encerrarEnIntervaloReal(p:PeticionIntervaloReal,opciones:OpcionesExactas={}):ResultadoExacto<EvaluacionIntervaloReal> {
  return conRecursos(opciones,q=>encerrarEnIntervaloRealConRecursos(p,q.r));
}
export function verificarEvaluacionIntervaloReal(p:PeticionIntervaloReal,v:EvaluacionIntervaloReal,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,q=>{try{return verificarIntervalo(p,v,q.r);}catch(e){if(e instanceof Refinar)return false;throw e;}});
  return r.estado==="calculado"&&r.valor;
}
// Private bounded cache of mathematical evidence for repeated production sign
// queries. No externally supplied certificate is ever inserted. Keys describe
// the admitted source structurally (not by AST hash); values are frozen copies
// of independently verified bounds. Public evaluation still replays its tree.
const cotasComparacion=new Map<string,IntervaloReal>();
/** Closed real sums/products are commutative even when their interval evaluation
 * uses a different arithmetic order. Keep every operand in the key: no
 * cancellation or domain-bearing factor is dropped. Public proofs still replay
 * the original ordered tree; this canonical key is private to sign bounds. */
function claveCompuesta(tipo:string,hs:readonly Nodo[],r:RecursosExactos):string {
  const claves=hs.map(h=>claveNodo(h,r));
  if(tipo==="suma"||tipo==="producto")claves.sort((a,b)=>{r.paso();return a<b?-1:a>b?1:0;});
  return `${tipo}(${claves.join(",")})`;
}
function claveNodo(n:Nodo,r:RecursosExactos):string {
  r.paso();
  const clave=n.tipo==="racional"?`q(${n.q.n}/${n.q.d})`:n.tipo==="pi"?"pi":
    n.tipo==="intervalo"?`I(${n.valor.inferior.n}/${n.valor.inferior.d},${n.valor.superior.n}/${n.valor.superior.d})`:
    n.tipo==="algebraico"?`a[${n.raiz.polinomio.map(q=>`${q.n}/${q.d}`).join(",")}](${n.raiz.a.n}/${n.raiz.a.d},${n.raiz.b.n}/${n.raiz.b.d})`:
    n.tipo==="trig"||n.tipo==="inversa"||n.tipo==="hiperbolica"?`${n.tipo}[${n.funcion}](${claveNodo(n.h,r)})`:
    n.tipo==="raiz"?`r[${n.indice}](${claveNodo(n.h,r)})`:
    n.tipo==="potencia"?`p[${n.n}](${claveNodo(n.h,r)})`:
    claveCompuesta(n.tipo,n.hs,r);
  r.reservar(clave.length);return clave;
}
function acotarComparacion(n:Nodo,clave:string,bits:number,r:RecursosExactos):IntervaloReal {
  r.paso();const id=clave+"@"+bits,previo=cotasComparacion.get(id);
  if(previo) {
    // Cached evidence is independent of this session's budget, but admission,
    // canonical source/endpoints, cancellation and clock remain checked now.
    r.reservar(2);r.entrada(previo.inferior);r.entrada(previo.superior);r.paso();return previo;
  }
  const v=generar(n,bits,r);
  if(!verificarNodo(n,v,bits,r)){r.paso(0);throw new Error("comparación real: certificado generado rechazado");}
  const c=Object.freeze({inferior:Object.freeze({...v.inferior}),superior:Object.freeze({...v.superior})});
  r.reservar(2);r.paso();
  if(cotasComparacion.size>=32)cotasComparacion.delete(cotasComparacion.keys().next().value!);
  cotasComparacion.set(id,c);return c;
}
/** Isolate one affine natural logarithm using exact rational arithmetic. Every
 * remaining operand is still admitted and evaluated; a zero coefficient never
 * suppresses a domain hole. This is an optimization of the same real comparison,
 * not a numerical equality test or a change of branch. */
function unariaAfin(n:Nodo,r:RecursosExactos,funcion:"ln"|"atan"): {argumento:Nodo;coef:Racional;offset:Racional}|undefined {
  r.paso();
  if(funcion==="ln"&&n.tipo==="ln")return {argumento:n.hs[0],coef:UNO,offset:CERO};
  if(funcion==="atan"&&n.tipo==="inversa"&&n.funcion==="atan")return {argumento:n.h,coef:UNO,offset:CERO};
  if(n.tipo!=="suma"&&n.tipo!=="producto")return undefined;
  let q=n.tipo==="suma"?CERO:UNO,h:Nodo|undefined;
  for(const v of n.hs) {
    if(v.tipo==="racional")q=n.tipo==="suma"?r.suma(q,v.q):r.producto(q,v.q);
    else {if(h)return undefined;h=v;}
  }
  if(!h)return undefined;const f=unariaAfin(h,r,funcion);if(!f)return undefined;
  if(n.tipo==="suma")return {...f,offset:r.suma(f.offset,q)};
  if(!q.n)return undefined;
  return {...f,coef:r.producto(f.coef,q),offset:r.producto(f.offset,q)};
}
function prepararComparacion(x:Nodo,y:Nodo,r:RecursosExactos):{x:Nodo;y:Nodo;positivo?:Nodo;signo:number} {
  const f=y.tipo==="racional"?unariaAfin(x,r,"ln"):undefined;
  const g=x.tipo==="racional"?unariaAfin(y,r,"ln"):undefined;
  const l=f??g,q=f&&y.tipo==="racional"?y.q:g&&x.tipo==="racional"?x.q:undefined;
  if(!l||!q||!l.coef.n)return prepararComparacionAtan(x,y,r);
  const t=r.cociente(r.suma(q,negado(l.offset)),l.coef);
  // This optimization must not replace a cheap ln enclosure with an enormous
  // exponential. Keep the original path outside a small auxiliary range, even
  // though the primitive itself admits larger endpoints under wider budgets.
  if(r.comparar(t,r.racional(8n))>0||r.comparar(t,r.racional(-8n))<0)return {x,y,signo:1};
  const ex:Nodo={tipo:"exp",hs:[{tipo:"racional",q:t}]};r.reservar(3);
  return f?{x:l.argumento,y:ex,positivo:l.argumento,signo:l.coef.n<0n?-1:1}:
    {x:ex,y:l.argumento,positivo:l.argumento,signo:l.coef.n<0n?-1:1};
}
/** Strict monotonicity of principal real atan: atan(u) compared with t is
 * equivalent to u compared with tan(t) when t is in (-pi/2,pi/2). Admit only
 * the proved smaller rational interval [-1,1] (1 < pi/2). Both transformed
 * operands retain independent range proofs; u's original definedness remains
 * mandatory. This avoids two expensive atan endpoint proofs on a cold path. */
function prepararComparacionAtan(x:Nodo,y:Nodo,r:RecursosExactos):{x:Nodo;y:Nodo;signo:number} {
  const f=y.tipo==="racional"?unariaAfin(x,r,"atan"):undefined,g=x.tipo==="racional"?unariaAfin(y,r,"atan"):undefined;
  const l=f??g,q=f&&y.tipo==="racional"?y.q:g&&x.tipo==="racional"?x.q:undefined;
  if(!l||!q||!l.coef.n)return {x,y,signo:1};
  const t=r.cociente(r.suma(q,negado(l.offset)),l.coef);
  if(r.comparar(t,UNO)>0||r.comparar(t,negado(UNO))<0)return {x,y,signo:1};
  const tan:Nodo={tipo:"trig",funcion:"tan",h:{tipo:"racional",q:t}};r.reservar(2);
  return f?{x:l.argumento,y:tan,signo:l.coef.n<0n?-1:1}:{x:tan,y:l.argumento,signo:l.coef.n<0n?-1:1};
}
/** Production sign/domain consumer. Wide but disjoint intervals already prove
 * an ordering; overlap remains unknown, including algebraic identities that
 * require a symbolic theorem rather than numerical refinement. */
export function compararRealesConRecursos(a:Expresion,b:Expresion,r:RecursosExactos):number|undefined {
  const c={n:0},comparacion=prepararComparacion(admitir(a,r,c),admitir(b,r,c),r);
  const {x,y,signo}=comparacion,kx=claveNodo(x,r),ky=claveNodo(y,r);
  for(const bits of [8,16,32,64,128,256]) {
    try {
      const u=acotarComparacion(x,kx,bits,r),v=acotarComparacion(y,ky,bits,r);
      if(comparacion.positivo)positivo(comparacion.positivo===x?u:v);
      if(r.comparar(u.superior,v.inferior)<0)return -signo;
      if(r.comparar(u.inferior,v.superior)>0)return signo;
      if(igual(u.inferior,u.superior)&&igual(v.inferior,v.superior)&&igual(u.inferior,v.inferior))return 0;
    }catch(error){if(!(error instanceof Refinar))throw error;}
  }
  return undefined;
}
