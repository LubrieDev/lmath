import {hijos,type Expresion} from "../nucleo/expresion";
import {iguales} from "../nucleo/igualdad";
import {fichaDe} from "../registro/catalogo";
import {CERO,UNO,negado,type Racional} from "../../math/racional";
import {conRecursos,extraerFraccion,type ResultadoExacto} from "../transformar/exactos/proveedores";
import type {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import {SeriesExactas,PrecisionSerieInsuficiente,type JetRacional} from "../transformar/exactos/series";
import {serieRacional,verificarSerieRacional,type PeticionSerieRacional,type SerieRacional} from "./serieRacional";

export interface NodoSerieElemental {
  readonly serie:JetRacional;readonly hijos:readonly NodoSerieElemental[];
  /** sin/cos o sinh/cosh, comprobados conjuntamente por su sistema diferencial. */
  readonly pareja?:readonly [JetRacional,JetRacional];
}
export interface SerieElemental {
  readonly variable:string;readonly centro:Racional;readonly inicio:number;
  readonly coeficientes:readonly Racional[];readonly restoOrden:number;
  /** No establece que la expresión original esté definida en el centro. */
  readonly definida:Expresion;readonly alcance:"germen-meromorfo-real-en-entorno-perforado";
  readonly certificado:{readonly tipo:"racional";readonly serie:SerieRacional}|
    {readonly tipo:"reglas-analiticas";readonly precision:number;readonly arbol:NodoSerieElemental};
}
function validar(s:PeticionSerieRacional,p:PolinomiosExactos):Racional {
  if(!Number.isSafeInteger(s.orden)||s.orden<1||s.orden>12 || !/^[A-Za-z]$/.test(s.variable)||s.variable==="e")throw new FalloProveedor("entrada-invalida","variable escalar y orden elemental 1..12");
  const centro=p.r.entrada(s.centro),pila=[{e:s.expresion,nivel:1}];let nodos=0;
  while(pila.length){p.r.paso();const {e,nivel}=pila.pop()!;
    if(++nodos>p.r.p.nodos || nivel>p.r.p.profundidad)p.r.limite("AST de serie elemental");
    if(e.clase==="literal"){if(e.numero.clase!=="racional")throw new FalloProveedor("no-soportado","coeficientes fuera de Q");p.r.entrada(e.numero.valor);}
    if(e.clase==="simbolo" && e.nombre!==s.variable)throw new FalloProveedor("no-soportado","parámetros en serie elemental");
    if(e.clase==="aplicacion"){const f=fichaDe(e.funcion);if(!f || f.aridad!==null && f.aridad!==e.args.length || !e.args.length)throw new FalloProveedor("entrada-invalida","función o aridad de serie");}
    if(!["literal","simbolo","constante","suma","producto","potencia","aplicacion"].includes(e.clase))throw new FalloProveedor("no-soportado","ramas o familias en serie elemental");
    const hs=hijos(e);if(nodos+pila.length+hs.length>p.r.p.nodos)p.r.limite("AST de serie elemental");for(const e of hs)pila.push({e,nivel:nivel+1});
  }return centro;
}
function constanteRacional(e:Expresion,s:PeticionSerieRacional,p:PolinomiosExactos):Racional {
  const f=extraerFraccion(e,s.variable,p);
  if(f.numerador.length>1 || f.denominador.length!==1 || f.exclusiones.some(q=>q.length!==1 || !q[0].n))throw new FalloProveedor("no-soportado","exponente o índice no constante total racional");
  return p.r.cociente(f.numerador[0]??CERO,f.denominador[0]);
}
function regular(u:JetRacional,h:SeriesExactas,valor:Racional=CERO):void {
  if(u.orden<1)throw new PrecisionSerieInsuficiente();
  if(u.coeficientes.length && u.inicio<0)throw new FalloProveedor("no-soportado","argumento con polo o singularidad esencial");
  if(h.r.comparar(h.coeficiente(u,0),valor))throw new FalloProveedor("no-soportado","valor central no admitido por coeficientes racionales elementales");
}
function pareja(u:JetRacional,h:SeriesExactas,hiperbolica:boolean):readonly [JetRacional,JetRacional] {
  regular(u,h);const R=u.orden;let S=h.constante(CERO,R),C=h.constante(UNO,R),P=h.constante(UNO,R),invFactorial=UNO;
  for(let j=1;j<R;j++) {
    P=h.producto(P,u);if(!P.coeficientes.length)break;
    invFactorial=h.r.cociente(invFactorial,h.r.racional(BigInt(j)));
    const q=!hiperbolica && (j%4===2 || j%4===3)?negado(invFactorial):invFactorial;
    if(j%2)S=h.suma(S,h.escalar(P,q));else C=h.suma(C,h.escalar(P,q));
  }return [S,C];
}
function composicion(u:JetRacional,h:SeriesExactas,id:"exp"|"log"|"atan"|"atanh"|"potencia",q?:Racional):JetRacional {
  regular(u,h);const R=u.orden;let Y=h.constante(id==="exp"||id==="potencia"?UNO:CERO,R),P=h.constante(UNO,R),coef=UNO;
  for(let j=1;j<R;j++) {
    P=h.producto(P,u);if(!P.coeficientes.length)break;
    if(id==="exp")coef=h.r.cociente(coef,h.r.racional(BigInt(j)));
    else if(id==="potencia")coef=h.r.producto(coef,h.r.cociente(h.r.suma(q!,h.r.racional(-BigInt(j-1))),h.r.racional(BigInt(j))));
    else if(id==="log")coef=h.r.racional(j%2?1n:-1n,BigInt(j));
    else {if(!(j%2))continue;coef=h.r.racional(id==="atan" && j%4===3?-1n:1n,BigInt(j));}
    Y=h.suma(Y,h.escalar(P,coef));
  }return Y;
}
function potenciaJet(B:JetRacional,q:Racional,h:SeriesExactas):JetRacional {
  if(B.orden>=1 && (!B.coeficientes.length || B.inicio>=0) && !h.r.comparar(h.coeficiente(B,0),UNO))return composicion(h.resta(B,h.constante(UNO,B.orden)),h,"potencia",q);
  if(q.d!==1n)throw new FalloProveedor("no-soportado","rama de potencia fuera de centro positivo unitario");
  if(q.n>BigInt(h.r.p.grado)||q.n< -BigInt(h.r.p.grado))h.r.limite("exponente de serie");
  if(q.n<=0n && !B.coeficientes.length)throw new PrecisionSerieInsuficiente();
  const P=h.potencia(B,Number(q.n<0n?-q.n:q.n));return q.n<0n?h.cociente(h.constante(UNO),P):P;
}
function generar(e:Expresion,s:PeticionSerieRacional,p:PolinomiosExactos,h:SeriesExactas):NodoSerieElemental {
  p.r.paso();let hs:NodoSerieElemental[]=[],serie:JetRacional,par:readonly [JetRacional,JetRacional]|undefined;
  const gen=(e:Expresion):JetRacional=>{const n=generar(e,s,p,h);hs.push(n);return n.serie;};
  if(e.clase==="literal" && e.numero.clase==="racional")serie=h.constante(e.numero.valor);
  else if(e.clase==="simbolo")serie=h.normal(0,[s.centro,UNO],h.precision);
  else if(e.clase==="suma")serie=e.sumandos.reduce((a,e)=>h.suma(a,gen(e)),h.constante(CERO));
  else if(e.clase==="producto")serie=e.factores.reduce((a,e)=>h.producto(a,gen(e)),h.constante(UNO));
  else if(e.clase==="potencia")serie=potenciaJet(gen(e.base),constanteRacional(e.exponente,s,p),h);
  else if(e.clase==="aplicacion") {
    const id=e.funcion,U=gen(e.args[0]);
    if(["sin","cos","tan","cot","sec","csc","sinh","cosh","tanh","coth","sech","csch"].includes(id)) {
      const hiper=id.includes("h");par=pareja(U,h,hiper);const [S,C]=par;
      serie=["sin","sinh"].includes(id)?S:["cos","cosh"].includes(id)?C:["tan","tanh"].includes(id)?h.cociente(S,C):["cot","coth"].includes(id)?h.cociente(C,S):["sec","sech"].includes(id)?h.cociente(h.constante(UNO),C):h.cociente(h.constante(UNO),S);
    } else if(id==="exp"||id==="expm1") {serie=composicion(U,h,"exp");if(id==="expm1")serie=h.resta(serie,h.constante(UNO));}
    else if(id==="log") {
      if(e.args[1].clase!=="constante" || e.args[1].nombre!=="e")throw new FalloProveedor("no-soportado","base de logaritmo no natural");
      regular(U,h,UNO);serie=composicion(h.resta(U,h.constante(UNO,U.orden)),h,"log");
    } else if(id==="atan"||id==="atanh")serie=composicion(U,h,id);
    else if(id==="sqrt"||id==="cbrt"||id==="nthRoot"||id==="potenciaReal") {
      let q=id==="sqrt"?p.r.racional(1n,2n):id==="cbrt"?p.r.racional(1n,3n):constanteRacional(e.args[1],s,p);
      if(id==="nthRoot"){if(q.d!==1n||q.n<2n||q.n>32n)throw new FalloProveedor("no-soportado","índice de raíz 2..32");q=p.r.cociente(UNO,q);}
      serie=potenciaJet(U,q,h);
    } else if(id==="abs") {
      if(U.orden<1)throw new PrecisionSerieInsuficiente();if(U.coeficientes.length && U.inicio<0 || !h.coeficiente(U,0).n)throw new FalloProveedor("no-soportado","abs en un centro no regular");
      serie=h.coeficiente(U,0).n>0n?U:h.escalar(U,p.r.racional(-1n));
    } else throw new FalloProveedor("no-soportado",`serie elemental de ${id} no admitida`);
  } else throw new FalloProveedor("no-soportado","constante no racional en serie elemental");
  p.r.reservar(1+hs.length);return {serie,hijos:hs,...(par?{pareja:par}:{})};
}
function materializar(s:PeticionSerieRacional,jet:JetRacional,certificado:SerieElemental["certificado"],p:PolinomiosExactos):SerieElemental {
  if(jet.orden<s.orden)throw new PrecisionSerieInsuficiente();
  const inicio=jet.coeficientes.length && jet.inicio<s.orden?jet.inicio:0,cs=jet.coeficientes.length && jet.inicio<s.orden?p.r.ceros(s.orden-inicio):[];
  for(let j=0;j<cs.length;j++)cs[j]=jet.coeficientes[j]??CERO;
  return {variable:s.variable,centro:s.centro,inicio,coeficientes:cs,restoOrden:s.orden,definida:s.expresion,alcance:"germen-meromorfo-real-en-entorno-perforado",certificado};
}
export function serieElemental(s:PeticionSerieRacional,opciones:OpcionesExactas={}):ResultadoExacto<SerieElemental> {
  return conRecursos(opciones,p=>{
    validar(s,p);const racional=serieRacional(s,{recursos:p.r});
    if(racional.estado==="calculado")return materializar(s,{inicio:racional.valor.inicio,coeficientes:racional.valor.coeficientes,orden:s.orden},{tipo:"racional",serie:racional.valor},p);
    if(racional.estado!=="no-soportado")throw new FalloProveedor(racional.estado,racional.motivo);
    const max=Math.min(32,p.r.p.grado);let precision=Math.min(max,s.orden+6);if(precision<1)p.r.limite("precisión de serie elemental");
    for(;;){p.r.paso();try {
      const h=new SeriesExactas(p.r,precision),arbol=generar(s.expresion,s,p,h);
      return materializar(s,arbol.serie,{tipo:"reglas-analiticas",precision,arbol},p);
    }catch(e){if(!(e instanceof PrecisionSerieInsuficiente))throw e;if(precision===max)p.r.limite("precisión de serie elemental");precision=Math.min(max,2*precision);}}
  });
}
function comprobarCociente(Y:JetRacional,A:JetRacional,B:JetRacional,h:SeriesExactas):boolean {
  return Y.orden<=h.ordenCociente(A,B) && h.equivalentes(h.producto(Y,B),A,Y.orden+B.inicio);
}
function analitica(Y:JetRacional,valor:Racional,h:SeriesExactas):boolean {
  return Y.orden>=1 && (!Y.coeficientes.length || Y.inicio>=0) && !h.r.comparar(h.coeficiente(Y,0),valor);
}
/** The generator substitutes Maclaurin coefficients. Function certificates are
 * checked by differential equations and initial values, not that substitution. */
function comprobarNodo(e:Expresion,s:PeticionSerieRacional,n:NodoSerieElemental,p:PolinomiosExactos,h:SeriesExactas):boolean {
  p.r.paso();const Y=h.entrada(n.serie);
  const argumentos=e.clase==="suma"?e.sumandos:e.clase==="producto"?e.factores:e.clase==="potencia"?[e.base]:e.clase==="aplicacion"?[e.args[0]]:[];
  if(n.hijos.length!==argumentos.length || argumentos.some((a,i)=>!comprobarNodo(a,s,n.hijos[i],p,h)))return false;
  const jets=n.hijos.map(n=>h.entrada(n.serie)),U=jets[0],unidad=h.constante(UNO);
  const potencia=(B:JetRacional,q:Racional):boolean=>{
    if(B.orden>=1 && analitica(B,UNO,h)) {
      if(Y.orden>B.orden || !analitica(Y,UNO,h))return false;
      return h.esCero(h.resta(h.producto(B,h.derivada(Y)),h.escalar(h.producto(h.derivada(B),Y),q)),Y.orden-1);
    }
    if(q.d!==1n || q.n>BigInt(p.r.p.grado) || q.n< -BigInt(p.r.p.grado))return false;
    if(q.n<=0n && !B.coeficientes.length)return false;
    const K=h.potencia(B,Number(q.n<0n?-q.n:q.n));
    return q.n<0n?comprobarCociente(Y,unidad,K,h):h.equivalentes(Y,K,Y.orden);
  };
  if(e.clase!=="aplicacion" && n.pareja)return false;
  if(e.clase==="literal" && e.numero.clase==="racional")return Y.orden===h.precision && h.equivalentes(Y,h.constante(e.numero.valor),Y.orden);
  if(e.clase==="simbolo")return Y.orden===h.precision && h.equivalentes(Y,h.normal(0,[s.centro,UNO],h.precision),Y.orden);
  if(e.clase==="suma")return h.equivalentes(Y,jets.reduce((a,b)=>h.suma(a,b),h.constante(CERO)),Y.orden);
  if(e.clase==="producto")return h.equivalentes(Y,jets.reduce((a,b)=>h.producto(a,b),unidad),Y.orden);
  if(e.clase==="potencia")return potencia(U,constanteRacional(e.exponente,s,p));
  if(e.clase!=="aplicacion")return false;
  const id=e.funcion;
  if(["sin","cos","tan","cot","sec","csc","sinh","cosh","tanh","coth","sech","csch"].includes(id)) {
    regular(U,h);if(!n.pareja || n.pareja.length!==2)return false;
    const S=h.entrada(n.pareja[0]),C=h.entrada(n.pareja[1]),R=U.orden;
    if(S.orden!==R || C.orden!==R || !analitica(S,CERO,h) || !analitica(C,UNO,h))return false;
    const dU=h.derivada(U),hiper=id.includes("h");
    if(!h.equivalentes(h.derivada(S),h.producto(dU,C),R-1) || !h.equivalentes(h.derivada(C),h.escalar(h.producto(dU,S),hiper?UNO:p.r.racional(-1n)),R-1))return false;
    return ["sin","sinh"].includes(id)?h.equivalentes(Y,S,Y.orden):["cos","cosh"].includes(id)?h.equivalentes(Y,C,Y.orden):["tan","tanh"].includes(id)?comprobarCociente(Y,S,C,h):["cot","coth"].includes(id)?comprobarCociente(Y,C,S,h):["sec","sech"].includes(id)?comprobarCociente(Y,unidad,C,h):comprobarCociente(Y,unidad,S,h);
  }
  if(n.pareja)return false;
  if(id==="sqrt"||id==="cbrt"||id==="nthRoot"||id==="potenciaReal") {
    let q=id==="sqrt"?p.r.racional(1n,2n):id==="cbrt"?p.r.racional(1n,3n):constanteRacional(e.args[1],s,p);
    if(id==="nthRoot"){if(q.d!==1n||q.n<2n||q.n>32n)return false;q=p.r.cociente(UNO,q);}return potencia(U,q);
  }
  if(id==="abs") {
    if(U.orden<1 || U.coeficientes.length && U.inicio<0 || !h.coeficiente(U,0).n)return false;
    return h.equivalentes(Y,h.escalar(U,h.coeficiente(U,0).n>0n?UNO:p.r.racional(-1n)),Y.orden);
  }
  if(Y.orden>U.orden)return false;
  const dY=h.derivada(Y),dU=h.derivada(U);
  if(id==="exp"||id==="expm1") {
    regular(U,h);if(!analitica(Y,id==="exp"?UNO:CERO,h))return false;
    return h.esCero(h.resta(dY,h.producto(dU,id==="exp"?Y:h.suma(Y,unidad))),Y.orden-1);
  }
  if(id==="log") {
    if(e.args[1].clase!=="constante" || e.args[1].nombre!=="e")return false;
    regular(U,h,UNO);return analitica(Y,CERO,h) && h.esCero(h.resta(h.producto(U,dY),dU),Y.orden-1);
  }
  if(id==="atan"||id==="atanh") {
    regular(U,h);const factor=id==="atan"?h.suma(unidad,h.producto(U,U)):h.resta(unidad,h.producto(U,U));
    return analitica(Y,CERO,h) && h.esCero(h.resta(h.producto(factor,dY),dU),Y.orden-1);
  }return false;
}
export function verificarSerieElemental(s:PeticionSerieRacional,v:SerieElemental,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>{
    const centro=validar(s,p);
    if(v.variable!==s.variable || v.restoOrden!==s.orden || v.alcance!=="germen-meromorfo-real-en-entorno-perforado" || !iguales(v.definida,s.expresion) || p.r.comparar(centro,p.r.entrada(v.centro)))return false;
    let jet:JetRacional;
    if(v.certificado.tipo==="racional") {
      if(!verificarSerieRacional(s,v.certificado.serie,{recursos:p.r}))return false;
      jet={inicio:v.certificado.serie.inicio,coeficientes:v.certificado.serie.coeficientes,orden:s.orden};
    } else if(v.certificado.tipo==="reglas-analiticas") {
      const h=new SeriesExactas(p.r,v.certificado.precision);
      try{if(!comprobarNodo(s.expresion,s,v.certificado.arbol,p,h))return false;}catch(e){if(e instanceof PrecisionSerieInsuficiente)return false;throw e;}
      jet=h.entrada(v.certificado.arbol.serie);
    } else return false;
    if(jet.orden<s.orden)return false;
    const noVacia=jet.coeficientes.length>0 && jet.inicio<s.orden,inicio=noVacia?jet.inicio:0;
    if(v.inicio!==inicio || v.coeficientes.length!==(noVacia?s.orden-inicio:0))return false;
    return v.coeficientes.every((q,j)=>!p.r.comparar(p.r.entrada(q),jet.coeficientes[j]??CERO));
  });return r.estado==="calculado" && r.valor;
}
