// Membership of one ORIGINAL equation at a system candidate. This is a
// consumer of the existing scalar evaluator, not a second equation solver.
import {compilarCampo} from "../algebra/evaluador";
import {normalizarEntrada} from "../algebra/parser";
import {insertarProductoImplicito} from "../engine/parsing/productoImplicito";
import {encerrarExpresionReal,leerEntradaSimbolica,racional,entero,suma,producto,aplicacion,resta,
 ejecutarConRecursos,extraerPolinomiosMultivariantes,terminoEscalar,sustituirLibres,ErrorAmbito,
 reducirCerosElementales,verificarCerosElementales,comprobarPuntoAlgebraico,
 type Expresion,type OpcionesExactas} from "../CAS/api";
import {esCero,rac} from "./racional";
import {exacto,productoE,sumaE,type ValorExacto} from "./simbolico/valorExacto";
import type {Solucion} from "./resolverSistema";
import { plazoSeguridad } from "../CAS/api";

export type ComprobacionSistema={readonly estado:"si"|"no"|"incierto";readonly exacta:boolean;readonly motivo?:"presupuesto"|"cancelado"|"no-soportado"|"entrada-invalida"};
const incierto:ComprobacionSistema={estado:"incierto",exacta:false};
const expresionValor=(v:ValorExacto):Expresion=>esCero(v.b)?racional(v.a):
 suma([racional(v.a),producto([racional(v.b),aplicacion("sqrt",[entero(v.d)])])]);

/** Exact singleton zero proves membership; an enclosure containing zero does
 * not. Numerical fallback is explicitly approximate, uses the graph's real
 * power/root/domain semantics, and never coerces Complex values into numbers. */
