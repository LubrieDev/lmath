import { esLista } from "../nucleo/lista";
import {type Expresion} from "../nucleo/expresion";
import {type Racional,negado} from "../../math/racional";
import {type Algebraico} from "./algebraico";
import {type PrecisionEvaluacionReal,type SustitucionReal} from "./evaluacionReal";
import {RecursosExactos,FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {type IntervaloReal,siguientePrecision,Refinar} from "./intervalosReales";
import {AritmeticaCompleja,type RectanguloComplejo,complejoRacional} from "./aritmeticaCompleja";
import {encerrarPiConRecursos,verificarEncierroPi,type EncierroPi} from "./cotasPi";
import {encerrarExponencialConRecursos,verificarEncierroExponencial,type EncierroExponencial} from "./cotasExponencial";
import {encerrarLogaritmoConRecursos,verificarEncierroLogaritmo,type EncierroLogaritmo} from "./cotasLogaritmo";
import {encerrarArcotangenteConRecursos,verificarEncierroArcotangente,type EncierroArcotangente} from "./cotasArcotangente";
import {encerrarSenoCosenoConRecursos,verificarEncierroSenoCoseno,type EncierroSenoCoseno} from "./cotasTrigonometrico";
import {encerrarNumeroAlgebraicoConRecursos,verificarEncierroNumeroAlgebraico,type EncierroNumeroAlgebraico} from "./cotasAlgebraico";
export type {RectanguloComplejo} from "./aritmeticaCompleja";
/** Complex evaluation is explicit and separate from real AST evaluation.
 * i is reserved only here. Roots and Log use the principal branch, Arg in
 * (-pi,pi]; noninteger powers mean exp(w Log z), without extension at zero.
 * Width and relative scale both use the maximum norm of the two coordinates. */
export type PeticionEvaluacionCompleja=PrecisionEvaluacionReal & {
 readonly dominio:"complejo";readonly rama:"principal";readonly norma:"maximo";
 readonly expresion:Expresion;readonly sustituciones?:readonly SustitucionReal[];
};
export type TestigoNumericoComplejo=
 | {readonly tipo:"pi";readonly valor:EncierroPi}
 | {readonly tipo:"exp";readonly valor:EncierroExponencial}
 | {readonly tipo:"ln";readonly valor:EncierroLogaritmo}
 | {readonly tipo:"atan";readonly valor:EncierroArcotangente}
 | {readonly tipo:"trig";readonly valor:EncierroSenoCoseno}
 | {readonly tipo:"algebraico";readonly valor:EncierroNumeroAlgebraico};
type ValoresTestigo={pi:EncierroPi;exp:EncierroExponencial;ln:EncierroLogaritmo;atan:EncierroArcotangente;trig:EncierroSenoCoseno;algebraico:EncierroNumeroAlgebraico};
export interface CertificadoEvaluacionCompleja extends RectanguloComplejo {
 readonly hijos:readonly CertificadoEvaluacionCompleja[];
 readonly testigos:readonly TestigoNumericoComplejo[];
}
export type EvaluacionCompleja=RectanguloComplejo & PrecisionEvaluacionReal & {
 readonly dominio:"complejo";readonly rama:"principal";readonly norma:"maximo";
 readonly bitsTrabajo:number;readonly certificado:CertificadoEvaluacionCompleja;
};
const CERO:Racional=/* @__PURE__ */Object.freeze({n:0n,d:1n});
const UNO:Racional=/* @__PURE__ */Object.freeze({n:1n,d:1n});
const fuera=(motivo:string):never=>{throw new FalloProveedor("no-soportado",motivo);};
// A bounded exact theorem for a+b*i+(c+d*i)*pi. No hash or numerical overlap
// proves equality. Children are evaluated first, even when the theorem is zero.
type Afin=readonly [Racional,Racional,Racional,Racional];
type Nodo={readonly tipo:"racional"|"intervalo"|"i"|"constante"|"algebraico"|"suma"|"producto"|"potencia"|"funcion";
 readonly hs:readonly Nodo[];readonly q?:Racional;readonly nombre?:string;readonly raiz?:Algebraico;readonly afin?:Afin;readonly valor?:RectanguloComplejo};
function combinarAfin(tipo:"suma"|"producto",hs:readonly Nodo[],r:RecursosExactos):Afin|undefined {
 let v: Afin=tipo==="suma"?[CERO,CERO,CERO,CERO]:[UNO,CERO,CERO,CERO];
 const cp=(a:Racional,b:Racional,c:Racional,d:Racional):readonly [Racional,Racional]=>[
  r.suma(r.producto(a,c),negado(r.producto(b,d))),r.suma(r.producto(a,d),r.producto(b,c))];
 for(const h of hs){
  r.paso();const w=h.afin;if(!w)return;
  if(tipo==="suma")v=[r.suma(v[0],w[0]),r.suma(v[1],w[1]),r.suma(v[2],w[2]),r.suma(v[3],w[3])];
  else {
   if((v[2].n||v[3].n)&&(w[2].n||w[3].n))return;
   const a=cp(v[0],v[1],w[0],w[1]),b=cp(v[0],v[1],w[2],w[3]),c=cp(v[2],v[3],w[0],w[1]);
   v=[a[0],a[1],r.suma(b[0],c[0]),r.suma(b[1],c[1])];
  }
 }
 return v;
}
function potenciaAfin(hs:readonly Nodo[],r:RecursosExactos):Afin|undefined {
 const a=hs[0].afin,e=hs[1].afin;
 if(!a||!e||a[2].n||a[3].n||e[1].n||e[2].n||e[3].n||e[0].d!==1n||e[0].n< -4096n||e[0].n>4096n)return;
 if(!a[0].n&&!a[1].n&&e[0].n<=0n)return;
 const mul=(u:readonly Racional[],v:readonly Racional[]):readonly [Racional,Racional]=>[
  r.suma(r.producto(u[0],v[0]),negado(r.producto(u[1],v[1]))),r.suma(r.producto(u[0],v[1]),r.producto(u[1],v[0]))];
 let v:readonly [Racional,Racional]=[UNO,CERO],b:readonly [Racional,Racional]=[a[0],a[1]],k=Number(e[0].n<0n?-e[0].n:e[0].n);
 while(k){r.paso();if(k%2)v=mul(v,b);k=Math.floor(k/2);if(k)b=mul(b,b);}
 if(e[0].n<0n){const d=r.suma(r.producto(v[0],v[0]),r.producto(v[1],v[1]));v=[r.cociente(v[0],d),negado(r.cociente(v[1],d))];}
 return [v[0],v[1],CERO,CERO];
}
function admitir(e:Expresion,r:RecursosExactos,c:{n:number},profundidad=1,valores?:ReadonlyMap<string,Expresion>,variable?:{nombre:string;valor:RectanguloComplejo}):Nodo {
 r.paso();if(++c.n>r.p.nodos||profundidad>r.p.profundidad)r.limite("evaluación compleja: AST");r.reservar(1);
 if(!e||typeof e!=="object")throw new FalloProveedor("entrada-invalida","expresión compleja requerida");
 const hijo=(h:Expresion)=>admitir(h,r,c,profundidad+1,valores,variable);
 const hijos=(es:readonly Expresion[])=>{
  if(es.length>r.p.nodos-c.n)r.limite("evaluación compleja: hijos");r.reservar(es.length);return es.map(hijo);
 };
 if(e.clase==="simbolo"){
  if(e.nombre===variable?.nombre)return {tipo:"intervalo",hs:[],valor:variable.valor};
  if(e.nombre==="i")return {tipo:"i",hs:[],afin:[CERO,UNO,CERO,CERO]};
  const v=valores?.get(e.nombre);if(!v)return fuera("evaluación compleja: símbolo sin valor cerrado");
  return admitir(v,r,c,profundidad+1);
 }
 if(e.clase==="literal"&&e.numero.clase==="racional"){
  const q=r.entrada(e.numero.valor);return {tipo:"racional",hs:[],q,afin:[q,CERO,CERO,CERO]};
 }
 if(e.clase==="literal"&&e.numero.clase==="algebraico"){
  const p=new PolinomiosExactos(r),a=r.entrada(e.numero.valor.a),b=r.entrada(e.numero.valor.b),polinomio=p.entrada(e.numero.valor.polinomio);
  if(polinomio.length<2||r.comparar(a,b)>=0)throw new FalloProveedor("entrada-invalida","literal algebraico complejo: intervalo original");
  return {tipo:"algebraico",hs:[],raiz:{polinomio,a,b}};
 }
 if(e.clase==="constante")return {tipo:"constante",hs:[],nombre:e.nombre,
  ...(e.nombre==="pi"||e.nombre==="tau"?{afin:[CERO,CERO,e.nombre==="pi"?UNO:r.racional(2n),CERO] as Afin}:{})};
 if(e.clase==="suma"||e.clase==="producto"){
  const hs=hijos(e.clase==="suma"?e.sumandos:e.factores);return {tipo:e.clase,hs,afin:combinarAfin(e.clase,hs,r)};
 }
 if(e.clase==="potencia"){
  if(e.base.clase==="constante"&&e.base.nombre==="e")return {tipo:"funcion",nombre:"exp",hs:[hijo(e.exponente)]};
  const hs=[hijo(e.base),hijo(e.exponente)];return {tipo:"potencia",hs,afin:potenciaAfin(hs,r)};
 }
 if(e.clase==="aplicacion"){
  const f=e.funcion,unarias=["sqrt","cbrt","exp","abs","sin","cos","tan","cot","sec","csc","asin","acos","atan","acot","asec","acsc","sinh","cosh","tanh","sech","csch","coth","asinh","acosh","atanh"];
  if(unarias.includes(f)&&e.args.length===1)return {tipo:"funcion",nombre:f,hs:hijos(e.args)};
  if(["log","nthRoot","atan2"].includes(f)&&e.args.length===2){
   if(f==="log"&&e.args[1].clase==="constante"&&e.args[1].nombre==="e")return {tipo:"funcion",nombre:"ln",hs:[hijo(e.args[0])]};
   return {tipo:"funcion",nombre:f,hs:hijos(e.args)};
  }
 }
 return fuera("AST fuera del fragmento complejo elemental cerrado");
}
function cuarto(n:Nodo,r:RecursosExactos):number|undefined {
 const a=n.hs[0]?.afin;if(!a||a[0].n||a[1].n)return;
 const imaginario=["exp","sinh","cosh","tanh","sech","csch","coth"].includes(n.nombre!);
 if(imaginario?a[2].n:a[3].n)return;
 const q=r.producto(imaginario?a[3]:a[2],r.racional(2n));
 return q.d===1n?Number((q.n%4n+4n)%4n):undefined;
}
function operar(n:Nodo,hs:readonly RectanguloComplejo[],a:AritmeticaCompleja):RectanguloComplejo {
 const r=a.r;r.paso();
 if(n.tipo==="intervalo")return n.valor!;
 if(n.afin&&!n.afin[2].n&&!n.afin[3].n)return complejoRacional(n.afin[0],n.afin[1]);
 if(n.tipo==="racional")return complejoRacional(n.q!);
 if(n.tipo==="i")return complejoRacional(CERO,UNO);
 if(n.tipo==="algebraico")return {real:a.o.algebraico({tipo:"aislada",raiz:n.raiz!}),imaginaria:{inferior:CERO,superior:CERO}};
 if(n.tipo==="constante"){
  if(n.nombre==="pi"||n.nombre==="tau")return a.escala({real:a.o.pi(),imaginaria:{inferior:CERO,superior:CERO}},n.nombre==="pi"?UNO:r.racional(2n));
  if(n.nombre==="e")return a.exp(complejoRacional(UNO));
  if(n.nombre==="phi")return a.escala(a.sumar(complejoRacional(UNO),a.raiz(complejoRacional(r.racional(5n)))),r.racional(1n,2n));
  return fuera("constante compleja desconocida");
 }
 if(n.tipo==="potencia")return a.potencia(hs[0],hs[1]);
 if(n.tipo==="funcion")return a.funcion(n.nombre!,hs,cuarto(n,r));
 let v=complejoRacional(n.tipo==="suma"?CERO:UNO);
 for(const h of hs)v=n.tipo==="suma"?a.sumar(v,h):a.multiplicar(v,h);return v;
}
function generar(n:Nodo,bits:number,r:RecursosExactos):CertificadoEvaluacionCompleja {
 r.paso();r.reservar(n.hs.length+2);const hs=n.hs.map(h=>generar(h,bits,r)),testigos:TestigoNumericoComplejo[]=[];
 const guardar=<T extends TestigoNumericoComplejo>(t:T):T["valor"]=>{
  r.reservar(1);if(testigos.length>=64)r.limite("evaluación compleja: testigos por nodo");testigos.push(t);return t.valor;
 };
 const a=new AritmeticaCompleja(bits,r,{
  pi:()=>guardar({tipo:"pi",valor:encerrarPiConRecursos(bits,r)}),
  exp:q=>guardar({tipo:"exp",valor:encerrarExponencialConRecursos(q,bits,r)}),
  ln:q=>guardar({tipo:"ln",valor:encerrarLogaritmoConRecursos(q,bits,r)}),
  atan:q=>guardar({tipo:"atan",valor:encerrarArcotangenteConRecursos(q,bits,r)}),
  trig:q=>guardar({tipo:"trig",valor:encerrarSenoCosenoConRecursos(q,bits,r)}),
  algebraico:p=>guardar({tipo:"algebraico",valor:encerrarNumeroAlgebraicoConRecursos(p,bits,r)}),
 });
 return {...operar(n,hs,a),hijos:hs,testigos};
}
function validarIntervalo(v:IntervaloReal,r:RecursosExactos):IntervaloReal {
 if(!v||typeof v!=="object")throw new FalloProveedor("entrada-invalida","intervalo complejo requerido");
 const inferior=r.entrada(v.inferior),superior=r.entrada(v.superior);
 if(r.comparar(inferior,superior)>0)throw new FalloProveedor("entrada-invalida","intervalo complejo invertido");return {inferior,superior};
}
function contiene(a:RectanguloComplejo,b:RectanguloComplejo,r:RecursosExactos):boolean {
 for(const k of ["real","imaginaria"] as const){
  const v=validarIntervalo(a[k],r);if(r.comparar(v.inferior,b[k].inferior)>0||r.comparar(v.superior,b[k].superior)<0)return false;
 }return true;
}
/** Replay visits the original admitted tree, checks every primitive witness
 * against its exact requested argument, and recomputes both interval coordinates.
 * It does not invoke the adaptive generator or trust offered intermediate bounds. */
function verificarNodo(n:Nodo,c:CertificadoEvaluacionCompleja,bits:number,r:RecursosExactos):boolean {
 r.paso();if(!c||!esLista(c.hijos)||c.hijos.length!==n.hs.length||!esLista(c.testigos)||c.testigos.length>64)return false;
 r.reservar(n.hs.length+c.testigos.length+2);
 validarIntervalo(c.real,r);validarIntervalo(c.imaginaria,r);
 for(let j=0;j<n.hs.length;j++)if(!verificarNodo(n.hs[j],c.hijos[j],bits,r))return false;
 let j=0;const invalidar=():never=>{r.paso(0);throw new FalloProveedor("entrada-invalida","testigo complejo incorrecto");};
 const siguiente=<K extends keyof ValoresTestigo>(tipo:K):ValoresTestigo[K]=>{
  const t=c.testigos[j++];if(!t||t.tipo!==tipo||!t.valor||t.valor.bitsAbsolutos!==bits)return invalidar();
  return t.valor as ValoresTestigo[K];
 };
 const a=new AritmeticaCompleja(bits,r,{
  pi:()=>{const v=siguiente("pi");if(!verificarEncierroPi(v,{recursos:r}))return invalidar();return v;},
  exp:q=>{const v=siguiente("exp");if(!verificarEncierroExponencial(q,v,{recursos:r}))return invalidar();return v;},
  ln:q=>{const v=siguiente("ln");if(!verificarEncierroLogaritmo(q,v,{recursos:r}))return invalidar();return v;},
  atan:q=>{const v=siguiente("atan");if(!verificarEncierroArcotangente(q,v,{recursos:r}))return invalidar();return v;},
  trig:q=>{const v=siguiente("trig");if(!verificarEncierroSenoCoseno(q,v,{recursos:r}))return invalidar();return v;},
  algebraico:p=>{const v=siguiente("algebraico");if(!verificarEncierroNumeroAlgebraico(p,v,{recursos:r}))return invalidar();return v;},
 });
 const v=operar(n,c.hijos,a);return j===c.testigos.length&&contiene(c,v,r);
}
function peticionValida(p:PeticionEvaluacionCompleja):void {
 if(!p||p.dominio!=="complejo"||p.rama!=="principal"||p.norma!=="maximo"||(p.bitsAbsolutos===undefined&&p.bitsRelativos===undefined)||
  [p.bitsAbsolutos,p.bitsRelativos].some(b=>b!==undefined&&(!Number.isSafeInteger(b)||b<1||b>1024)))
  throw new FalloProveedor("entrada-invalida","dominio complejo, rama principal, norma máximo y precisión binaria 1..1024 requeridos");
}
function preparar(p:PeticionEvaluacionCompleja,r:RecursosExactos):Nodo {
 const vs=p.sustituciones===undefined?[]:p.sustituciones;
 if(!esLista(vs))throw new FalloProveedor("entrada-invalida","sustituciones complejas: lista requerida");
 if(vs.length>r.p.nodos)r.limite("evaluación compleja: sustituciones");r.reservar(vs.length);const mapa=new Map<string,Expresion>();
 for(const v of vs){
  r.paso();if(!v||typeof v.simbolo!=="string"||v.simbolo.length>128||!/^[_\p{L}][_\p{L}\p{N}]*$/u.test(v.simbolo)||["pi","e","tau","phi","i"].includes(v.simbolo)||
   mapa.has(v.simbolo)||!v.valor||typeof v.valor!=="object")throw new FalloProveedor("entrada-invalida","sustitución compleja inválida, duplicada o reservada");
  r.reservar(v.simbolo.length);mapa.set(v.simbolo,v.valor);
 }
 return admitir(p.expresion,r,{n:0},1,mapa);
}
function precisionDe(p:PeticionEvaluacionCompleja):PrecisionEvaluacionReal {
 return p.bitsAbsolutos===undefined?{bitsRelativos:p.bitsRelativos}:{bitsAbsolutos:p.bitsAbsolutos,...(p.bitsRelativos===undefined?{}:{bitsRelativos:p.bitsRelativos})};
}
function cumple(p:PeticionEvaluacionCompleja,v:RectanguloComplejo,r:RecursosExactos):boolean {
 let ancho=CERO,magnitud=CERO;
 for(const k of ["real","imaginaria"] as const){
  const a=validarIntervalo(v[k],r),w=r.suma(a.superior,negado(a.inferior)),m=a.inferior.n>0n?a.inferior:a.superior.n<0n?negado(a.superior):CERO;
  if(r.comparar(w,ancho)>0)ancho=w;if(r.comparar(m,magnitud)>0)magnitud=m;
 }
 if(!ancho.n)return true;
 if(p.bitsAbsolutos!==undefined){r.comprobarBits(p.bitsAbsolutos+1);if(r.multiplicarEnteros(ancho.n,1n<<BigInt(p.bitsAbsolutos))<=ancho.d)return true;}
 if(p.bitsRelativos!==undefined&&magnitud.n){
  r.comprobarBits(p.bitsRelativos+1);return r.multiplicarEnteros(r.multiplicarEnteros(ancho.n,magnitud.d),1n<<BigInt(p.bitsRelativos))<=r.multiplicarEnteros(magnitud.n,ancho.d);
 }return false;
}
function verificar(p:PeticionEvaluacionCompleja,v:EvaluacionCompleja,r:RecursosExactos):boolean {
 peticionValida(p);if(!v||v.dominio!=="complejo"||v.rama!=="principal"||v.norma!=="maximo"||v.bitsAbsolutos!==p.bitsAbsolutos||v.bitsRelativos!==p.bitsRelativos||
  !Number.isSafeInteger(v.bitsTrabajo)||v.bitsTrabajo<Math.max(p.bitsAbsolutos??1,p.bitsRelativos??1)||v.bitsTrabajo>2048)return false;
 const n=preparar(p,r);return verificarNodo(n,v.certificado,v.bitsTrabajo,r)&&contiene(v,v.certificado,r)&&cumple(p,v,r);
}
export function encerrarExpresionComplejaConRecursos(p:PeticionEvaluacionCompleja,r:RecursosExactos):EvaluacionCompleja {
 peticionValida(p);const n=preparar(p,r);let bits=Math.max(p.bitsAbsolutos??1,p.bitsRelativos??1)+24;
 for(;;){
  let siguiente=Math.min(2048,Math.max(bits+24,2*bits));
  try{
   const c=generar(n,bits,r);
   if(cumple(p,c,r)){
    const v:EvaluacionCompleja={dominio:"complejo",rama:"principal",norma:"maximo",...precisionDe(p),bitsTrabajo:bits,real:c.real,imaginaria:c.imaginaria,certificado:c};
    if(!verificar(p,v,r)){r.paso(0);throw new Error("evaluación compleja: certificado generado rechazado");}return v;
   }
   siguiente=siguientePrecision(bits,p,[c.real,c.imaginaria],r);
  }catch(e){if(!(e instanceof Refinar))throw e;}
  if(bits===2048)r.limite("evaluación compleja: precisión o rama sin resolver tras refinamiento");bits=siguiente;
 }
}
export function encerrarExpresionCompleja(p:PeticionEvaluacionCompleja,opciones:OpcionesExactas={}):ResultadoExacto<EvaluacionCompleja>{
 return conRecursos(opciones,q=>encerrarExpresionComplejaConRecursos(p,q.r));
}
export function verificarEvaluacionCompleja(p:PeticionEvaluacionCompleja,v:EvaluacionCompleja,opciones:OpcionesExactas={}):boolean {
 const res=conRecursos(opciones,q=>{try{return verificar(p,v,q.r);}catch(e){if(e instanceof Refinar)return false;throw e;}});
 return res.estado==="calculado"&&res.valor;
}

/** Quantified range, separate from a closed-value precision request. bitsTrabajo
 * controls primitive rounding; it does not promise that f(rectangle) is narrow. */
export interface PeticionIntervaloComplejo {
 readonly dominio:"complejo";readonly rama:"principal";readonly norma:"maximo";
 readonly expresion:Expresion;readonly variable:string;readonly intervalo:RectanguloComplejo;readonly bitsTrabajo:number;
}
export interface EvaluacionIntervaloComplejo extends RectanguloComplejo {
 readonly dominio:"complejo";readonly rama:"principal";readonly norma:"maximo";
 readonly alcance:"rango-en-rectangulo-cerrado";readonly bitsTrabajo:number;
 readonly certificado:CertificadoEvaluacionCompleja;
}
function prepararRango(p:PeticionIntervaloComplejo,r:RecursosExactos):Nodo {
 if(!p||p.dominio!=="complejo"||p.rama!=="principal"||p.norma!=="maximo"||
  typeof p.variable!=="string"||p.variable.length>128||!/^[_\p{L}][_\p{L}\p{N}]*$/u.test(p.variable)||
  ["pi","e","tau","phi","i"].includes(p.variable)||!p.intervalo||
  !Number.isSafeInteger(p.bitsTrabajo)||p.bitsTrabajo<1||p.bitsTrabajo>2048)
  throw new FalloProveedor("entrada-invalida","rango complejo: dominio, rama principal, norma máximo, variable, rectángulo y trabajo 1..2048 requeridos");
 const valor={real:validarIntervalo(p.intervalo.real,r),imaginaria:validarIntervalo(p.intervalo.imaginaria,r)};
 return admitir(p.expresion,r,{n:0},1,undefined,{nombre:p.variable,valor});
}
function verificarRango(p:PeticionIntervaloComplejo,v:EvaluacionIntervaloComplejo,r:RecursosExactos):boolean {
 const n=prepararRango(p,r);
 return !!v&&v.dominio==="complejo"&&v.rama==="principal"&&v.norma==="maximo"&&
  v.alcance==="rango-en-rectangulo-cerrado"&&v.bitsTrabajo===p.bitsTrabajo&&
  verificarNodo(n,v.certificado,p.bitsTrabajo,r)&&contiene(v,v.certificado,r);
}
/** Internal candidate for a larger certificate. The owning operation must
 * independently replay every witness before returning or caching a result. */
export function construirRangoComplejoConRecursos(p:PeticionIntervaloComplejo,r:RecursosExactos):EvaluacionIntervaloComplejo {
 const n=prepararRango(p,r);
 try {
  const certificado=generar(n,p.bitsTrabajo,r);
  return {dominio:"complejo",rama:"principal",norma:"maximo",alcance:"rango-en-rectangulo-cerrado",bitsTrabajo:p.bitsTrabajo,
   real:certificado.real,imaginaria:certificado.imaginaria,certificado};
 }catch(e){if(e instanceof Refinar)throw new FalloProveedor("no-soportado","rango complejo: dominio o corte sin demostrar en todo el rectángulo");throw e;}
}
export function encerrarEnIntervaloComplejo(p:PeticionIntervaloComplejo,opciones:OpcionesExactas={}):ResultadoExacto<EvaluacionIntervaloComplejo> {
 return conRecursos(opciones,q=>{
  const v=construirRangoComplejoConRecursos(p,q.r);
  if(!verificarRango(p,v,q.r)){q.r.paso(0);throw new Error("rango complejo: certificado generado rechazado");}return v;
 });
}
export function verificarEvaluacionIntervaloComplejo(p:PeticionIntervaloComplejo,v:EvaluacionIntervaloComplejo,opciones:OpcionesExactas={}):boolean {
 const res=conRecursos(opciones,q=>{try{return verificarRango(p,v,q.r);}catch(e){if(e instanceof Refinar)return false;throw e;}});
 return res.estado==="calculado"&&res.valor;
}
