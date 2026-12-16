import {describe,test,assert,igual} from "../runner";
import {resolverLinealAlgebraico,verificarLinealAlgebraico,espacioPropioExacto,verificarEspacioPropio,
  espaciosPropiosRealesExactos,verificarEspaciosPropiosReales,ejecutarProveedorExacto,operarCampoAlgebraico,
  racionales,type Algebraico,type MatrizCampoAlgebraico,type ResultadoExacto} from "../../src/CAS/api";
const q=(n:number)=>racionales.rac(BigInt(n));const P=(...ns:number[])=>ns.map(q);
const valor=<T>(r:ResultadoExacto<T>):T=>{if(r.estado!=="calculado")throw new Error(r.motivo);return r.valor;};
const raiz=(p:ReturnType<typeof P>,i=0):Algebraico=>{const r=valor(ejecutarProveedorExacto({operacion:"raices",polinomio:p}));if(r.operacion!=="raices")throw new Error("raíz");return r.raices[i];};
const fijo={reloj:()=>0};
describe("Sistemas lineales en Q(α)",()=>{
  test("solución única con α=√2 sin decimales",()=>{
    const alpha=raiz(P(-2,0,1),1),a:MatrizCampoAlgebraico=[[P(0,1),P(1)],[P(1),P(0,1)]],b=[P(2,1),P(1,2)],v=valor(resolverLinealAlgebraico(alpha,a,b));
    assert(v.tipo==="unica","única");if(v.tipo==="incompatible")return;
    for(let j=0;j<2;j++){const r=valor(operarCampoAlgebraico({raiz:alpha,a:v.particular[j],b:P(j+1),operacion:"comparar"}));assert(r.operacion==="comparar" && !r.signo,"vector (1,2)");}
    assert(verificarLinealAlgebraico(alpha,a,b,v),"equivalencia y rango exactos");
  });
  test("familia completa y certificado de incompatibilidad",()=>{
    const alpha=raiz(P(-2,0,1),1),a=[[P(0,1),P(1)],[P(2),P(0,1)]],b=[P(1),P(0,1)],v=valor(resolverLinealAlgebraico(alpha,a,b));
    assert(v.tipo==="familia" && v.rango===1 && v.baseNucleo.length===1,"una dirección libre");assert(verificarLinealAlgebraico(alpha,a,b,v),"familia completa");
    const t=[P(1),P(1,1)],w=valor(resolverLinealAlgebraico(alpha,a,t));assert(w.tipo==="incompatible","contradicción algebraica");assert(verificarLinealAlgebraico(alpha,a,t,w),"fila contradictoria");
  });
  test("cero local en un aislante reducible y filas permutadas",()=>{
    const alpha=raiz(P(2,-2,-1,1),2),a=[[P(-2,0,1),P(1)],[P(-1,1),P(0)]],b=[P(4),P(-3,3)],v=valor(resolverLinealAlgebraico(alpha,a,b,fijo));
    assert(v.tipo==="unica","pivote local no nulo");if(v.tipo==="incompatible")return;
    assert(verificarLinealAlgebraico(alpha,a,b,v,fijo),"transformación inversa");
    const c=v.certificado;assert(!verificarLinealAlgebraico(alpha,a,b,{...v,certificado:{...c,inversaTransformacion:c.inversaTransformacion.map(f=>f.map(()=>[]))}},fijo),"inversa falsa");
    assert(!verificarLinealAlgebraico(alpha,a,b,{...v,particular:v.particular.map(()=>[])},fijo),"vector falso");
  });
  test("la base no puede omitir direcciones ni duplicarlas",()=>{
    const alpha=raiz(P(-2,0,0,1)),a=[[P(1),P(0,1),P(0)]],b=[P(2)],v=valor(resolverLinealAlgebraico(alpha,a,b,fijo));
    if(v.tipo!=="familia")throw new Error("familia");igual(v.baseNucleo.length,2);assert(verificarLinealAlgebraico(alpha,a,b,v,fijo),"dos direcciones");
    assert(!verificarLinealAlgebraico(alpha,a,b,{...v,baseNucleo:v.baseNucleo.slice(1)},fijo),"dirección omitida");
    assert(!verificarLinealAlgebraico(alpha,a,b,{...v,baseNucleo:[v.baseNucleo[0],v.baseNucleo[0]]},fijo),"base dependiente");
    igual(resolverLinealAlgebraico(alpha,a,b,{presupuesto:{operaciones:0}}).estado,"presupuesto");igual(resolverLinealAlgebraico(alpha,a,b,{cancelado:()=>true}).estado,"cancelado");
  });
});
describe("Espacios propios reales exactos y diagonalización",()=>{
  test("autovalores ±√2 y ambas bases algebraicas",()=>{
    const a=[[q(0),q(2)],[q(1),q(0)]],v=valor(espaciosPropiosRealesExactos(a,fijo));
    igual(v.espacios.length,2);assert(v.diagonalizableSobreReales,"dos autovalores distintos");assert(v.espacios.every(e=>e.dimension===1),"dimensiones geométricas");
    assert(verificarEspaciosPropiosReales(a,v,fijo),"todas las bases verificadas");
    for(const e of v.espacios){assert(verificarEspacioPropio(a,e.valor,e,fijo),"(A-αI)v=0 y base completa");igual(e.dimension,1);}
  });
  test("Jordan distingue multiplicidad algebraica de geométrica",()=>{
    const a=[[q(2),q(1),q(0)],[q(0),q(2),q(1)],[q(0),q(0),q(2)]],v=valor(espaciosPropiosRealesExactos(a,fijo));
    igual(v.espectro.reales[0].multiplicidadAlgebraica,3);igual(v.espacios[0].dimension,1);assert(!v.diagonalizableSobreReales,"bloque Jordan");assert(verificarEspaciosPropiosReales(a,v,fijo),"multiplicidades separadas");
    assert(!verificarEspaciosPropiosReales(a,{...v,diagonalizableSobreReales:true},fijo),"diagonalización falsa");
  });
  test("identidad, rotación sin autovalores reales y α ajeno",()=>{
    const I=[[q(1),q(0),q(0)],[q(0),q(1),q(0)],[q(0),q(0),q(1)]],v=valor(espaciosPropiosRealesExactos(I,fijo));igual(v.espacios[0].dimension,3);assert(v.diagonalizableSobreReales && verificarEspaciosPropiosReales(I,v,fijo),"identidad");
    const R=[[q(0),q(-1)],[q(1),q(0)]],w=valor(espaciosPropiosRealesExactos(R,fijo));igual(w.espacios.length,0);igual(w.espectro.multiplicidadesNoReales,2);assert(!w.diagonalizableSobreReales && verificarEspaciosPropiosReales(R,w,fijo),"rotación");
    const alpha=raiz(P(-2,0,1),1),e=valor(espacioPropioExacto(I,alpha,fijo));igual(e.dimension,0);assert(verificarEspacioPropio(I,alpha,e,fijo),"α no es autovalor");
  });
  test("compañera cúbica y sistemas con parte compleja",()=>{
    const A=[[q(0),q(0),q(2)],[q(1),q(0),q(0)],[q(0),q(1),q(0)]],v=valor(espaciosPropiosRealesExactos(A,fijo));igual(v.espacios.length,1);igual(v.espectro.multiplicidadesNoReales,2);assert(verificarEspaciosPropiosReales(A,v,fijo),"∛2 con dos valores no reales");
    const e=v.espacios[0];assert(!verificarEspaciosPropiosReales(A,{...v,espacios:[]},fijo),"autovalor omitido");
    assert(!verificarEspacioPropio(A,e.valor,{...e,dimension:2},fijo),"dimensión falsa");
    if(e.sistema.tipo!=="familia")throw new Error("base");assert(!verificarEspacioPropio(A,e.valor,{...e,sistema:{...e.sistema,baseNucleo:e.sistema.baseNucleo.map(f=>f.map(()=>[]))}},fijo),"vector nulo");
  });
});