export function prepararCondicionSistema(texto:string,opciones:OpcionesExactas={}):
 (s:Solucion)=>ComprobacionSistema {
 if(texto.length>4096)return ()=>incierto;
 const lados=texto.split("=");if(lados.length>2)return ()=>incierto;
 const izq=lados.length===1?"y":lados[0],der=lados[lados.length-1];
 const a=leerEntradaSimbolica(izq,"lmath")?.expresion,b=leerEntradaSimbolica(der,"lmath")?.expresion;
 let f:ReturnType<typeof compilarCampo>|undefined,g:ReturnType<typeof compilarCampo>|undefined;
 try {
  const norm=(s:string)=>insertarProductoImplicito(normalizarEntrada(s.trim()));
  f=compilarCampo(norm(izq));g=compilarCampo(norm(der));
 }catch{/* Unsupported historical syntax is unknown, never an equality. */}
 const presupuesto={...opciones.presupuesto,milisegundos:Math.min(plazoSeguridad(24),opciones.presupuesto?.milisegundos??plazoSeguridad(24)),
  operaciones:Math.min(40000,opciones.presupuesto?.operaciones??40000),celdas:Math.min(24000,opciones.presupuesto?.celdas??24000)};
 return s=>{
  if(!Number.isFinite(s.x)||!Number.isFinite(s.y))return {estado:"no",exacta:true};
  if(a&&b&&s.algebraico){
   const r=comprobarPuntoAlgebraico(resta(a,b),s.algebraico,{...opciones,presupuesto});
   return r.estado==="calculado"?{estado:r.valor?"si":"no",exacta:true}:{...incierto,motivo:r.estado};
  }
  if(a&&b&&s.exactoX&&s.exactoY){
   const x=s.exactoX,y=s.exactoY,expresion=resta(a,b);
   const exacta=ejecutarConRecursos({...opciones,presupuesto},recursos=>{
    // Small TOTAL polynomials only: the existing own extractor visits every
    // original operand and refuses holes/nonpositive variable powers. Evaluate
    // their sparse monomials with the existing quadratic-field operations,
    // without intervalizing sqrt(d) and losing its algebraic dependence.
    const pol=extraerPolinomiosMultivariantes([expresion],["x","y"],{recursos});
    if(pol.estado==="calculado"&&pol.valor[0].length<=16&&
      pol.valor[0].every(t=>t.exponentes[0]+t.exponentes[1]<=2)){
     let valor:ValorExacto|null=exacto(rac(0n));
     const pequeno=(v:ValorExacto)=>[v.a.n,v.a.d,v.b.n,v.b.d,v.d].every(n=>n.toString(2).length<=256);
     if(pequeno(x)&&pequeno(y))for(const t of pol.valor[0]){
      let termino:ValorExacto|null=exacto(recursos.entrada(t.coeficiente));
      for(let eje=0;eje<2;eje++)for(let i=0;i<t.exponentes[eje];i++){
       recursos.paso();termino=termino&&productoE(termino,eje===0?x:y);
       if(termino){recursos.entrada(termino.a);recursos.entrada(termino.b);}
      }
      valor=valor&&termino&&sumaE(valor,termino);
      if(valor){recursos.entrada(valor.a);recursos.entrada(valor.b);}
     }else valor=null;
     if(valor)return {estado:!valor.a.n&&!valor.b.n?"si":"no",exacta:true} as ComprobacionSistema;
    }
    recursos.paso(0); // An exhausted extraction cannot restart via another route.
    let cerrado;
    try{cerrado=sustituirLibres(terminoEscalar(expresion),new Map([
      ["x",terminoEscalar(expresionValor(x))],["y",terminoEscalar(expresionValor(y))]
    ]),{nodos:recursos.p.nodos,profundidad:recursos.p.profundidad});}
    catch(e){if(!(e instanceof ErrorAmbito))throw e;if(e.motivo==="presupuesto")recursos.limite("sustitución de pertenencia");}
    if(cerrado?.tipo==="escalar"){
      const red=reducirCerosElementales(cerrado.expresion,{recursos});
      recursos.paso(0);
      if(red.estado==="calculado"&&red.valor.pasos.length&&verificarCerosElementales(cerrado.expresion,red.valor,{recursos})){
        const v=encerrarExpresionReal({dominio:"real",expresion:red.valor.reducida,bitsAbsolutos:64},{recursos});
        recursos.paso(0);
        if(v.estado==="calculado"){
          if(v.valor.inferior.n>0n||v.valor.superior.n<0n)return {estado:"no",exacta:true} as ComprobacionSistema;
          if(!v.valor.inferior.n&&!v.valor.superior.n)return {estado:"si",exacta:true} as ComprobacionSistema;
        }
      }
    }
    recursos.paso(0);
    const r=encerrarExpresionReal({dominio:"real",expresion,bitsAbsolutos:64,
     sustituciones:[{simbolo:"x",valor:expresionValor(x)},{simbolo:"y",valor:expresionValor(y)}]},{recursos});
    if(r.estado!=="calculado")return incierto;
    const {inferior,superior}=r.valor;
    if(inferior.n>0n||superior.n<0n)return {estado:"no",exacta:true} as ComprobacionSistema;
    if(inferior.n===0n&&superior.n===0n)return {estado:"si",exacta:true} as ComprobacionSistema;
    return undefined;
   });
   if(exacta.estado!=="calculado")return {...incierto,motivo:exacta.estado};
   if(exacta.valor)return exacta.valor;
  }else if(opciones.cancelado?.())return incierto;
  if(!f||!g)return incierto;
  const u=f(s.x,s.y),v=g(s.x,s.y);
  if(typeof u!=="number"||typeof v!=="number"||!Number.isFinite(u)||!Number.isFinite(v))return incierto;
  // Residual testing is only an estimate, never an exact proof. Avoid the old
  // quadratic coordinate scale, which accepted large residuals far from zero.
  const tolerancia=128*Number.EPSILON*Math.max(1,Math.abs(s.x),Math.abs(s.y),Math.abs(u),Math.abs(v));
  return {estado:Math.abs(u-v)<=tolerancia?"si":"no",exacta:false};
 };
}
