import {EscritorExacto} from "../../src/CAS/presentacion/latex";
import {suma,simbolo} from "../../src/CAS/nucleo/expresion";
import {describe,test,assert,igual} from "../runner";
import {encerrarCoordenadasAlgebraicas,resolverParejaAfinAlgebraicaTexto,verificarParejaAfinAlgebraicaTexto,proyectarPuntoAlgebraico,comprobarPuntoAlgebraico,mismosPuntosAlgebraicos,leerEntradaSimbolica,expresionExactaLatex,literal} from "../../src/CAS/api";
import {prepararCondicionSistema} from "../../src/math/verificarSistema";
import {resolverBloque} from "../../src/CAS/api-legado";
import {solucionALatex,solucionATexto} from "../../src/host/info/latexSolucion";
function fijo<T>(fn:()=>T):T{const d=Object.getOwnPropertyDescriptor(globalThis,"performance")!;try{Object.defineProperty(globalThis,"performance",{configurable:true,value:{now:()=>0}});return fn();}finally{Object.defineProperty(globalThis,"performance",d);}}
describe("Transporte exacto de sistemas algebraicos",()=>{
 test("una raíz cúbica conserva su generador y ambas coordenadas",()=>fijo(()=>{
  const r=resolverBloque(["x^3=2","y=x"]);igual(r.puntos.length,1);assert(!!r.puntos[0].algebraico,"generador propio");igual(r.aproximado,false);igual(r.parcial,false);
  assert(solucionALatex(r.puntos[0]).includes("sqrt[3]"),"raíz exacta, no decimal");assert(solucionATexto(r.puntos[0]).includes("nthRoot"),"respaldo exacto");
 }));
 test("una quíntica conserva una raíz real única exacta",()=>fijo(()=>{const r=resolverBloque(["x^5-x-1=0","y=x"]);igual(r.puntos.length,1);assert(!!r.puntos[0].algebraico,"raíz aislada");igual(r.parcial,false);}));
 test("una quíntica desplazada cabe en el presupuesto original sin perder precisión",()=>fijo(()=>{const r=resolverBloque(["(x-1)^5-(x-1)-1=0","y=2*x-1"]);igual(r.puntos.length,1);assert(!!r.puntos[0].algebraico,"generador desplazado exacto");igual(r.aproximado,false);igual(r.interrupciones?.length??0,0);}));
 test("una preimagen radical produce una coordenada algebraica exacta",()=>fijo(()=>{const r=resolverBloque(["y=sqrt(x^3)","y=2"]);igual(r.puntos.length,1);assert(!!r.puntos[0].algebraico,"raíz cúbica de cuatro");igual(r.aproximado,false);igual(r.exploradas.length,0);}));
 test("las condiciones cúbicas correlacionadas se prueban exactamente",()=>fijo(()=>{
  const r=resolverBloque(["x^3=2","y=x","y^3=2"]);igual(r.puntos.length,1);igual(r.aproximado,false);igual(r.parcial,false);
  const s=resolverBloque(["x^3=2","y=x","y^3=3"]);igual(s.puntos.length,0);igual(s.aproximado,false);igual(s.parcial,false);
 }));
 test("una condición pendiente conserva candidatos sin publicarlos como soluciones",()=>fijo(()=>{const r=resolverBloque(["x^3=2","y=x","gamma(x)=y"]);igual(r.puntos.length,0);igual(r.parcial,true);igual(r.candidatos?.length,1);}));
});

