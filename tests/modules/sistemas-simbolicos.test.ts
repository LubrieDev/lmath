import {describe,test,igual,assert} from "../runner";
import {resolverBloque} from "../../src/CAS/api-legado";
import {aTextoE} from "../../src/math/simbolico/valorExacto";
const comprobar=(ecs:readonly string[],esperado:string)=>{
 // Mathematical routing/cardinality test, independent of machine scheduling.
 // Cold/warm real clocks are measured separately with the production 24-ms cap.
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,"performance")!;
 let r:ReturnType<typeof resolverBloque>;
 try{Object.defineProperty(globalThis,"performance",{configurable:true,value:{now:()=>0}});r=resolverBloque(ecs);}
 finally{Object.defineProperty(globalThis,"performance",descriptor);}
 igual(r.tipo,"puntos",ecs.join("; "));
 igual(r.puntos.map(p=>`(${p.exactoX?aTextoE(p.exactoX):"~"},${p.exactoY?aTextoE(p.exactoY):"~"})`).join(" "),esperado,ecs.join("; "));
 igual(r.aproximado,false,"simbólico antes del barrido");igual(r.parcial,false);igual(r.exploradas.length,0,"sin ventana artificial");return r;
};
describe("Sistemas: resolución simbólica antes de búsquedas numéricas",()=>{
 test("logaritmo natural con objetivo cero",()=>comprobar([String.raw`y=\ln{x}`,"y=0"],"(1,0)"));
 test("logaritmo de base racional fuera de la ventana numérica",()=>comprobar(["y=log(x,10)","y=3"],"(1000,3)"));
 test("raíz principal fuera de la ventana numérica",()=>comprobar(["y=sqrt(x)","y=20"],"(400,20)"));
 test("dos preimágenes del valor absoluto fuera de la ventana",()=>comprobar(["y=abs(x)","y=200"],"(-200,200) (200,200)"));
 test("dos preimágenes racionales próximas no se fusionan por tolerancia",()=>comprobar(["y=abs(x)","y=1e-10"],"(-1/10000000000,1/10000000000) (1/10000000000,1/10000000000)"));
 test("exp y potencia de e tienen la misma preimagen exacta",()=>{
  comprobar(["y=exp(x)","y=1"],"(0,1)");comprobar([String.raw`y=e^{x}`,"y=1"],"(0,1)");
 });
 test("la ausencia de solución por rango se demuestra, no se muestrea",()=>{
  for(const e of ["exp(x)","e^x","sqrt(x)","abs(x)"])comprobar([`y=${e}`,"y=-1"],"");
 });
 test("secante no tiene ceros reales",()=>comprobar(["y=sec(x)","y=0"],""));
 test("una raíz cúbica real conserva signo negativo",()=>comprobar(["y=cbrt(x)","y=-2"],"(-8,-2)"));
 test("la orientación de las ecuaciones no decide su exactitud",()=>{
  comprobar(["3=y","log(x,2)=y"],"(8,3)");comprobar(["x=log(y,2)","x=3"],"(3,8)");
 });
 test("se conservan los agujeros de un argumento racional",()=>comprobar(["y=sqrt((x^2-1)/(x-1))","y=0"],"(-1,0)"));
 test("las ramas simbólicas existentes siguen por delante del muestreo",()=>comprobar(["|y|=x","y=x-2"],"(1,-1)"));
 test("en tres ecuaciones se encuentra la semilla simbólica antes de muestrear",()=>comprobar(["y=log(x,10)","y=3","x=1000"],"(1000,3)"));
 test("las ecuaciones sin solución cerrada admitida conservan el respaldo numérico",()=>{
  const r=resolverBloque(["y=sin(x)","y=x/2"]);igual(r.tipo,"puntos");igual(r.puntos.length,3);assert(r.aproximado,"estimación");igual(r.exploradas.join(),"x");
 });
});
