import {describe,test,assert,igual} from "../runner";
import {encerrarExpresionReal,verificarEvaluacionReal,leerEntradaSimbolica,simplificarElementalTexto,verificarTrayectoria,consultarSupuesto,type PeticionEvaluacionReal,type OpcionesExactas} from "../../src/CAS/api";
import {simplificarEcuaciones,simplificarBloqueLatex} from "../../src/algebra/simplificar";
import {compilarExpresion,compilarCampo} from "../../src/algebra/evaluador";
import {compilarNativo} from "../../src/algebra/compilador";
import {fichaDe} from "../../src/CAS/registro/catalogo";
import {rac,comparar,suma,negado,producto,aNumero} from "../../src/math/racional";
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const opciones:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
const pedir=(s:string,bitsAbsolutos=128):PeticionEvaluacionReal=>({dominio:"real",expresion:leer(s),bitsAbsolutos});
const calcular=(p:PeticionEvaluacionReal)=>{const r=encerrarExpresionReal(p,opciones);assert(r.estado==="calculado",r.estado==="calculado"?"":r.motivo);if(r.estado!=="calculado")throw new Error(r.motivo);assert(verificarEvaluacionReal(p,r.valor,opciones),"replay independiente");return r.valor;};
describe("Atan2 certificado y corte del argumento principal",()=>{
 test("curvas nativas, alternativa y catálogo coinciden en ejes, origen y operandos inválidos",()=>{
  const alternativa=compilarExpresion("atan2(y,x)"),campo=compilarCampo("atan2(y,x)","y","x");
  const n=compilarNativo("atan2(y,x)",["y","x"],([y,x])=>alternativa({y,x}));assert(n!==null,"compilación nativa");
  for(const y of [-3,-0,0,3,NaN,Infinity])for(const x of [-2,-0,0,2,NaN,Infinity]) {
   const esperado=!Number.isFinite(y)||!Number.isFinite(x)||(!x&&!y)?NaN:!y&&x<0?Math.PI:Math.atan2(y,x);
   for(const v of [n!(y,x),alternativa({y,x}),campo(y,x),fichaDe("atan2")!.evaluar([y,x])])
    assert(Number.isNaN(esperado)?Number.isNaN(v):v===esperado,`atan2(${y},${x}) = ${v}`);
  }
  for(const fuente of ["atan2(0*sqrt(-1),1)","atan2(0,0*sqrt(-1))","0*atan2(0,0)"])
   assert(Number.isNaN(compilarExpresion(fuente)({})),fuente);
 });
 test("supuestos distinguen definida, signo y regularidad a través del corte",()=>{
  const contexto={uso:"presentar" as const,variable:"x",supuestos:[]};
  for(const [fuente,propiedad,esperado] of [
   ["atan2(0,0)","definida","refutado"],["atan2(1,x)","definida","demostrado"],
   ["atan2(0,-1)","positivo","demostrado"],["atan2(-1,x)","negativo","demostrado"],
   ["atan2(0,1)","cero","demostrado"],["atan2(x,-1)","continua","desconocido"],
   ["atan2(x,1)","analitica","demostrado"],["atan2(1,x)","derivable","demostrado"],
  ] as const)igual(consultarSupuesto(leer(fuente),propiedad,contexto),esperado,fuente+" "+propiedad);
 });
 test("el signo certificado alcanza el texto y LaTeX productivos sin aproximar el ángulo",()=>{
  for(const fuente of ["abs(atan2(1,-1)-2)","abs(atan2(-1,-1)+2)"]) {
   const r=simplificarElementalTexto(fuente,{reloj:()=>0});assert(r.estado==="verificada",fuente);
   if(r.estado!=="verificada")throw new Error(r.motivo);
   assert(!r.texto.includes("abs")&&r.texto.includes("atan2"),r.texto);
   assert(verificarTrayectoria(leer(fuente),r.trayectoria,r.trayectoria.contexto),"prueba de origen independiente");
   // Warm native admission still uses its unchanged 24 ms deadline.
   const texto=simplificarEcuaciones([fuente])[0],latex=simplificarBloqueLatex([fuente]);
   assert(texto.includes("atan2")&&!texto.includes("abs"),texto);
   assert(latex.includes("atan2")&&!latex.includes("\\left|")&&!latex.includes("\\approx"),latex);
  }
  igual(simplificarElementalTexto("abs(atan2(0,0))",{reloj:()=>0}).estado,"no-soportado","origen conservado");
 });
 test("ejes y cuadrantes respetan el orden y,x y el eje negativo vale +pi",()=>{
  for(const y of [-3,0,3])for(const x of [-2,0,2])if(x||y){
   const v=calcular(pedir(`atan2(${y},${x})`));assert(Math.abs(aNumero(v.inferior)-Math.atan2(y,x))<1e-14,"cuadrante inferior");assert(Math.abs(aNumero(v.superior)-Math.atan2(y,x))<1e-14,"cuadrante superior");
  }
  const cero=calcular(pedir("atan2(0,7)"));igual(cero.inferior.n,0n);igual(cero.superior.n,0n);
  const negativo=calcular(pedir("atan2(0,-7)"));assert(comparar(negativo.inferior,rac(3n))>0,"+pi en el corte");
 });
 test("ambos lados del corte conservan el signo para desplazamientos diminutos",()=>{
  for(const bits of [1,64,256,1024])for(const signo of [-1,1]) {
   const v=calcular(pedir(`atan2(${signo}*2^-1000,-1)`,bits));assert(signo>0?v.inferior.n>0n:v.superior.n<0n,"sin salto a la rama contraria");
  }
 });
 test("composición, sustituciones y precisión relativa se comprueban al final",()=>{
  const p:PeticionEvaluacionReal={dominio:"real",expresion:leer("atan2(y,x)"),bitsRelativos:256,
   sustituciones:[{simbolo:"y",valor:leer("2^-300")},{simbolo:"x",valor:leer("exp(1)")}]};
  const v=calcular(p),w=suma(v.superior,negado(v.inferior));assert(v.inferior.n>0n,"magnitud positiva probada");
  assert(comparar(w,producto(v.inferior,rac(1n,1n<<256n)))<=0,"precisión relativa final");
  const c=calcular(pedir("sin(atan2(sqrt(2),-ln(2)))"));assert(c.inferior.n>0n,"seno de segundo cuadrante");
 });
 test("origen y operandos de dominio inválido sobreviven factores cero",()=>{
  for(const s of ["atan2(0,0)","0*atan2(0,0)","atan2(0*ln(-1),1)","atan2(1,0*ln(-1))","atan2(0,0)^0"])
   igual(encerrarExpresionReal(pedir(s),opciones).estado,"no-soportado",s);
 });
 test("incertidumbre en el corte pide refinamiento sin recortar intervalos",()=>{
  const r=encerrarExpresionReal(pedir("atan2(pi-pi,-1)"),{reloj:()=>0,presupuesto:{bits:8192,operaciones:20000}});
  igual(r.estado,"presupuesto","un solape no prueba el lado del corte");
 });
 test("certificados no intercambian argumentos ni ramas",()=>{
  const p=pedir("atan2(1,2)"),v=calcular(p);assert(!verificarEvaluacionReal(pedir("atan2(2,1)"),v,opciones),"argumentos ordenados");
  const bajo=pedir("atan2(-2^-100,-1)"),alto=calcular(pedir("atan2(2^-100,-1)"));assert(!verificarEvaluacionReal(bajo,alto,opciones),"rama opuesta rechazada");
  assert(!verificarEvaluacionReal(p,{...v,inferior:rac(-4n),superior:rac(4n)},opciones),"anchura final");
 });
 test("recursos y cancelación siguen compartidos con los testigos de pi y atan",()=>{
  const p=pedir("atan2(sqrt(2),-1)");for(const presupuesto of [{operaciones:0},{celdas:0},{bits:16},{milisegundos:0}])igual(encerrarExpresionReal(p,{presupuesto}).estado,"presupuesto");
  igual(encerrarExpresionReal(p,{cancelado:()=>true}).estado,"cancelado");const v=calcular(p);assert(!verificarEvaluacionReal(p,v,{cancelado:()=>true}),"cancelación del comprobador");
 });
});
