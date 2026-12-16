import type { Polinomio } from "../../math/polinomio";
import { UNO } from "../../math/racional";
import type { Algebraico } from "../numeros/algebraico";
import { CampoRaizReal } from "./campoAlgebraico";
import { conRecursos,type ResultadoExacto } from "../transformar/exactos/proveedores";
import { verificarProveedorExacto } from "../transformar/exactos/verificar";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor,type OpcionesExactas } from "../transformar/exactos/recursos";
export interface PeticionLinealParametrica {
  /** a(p)*x=b(p); coeficientes polinómicos racionales totales. */
  readonly a:Polinomio; readonly b:Polinomio; readonly parametro:string; readonly variable:string;
}
export interface LinealParametricaExacta {
  readonly parametro:string; readonly variable:string;
  /** La rama genérica exige critico(p)!=0; las raíces son todas las excepciones. */
  readonly critico:Polinomio;
  readonly generica:{readonly tipo:"unica";readonly numerador:Polinomio;readonly denominador:Polinomio}|
    {readonly tipo:"familia"|"incompatible"};
  readonly excepciones:readonly {readonly parametro:Algebraico;readonly tipo:"familia"|"incompatible"}[];
  readonly alcance:"todos-los-parametros-reales-de-una-ecuacion-lineal";
}
function entrada(s:PeticionLinealParametrica,p:PolinomiosExactos):{a:Polinomio;b:Polinomio;critico:Polinomio} {
  if(s.parametro===s.variable || ![s.parametro,s.variable].every(v=>/^[A-Za-z]$/.test(v) && v!=="e")) throw new FalloProveedor("entrada-invalida","variable y parámetro escalares distintos");
  const a=p.entrada(s.a),b=p.entrada(s.b),f=a.length?a:b;
  return {a,b,critico:f.length>1?p.libre(f):[UNO]};
}
export function resolverLinealParametrica(s:PeticionLinealParametrica,opciones:OpcionesExactas={}):ResultadoExacto<LinealParametricaExacta> {
  return conRecursos(opciones,p=>{
    const {a,b,critico}=entrada(s,p);
    let generica:LinealParametricaExacta["generica"];
    if(a.length) {const g=p.mcd(a,b),N=p.exacta(b,g),D=p.exacta(a,g),k=p.r.cociente(UNO,D[D.length-1]); generica={tipo:"unica",numerador:p.escalar(N,k),denominador:p.escalar(D,k)};}
    else generica={tipo:b.length?"incompatible":"familia"};
    const excepciones=p.raices(critico).map(parametro=>{const c=new CampoRaizReal(parametro,p);
      return {parametro,tipo:c.cero(b)?"familia" as const:"incompatible" as const};});
    return {parametro:s.parametro,variable:s.variable,critico,generica,excepciones,alcance:"todos-los-parametros-reales-de-una-ecuacion-lineal"};
  });
}
/** Comprueba todas las excepciones con Sturm y la identidad de la solución
 * racional fuera de ellas; nunca divide por un pivote simbólico sin casos. */
export function verificarLinealParametrica(s:PeticionLinealParametrica,v:LinealParametricaExacta,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>{
    const {a,b,critico}=entrada(s,p);
    if(v.parametro!==s.parametro || v.variable!==s.variable || v.alcance!=="todos-los-parametros-reales-de-una-ecuacion-lineal" || !p.iguales(critico,p.entrada(v.critico))) return false;
    if(verificarProveedorExacto({operacion:"raices",polinomio:critico},{operacion:"raices",raices:v.excepciones.map(e=>e.parametro)},{recursos:p.r}).estado!=="demostrada") return false;
    if(a.length) {
      if(v.generica.tipo!=="unica") return false;
      const N=p.entrada(v.generica.numerador),D=p.entrada(v.generica.denominador);
      if(!D.length || !p.iguales(D,p.monico(D)) || p.mcd(N,D).length!==1 || !p.iguales(p.producto(a,N),p.producto(b,D))) return false;
      // Cada cero del denominador reducido debe pertenecer a las excepciones.
      if(p.dividir(critico,p.libre(D)).resto.length) return false;
    } else if(v.generica.tipo!==(b.length?"incompatible":"familia")) return false;
    for(const e of v.excepciones) {const c=new CampoRaizReal(e.parametro,p);
      if(!c.cero(a) || e.tipo!==(c.cero(b)?"familia":"incompatible")) return false;
    }
    return true;
  });
  return r.estado==="calculado" && r.valor;
}
