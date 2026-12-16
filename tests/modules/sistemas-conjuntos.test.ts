import {describe,test,assert,igual,aprox} from "../runner";
import {resolverBloque} from "../../src/CAS/api-legado";
import {prepararCondicionSistema} from "../../src/math/verificarSistema";
import {exacto} from "../../src/math/simbolico/valorExacto";
import {rac} from "../../src/math/racional";

const sinPuntos=(ecs:readonly string[])=>{const r=resolverBloque(ecs);igual(r.tipo,"puntos",ecs.join("; "));igual(r.puntos.length,0,ecs.join("; "));return r;};
const puntos=(ecs:readonly string[],esperados:readonly (readonly [number,number])[])=>{
 const r=resolverBloque(ecs);igual(r.tipo,"puntos",ecs.join("; "));igual(r.puntos.length,esperados.length,ecs.join("; "));
 r.puntos.forEach((s,i)=>{aprox(s.x,esperados[i][0],1e-9,"x");aprox(s.y,esperados[i][1],1e-9,"y");});return r;
};
describe("Sistemas: intersección de TODAS las ecuaciones",()=>{
 test("regresión: exponencial, logaritmo e identidad no tienen un punto común",()=>{
  sinPuntos([String.raw`y=e^{x}-1`,String.raw`y=\ln{x}+1`,"y=x"]);
 });
 test("las tres rectas de un triángulo no forman tres soluciones",()=>sinPuntos(["y=0","x=0","x+y=1"]));
 test("la tercera ecuación conserva solamente uno de los dos cruces",()=>puntos(["y=x^2","y=1","x=1"],[[1,1]]));
 test("la tercera ecuación puede excluir todos los cruces",()=>sinPuntos(["y=x^2","y=1","x=0"]));
 test("la cuarta ecuación también debe cumplirse",()=>sinPuntos(["y=x^2","y=1","x=1","x+y=0"]));
 test("una pareja repetida no prueba solape del sistema entero",()=>puntos(["y=x","y=x","y=0"],[[0,0]]));
 test("rectas repetidas con otra incompatible",()=>sinPuntos(["y=x","y=x","y=x+1"]));
 test("el solape entre componentes diferentes no es un solape global",()=>{
  const r=resolverBloque(["x*y=0","x*(x+y-1)=0","y*(x+y-1)=0"]);
  assert(r.tipo!=="solape","tres cruces aislados no son una curva común");
 });
 test("tres ecuaciones idénticas conservan su solape",()=>igual(resolverBloque(["y=x","y=x","y=x"]).tipo,"solape"));
 test("la identidad de curvas no prueba una componente real de dimensión positiva",()=>{
  const ecs=Array(3).fill("x^2+y^2=0");igual(resolverBloque(ecs).tipo,"noResoluble","no anunciar infinitas para un punto aislado");
 });
 test("una restricción de un solo punto no autoriza un solape continuo",()=>{
  const ecs=Array(3).fill("y=x {1<=x<=1}");igual(resolverBloque(ecs).tipo,"noResoluble");
 });
 test("los recortes de todas las ecuaciones limitan al candidato",()=>sinPuntos(["y=x^2","y=1","x=1 {2<=x<=3}"]));
 test("el recorte abierto excluye su extremo",()=>sinPuntos(["y=x^2","y=1","x=1 {1<x<2}"]));
 test("los extremos abiertos se respetan también con dos ecuaciones",()=>{
  for(const recorte of ["{1<x<2}","{2>x>1}","{x>1}","{1<x}"])
   sinPuntos(["y=1",`x=1 ${recorte}`]);
  puntos(["y=1","x=1 {1<=x<=2}"],[[1,1]]);
 });
 test("no se pierde la rama negativa de un doble signo",()=>puntos([String.raw`y=\pm\sqrt{x}`,"x=1","y=-1"],[[1,-1]]));
 test("las alternativas de doble signo no se convierten en condiciones simultáneas",()=>puntos([String.raw`y=\pm x`,"y=1","x^2=1"],[[-1,1],[1,1]]));
 test("un denominador cancelado excluye el origen",()=>sinPuntos(["y=x","y=-x","y=x/x"]));
 test("cero por un logaritmo indefinido no autoriza el punto",()=>sinPuntos(["x=0","y=0","y=0*ln(x)"]));
 test("raíz impar real negativa usa la misma semántica que la gráfica",()=>puntos(["x=-8","y=-2","y=nthRoot(x,3)"],[[-8,-2]]));
 test("un radical par fuera del dominio no crea una solución",()=>sinPuntos(["x=-1","y=0","y=sqrt(x)"]));
 test("las expresiones de dominio no se borran por una potencia cero",()=>{
  sinPuntos(["x=0","y=1","y=ln(x)^0"]);
  sinPuntos(["x=0","y=1","y=0^0"]);
 });
 test("una contradicción racional diminuta no pasa por tolerancia absoluta",()=>sinPuntos(["x=0","y=0","y=1e-30"]));
 test("un decimal largo conserva la diferencia que binary64 redondea",()=>sinPuntos(["x=1","y=0","x=1.000000000000000000000000000001"]));
 test("la igualdad racional equivalente sigue siendo válida",()=>puntos(["x=1/3","y=2/3","3*x+3*y=3"],[[1/3,2/3]]));
 test("las coordenadas cuadráticas siguen admitiendo la tercera ecuación",()=>puntos(["x^2=2","y=x","y^2=2"],[[-Math.SQRT2,-Math.SQRT2],[Math.SQRT2,Math.SQRT2]]));
 test("una pareja imposible basta aunque otra ecuación no se sepa resolver",()=>{
  const r=sinPuntos(["y=x","y=x+1","misteriosa(x,y)=0"]);igual(r.parcial,false,"contradicción ya demostrada");
 });
 test("una condición ilegible no autoriza candidatos ni ausencia global",()=>{
  const r=resolverBloque(["x=1","y=2","misteriosa(x,y)=0"]);igual(r.puntos.length,0);assert(r.parcial||r.tipo==="noResoluble","conservar incertidumbre");
 });
 test("el orden de las ecuaciones no recupera cruces por parejas",()=>{
  const ecs=["y=x^2","y=1","x=1"];
  for(const p of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]])puntos(p.map(i=>ecs[i]),[[1,1]]);
 });
 test("familias de rectas plantadas, permutaciones y contradicción exacta",()=>{
  // Independent integer substitution: x=a,y=b satisfy every planted row.
  let seed=20261024;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  for(let i=0;i<48;i++){
   const a=Number(next()%13)-6,b=Number(next()%13)-6,m=Number(next()%7)+1,n=Number(next()%7)+1;
   const ecs=[`x=${a}`,`y=${b}`,`${m}*x+${n}*y=${m*a+n*b}`];
   const r=puntos(i%2?ecs:[ecs[2],ecs[0],ecs[1]],[[a,b]]);igual(r.aproximado,false,"racional exacto");
   sinPuntos([...ecs,`${m}*x+${n}*y=${m*a+n*b+1}`]);
  }
 });
 test("interrupciones y presupuestos no habilitan una aceptación numérica",()=>{
  const s={x:1,y:2,exactoX:exacto(rac(1n)),exactoY:exacto(rac(2n))};
  for(const opciones of [{cancelado:()=>true},{presupuesto:{operaciones:0}},{presupuesto:{milisegundos:0}}])
   igual(prepararCondicionSistema("x+y=3",opciones)(s).estado,"incierto");
  let n=0;const err=new Error("caller clock");
  try{prepararCondicionSistema("x+y=3",{reloj:()=>{n++;throw err;}})(s);throw Error("error oculto");}
  catch(e){igual(e,err);}assert(n>0,"reloj observado");
 });
 test("un intervalo que contiene cero no se presenta como igualdad exacta",()=>{
  const s={x:1,y:2,exactoX:exacto(rac(1n)),exactoY:exacto(rac(2n))};
  const r=prepararCondicionSistema("abs(exp(ln(2))-2)=0",{reloj:()=>0})(s);
  igual(r.estado,"si");igual(r.exacta,false,"comprobación numérica, no prueba de igualdad por solapamiento");
 });
 test("las identidades polinómicas en el mismo cuerpo cuadrático se comprueban exactamente",()=>{
  const s={x:Math.SQRT2,y:Math.SQRT2,exactoX:{a:rac(0n),b:rac(1n),d:2n},exactoY:{a:rac(0n),b:rac(1n),d:2n}};
  for(const eq of ["x-y=0","x^2=2","x*y=2"]){const r=prepararCondicionSistema(eq)(s);igual(r.estado,"si");igual(r.exacta,true);}
  igual(prepararCondicionSistema("x*y=2.000000000000000000000001")(s).estado,"no");
  igual(puntos(["x^2=2","y=x","y^2=2"],[[-Math.SQRT2,-Math.SQRT2],[Math.SQRT2,Math.SQRT2]]).aproximado,false);
 });
});
