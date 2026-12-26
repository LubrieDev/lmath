import {describe,test,assert,igual} from "../runner";
import {calcularCASHost} from "../../src/host/cas/calcular";
import {PLAZO_WORKER_HOST_MS} from "../../src/host/cas/plazo";
import {lineasResumen} from "../../src/host/analysis/lineasAnalisis";
import {analizarFuncion,tieneTrigonometria} from "../../src/solver/analisis";
import {compilarFuncion,normalizarEntrada} from "../../src/CAS/api-legado";
import {insertarProductoImplicito} from "../../src/engine/parsing/productoImplicito";
import {expandirDobleSigno} from "../../src/engine/parsing/dobleSigno";
import {fijarIdioma} from "../../src/i18n";
import {resolverRaicesTexto,reducirCerosElementales,verificarCerosElementales,leerEntradaSimbolica,entero,
  evaluarConstanteRacionalTexto,type PresentacionRaicesReales} from "../../src/CAS/api";
import {azar,fraccion,sumar,multiplicar,type Fraccion} from "../referencia/generador-simbolico";
const o={reloj:()=>0},normal=(s:string)=>insertarProductoImplicito(normalizarEntrada(s));
function vista(s:string):PresentacionRaicesReales{const r=calcularCASHost({tipo:"raices-panel",source:normal(s)},PLAZO_WORKER_HOST_MS,o);assert(r.estado==="terminado"&&r.tipo==="raices-panel","raíces calculadas: "+JSON.stringify(r));if(r.estado!=="terminado"||r.tipo!=="raices-panel")throw Error("sin raíces");return r.vista;}
function analisis(s:string){const ramas=expandirDobleSigno(normal(s)),fs=ramas.map(e=>compilarFuncion(e,"x")),as=fs.map(f=>analizarFuncion(x=>{const v=f(x);return typeof v==="number"?v:NaN;}));return{a:{raices:as.flatMap(a=>a.raices),vertices:as.flatMap(a=>a.vertices),intervalosRaiz:as.flatMap(a=>a.intervalosRaiz)},y:Number(fs[0](0))};}
function lineas(s:string,v=vista(s)){fijarIdioma("es");const {a,y}=analisis(s);return lineasResumen(a,y,tieneTrigonometria(normal(s)),false,v);}
const operativo=/certificar|sin certificar|Comprobando|quedan regiones|Calculando|superó su límite|precisión necesaria/;
describe("Resumen compacto de raíces: garantías internas, matemática legible",()=>{
 for(const s of [String.raw`\pm\ln{x}`,String.raw`\ln{x}`,String.raw`-\ln{x}`,"sqrt(x)-1","sqrt(x^2)-1","abs(x)","log(abs(x))","tan(x)","sec(x)","sin(x)^2+sin(x)^4"])
 test("sin avisos operacionales: "+s,()=>{const ls=lineas(s);assert(!operativo.test(ls.join(" ")),"el resumen no expone estados del cálculo");});
 test("el caso reportado recupera sus tres líneas y raíz exacta",()=>{
  const ls=lineas(String.raw`\pm \ln{x}`);igual(ls.length,3);igual(ls[1],"Raíces: $1$");igual(ls[2],"No hay vértices");
 });
 for(const [s,expected]of [["x^2-1","Raíces: $-1,\\ 1$"],["sqrt(x)-1","Raíces: $1$"],["sqrt(x^2)-1","Raíces: $-1,\\ 1$"],["abs(x)","Raíces: $0$"],["log(abs(x))","Raíces: $-1,\\ 1$"],["x-20","Raíces: $20$"],["1/x","No hay raíces reales"],["sec(x)","No hay raíces reales"]])
 test("conjunto global demostrado y compacto: "+s,()=>igual(lineas(s)[1],expected));
 for(const s of ["sin(x)","tan(x)","sin(x)^2+sin(x)^4"])
 test("familia periódica demostrada: "+s,()=>{const ls=lineas(s);igual(ls[1],"Raíces: infinitas");assert(ls.length<=4,"no enumera encierros de cada período");});
 test("identidad cero recupera el resumen global y conserva agujeros",()=>{
  igual(lineas("0").length,2);assert(lineas("0")[1].includes("Todos los valores"),"identidad demostrada");
  const ls=lineas("0/x").join(" ");assert(!ls.includes("Todos los valores"),"cero con exclusiones no es identidad total");assert(ls.includes("setminus")&&ls.includes("0"),"agujero original mostrado");
 });
 test("un resultado parcial conserva los candidatos numéricos",()=>{
  const {a,y}=analisis("log(abs(x))"),v:PresentacionRaicesReales={intervalo:"[-10,10]",completitud:"parcial",raices:[],intervalosDeCeros:[],regionesNoResueltas:4};
  fijarIdioma("es");const ls=lineasResumen(a,y,false,false,v).join(" ");assert(ls.includes("-1")&&ls.includes("1"),"raíces observadas no desaparecen");assert(ls.includes("aprox"),"candidatos no promovidos a conjunto exacto");assert(!operativo.test(ls),"sin aviso técnico");
 });
 test("pendiente, no disponible y vacío parcial no afirman ausencia global",()=>{
  fijarIdioma("es");const a={raices:[],vertices:[],intervalosRaiz:[]};
  for(const state of [{estado:"calculando" as const},{estado:"no-disponible" as const},{intervalo:"[-10,10]",completitud:"parcial" as const,raices:[],intervalosDeCeros:[],regionesNoResueltas:1}]){
   const ls=lineasResumen(a,0,false,false,state).join(" ");assert(!operativo.test(ls)&&!ls.includes("No hay raíces"),"silencio no es una prueba de ausencia");
  }
 });
 test("la raíz pequeña de ln(x)+10 se encuentra y no se redondea a cero",()=>{
  const v=vista("ln(x)+10");igual(v.completitud,"completa-en-intervalo");igual(v.raices.length,1);
  const ls=lineas("ln(x)+10",v).join(" ");assert(!ls.includes("No hay raíces")&&!ls.includes("Raíces: $0$"),"no pierde la raíz próxima al origen");assert(!operativo.test(ls),"sin avisos técnicos");
 });
 test("signos internos conservan correlación y unión sin perder raíces",()=>{
  igual(lineas("pm(x)-1")[1],"Raíces: $-1,\\ 1$");
  igual(lineas("pm(x)+mp(x)-1")[1],"No hay raíces reales");
  const v=vista("pm(x)+pm2(2)");assert(!!v.resumenGlobal&&v.resumenGlobal.tipo==="finito"&&v.resumenGlobal.valores.length===2,"dos ejes y duplicados exactos");
 });
 test("raíces racionales diminutas y mayores que binary64 mantienen exactitud",()=>{
  const tiny=lineas("x-1e-30")[1],big=lineas("x-9007199254740993")[1];assert(!tiny.includes("$0$"),"raíz no nula");assert(big.includes("9007199254740993"),"entero escrito intacto");
 });
 test("las transformaciones conservan el dominio y las ramas reales",()=>{
  for(const s of ["sqrt(x)+1","log(x/(x-1))","abs(1/x)","sqrt(1/x)"]){const ls=lineas(s);igual(ls[1],"No hay raíces reales",s);}
  igual(lineas("sqrt(((x-1)^2)/(x-1))")[1],"No hay raíces reales","no cierra un agujero cancelado");
  // An irrational target is outside the rational preimage contract. Retain the
  // explicit resource/unsupported outcome rather than invent the canceled x=1.
  const r=resolverRaicesTexto("sqrt((x^2-1)/(x-1))-sqrt(2)",o);
  assert(r.estado!=="calculado"||!r.valor.resumenGlobal||r.valor.resumenGlobal.tipo!=="finito"||!r.valor.resumenGlobal.valores.includes("1"),"un objetivo no admitido tampoco autoriza cerrar el agujero");
 });
 test("cancelación y presupuesto no se convierten en resultados matemáticos",()=>{
  for(const options of [{cancelado:()=>true},{presupuesto:{operaciones:0}}]){const r=resolverRaicesTexto("log(x,e)",options);assert(r.estado!=="calculado","rechazo estructurado");}
 });
 test("la unión ordena con valores demostrados sin abrir una lectura de constantes a 24 ms",()=>{
  let ticks=0;const r=calcularCASHost({tipo:"raices-panel",source:"pm(log(x,e))"},2000,{reloj:()=>++ticks/200});
  assert(r.estado==="terminado"&&r.tipo==="raices-panel","el trabajo de raíces conserva su sesión original: "+JSON.stringify(r));
 });
 test("el verificador rechaza reglas, fuentes y certificados alterados",()=>{
  for(const source of ["log(x,e)","sqrt(x)-1","sin(x)^2+sin(x)^4"]){
   const e=leerEntradaSimbolica(source,"lmath");assert(!!e,"fuente propia");if(!e)return;
   const r=reducirCerosElementales(e.expresion,o);assert(r.estado==="calculado"&&r.valor.pasos.length>0,"reducción con testigo");if(r.estado!=="calculado")return;
   const v=r.valor;assert(verificarCerosElementales(e.expresion,v,o),"testigo auténtico");
   assert(!verificarCerosElementales(entero(7),v,o),"fuente cambiada");
   assert(!verificarCerosElementales(e.expresion,{...v,reducida:entero(9)},o),"resultado cambiado");
   assert(!verificarCerosElementales(e.expresion,{...v,pasos:v.pasos.map((p,k)=>k? p:{...p,regla:"csc"})},o),"regla cambiada");
   const s=v.pasos.find(p=>p.conjuntoAuxiliar);
   if(s?.conjuntoAuxiliar){const altered={...s,conjuntoAuxiliar:{...s.conjuntoAuxiliar,puntos:s.conjuntoAuxiliar.puntos.map(()=>false)}};
    assert(!verificarCerosElementales(e.expresion,{...v,pasos:v.pasos.map(p=>p===s?altered:p)},o),"conjunto auxiliar alterado");}
  }
 });
 test("64 familias afines con oráculo racional independiente y semilla fija",()=>{
  const next=azar(20261023),T=(q:Fraccion)=>q[0]+"/"+q[1],neg=(q:Fraccion)=>fraccion(-q[0],q[1]);
  const div=(u:Fraccion,v:Fraccion)=>fraccion(u[0]*v[1],u[1]*v[0]);
  for(let i=0;i<64;i++){
   const a=fraccion(BigInt(next()%17+1)*(next()%2?1n:-1n),BigInt(next()%7+1)),b=fraccion(BigInt(next()%29)-14n,BigInt(next()%5+1)),c=fraccion(BigInt(next()%11+1),BigInt(next()%5+1));
   const u=`(${T(a)})*x+(${T(b)})`;
   for(const [source,expected]of [[`log(${u},e)`,div(sumar(fraccion(1n),neg(b)),a)],
     [`abs(${u})`,div(neg(b),a)],[`sqrt(${u})-(${T(c)})`,div(sumar(multiplicar(c,c),neg(b)),a)]]as const){
    const v=vista(source),g=v.resumenGlobal;assert(g?.tipo==="finito"&&g.valores.length===1,"única raíz global demostrada");if(g?.tipo!=="finito")continue;
    const q=evaluarConstanteRacionalTexto(g.valores[0],o);assert(q.estado==="calculado","escritura exacta releíble");if(q.estado==="calculado")igual(q.valor.n*expected[1],expected[0]*q.valor.d,"coeficientes plantados independientes");
   }
  }
 });
});
