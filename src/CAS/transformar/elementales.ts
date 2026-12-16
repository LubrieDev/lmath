import { type Expresion, aplicacion, entero, potencia, producto, racional, suma } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { fichaDe } from "../registro/catalogo";
import { type Racional, UNO } from "../../math/racional";
import { type ContextoSimbolico, type Ley } from "./contrato";
import { consultarHecho } from "./supuestos";
import {prepararSupuestos,consultarEnRama} from "./condiciones";
import {FalloProveedor} from "./exactos/recursos";
import {resta} from "../nucleo/expresion";

export const LEYES_ELEMENTALES: readonly Ley[] = /* @__PURE__ */ Object.freeze([
  "paridad-funcion", "modulo-algebra", "pitagorica", "hiperbolica", "logaritmo-cuadrado",
  "composicion-exp-log", "cuadrado-raiz", "valor-notable", "composicion-inversa",
]);
/** Each context alternative must lie in the declared UNION, not necessarily
 * in the same component. Every endpoint keeps its own open/closed flag. */
function enRangoInversa(u:Expresion,funcion:string,c:ContextoSimbolico):boolean {
  const rangos=fichaDe(funcion)?.rangoReal;if(!rangos?.length)return false;
  if(rangos.some(i=>!i.inferior&&!i.superior))return true;
  const p=prepararSupuestos(c);if(p.estado!=="compatible")return false;
  try {
    return p.ramas.every(rama=>rangos.some(i=>{
      for(const [extremo,inferior] of [[i.inferior,true],[i.superior,false]] as const)if(extremo) {
        const op=inferior?extremo.cerrado?">=":">":extremo.cerrado?"<=":"<";
        let probado=false;
        try {probado=consultarEnRama(u,op,extremo.valor,rama,p.recursos)==="demostrado";}
        catch(e){if(!(e instanceof FalloProveedor)||e.estado!=="no-soportado")throw e;}
        if(!probado) {
          const d=inferior?resta(u,extremo.valor):resta(extremo.valor,u);
          if(consultarHecho(d,extremo.cerrado?"noNegativo":"positivo",c)!=="demostrado")return false;
        }
      }
      return true;
    }));
  }catch(e){if(e instanceof FalloProveedor)return false;throw e;}
}
function argumentoInversa(e:Expresion):Expresion|null {
  if(e.clase!=="aplicacion"||e.args.length!==1)return null;
  const f=e.args[0];return f.clase==="aplicacion"&&f.args.length===1&&fichaDe(e.funcion)?.inversa?.funcion===f.funcion?f.args[0]:null;
}
const numero = (e: Expresion, n: bigint): boolean => e.clase === "literal" && e.numero.clase === "racional" && e.numero.valor.n === n && e.numero.valor.d === 1n;
const unaria = <F extends string>(e: Expresion, f: F): e is Extract<Expresion, { clase: "aplicacion" }> & { readonly funcion: F } => e.clase === "aplicacion" && e.funcion === f && e.args.length === 1;
const cuadrado = (e: Expresion): Expresion | null => e.clase === "potencia" && numero(e.exponente, 2n) ? e.base : null;
const opuesto = (e: Expresion): Expresion | null => {
  if (e.clase !== "producto") return null;
  const i = e.factores.findIndex(f => numero(f, -1n));
  return i < 0 ? null : producto(e.factores.filter((_, j) => j !== i));
};
const natural = (e: Expresion): e is Extract<Expresion, { clase: "aplicacion" }> & { readonly funcion: "log" } => e.clase === "aplicacion" && e.funcion === "log" && e.args.length === 2 && e.args[1].clase === "constante" && e.args[1].nombre === "e";
const exponenteExp = (e: Expresion): Expresion | null => {
  if (unaria(e, "exp")) return e.args[0];
  if (e.clase === "potencia" && e.base.clase === "constante" && e.base.nombre === "e") return e.exponente;
  return null;
};
interface Termino { readonly coeficiente: Racional; readonly funcion: string; readonly argumento: Expresion }
function termino(e: Expresion): Termino | null {
  let coeficiente = UNO, base = e;
  if (e.clase === "producto" && e.factores.length === 2) {
    const i = e.factores.findIndex(f => f.clase === "literal" && f.numero.clase === "racional");
    if (i < 0) return null;
    const q = e.factores[i]; if (q.clase !== "literal" || q.numero.clase !== "racional") return null;
    coeficiente = q.numero.valor; base = e.factores[1-i];
  }
  const f = cuadrado(base);
  return f?.clase === "aplicacion" && f.args.length === 1 ? { coeficiente, funcion: f.funcion, argumento: f.args[0] } : null;
}
interface Par { readonly i: number; readonly j: number; readonly coeficiente: Racional }
function* pares(e: Expresion, hiperbolica: boolean, c: ContextoSimbolico): Generator<Par, void> {
  if (e.clase !== "suma") return;
  for (let i=0;i<e.sumandos.length;i++) {
    const a=termino(e.sumandos[i]); if (!a || a.funcion !== (hiperbolica ? "cosh" : "sin")) continue;
    for (let j=0;j<e.sumandos.length;j++) {
      const b=termino(e.sumandos[j]);
      if (!b || b.funcion !== (hiperbolica ? "sinh" : "cos") || !iguales(a.argumento,b.argumento) ||
        a.coeficiente.d !== b.coeficiente.d || a.coeficiente.n !== (hiperbolica ? -b.coeficiente.n : b.coeficiente.n)) continue;
      // The replacement removes every use of the common argument. A numerical
      // identity cannot discharge this definition obligation at a missing point.
      if (consultarHecho(a.argumento,"definida",c) === "demostrado") yield { i,j,coeficiente:a.coeficiente };
    }
  }
}
function notable(e: Expresion,c:ContextoSimbolico):Expresion|null {
  if(e.clase!=="aplicacion")return null;
  if(e.args.length===1&&e.args[0].clase==="literal"&&e.args[0].numero.clase==="racional"){
    const q=e.args[0].numero.valor,clave=q.d===1n?String(q.n):`${q.n}/${q.d}`;
    return fichaDe(e.funcion)?.valoresExactos?.get(clave)??null;
  }
  if(e.funcion==="log"&&e.args.length===2&&consultarHecho(e,"definida",c)==="demostrado") {
    if(numero(e.args[0],1n))return entero(0);
    if(iguales(e.args[0],e.args[1]))return entero(1);
  }return null;
}
/** Local proposals. Elementary identities are real identities; no complex
 * logarithm, forced branch cancellation or numerical sample is involved. */