describe("Punto algebraico propio: contratos y adversarios",()=>{
 const o={reloj:()=>0};
 const obtener=(a="x^3=2",b="y=x")=>{const r=resolverParejaAfinAlgebraicaTexto(a,b,o);assert(r.estado==="calculado",r.estado);if(r.estado!=="calculado")throw Error(r.motivo);return r.valor;};
 test("la pareja afín tiene un conjunto global verificable",()=>{const v=obtener();assert(verificarParejaAfinAlgebraicaTexto("x^3=2","y=x",v,o),"replay completo");igual(v.puntos.length,1);});
 test("una lista con raíces racionales e irracionales no se trunca",()=>{const v=obtener("y=abs(x^2-2)","y=1");igual(v.puntos.length,4);assert(verificarParejaAfinAlgebraicaTexto("y=abs(x^2-2)","y=1",v,o),"cuatro raíces globales");});
 test("los intervalos continuos permanecen fuera del contrato finito",()=>{igual(resolverParejaAfinAlgebraicaTexto("y=x","y=x",o).estado,"no-soportado");});
 test("puntos, intervalos, coordenadas y fuente alterados se rechazan",()=>{
  const v=obtener(),p=v.puntos[0];
  for(const bad of [{...v,puntos:[]},{...v,puntos:[{...p,coordenadas:[[],[]] as const}]},{...v,puntos:[{...p,raiz:{...p.raiz,a:p.raiz.b}}]}])assert(!verificarParejaAfinAlgebraicaTexto("x^3=2","y=x",bad,o),"certificado alterado");
  assert(!verificarParejaAfinAlgebraicaTexto("x^3=3","y=x",v,o),"otra fuente");
 });
 test("la correlación prueba polinomios y conserva denominadores originales",()=>{
  const p=obtener().puntos[0];for(const [e,si]of [["y^3-2",true],["y^3-3",false],["(y^3-2)/(x^3-2)",false],["(x^3-2)^0",false]] as const){
   const r=comprobarPuntoAlgebraico(leerEntradaSimbolica(e,"lmath")!.expresion,p,o);igual(r.estado,"calculado");if(r.estado==="calculado")igual(r.valor,si,e);
  }
 });
 test("los polos se excluyen antes de cancelar",()=>{const v=obtener("y=sqrt((x^3-2)/(x-1))","y=0");igual(v.puntos.length,1);const p=v.puntos[0],r=comprobarPuntoAlgebraico(leerEntradaSimbolica("x-1","lmath")!.expresion,p,o);igual(r.estado,"calculado");if(r.estado==="calculado")igual(r.valor,false);});
 test("la proyección conserva un error acotado y no reemplaza al generador",()=>{
  const p=obtener().puntos[0],r=proyectarPuntoAlgebraico(p,o);igual(r.estado,"calculado");if(r.estado!=="calculado")return;assert(Math.abs(r.valor.x-Math.cbrt(2))<1e-12,"abscisa observada");assert(Math.abs(r.valor.y-Math.cbrt(2))<1e-12,"ordenada observada");assert(!!p.raiz,"dato exacto intacto");
 });
 test("la proyección afín con pendiente de ambos signos conserva cotas y precisión",()=>{
  const raiz={polinomio:[{n:-2n,d:1n},{n:0n,d:1n},{n:1n,d:1n}],a:{n:1n,d:1n},b:{n:2n,d:1n}};
  for(const m of [-3n,1n,2n]){
   const r=encerrarCoordenadasAlgebraicas(raiz,[[{n:7n,d:1n},{n:m,d:1n}],[{n:2n,d:1n}]],16,o);igual(r.estado,"calculado");if(r.estado!=="calculado")continue;
   const z=r.valor.coordenadas[0],widthN=z.superior.n*z.inferior.d-z.inferior.n*z.superior.d,widthD=z.superior.d*z.inferior.d;assert(widthN*10000000000000000n<=widthD,"anchura original 10^-16");
   const inv=(q:{n:bigint;d:bigint})=>{let n=q.n-7n*q.d,d=q.d*m;if(d<0n){n=-n;d=-d;}return{n,d};};
   const lo=inv(m>0n?z.inferior:z.superior),hi=inv(m>0n?z.superior:z.inferior);
   assert(lo.n>=0n&&lo.n*lo.n<=2n*lo.d*lo.d&&hi.n*hi.n>=2n*hi.d*hi.d,"sqrt(2) incluido por comparación exacta de cuadrados");
   igual(r.valor.coordenadas[1].inferior.n,2n);igual(r.valor.coordenadas[1].superior.n,2n);
  }
 });
 test("un cero algebraico probado se proyecta exactamente a cero",()=>{const p=obtener("x^3=2","y=0").puntos[0],r=proyectarPuntoAlgebraico(p,o);igual(r.estado,"calculado");if(r.estado==="calculado")igual(r.valor.y,0);});
 test("la igualdad no fusiona coordenadas exactas próximas",()=>{const p=obtener().puntos[0],q={...p,coordenadas:[[ {n:1n,d:100000000000000000000n},{n:1n,d:1n}],p.coordenadas[1]] as const};assert(mismosPuntosAlgebraicos(p,p,o),"mismo punto");assert(!mismosPuntosAlgebraicos(p,q,o),"distinto por racional diminuto");});
 test("cancelación y agotamiento nunca producen un certificado positivo",()=>{
  const p=obtener().puntos[0];for(const opts of [{cancelado:()=>true},{presupuesto:{operaciones:0}},{presupuesto:{milisegundos:0}}]){
   assert(resolverParejaAfinAlgebraicaTexto("x^3=2","y=x",opts).estado!=="calculado","generación interrumpida");
   assert(proyectarPuntoAlgebraico(p,opts).estado!=="calculado","proyección interrumpida");
   assert(comprobarPuntoAlgebraico(leerEntradaSimbolica("x^3-2","lmath")!.expresion,p,opts).estado!=="calculado","pertenencia interrumpida");
  }
 });
 test("la pertenencia pendiente retiene el motivo de la interrupción",()=>{
  const algebraico=obtener().puntos[0],p={x:Math.cbrt(2),y:Math.cbrt(2),exactoX:null,exactoY:null,algebraico};
  for(const [opciones,motivo] of [[{presupuesto:{operaciones:0}},"presupuesto"],[{cancelado:()=>true},"cancelado"]] as const){const r=prepararCondicionSistema("x^3=2",opciones)(p);igual(r.estado,"incierto");igual(r.motivo,motivo);}
 });
 test("un fallo del llamador se propaga",()=>{const err=new Error("caller");try{resolverParejaAfinAlgebraicaTexto("x^3=2","y=x",{cancelado:()=>{throw err;}});throw Error("oculto");}catch(e){igual(e,err);}});
 test("el parámetro local de Root no se presenta como una variable libre",()=>{
  const p=obtener("x^5-x-1=0","y=x").puntos[0],w=new EscritorExacto();w.expresion(suma([literal({clase:"algebraico",valor:p.raiz}),simbolo("x")]));igual(w.reales(),"x\\in\\mathbb{R}");
 });
 test("Root muestra el polinomio y el intervalo, sin aproximarlo",()=>{
  const p=obtener("x^5-x-1=0","y=x").puntos[0],tex=expresionExactaLatex(literal({clase:"algebraico",valor:p.raiz}));assert(tex.includes("operatorname{Root}")&&tex.includes("t^{5}")&&tex.includes("right]"),tex);
 });
 test("candidatos inciertos se descartan si otra condición los refuta",()=>fijo(()=>{const r=resolverBloque(["x^3=2","y=x","gamma(x)=y","y^3=3"]);igual(r.puntos.length,0);igual(r.candidatos?.length??0,0);}));
});
