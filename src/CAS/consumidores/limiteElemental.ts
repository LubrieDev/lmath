import {CERO} from "../../math/racional";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import type {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {limiteRacional,verificarLimiteRacional,type PeticionLimiteRacional,type LimiteRacional,type ValorLimiteRacional} from "./limiteRacional";
import {serieElemental,verificarSerieElemental,type SerieElemental} from "./serieElemental";
export interface LimiteElemental {
  readonly limite:LimiteRacional;
  readonly certificado:{readonly tipo:"racional"}|{readonly tipo:"serie-elemental";readonly serie:SerieElemental};
}
function validar(s:PeticionLimiteRacional,p:PolinomiosExactos):void {
  if(!["izquierda","derecha","ambas"].includes(s.direccion)||!s.variable || !/^[A-Za-z]$/.test(s.variable)||s.variable==="e")throw new FalloProveedor("entrada-invalida","dirección o variable de límite elemental");
  if(s.punto.tipo==="finito")p.r.entrada(s.punto.valor);
  else if(s.punto.tipo!=="infinito" || ![1,-1].includes(s.punto.signo))throw new FalloProveedor("entrada-invalida","punto de límite elemental");
}
function dominante(s:PeticionLimiteRacional,serie:SerieElemental):LimiteRacional {
  if(!serie.coeficientes.length || serie.inicio>0)return {tipo:"finito",valor:CERO};
  if(serie.inicio===0)return {tipo:"finito",valor:serie.coeficientes[0]};
  const signo=serie.coeficientes[0].n>0n?1:-1;
  const derecha:ValorLimiteRacional={tipo:"infinito",signo},izquierda:ValorLimiteRacional={tipo:"infinito",signo:(serie.inicio%2?-signo:signo) as 1|-1};
  return s.direccion==="izquierda"?izquierda:s.direccion==="derecha"?derecha:izquierda.signo===derecha.signo?derecha:{tipo:"no-existe",izquierda,derecha};
}
function iguales(a:LimiteRacional,b:LimiteRacional,p:PolinomiosExactos):boolean {
  if(a.tipo!==b.tipo)return false;
  if(a.tipo==="finito" && b.tipo==="finito")return !p.r.comparar(p.r.entrada(a.valor),p.r.entrada(b.valor));
  if(a.tipo==="infinito" && b.tipo==="infinito")return a.signo===b.signo;
  return a.tipo==="no-existe" && b.tipo==="no-existe" && iguales(a.izquierda,b.izquierda,p) && iguales(a.derecha,b.derecha,p);
}
/** Límites racionales o de un germen meromorfo elemental admitido. No confunde
 * una singularidad esencial/oscilatoria con un polo de Laurent. */
export function limiteElemental(s:PeticionLimiteRacional,opciones:OpcionesExactas={}):ResultadoExacto<LimiteElemental> {
  return conRecursos(opciones,p=>{
    validar(s,p);const r=limiteRacional(s,{recursos:p.r});
    if(r.estado==="calculado")return {limite:r.valor,certificado:{tipo:"racional" as const}};
    if(r.estado!=="no-soportado")throw new FalloProveedor(r.estado,r.motivo);
    if(s.punto.tipo!=="finito")throw new FalloProveedor("no-soportado","asintótica elemental en infinito no admitida");
    const serie=serieElemental({expresion:s.expresion,variable:s.variable,centro:s.punto.valor,orden:1},{recursos:p.r});
    if(serie.estado!=="calculado")throw new FalloProveedor(serie.estado,serie.motivo);
    return {limite:dominante(s,serie.valor),certificado:{tipo:"serie-elemental" as const,serie:serie.valor}};
  });
}
export function verificarLimiteElemental(s:PeticionLimiteRacional,v:LimiteElemental,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>{
    validar(s,p);if(v.certificado.tipo==="racional")return verificarLimiteRacional(s,v.limite,{recursos:p.r});
    if(v.certificado.tipo!=="serie-elemental" || s.punto.tipo!=="finito")return false;
    if(!verificarSerieElemental({expresion:s.expresion,variable:s.variable,centro:s.punto.valor,orden:1},v.certificado.serie,{recursos:p.r}))return false;
    return iguales(v.limite,dominante(s,v.certificado.serie),p);
  });return r.estado==="calculado" && r.valor;
}