export function proponerElemental(e:Expresion,ley:Ley,c:ContextoSimbolico):Expresion|null {
  switch(ley) {
    case "composicion-inversa": {
      const u=argumentoInversa(e);if(!u||e.clase!=="aplicacion")return null;
      if(e.funcion==="acosh"||e.funcion==="asech")return aplicacion("abs",[u]);
      return enRangoInversa(u,e.funcion,c)?u:null;
    }
    case "valor-notable": return notable(e,c);
    case "paridad-funcion": {
      if(e.clase!=="aplicacion"||e.args.length!==1)return null;
      const u=opuesto(e.args[0]),paridad=fichaDe(e.funcion)?.paridad;
      return u&&paridad ? paridad==="par"?aplicacion(e.funcion,[u]):producto([entero(-1),aplicacion(e.funcion,[u])]):null;
    }
    case "modulo-algebra": {
      if(unaria(e,"abs")) {
        if(unaria(e.args[0],"abs"))return e.args[0];
        const u=opuesto(e.args[0]);if(u)return aplicacion("abs",[u]);
      }
      const b=cuadrado(e);return b&&unaria(b,"abs")?potencia(b.args[0],entero(2)):null;
    }
    case "pitagorica":case "hiperbolica": {
      if(e.clase!=="suma")return null;
      const par=pares(e,ley==="hiperbolica",c).next().value;if(!par)return null;
      return suma([...e.sumandos.filter((_,i)=>i!==par.i&&i!==par.j),racional(par.coeficiente)]);
    }
    case "logaritmo-cuadrado": {
      if(e.clase!=="aplicacion"||e.funcion!=="log"||e.args.length!==2)return null;
      const u=cuadrado(e.args[0]);
      return u?producto([entero(2),aplicacion("log",[aplicacion("abs",[u]),e.args[1]])]):null;
    }
    case "composicion-exp-log": {
      if(natural(e))return exponenteExp(e.args[0]);
      if(unaria(e,"exp")&&natural(e.args[0])) {
        const u=e.args[0].args[0];return consultarHecho(u,"positivo",c)==="demostrado"?u:null;
      }return null;
    }
    case "cuadrado-raiz": {
      const b=cuadrado(e);if(!b||!unaria(b,"sqrt"))return null;
      const u=b.args[0];return consultarHecho(u,"noNegativo",c)==="demostrado"?u:null;
    }
    default:return null;
  }
}
/** Verifies a theorem instantiation, including its domain obligation, directly
 * against the supplied result. It never calls the proposal generator or search.
 * Shared syntax readers are not proofs; the tests compare all theorem families
 * with an independent CAS and inspect excluded points separately. */
