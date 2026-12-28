import {type Expresion,aplicacion,constante,entero,racional,resta,suma,producto,potencia,simbolo} from "../nucleo/expresion";
import {iguales} from "../nucleo/igualdad";
import {type Racional,CERO,UNO,negado} from "../../math/racional";
import {constanteRacionalConRecursos} from "../numeros/constanteRacional";
import {conRecursos,extraerFraccion,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {type OpcionesExactas,FalloProveedor} from "../transformar/exactos/recursos";
import {extraerPolinomiosMultivariantes} from "../algebra/multivariante";
import {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {resolverRelacionRacional,verificarRelacionRacional,type ConjuntoRacionalReal} from "../algebra/desigualdadRacional";
import { esLista } from "../esLista";
export interface PasoCerosElementales {
  readonly origen:Expresion;readonly reducida:Expresion;
  readonly regla:"log"|"sqrt"|"cbrt"|"abs"|"exp"|"tan"|"cot"|"sec"|"csc"|"polinomio-en-atomo"|"tangente-exponencial";
  readonly atomo:Expresion;
  readonly conjuntoAuxiliar?:ConjuntoRacionalReal;
}
export interface ReduccionCerosElementales {readonly reducida:Expresion;readonly pasos:readonly PasoCerosElementales[]}
const fuera=():never=>{throw new FalloProveedor("no-soportado","cero elemental fuera de las preimágenes admitidas");};
function q(e:Expresion,p:PolinomiosExactos):Racional|undefined {
  try{return constanteRacionalConRecursos(e,p.r);}catch(e){if(!(e instanceof FalloProveedor)||e.estado!=="no-soportado")throw e;p.r.paso(0);return;}
}
/** One nonconstant atom with strictly defined rational coefficients. Never
 * discard a zero multiple, a canceled unknown term or a denominator hole. */
function afin(e:Expresion,p:PolinomiosExactos):{atomo?:Expresion;a:Racional;b:Racional} {
  p.r.paso();const c=q(e,p);if(c)return{a:CERO,b:c};
  if(e.clase==="suma"){
    let atomo:Expresion|undefined,a=CERO,b=CERO;
    for(const h of e.sumandos){const v=afin(h,p);if(v.atomo){if(atomo&&!iguales(atomo,v.atomo))return fuera();atomo=v.atomo;}a=p.r.suma(a,v.a);b=p.r.suma(b,v.b);}
    if(atomo&&!a.n)return fuera();return{atomo,a,b};
  }
  if(e.clase==="producto"){
    let v:ReturnType<typeof afin>|undefined,c=UNO;
    for(const h of e.factores){const t=q(h,p);if(t)c=p.r.producto(c,t);else if(v)return fuera();else v=afin(h,p);}
    if(!v||!c.n)return fuera();return{atomo:v.atomo,a:p.r.producto(c,v.a),b:p.r.producto(c,v.b)};
  }
  return{atomo:e,a:UNO,b:CERO};
}
function afínTotal(e:Expresion,p:PolinomiosExactos):void {
  const f=extraerFraccion(e,"x",p);
  if(f.numerador.length!==2||f.denominador.length!==1||!f.denominador[0].n||f.exclusiones.some(a=>a.length!==1||!a[0].n))fuera();
}
function simple(origen:Expresion,p:PolinomiosExactos):PasoCerosElementales {
  const f=afin(origen,p),original=f.atomo;
  // On the real domain e^u is exp(u); retain the original atom in the witness
  // so replay binds the rule to the written power, including u's definedness.
  const exponente=original?.clase==="potencia"&&original.base.clase==="constante"&&original.base.nombre==="e"?original.exponente:
    original?.clase==="aplicacion"&&original.funcion==="potenciaReal"&&original.args.length===2&&original.args[0].clase==="constante"&&original.args[0].nombre==="e"?original.args[1]:undefined;
  const atomo=exponente?aplicacion("exp",[exponente]):original?.clase==="aplicacion"?original:undefined;
  if(!original||!atomo||atomo.clase!=="aplicacion"||!f.a.n)return fuera();
  const objetivo=p.r.cociente(negado(f.b),f.a),u=atomo.args[0],id=atomo.funcion;
  let reducida:Expresion;
  if(id==="log"&&atomo.args.length===2){
    const base=atomo.args[1],natural=base.clase==="constante"&&base.nombre==="e",b=natural?undefined:q(base,p);
    if(!natural&&(!b||b.n<=0n||b.n===b.d))return fuera();
    const valor=!objetivo.n?entero(1):natural?aplicacion("exp",[racional(objetivo)]):racional(constanteRacionalConRecursos(potencia(racional(b!),racional(objetivo)),p.r));
    reducida=resta(u,valor);
  }else if(["sqrt","cbrt","abs"].includes(id)&&atomo.args.length===1){
    if(id!=="cbrt"&&objetivo.n<0n)reducida=entero(1); // Empty ZERO SET, not a function identity.
    else if(id==="abs"&&!objetivo.n)reducida=u;
    else {const cuadrado=p.r.producto(objetivo,objetivo),valor=id==="cbrt"?p.r.producto(cuadrado,objetivo):cuadrado;
      reducida=resta(id==="abs"?potencia(u,entero(2)):u,racional(valor));}
  }else if(id==="exp"&&atomo.args.length===1){
    reducida=objetivo.n<=0n?entero(1):resta(u,objetivo.n===objetivo.d?entero(0):aplicacion("log",[racional(objetivo),constante("e")]));
  }else if(["tan","cot","sec","csc"].includes(id)&&atomo.args.length===1&&!objetivo.n){
    afínTotal(u,p); // At sin/cos zeros the reciprocal denominator is exactly ±1.
    reducida=id==="tan"?aplicacion("sin",[u]):id==="cot"?aplicacion("cos",[u]):entero(1);
  }else return fuera();
  return{origen,reducida,regla:id as PasoCerosElementales["regla"],atomo:original};
}
/** Reuse the rational set solver to prove P(t)=0 iff t=0. This avoids a
 * second factorizer or a special sin²+sin⁴ recognizer. P must be total. */
function polinomico(origen:Expresion,p:PolinomiosExactos,testigo?:PasoCerosElementales):PasoCerosElementales {
  if(origen.clase!=="suma")return fuera();
  let atomo:Expresion|undefined;let nodos=0;
  const sustituir=(e:Expresion,nivel=0):Expresion=>{
    p.r.paso();if(++nodos>p.r.p.nodos||nivel>=p.r.p.profundidad)p.r.limite("polinomio en átomo elemental");
    if(e.clase==="aplicacion") {if(atomo&&!iguales(atomo,e))return fuera();atomo=e;return simbolo("LMATHROOTATOM");}
    if(e.clase==="suma")return suma(e.sumandos.map(h=>sustituir(h,nivel+1)));
    if(e.clase==="producto")return producto(e.factores.map(h=>sustituir(h,nivel+1)));
    if(e.clase==="potencia")return potencia(sustituir(e.base,nivel+1),sustituir(e.exponente,nivel+1));
    if(e.clase!=="literal")return fuera();return e;
  };
  const aux=sustituir(origen);if(!atomo)return fuera();
  const f=extraerFraccion(aux,"LMATHROOTATOM",p);
  if(f.denominador.length!==1||!f.denominador[0].n||f.exclusiones.some(a=>a.length!==1||!a[0].n))return fuera();
  const peticion={expresion:aux,variable:"LMATHROOTATOM",operador:"=" as const};
  let conjunto:ConjuntoRacionalReal;
  if(testigo){if(!testigo.conjuntoAuxiliar)return fuera();conjunto=testigo.conjuntoAuxiliar;}
  else{const v=resolverRelacionRacional(peticion,{recursos:p.r});if(v.estado!=="calculado")throw new FalloProveedor(v.estado,v.motivo);conjunto=v.valor;}
  if(!verificarRelacionRacional(peticion,conjunto,{recursos:p.r})){p.r.paso(0);return fuera();}
  const puntos=conjunto.criticos.filter((_,k)=>conjunto.puntos[k]);
  if(conjunto.intervalos.some(Boolean)||puntos.length!==1)return fuera();
  const a=puntos[0];
  // An isolating interval containing zero is insufficient: evaluate the exact
  // polynomial at zero as well, then uniqueness of that selected root applies.
  if(p.r.comparar(a.a,CERO)>=0||p.r.comparar(a.b,CERO)<0||p.evaluar(a.polinomio,CERO).n!==0n)return fuera();
  return{origen,reducida:atomo,regla:"polinomio-en-atomo",atomo,conjuntoAuxiliar:conjunto};
}
/** Trusted real theorem: exp(u)-1-u >= 0, equality iff u=0.
 * Strict convexity of exp and its tangent at zero prove this globally.
 * Admission/replay prove the exact rational multiple and offset, not a residual.
 * Only total nonconstant rational affine u is admitted in this first consumer. */
function tangenteExponencial(origen:Expresion,p:PolinomiosExactos):PasoCerosElementales {
 let atomo:Expresion|undefined,u:Expresion|undefined,nodos=0;
 const visitar=(e:Expresion,nivel=0):Expresion=>{
  p.r.paso();if(++nodos>p.r.p.nodos||nivel>=p.r.p.profundidad)p.r.limite("tangente exponencial");
  const arg=e.clase==="aplicacion"&&e.funcion==="exp"&&e.args.length===1?e.args[0]:
   e.clase==="potencia"&&e.base.clase==="constante"&&e.base.nombre==="e"?e.exponente:
   e.clase==="aplicacion"&&e.funcion==="potenciaReal"&&e.args.length===2&&e.args[0].clase==="constante"&&e.args[0].nombre==="e"?e.args[1]:undefined;
  if(arg){if(u&&!iguales(arg,u))return fuera();u=arg;atomo??=e;return simbolo("LMATHEXPATOM");}
  const h=(e:Expresion)=>visitar(e,nivel+1);
  if(e.clase==="suma")return suma(e.sumandos.map(h));if(e.clase==="producto")return producto(e.factores.map(h));
  if(e.clase==="potencia")return potencia(h(e.base),h(e.exponente));
  if(e.clase!=="literal"&&e.clase!=="simbolo")return fuera();return e;
 };
 const aux=visitar(origen);if(!u||!atomo)return fuera();afínTotal(u,p);
 const f=extraerFraccion(u,"x",p),m=p.r.cociente(f.numerador[1],f.denominador[0]),c=p.r.cociente(f.numerador[0],f.denominador[0]);
 const a=extraerPolinomiosMultivariantes([aux],["x","LMATHEXPATOM"],{recursos:p.r});if(a.estado!=="calculado")throw new FalloProveedor(a.estado,a.motivo);
 let A=CERO,B=CERO,C=CERO;
 for(const t of a.valor[0]){
  if(t.exponentes[0]===0&&t.exponentes[1]===1)A=p.r.suma(A,t.coeficiente);
  else if(t.exponentes[0]===1&&t.exponentes[1]===0)B=p.r.suma(B,t.coeficiente);
  else if(t.exponentes.every(k=>k===0))C=p.r.suma(C,t.coeficiente);else return fuera();
 }
 if(!A.n||p.r.comparar(B,negado(p.r.producto(A,m)))!==0)return fuera();
 const D=p.r.suma(p.r.cociente(C,A),p.r.suma(UNO,c));
 if(D.n<0n)return fuera();
 return {origen,reducida:D.n?entero(1):u,regla:"tangente-exponencial",atomo};
}
function paso(e:Expresion,p:PolinomiosExactos):PasoCerosElementales|undefined {
  try{return simple(e,p);}catch(e){if(!(e instanceof FalloProveedor)||e.estado!=="no-soportado")throw e;p.r.paso(0);}
  try{return tangenteExponencial(e,p);}catch(e){if(!(e instanceof FalloProveedor)||e.estado!=="no-soportado")throw e;p.r.paso(0);}
  try{return polinomico(e,p);}catch(e){if(!(e instanceof FalloProveedor)||e.estado!=="no-soportado")throw e;p.r.paso(0);return;}
}
export function reducirCerosElementales(expresion:Expresion,opciones:OpcionesExactas={}):ResultadoExacto<ReduccionCerosElementales> {
  return conRecursos(opciones,p=>{
    let reducida=expresion;const pasos:PasoCerosElementales[]=[];
    for(let k=0;k<8;k++){const v=paso(reducida,p);if(!v||iguales(v.reducida,reducida))return{reducida,pasos};pasos.push(v);reducida=v.reducida;}
    return p.r.limite("profundidad de preimágenes elementales");
  });
}
/** Replay only the offered rule and its existing rational certificate. No
 * root search, interval subdivision, sampling or auxiliary-set generation. */
export function verificarCerosElementales(expresion:Expresion,v:ReduccionCerosElementales,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>{
    if(!v||!v.reducida||!esLista(v.pasos)||v.pasos.length>8)return false;let e=expresion;
    for(const s of v.pasos){p.r.paso();if(!s||!s.origen||!s.reducida||!s.atomo||!iguales(s.origen,e))return false;
      let esperado:PasoCerosElementales;
      try{esperado=s.regla==="polinomio-en-atomo"?polinomico(e,p,s):s.regla==="tangente-exponencial"?tangenteExponencial(e,p):simple(e,p);}catch(e){if(!(e instanceof FalloProveedor)||e.estado!=="no-soportado")throw e;p.r.paso(0);return false;}
      if(esperado.regla!==s.regla||!iguales(esperado.atomo,s.atomo)||!iguales(esperado.reducida,s.reducida))return false;e=s.reducida;
    }return iguales(e,v.reducida);
  });return r.estado==="calculado"&&r.valor;
}
