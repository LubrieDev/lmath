import {describe,test,assert,igual} from "../runner";
import {leerEntradaSimbolica,resolverRaicesComplejas,verificarRaicesComplejas,presentarRaicesComplejas,type PeticionRaicesComplejas,type OpcionesExactas,type RaicesComplejasCertificadas} from "../../src/CAS/api";
import {rac,aNumero} from "../../src/math/racional";
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const o:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000,celdas:2000000}};
const pedir=(s:string,bitsAbsolutos=64):PeticionRaicesComplejas=>({dominio:"complejo",rama:"principal",norma:"maximo",expresion:leer(s),variable:"x",bitsAbsolutos});
function calcular(p:PeticionRaicesComplejas):RaicesComplejasCertificadas {
 const v=resolverRaicesComplejas(p,o);assert(v.estado==="calculado",v.estado==="calculado"?"":v.motivo);
 if(v.estado!=="calculado")throw new Error(v.motivo);
 assert(verificarRaicesComplejas(p,v.valor,o),"verificación independiente");return v.valor;
}
describe("Raíces polinómicas complejas certificadas",()=>{
 test("Rouché prueba todos los ceros y sus multiplicidades, incluso sin radicales",()=>{
  for(const [s,n,m] of [["x^2+1",2,2],["x^3-x+1",3,3],["x^4+1",4,4],["x^5-x-1",5,5],["x^8-1",8,8],["(x^2+1)^2*(x-1)^3",3,7],["x*(x^2+1)",3,3],["x^3*(x^2+1)^2",3,7]] as const){
   const v=calcular(pedir(s));igual(v.raices.length,n);igual(v.raices.reduce((a,b)=>a+b.multiplicidad,0),m);igual(v.completitud,"todas-las-raices-complejas");
  }
 });
 test("precisión final absoluta 1..1024 y norma máximo con raíces no racionales",()=>{
  for(const b of [1,32,128,256,512,1024]){
   const p=pedir("x^3-x+1",b),v=calcular(p);
   for(const a of v.raices)for(const k of ["real","imaginaria"] as const){
    const lo=a[k].inferior,hi=a[k].superior;assert((hi.n*lo.d-lo.n*hi.d)*(1n<<BigInt(b))<=hi.d*lo.d,"anchura binaria final");
   }
  }
 });
 test("coordenadas reales y conjugadas siguen encerradas; ninguna superposición demuestra igualdad",()=>{
  const v=calcular(pedir("x^2+1"));
  for(const signo of [-1,1])assert(v.raices.some(z=>aNumero(z.imaginaria.inferior)<=signo&&aNumero(z.imaginaria.superior)>=signo&&z.real.inferior.n<=0n&&z.real.superior.n>=0n),"±i encerrados");
  assert(v.raices.every(z=>z.radio.n>0n),"no se afirma exactitud a partir de un residual cero");
 });
 test("raíces lineales exactas y cero relativo se conservan",()=>{
  for(const s of ["x","x^4","x-1/3","7","7/11"]){
   const {bitsAbsolutos,...p}=pedir(s);const v=calcular({...p,bitsRelativos:1024});
   for(const a of v.raices)igual(a.radio.n,0n);
  }
 });
 test("peticiones reales, ramas implícitas y precisión inválida se rechazan",()=>{
  const p=pedir("x^2+1");
  for(const patch of [{dominio:"real"},{rama:undefined},{norma:undefined},{bitsAbsolutos:0},{bitsAbsolutos:1025},{variable:"i"},{expresion:null}])
   igual(resolverRaicesComplejas({...p,...patch} as PeticionRaicesComplejas,o).estado,"entrada-invalida");
 });
 test("el dominio original y los coeficientes exactos se visitan antes de cancelar",()=>{
  for(const s of ["(x^2+1)*(x-1)/(x-1)","0/x+x^2+1","(1/x)^0+x^2","x^0+x^2","x^2+a","sin(x)","x-x","x^17+1"])
   igual(resolverRaicesComplejas(pedir(s),o).estado,"no-soportado",s);
 });
 test("alteraciones de recuento, multiplicidad, factores, discos y precisión son rechazadas",()=>{
  const p=pedir("(x^2+1)^2*(x-1)^3",32),v=calcular(p);
  const cambios:((v:RaicesComplejasCertificadas)=>void)[]=[
   a=>(a as any).raices=[],a=>(a as any).raices=a.raices.slice(1),a=>(a as any).raices=[...a.raices,a.raices[0]],
   a=>(a.raices[0] as any).multiplicidad=99,a=>(a.raices[1] as any).factor=0,
   a=>(a.raices[1] as any).centro={real:rac(0n),imaginaria:rac(0n)},
   a=>(a.raices[1] as any).radio=rac(0n),a=>(a.raices[1] as any).radio=rac(-1n),
   a=>(a.raices[1] as any).bitsTrabajo=0,a=>(a.raices[1] as any).real={inferior:rac(0n),superior:rac(0n)},
   a=>(a.factorizacion as any).contenido=rac(2n),a=>(a.factorizacion as any).factores=[],
   a=>(a as any).rama="otra",a=>(a as any).completitud="parcial",
   a=>(a as any).factorizacion=null,a=>(a as any).raices=[null],
   a=>(a.raices[0] as any).centro=null,a=>(a.raices[0] as any).radio=null,
   a=>(a.raices[0].real as any).inferior=null,a=>(a.factorizacion as any).factores=[null],
  ];
  for(const cambiar of cambios){const a=structuredClone(v);cambiar(a);assert(!verificarRaicesComplejas(p,a,o),"certificado alterado rechazado");}
  assert(!verificarRaicesComplejas(pedir("x^2+1"),v,o),"ligado al origen");
  assert(!verificarRaicesComplejas({...p,bitsAbsolutos:1024},v,o),"anchura final alterada");
 });
 test("cancelación y presupuesto compartido jamás producen un éxito parcial",()=>{
  const p=pedir("x^3-x+1");
  igual(resolverRaicesComplejas(p,{...o,cancelado:()=>true}).estado,"cancelado");
  for(const presupuesto of [{operaciones:10},{bits:20},{celdas:10},{milisegundos:0}])igual(resolverRaicesComplejas(p,{...o,presupuesto:{...o.presupuesto,...presupuesto}}).estado,"presupuesto");
  const v=calcular(p);assert(!verificarRaicesComplejas(p,v,{...o,cancelado:()=>true}),"no publicación tras cancelar");
  const real=resolverRaicesComplejas(pedir("x^2+1",32));igual(real.estado,"calculado","presupuesto productivo sin ampliar");
  let llamadas=0;igual(resolverRaicesComplejas(p,{...o,cancelado:()=>++llamadas>400}).estado,"cancelado","cancelación durante la búsqueda");
 });
 test("raíces próximas sin aislamiento no se publican como un conjunto completo",()=>{
  for(const s of ["(x-1)*(x-1-2^-80)","(x-1)^2+2^-160"]){
   const p=pedir(s,128),r=resolverRaicesComplejas(p,o);
   if(r.estado==="calculado"){igual(r.valor.raices.length,2);assert(verificarRaicesComplejas(p,r.valor,o),"aislamiento completo si se calcula");}
   else assert(r.estado==="presupuesto"||r.estado==="no-soportado","la falta de separación conserva el fallo declarado");
  }
 });
 test("cuadráticas diminutas y casi coincidentes conservan separación con los límites productivos",()=>{
  for(const f of ["x^2+3*2^-400","x^2-3*2^-400","(x-1)^2+3*2^-400","(x+1)^2-3*2^-400"]){
   const p=pedir(f,64),r=resolverRaicesComplejas(p,{reloj:()=>0});
   igual(r.estado,"calculado",f);if(r.estado!=="calculado")continue;
   igual(r.valor.raices.length,2);assert(verificarRaicesComplejas(p,r.valor,{reloj:()=>0}),"Rouché independiente y separación");
   assert(r.valor.raices.every(a=>a.radio.n>0n),"ningún residual fabrica un punto exacto");
  }
 });
 test("coeficientes que binary64 pierde admiten precisión absoluta y relativa certificada",()=>{
  for(const f of ["x^2+3*2^-1200","x^2-3*2^-1200","(x-1)^2+3*2^-1200"])
   for(const precision of [{bitsAbsolutos:1},{bitsAbsolutos:256},{bitsRelativos:64},{bitsRelativos:1024},{bitsAbsolutos:32,bitsRelativos:1024}]){
    const p={...pedir(f),...precision};if(!("bitsAbsolutos" in precision))delete (p as {bitsAbsolutos?:number}).bitsAbsolutos;
    const v=calcular(p);igual(v.raices.length,2);
    if(f.includes("+3*"))assert(v.raices.some(a=>a.imaginaria.inferior.n>0n)&&v.raices.some(a=>a.imaginaria.superior.n<0n),"no convertir raíces diminutas en cero");
   }
 });
 test("Vieta evita cancelación y cada raíz conserva su propia rejilla final",()=>{
  const p=pedir("x^2-2^400*x+1",64),r=resolverRaicesComplejas(p,{reloj:()=>0});
  igual(r.estado,"calculado");if(r.estado!=="calculado")return;
  const v=r.valor;assert(verificarRaicesComplejas(p,v,{reloj:()=>0}),"prueba exacta con 2048 bits de presupuesto");
  assert(v.raices.some(a=>aNumero(a.real.inferior)>1e100),"raíz grande");
  assert(v.raices.some(a=>a.real.inferior.n>0n&&aNumero(a.real.superior)<1e-100),"raíz pequeña estrictamente positiva");
  assert(v.raices[0].bitsTrabajo!==v.raices[1].bitsTrabajo,"no imponer refinamiento ya innecesario a la raíz pequeña");
  const {bitsAbsolutos,...rel}=p;calcular({...rel,bitsRelativos:1024});
 });
 test("contenido racional, signos y multiplicidades cuadráticas permanecen exactos",()=>{
  for(const f of ["-7/11*((x-1)^2+3*2^-400)^3","2^-1200*(x^2+2)^2","2^1200*(x^2-2)^2"]){
   const v=calcular(pedir(f,128));igual(v.raices.length,2);
   igual(v.raices.reduce((a,b)=>a+b.multiplicidad,0),f.includes("^3")?6:4);
  }
 });
 test("un disco cuadrático alterado no hereda la existencia ni la precisión",()=>{
  const p=pedir("x^2+3*2^-400",32),v=calcular(p);
  for(const mutar of [
   (a:RaicesComplejasCertificadas)=>{const radio=a.raices[0].radio,z=a.raices[0] as any;z.centro={real:rac(0n),imaginaria:rac(0n)};z.real={inferior:rac(-radio.n,radio.d),superior:radio};z.imaginaria=z.real;},
   (a:RaicesComplejasCertificadas)=>{(a.raices[0] as any).radio=rac(0n);},
   (a:RaicesComplejasCertificadas)=>{(a as any).raices=[a.raices[0],structuredClone(a.raices[0])];},
  ]){const a=structuredClone(v);mutar(a);assert(!verificarRaicesComplejas(p,a,o),"alteración rechazada");}
  assert(!verificarRaicesComplejas(pedir("x^2+3*2^-399",32),v,o),"coeficiente original ligado al certificado");
  const {bitsAbsolutos,...rel}=p;assert(!verificarRaicesComplejas({...rel,bitsRelativos:1024},v,o),"absoluta pequeña no satisface una relativa mayor");
 });
 test("el nuevo cálculo cuadrático respeta interrupciones y presupuestos sin publicar un subconjunto",()=>{
  const p=pedir("(x-1)^2+3*2^-400",256);
  let llamadas=0;igual(resolverRaicesComplejas(p,{...o,cancelado:()=>++llamadas>250}).estado,"cancelado");
  for(const presupuesto of [{operaciones:100},{celdas:20},{bits:64},{milisegundos:0}])
   igual(resolverRaicesComplejas(p,{...o,presupuesto:{...o.presupuesto,...presupuesto}}).estado,"presupuesto");
  igual(resolverRaicesComplejas(pedir("x^2+3*2^-1200"),{reloj:()=>0}).estado,"presupuesto","límites productivos no se amplían implícitamente");
 });
 test("alterar coeficientes publicados no modifica constantes de otras sesiones",()=>{
  const p=pedir("x^2+1"),v=calcular(p);
  (v.factorizacion.factores[0].factor[1] as {n:bigint}).n=99n;
  assert(!verificarRaicesComplejas(p,v,o),"la copia alterada es rechazada");
  const otra=calcular(p);igual(otra.factorizacion.factores[0].factor[1].n,0n,"cero propio en otra sesión");
 });
 test("presentación dirigida conserva pertenencia, exactitud y multiplicidad",()=>{
  const p=pedir("(x^2+1)^2*(x-1/3)^3"),v=calcular(p),z=presentarRaicesComplejas(p,v,o);
  assert(z.estado==="calculado","presentación verificada");if(z.estado!=="calculado")return;
  igual(z.valor.raices.length,3);igual(z.valor.raices[0].forma,"exacta");igual(z.valor.raices[0].latex,"\\frac{1}{3}");igual(z.valor.raices[0].multiplicidad,3);
  for(let k=0;k<v.raices.length;k++)for(const coord of ["real","imaginaria"] as const){const a=z.valor.raices[k].cotas[coord],b=v.raices[k][coord];
   assert(a.inferior.n*b.inferior.d<=b.inferior.n*a.inferior.d&&a.superior.n*b.superior.d>=b.superior.n*a.superior.d,"redondeo exterior");}
  const falso=structuredClone(v);(falso as any).raices=[];igual(presentarRaicesComplejas(p,falso,o).estado,"entrada-invalida");
 });
});
