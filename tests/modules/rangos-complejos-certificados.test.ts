import {describe,test,assert,igual} from "../runner";
import {encerrarEnIntervaloComplejo,verificarEvaluacionIntervaloComplejo,encerrarExpresionCompleja,leerEntradaSimbolica,type PeticionIntervaloComplejo,type OpcionesExactas} from "../../src/CAS/api";
import {rac,aNumero} from "../../src/math/racional";
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const i=(a:number,b:number)=>({inferior:rac(BigInt(a)),superior:rac(BigInt(b))});
const o:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
const pedir=(s:string,real=i(-1,1),imaginaria=i(1,2)):PeticionIntervaloComplejo=>({dominio:"complejo",rama:"principal",norma:"maximo",expresion:leer(s),variable:"z",intervalo:{real,imaginaria},bitsTrabajo:64});
describe("Rangos complejos con rama explícita",()=>{
 test("la variable cuantificada no amplía sustituciones ni peticiones cerradas",()=>{
  const p=pedir("z+i"),r=encerrarEnIntervaloComplejo(p,o);
  assert(r.estado==="calculado","rango cerrado definido");if(r.estado!=="calculado")return;
  igual(r.valor.real.inferior.n,-1n);igual(r.valor.real.superior.n,1n);igual(r.valor.imaginaria.inferior.n,2n);igual(r.valor.imaginaria.superior.n,3n);
  assert(verificarEvaluacionIntervaloComplejo(p,r.valor,o),"replay independiente");
  igual(encerrarExpresionCompleja({dominio:"complejo",rama:"principal",norma:"maximo",expresion:p.expresion,bitsAbsolutos:64},o).estado,"no-soportado");
  igual(encerrarEnIntervaloComplejo({...p,expresion:leer("z+w")},o).estado,"no-soportado");
 });
 test("los bits de trabajo no afirman una anchura final ni dependencia exacta",()=>{
  const r=encerrarEnIntervaloComplejo(pedir("z-z"),o);assert(r.estado==="calculado","rango dependiente conservador");
  if(r.estado!=="calculado")return;assert(r.valor.real.inferior.n<0n&&r.valor.real.superior.n>0n,"contener cero no prueba igualdad");
 });
 test("potencias e inversos encierran muestras de todo el rectángulo",()=>{
  for(const fuente of ["z^2","1/z","exp(z)"]){
   const p=pedir(fuente),r=encerrarEnIntervaloComplejo(p,o);assert(r.estado==="calculado",fuente);if(r.estado!=="calculado")continue;
   assert(verificarEvaluacionIntervaloComplejo(p,r.valor,o),"prueba de rango");
   for(const x of [-1,0,1])for(const y of [1,1.5,2]){
    const z=fuente==="z^2"?[x*x-y*y,2*x*y]:fuente==="1/z"?[x/(x*x+y*y),-y/(x*x+y*y)]:[Math.exp(x)*Math.cos(y),Math.exp(x)*Math.sin(y)];
    for(const [k,v] of [["real",z[0]],["imaginaria",z[1]]] as const)assert(aNumero(r.valor[k].inferior)<=v+1e-14&&aNumero(r.valor[k].superior)>=v-1e-14,fuente);
   }
  }
 });
 test("cortes y origen se comprueban antes de factores cero o exponentes cero",()=>{
  for(const s of ["1/z","0/z","z/z","(1/z)^0","0*ln(z)"])
   igual(encerrarEnIntervaloComplejo(pedir(s,i(-1,1),i(-1,1)),o).estado,"no-soportado",s);
  for(const s of ["ln(z)","sqrt(z)","z^(1/3)"])
   igual(encerrarEnIntervaloComplejo(pedir(s,i(-3,-1),i(-1,1)),o).estado,"no-soportado",s);
  for(const s of ["ln(z)","sqrt(z)"]){
   const p=pedir(s,i(-3,-1),i(0,0)),r=encerrarEnIntervaloComplejo(p,o);igual(r.estado,"calculado","eje negativo exacto principal");
   if(r.estado==="calculado")assert(verificarEvaluacionIntervaloComplejo(p,r.valor,o),"rama principal comprobada");
  }
 });
 test("fuente, intervalo, rama y testigos alterados se rechazan",()=>{
  const p=pedir("exp(z)"),r=encerrarEnIntervaloComplejo(p,o);assert(r.estado==="calculado","exp definida");if(r.estado!=="calculado")return;
  const v=r.valor;assert(!verificarEvaluacionIntervaloComplejo({...p,intervalo:{...p.intervalo,real:i(-2,2)}},v,o),"ligado a la variable original");
  for(const alterar of [(a:any)=>a.real={inferior:rac(0n),superior:rac(0n)},(a:any)=>a.certificado.hijos=[],
   (a:any)=>a.certificado.testigos=[],(a:any)=>a.rama="otra",(a:any)=>a.bitsTrabajo=32]){
   const falso=structuredClone(v);alterar(falso);assert(!verificarEvaluacionIntervaloComplejo(p,falso,o),"certificado alterado");
  }
 });
 test("dominio explícito, precisión de trabajo y recursos conservan sus estados",()=>{
  const p=pedir("exp(z)");
  for(const patch of [{dominio:"real"},{rama:undefined},{norma:undefined},{bitsTrabajo:0},{bitsTrabajo:2049},{variable:"i"},{intervalo:null}])
   igual(encerrarEnIntervaloComplejo({...p,...patch} as PeticionIntervaloComplejo,o).estado,"entrada-invalida");
  igual(encerrarEnIntervaloComplejo(p,{...o,cancelado:()=>true}).estado,"cancelado");
  igual(encerrarEnIntervaloComplejo(p,{...o,presupuesto:{operaciones:10}}).estado,"presupuesto");
 });
});
