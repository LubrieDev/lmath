import {type Expresion,entero,racional,simbolo,potencia,producto,suma} from "../nucleo/expresion";
import {normalizar} from "../normal/canonica";
import {type Polinomio} from "../../math/polinomio";
import {type PrimitivaRacional,verificarPrimitivaRacional} from "./integralRacional";
import {leerTextoRacional,gradosTextoRacional,opcionesTextoRacional,peticionIntegralTextoRacional} from "./racionalTexto";
import {leerEntradaSimbolica} from "../io/leer/latex";
import {polinomioComoExpresion} from "../algebra/operacionesExpresion";
import {expresionExactaTexto} from "../presentacion/texto";
import {expresionExactaLatex,ErrorPresentacion} from "../presentacion/latex";
import {extraerFraccion,type FraccionExacta} from "../transformar/exactos/proveedores";
import {verificarProveedorExacto} from "../transformar/exactos/verificar";
import {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {RecursosExactos,FalloProveedor,type OpcionesExactas,type PresupuestoExacto} from "../transformar/exactos/recursos";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";
export type OpcionesPresentacionRacional=OpcionesExactas & {readonly intervalo?:readonly [string,string]};
export type PresentacionRacionalTexto=
 | {readonly estado:"verificada";readonly texto:string;readonly latex:string;readonly expresion:Expresion;readonly fraccion:FraccionExacta}
 | {readonly estado:"no-soportado"|"conservada";readonly motivo:string};
function dominio(f:FraccionExacta,p:PolinomiosExactos):Polinomio {
 let v:Polinomio=[p.r.racional(1n)];
 for(const a of f.exclusiones){
  p.r.paso();if(!a.length)return [];
  if(a.length===1)continue;const b=p.libre(a);v=p.monico(p.producto(v,p.exacta(b,p.mcd(v,b))));
 }return v;
}
function leer(texto:string):Expresion|null {
 const e=leerTextoRacional(texto);return e&&gradosTextoRacional(e)?e:null;
}
/** Clear coefficient denominators in the AST before writing. No float recovery,
 * simplification, or variable cancellation occurs in this presentation step. */
function cuerpo(f:FraccionExacta,p:PolinomiosExactos,conservarHuecos=false):Expresion {
 // A scalar cannot print a separate guard. Keep removable holes by multiplying
 // numerator and denominator by their missing square-free factors. The later
 // identity/domain checker re-extracts the written expression independently.
 const da=conservarHuecos?dominio(f,p):null,h=da?p.exacta(da,p.mcd(da,f.denominador)):null;
 const numerador=h?p.producto(f.numerador,h):f.numerador,denominador=h?p.producto(f.denominador,h):f.denominador;
 let d=1n;
 for(const q of [...numerador,...denominador]){
  let a=d,b=q.d;while(b){p.r.paso();[a,b]=[b,a%b];}d=p.r.multiplicarEnteros(d/a,q.d);
 }
 const escalar=(a:Polinomio)=>polinomioComoExpresion(p.escalar(a,p.r.racional(d)),"x"),n=escalar(numerador),den=escalar(denominador);
 return denominador.length===1&&d===1n?n:producto([n,potencia(den,entero(-1))]);
}
function misma(a:FraccionExacta,b:FraccionExacta,p:PolinomiosExactos,intervalo?:readonly [string,string]):boolean {
 if(!p.iguales(p.producto(a.numerador,b.denominador),p.producto(b.numerador,a.denominador)))return false;
 const da=dominio(a,p),db=dominio(b,p);if(p.iguales(da,db))return true;
 if(!intervalo||!da.length||!db.length)return false;
 // Compare the symmetric difference of excluded zero sets. Only an explicit,
 // exactly read finite interval can permit dropping exclusions outside it.
 const comunes=p.mcd(da,db),diferencia=p.producto(p.exacta(da,comunes),p.exacta(db,comunes));
 const limites=peticionIntegralTextoRacional("0",intervalo[0],intervalo[1],p);
 if(limites.inferior.tipo!=="finito"||limites.superior.tipo!=="finito")return false;
 let lo=limites.inferior.valor,hi=limites.superior.valor;if(p.r.comparar(lo,hi)>0)[lo,hi]=[hi,lo];
 if(!p.evaluar(diferencia,lo).n||!p.evaluar(diferencia,hi).n)return false;
 const cadena=p.sturm(diferencia);return p.variaciones(cadena,lo)===p.variaciones(cadena,hi);
}
function presentar(original:Expresion,f:FraccionExacta,p:PolinomiosExactos,propuesta?:string,intervalo?:readonly [string,string],conservarHuecos=false,formato?:(texto:string,opciones:OpcionesExactas)=>string):PresentacionRacionalTexto {
 if(!dominio(f,p).length)return {estado:"conservada",motivo:"dominio racional vacío"};
 const e=cuerpo(f,p,conservarHuecos);let texto=expresionExactaTexto(e);
 const inverso=e.clase==="producto"?e.factores[e.factores.length-1]:undefined;
 if((conservarHuecos||formato)&&e.clase==="producto"&&inverso?.clase==="potencia"&&
  inverso.exponente.clase==="literal"&&inverso.exponente.numero.clase==="racional"&&
  inverso.exponente.numero.valor.n===-1n&&inverso.exponente.numero.valor.d===1n)
  texto=`(${expresionExactaTexto(producto(e.factores.slice(0,-1)))} / ${expresionExactaTexto(inverso.base)})`;
 const latex=expresionExactaLatex(e).replace(/\\cdot (?=x(?:\b|\^))/g,"");
 const validar=(s:string):boolean=>{
  try{const a=conservarHuecos||formato?leerTextoRacional(s):leer(s);return !!a&&misma(f,extraerFraccion(a,"x",p),p,intervalo);}
  catch(e){if(e instanceof FalloProveedor&&e.estado==="no-soportado")return false;throw e;}
 };
 if(!validar(texto)||!validar(latex))return {estado:"conservada",motivo:"presentación racional sin identidad y dominio exactos"};
 if(formato){const candidata=formato(texto,{recursos:p.r});if(validar(candidata))texto=candidata;}
 if(verificarProveedorExacto({operacion:"fraccion",expresion:original,variable:"x"},{operacion:"fraccion",fraccion:f},{recursos:p.r}).estado!=="demostrada"){
  p.r.paso(0);return {estado:"conservada",motivo:"fracción de origen no verificada"};
 }
 p.r.paso(0);return {estado:"verificada",texto,latex:propuesta&&validar(propuesta)?propuesta:latex,expresion:e,fraccion:f};
}
export const LIMITES_SIMPLIFICACION_RACIONAL_TEXTO=/* @__PURE__ */ Object.freeze({
 caracteres:512,nodosEntrada:96,profundidadEntrada:12,operaciones:40000,celdas:24000,
 bits:1024,grado:24,nodos:512,profundidad:48,milisegundos:plazoSeguridad(24),
});
/** Recognize bounded nested or coupled inverse/zero-power domains with
 * symbolic coefficients. The historical sample guard cannot certify the lost
 * hypersurfaces. Preserve the original until coefficient-field proof exists. */
function racionalParametricaParcial(e:Expresion):boolean {
 let nodos=0,anidada=false,acoplada=false;
 const visitar=(e:Expresion,nivel=1,inversos=0):Set<string>|null=>{
  if(++nodos>96||nivel>12)return null;
  if(e.clase==="literal")return e.numero.clase==="racional"?new Set():null;
  if(e.clase==="simbolo")return new Set([e.nombre]);
  if(e.clase==="suma"||e.clase==="producto"){
   const nombres=new Set<string>();
   for(const h of e.clase==="suma"?e.sumandos:e.factores){const ns=visitar(h,nivel+1,inversos);if(!ns)return null;for(const n of ns)nombres.add(n);}
   return nombres;
  }
  if(e.clase!=="potencia")return null;
  // Reuse the bounded exact structural normalizer for written integer powers.
  const q=normalizar(e.exponente);
  if(q.clase!=="literal"||q.numero.clase!=="racional"||q.numero.valor.d!==1n)return null;
  const profundidad=inversos+(q.numero.valor.n<=0n?1:0);anidada||=profundidad>=2;
  const b=visitar(e.base,nivel+1,profundidad),k=visitar(e.exponente,nivel+1,inversos);
  if(!b||!k)return null;
  acoplada||=q.numero.valor.n<=0n&&b.size>1;
  return new Set([...b,...k]);
 };
 const simbolos=visitar(e);return !!simbolos&&simbolos.size>1&&(anidada||acoplada);
}
/** Productive scalar simplification over Q(x), with original holes encoded in
 * the quotient itself. Admission, proof and presentation share one 24-ms cap.
 * An admitted interruption must not fall through to approximate arithmetic.
 * Optional formatting receives this same session for any nested exact work;
 * existing single-argument callbacks remain valid. */
export function simplificarRacionalTexto(texto:string,opciones:OpcionesPresentacionRacional={},formato?:(texto:string,opciones:OpcionesExactas)=>string):PresentacionRacionalTexto {
 const gramatica=texto.replace(/\\(?:frac|cdot|times|left|right)/g,"").replace(/(\d)[eE][+-]?\d+/g,"$1");
 if(!texto.trim()||/[^0-9x.\s+*/^(){}-]/.test(gramatica)){
  const entrada=texto.length<=512?leerEntradaSimbolica(texto,"lmath"):null;
  if(entrada&&racionalParametricaParcial(entrada.expresion))return {estado:"conservada",motivo:"dominio racional paramétrico sin prueba completa"};
  return {estado:"no-soportado",motivo:"fuera del texto racional univariante"};
 }
 if(texto.length>LIMITES_SIMPLIFICACION_RACIONAL_TEXTO.caracteres)return {estado:"conservada",motivo:"texto racional demasiado grande"};
 let admitida=false;
 try{
  const limites:PresupuestoExacto=LIMITES_SIMPLIFICACION_RACIONAL_TEXTO;
  const p=new PolinomiosExactos(new RecursosExactos(opcionesTextoRacional(opciones,limites)));
  const original=leerTextoRacional(texto);p.r.paso(0);
  if(!original)return {estado:"conservada",motivo:"estructura racional fuera del límite de admisión"};
  const f=extraerFraccion(original,"x",p);
  admitida=true;
  const conservarHuecos=!opciones.intervalo||!misma(f,{...f,exclusiones:[f.denominador]},p,opciones.intervalo);
  return presentar(original,f,p,undefined,opciones.intervalo,conservarHuecos,formato);
 }catch(e){if(e instanceof FalloProveedor||e instanceof ErrorPresentacion)return {estado:!admitida&&e instanceof FalloProveedor&&e.estado==="no-soportado"?"no-soportado":"conservada",motivo:e instanceof FalloProveedor?`${e.estado}: ${e.motivo}`:e.motivo};throw e;}
}
/** Exact value AND domain checking gates every compatibility proposal. A lost
 * exclusion inside the requested interval, or a numerically close coefficient,
 * is insufficient for adoption. Without an interval the entire domain must match. */
export function presentarRacionalTexto(texto:string,opciones:OpcionesPresentacionRacional={},propuesta?:string):PresentacionRacionalTexto {
 const original=leer(texto);if(!original)return {estado:"no-soportado",motivo:"fuera del texto racional acotado"};
 try{
  const p=new PolinomiosExactos(new RecursosExactos(opcionesTextoRacional(opciones)));
  return presentar(original,extraerFraccion(original,"x",p),p,propuesta,opciones.intervalo);
 }catch(e){if(e instanceof FalloProveedor||e instanceof ErrorPresentacion)return {estado:"conservada",motivo:e instanceof FalloProveedor?`${e.estado}: ${e.motivo}`:e.motivo};throw e;}
}
/** Integrate a Laurent polynomial directly over Q. Its exact raw-source
 * derivative and every offered text/LaTeX form are checked before publication.
 * Logarithmic terms and nonmonomial denominators retain their existing routes. */
export function primitivaLaurentTexto(texto:string,opciones:OpcionesExactas={},propuesta?:string):PresentacionRacionalTexto {
 const original=leer(texto);if(!original)return {estado:"no-soportado",motivo:"fuera del texto racional acotado"};
 try{
  const p=new PolinomiosExactos(new RecursosExactos(opcionesTextoRacional(opciones))),f=extraerFraccion(original,"x",p),k=f.denominador.length-1;
  if(f.denominador.some((q,i)=>i!==k&&q.n)||f.numerador[k-1]?.n)return {estado:"no-soportado",motivo:"fuera de las primitivas racionales de Laurent"};
  if(!dominio(f,p).length)return {estado:"conservada",motivo:"dominio racional vacío"};
  const ts=f.numerador.flatMap((q,i)=>q.n?[producto([racional(p.r.cociente(q,p.r.racional(BigInt(i-k+1)))),potencia(simbolo("x"),entero(i-k+1))])]:[]);
  const primitiva=ts.length===1?ts[0]:suma(ts),certificado:PrimitivaRacional={primitiva,variable:"x",exclusiones:f.exclusiones,metodo:"division-parciales-lineales-cuadraticas",identidad:"derivada-verificada-exactamente"};
  if(!verificarPrimitivaRacional(original,certificado,{recursos:p.r})){p.r.paso(0);return {estado:"conservada",motivo:"derivada racional no verificada"};}
  const salida=presentarRacionalTexto(expresionExactaTexto(primitiva),{recursos:p.r});
  if(salida.estado!=="verificada")return salida;
  for(const s of [salida.texto,salida.latex]){
   const leida=leerEntradaSimbolica(s,"matematico");if(!leida||!verificarPrimitivaRacional(original,{...certificado,primitiva:leida.expresion},{recursos:p.r})){
    p.r.paso(0);return {estado:"conservada",motivo:"primitiva presentada sin derivada exacta"};
   }
  }
  const candidata=propuesta&&leerEntradaSimbolica(propuesta,"matematico");
  const valida=candidata&&verificarPrimitivaRacional(original,{...certificado,primitiva:candidata.expresion},{recursos:p.r});
  p.r.paso(0);return {...salida,latex:valida?propuesta:salida.latex};
 }catch(e){if(e instanceof FalloProveedor||e instanceof ErrorPresentacion)return {estado:"conservada",motivo:e instanceof FalloProveedor?`${e.estado}: ${e.motivo}`:e.motivo};throw e;}
}