export function certificarElemental(e:Expresion,v:Expresion,ley:Ley,c:ContextoSimbolico):boolean {
  switch(ley) {
    case "composicion-inversa": {
      const u=argumentoInversa(e);if(!u||e.clase!=="aplicacion")return false;
      if(e.funcion==="acosh"||e.funcion==="asech")return unaria(v,"abs")&&iguales(v.args[0],u);
      return iguales(v,u)&&enRangoInversa(u,e.funcion,c);
    }
    case "valor-notable": {
      const valor=notable(e,c);return valor!==null&&iguales(v,valor);
    }
    case "paridad-funcion": {
      if(e.clase!=="aplicacion"||e.args.length!==1)return false;
      const u=opuesto(e.args[0]),paridad=fichaDe(e.funcion)?.paridad;if(!u||!paridad)return false;
      if(paridad==="par")return v.clase==="aplicacion"&&v.funcion===e.funcion&&v.args.length===1&&iguales(v.args[0],u);
      const positivo=opuesto(v);return positivo!==null&&positivo.clase==="aplicacion"&&positivo.funcion===e.funcion&&positivo.args.length===1&&iguales(positivo.args[0],u);
    }
    case "modulo-algebra": {
      if(unaria(e,"abs")) {
        if(unaria(e.args[0],"abs"))return iguales(v,e.args[0]);
        const u=opuesto(e.args[0]);return u!==null&&unaria(v,"abs")&&iguales(v.args[0],u);
      }
      const a=cuadrado(e),b=cuadrado(v);
      return a!==null&&b!==null&&unaria(a,"abs")&&iguales(a.args[0],b);
    }
    case "pitagorica":case "hiperbolica": {
      if(e.clase!=="suma")return false;
      for(const par of pares(e,ley==="hiperbolica",c)) {
        const resto=e.sumandos.filter((_,i)=>i!==par.i&&i!==par.j);
        if(iguales(v,suma([...resto,racional(par.coeficiente)])))return true;
      }return false;
    }
    case "logaritmo-cuadrado": {
      if(e.clase!=="aplicacion"||e.funcion!=="log"||e.args.length!==2||v.clase!=="producto"||v.factores.length!==2)return false;
      const u=cuadrado(e.args[0]),f=v.factores[1];
      return u!==null&&numero(v.factores[0],2n)&&f.clase==="aplicacion"&&f.funcion==="log"&&f.args.length===2&&
        unaria(f.args[0],"abs")&&iguales(f.args[0].args[0],u)&&iguales(f.args[1],e.args[1]);
    }
    case "composicion-exp-log": {
      if(natural(e)) { const u=exponenteExp(e.args[0]);return u!==null&&iguales(u,v); }
      return unaria(e,"exp")&&natural(e.args[0])&&iguales(v,e.args[0].args[0])&&consultarHecho(v,"positivo",c)==="demostrado";
    }
    case "cuadrado-raiz": {
      const a=cuadrado(e);
      return a!==null&&unaria(a,"sqrt")&&iguales(v,a.args[0])&&consultarHecho(v,"noNegativo",c)==="demostrado";
    }
    default:return false;
  }
}
