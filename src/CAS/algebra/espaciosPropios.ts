import {UNO,negado} from "../../math/racional";
import type {Polinomio} from "../../math/polinomio";
import type {Algebraico} from "../numeros/algebraico";
import {CampoRaizReal} from "./campoAlgebraico";
import {resolverLinealAlgebraico,verificarLinealAlgebraico,type LinealAlgebraicoExacto} from "./linealAlgebraica";
import {espectroRealMatrizExacta,verificarEspectroRealMatriz,type EspectroRealExacto} from "./espectro";
import type {MatrizRacional} from "./matrices";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import type {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
export interface EspacioPropioExacto {
  readonly valor:Algebraico;readonly dimension:number;
  readonly sistema:Exclude<LinealAlgebraicoExacto,{tipo:"incompatible"}>;
  readonly alcance:"nucleo-real-completo-de-A-menos-alpha-I";
}
export interface EspaciosPropiosReales {
  readonly espectro:EspectroRealExacto;readonly espacios:readonly EspacioPropioExacto[];
  readonly diagonalizableSobreReales:boolean;
  readonly alcance:"todos-los-espacios-propios-reales";
}
function desplazar(a:MatrizRacional,p:PolinomiosExactos):Polinomio[][] {
  const n=a.length;if(!n || a.some(f=>f.length!==n))throw new FalloProveedor("entrada-invalida","espacio propio de matriz cuadrada");
  if(n>12)throw new FalloProveedor("no-soportado","espacios propios de dimensión mayor que 12");
  p.r.reservar(n*n);
  return a.map((f,i)=>f.map((q,j)=>{const valor=p.r.entrada(q);return i===j?[valor,negado(UNO)]:valor.n?[valor]:[];}));
}
function mismaRaiz(a:Algebraico,b:Algebraico,p:PolinomiosExactos):boolean {
  const A=new CampoRaizReal(a,p),B=new CampoRaizReal(b,p);
  return p.iguales(A.modulo,B.modulo) && !p.r.comparar(A.raiz.a,B.raiz.a) && !p.r.comparar(A.raiz.b,B.raiz.b);
}
export function espacioPropioExacto(a:MatrizRacional,valor:Algebraico,opciones:OpcionesExactas={}):ResultadoExacto<EspacioPropioExacto> {
  return conRecursos(opciones,p=>{
    const B=desplazar(a,p),c=new CampoRaizReal(valor,p);p.r.reservar(a.length);const ceros:Polinomio[]=Array.from({length:a.length},()=>[]);
    const s=resolverLinealAlgebraico(c.raiz,B,ceros,{recursos:p.r});if(s.estado!=="calculado")throw new FalloProveedor(s.estado,s.motivo);
    if(s.valor.tipo==="incompatible")throw new Error("sistema homogéneo incompatible");
    return {valor:c.raiz,dimension:s.valor.baseNucleo.length,sistema:s.valor,alcance:"nucleo-real-completo-de-A-menos-alpha-I"};
  });
}
export function verificarEspacioPropio(a:MatrizRacional,valor:Algebraico,v:EspacioPropioExacto,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>{
    const B=desplazar(a,p);if(v.alcance!=="nucleo-real-completo-de-A-menos-alpha-I" || !mismaRaiz(valor,v.valor,p) || v.dimension!==v.sistema.baseNucleo.length)return false;
    p.r.reservar(a.length);return verificarLinealAlgebraico(valor,B,Array.from({length:a.length},()=>[]),v.sistema,{recursos:p.r});
  });return r.estado==="calculado" && r.valor;
}
/** Raíces y bases exactas; un núcleo de dimensión cero expresa que el α
 * solicitado no es autovalor. El análisis conjunto enumera todos los reales. */
export function espaciosPropiosRealesExactos(a:MatrizRacional,opciones:OpcionesExactas={}):ResultadoExacto<EspaciosPropiosReales> {
  return conRecursos(opciones,p=>{
    desplazar(a,p);const e=espectroRealMatrizExacta(a,{recursos:p.r});if(e.estado!=="calculado")throw new FalloProveedor(e.estado,e.motivo);
    const espacios=e.valor.reales.map(r=>{const s=espacioPropioExacto(a,r.valor,{recursos:p.r});if(s.estado!=="calculado")throw new FalloProveedor(s.estado,s.motivo);if(!s.valor.dimension)throw new Error("autovalor sin espacio propio");return s.valor;});
    return {espectro:e.valor,espacios,diagonalizableSobreReales:espacios.reduce((s,e)=>s+e.dimension,0)===a.length,alcance:"todos-los-espacios-propios-reales"};
  });
}
export function verificarEspaciosPropiosReales(a:MatrizRacional,v:EspaciosPropiosReales,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>{
    if(v.alcance!=="todos-los-espacios-propios-reales" || !verificarEspectroRealMatriz(a,v.espectro,{recursos:p.r}) || v.espacios.length!==v.espectro.reales.length)return false;
    for(let i=0;i<v.espacios.length;i++){const e=v.espacios[i];if(e.dimension<1 || e.dimension>v.espectro.reales[i].multiplicidadAlgebraica || !verificarEspacioPropio(a,v.espectro.reales[i].valor,e,{recursos:p.r}))return false;}
    return v.diagonalizableSobreReales===(v.espacios.reduce((s,e)=>s+e.dimension,0)===a.length);
  });return r.estado==="calculado" && r.valor;
}
