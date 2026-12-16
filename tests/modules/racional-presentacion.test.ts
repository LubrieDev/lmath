import {describe,test,assert,igual} from "../runner";
import {presentarRacionalTexto,primitivaLaurentTexto,ejecutarProveedorExacto,verificarProveedorExacto,leerEntradaSimbolica} from "../../src/CAS/api";
const opciones={reloj:()=>0};
describe("Presentación racional comprobada y exponentes constantes",()=>{
 test("una aproximación numéricamente próxima no sustituye una fracción exacta",()=>{
  const fuente="(-9)/((3.84)^(1-4)-(3.39)^(1-4))/x^4";
  const r=presentarRacionalTexto(fuente,opciones,String.raw`\frac{11238916967093749}{10000000000000x^4}`);
  igual(r.estado,"verificada");if(r.estado!=="verificada")throw new Error(r.motivo);
  igual(r.latex,String.raw`\frac{1276582920192}{1135859375x^{4}}`);
  const p=primitivaLaurentTexto(fuente,opciones,String.raw`-\frac{936576413924479}{2500000000000x^3}`);
  igual(p.estado,"verificada");if(p.estado!=="verificada")throw new Error(p.motivo);
  igual(p.latex,String.raw`-\frac{425527640064}{1135859375x^{3}}`);
 });
 test("una propuesta exacta conserva su estilo; otra que pierde un hueco se rechaza",()=>{
  const r=presentarRacionalTexto("2/x^2",opciones,String.raw`\frac{2}{x^{2}}`);igual(r.estado,"verificada");if(r.estado==="verificada")igual(r.latex,String.raw`\frac{2}{x^{2}}`);
  igual(presentarRacionalTexto("(x^2-1)/(x-1)",opciones,"x+1").estado,"conservada");
  for(const s of ["0/0","0*(1/0)","x^(1/0)","(x-x)^(1-1)"])assert(presentarRacionalTexto(s,opciones).estado!=="verificada",`dominio indefinido: ${s}`);
 });
 test("solo límites racionales exactos permiten eliminar huecos fuera del intervalo",()=>{
  for(const intervalo of [["1","2"],["2","1"],["0.01","1"]] as const)
   igual(presentarRacionalTexto("1/x^(-2)",{...opciones,intervalo},"x^2").estado,"verificada");
  for(const intervalo of [["0","2"],["-1","1"],["0","0"],["1","b"],["-Infinity","Infinity"]] as const)
   assert(presentarRacionalTexto("1/x^(-2)",{...opciones,intervalo},"x^2").estado!=="verificada",intervalo.join(","));
  igual(presentarRacionalTexto("(x^2-1)/(x-1)",{...opciones,intervalo:["0","1"]},"x+1").estado,"conservada");
 });
 test("exponentes cerrados se calculan sobre Q y conservan sus exclusiones",()=>{
  for(const s of ["x^(1-4)","x^(2*3-1)","x^((3/2)*2)","x^(0*(1/0)+2)"]){
   const expresion=leerEntradaSimbolica(s,"lmath")!.expresion,peticion={operacion:"fraccion" as const,expresion,variable:"x"},r=ejecutarProveedorExacto(peticion,opciones);
   igual(r.estado,"calculado",s);if(r.estado!=="calculado")throw new Error(r.motivo);
   igual(verificarProveedorExacto(peticion,r.valor,opciones).estado,"demostrada");
   if(s.includes("1/0"))assert(r.valor.operacion==="fraccion"&&r.valor.fraccion.exclusiones.some(a=>a.length===0),"exponente indefinido conserva dominio vacío");
  }
  for(const s of ["x^x","x^(1/2)","x^(1/x)"])igual(presentarRacionalTexto(s,opciones).estado,"no-soportado");
 });
 test("Laurent integra varios términos y comprueba la derivada antes de mostrar",()=>{
  for(const s of ["3/x^4+2/x^2+7*x^3","1.23/x^5","x^2/3+2/7","0"]){const r=primitivaLaurentTexto(s,opciones);igual(r.estado,"verificada",s);}
  for(const s of ["1/x","1/(x^2+1)","sin(x)"])igual(primitivaLaurentTexto(s,opciones).estado,"no-soportado",s);
 });
 test("cancelación y presupuestos no publican un resultado de compatibilidad aproximado",()=>{
  for(const opciones of [{cancelado:()=>true},{presupuesto:{operaciones:1}},{presupuesto:{bits:16}},{presupuesto:{celdas:1}}])
   igual(presentarRacionalTexto("1276582920192/(1135859375*x^4)",opciones).estado,"conservada");
 });
});
