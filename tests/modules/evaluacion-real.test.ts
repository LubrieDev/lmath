import {describe,test,igual,assert} from "../runner";
import {encerrarExpresionReal,verificarEvaluacionReal,leerEntradaSimbolica,consultarRelacionSupuestos,
  simplificarElementalTexto,verificarTrayectoria,entero,literal,suma as sumaAST,numFlotante,
  type PeticionEvaluacionReal,type ContextoSimbolico,type OpcionesExactas} from "../../src/CAS/api";
import {rac,comparar,suma,negado,UNO,CERO} from "../../src/math/racional";
import {simplificarEcuaciones} from "../../src/algebra/simplificar";
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const peticion=(s:string,bits=64):PeticionEvaluacionReal=>({dominio:"real",expresion:leer(s),bitsAbsolutos:bits});
const fijo:OpcionesExactas={reloj:()=>0};
const amplio:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
const contexto:ContextoSimbolico={uso:"presentar",variable:"x",supuestos:[]};
function calcular(s:string,bits=64) {
  const p=peticion(s,bits),r=encerrarExpresionReal(p,amplio);
  if(r.estado!=="calculado")throw new Error(`${s}, ${bits}: ${r.estado}: ${r.motivo}`);
  assert(verificarEvaluacionReal(p,r.valor,amplio),`comprobación independiente: ${s}`);
  assert(comparar(suma(r.valor.superior,negado(r.valor.inferior)),rac(1n,1n<<BigInt(bits)))<=0,"anchura final, no solo hojas");
  return r.valor;
}
describe("Evaluación real composicional con precisión absoluta",()=>{
  test("aritmética racional, enteros grandes y potencias conservan intervalos exactos",()=>{
    for(const [s,n,d] of [["9007199254740993+2",9007199254740995n,1n],["(2/3)^-3",27n,8n],
      ["(-2)^3",-8n,1n],["(-2)^4",16n,1n],["exp(0)",1n,1n],["ln(1)",0n,1n]] as const) {
      const v=calcular(s,1024);igual(v.inferior.n,n);igual(v.inferior.d,d);
      igual(v.superior.n,n);igual(v.superior.d,d);
    }
  });
  test("los extremos públicos no exponen las constantes mutables de la aritmética",()=>{
    const uno={...UNO},cero={...CERO};
    try {
      for(const s of ["2^0","0+0","abs(exp(ln(2))-2)"]) {
        const v=calcular(s);Reflect.set(v.inferior,"n",999n);Reflect.set(v.superior,"n",999n);
        igual(UNO.n,uno.n);igual(CERO.n,cero.n);
      }
    }finally{Reflect.set(UNO,"n",uno.n);Reflect.set(CERO,"n",cero.n);}
  });
  test("sumas, productos, potencias e inversos encierran constantes sin decimalizarlas",()=>{
    for(const bits of [1,64,256,1024])for(const [s,lo,hi] of [
      ["pi^2",9n,10n],["tau",6n,7n],["1/pi",0n,1n],["(pi-4)^2",0n,1n],
      ["pi*exp(1)",8n,9n],["exp(1)^-3",0n,1n]] as const) {
      const v=calcular(s,bits);
      assert(comparar(v.inferior,rac(lo))>0&&comparar(v.superior,rac(hi))<0,s);
    }
  });
  test("exp y log anidados admiten argumentos y bases compuestos positivos",()=>{
    for(const bits of [64,256,1024])for(const [s,lo,hi] of [
      ["exp(pi)",23n,24n],["ln(pi)",1n,2n],["ln(ln(3))",0n,1n],
      ["log(pi,2)",1n,2n],["log(pi,1/2)",-2n,-1n],["log(2,pi)",0n,1n],
      ["log(2,exp(1))",0n,1n],["e^ln(3)",2n,4n]] as const) {
      const v=calcular(s,bits);
      assert(comparar(v.inferior,rac(lo))>0&&comparar(v.superior,rac(hi))<0,s);
    }
  });
  test("cancelación sensible y denominadores próximos a cero refinan antes de dividir",()=>{
    for(const s of ["1/(exp(2^-100)-1)","log(2,1+2^-100)","1/ln(1+2^-100)","ln(exp(2^-100)-1)"]) {
      const v=calcular(s,128);assert(v.bitsTrabajo>144,"refinamiento necesario");
      assert(s.startsWith("ln(")?v.superior.n<0n:v.inferior.n>0n,"signo conservado");
    }
    const v=calcular("(exp(2^-100)-1)*2^100",128);
    assert(comparar(v.inferior,UNO)>0,"diferencia positiva que Number redondea a cero");
  });
  test("valor absoluto y potencias pares tratan intervalos que cruzan cero",()=>{
    for(const s of ["abs(pi-22/7)","abs(ln(2)-1)","abs(exp(0))", "(exp(ln(2))-2)^2"]) {
      const v=calcular(s,128);assert(v.inferior.n>=0n,"rango no negativo");
    }
    const v=calcular("abs(exp(ln(2))-2)",128);
    assert(v.inferior.n===0n&&v.superior.n>0n,"dependencia no se convierte en igualdad exacta");
  });
  test("huecos de dominio, 0^0 y bases inválidas sobreviven a productos por cero",()=>{
    for(const s of ["ln(0)","ln(-pi)","log(2,1)","log(2,-pi)","log(2,0)","0^0", "0^-1",
      "0*ln(-1)","ln(-1)^0","1/ln(1)","1/(pi-pi)","log(2,exp(0))", "(-1)^(1/2)","exp(1025)"]) {
      const r=encerrarExpresionReal(peticion(s),amplio);
      assert(r.estado==="no-soportado"||r.estado==="presupuesto",`${s}: ${r.estado}`);
      assert(r.estado!=="calculado",s);
    }
    for(const s of ["x+1","asin(2)","nthRoot(2,-2)","nthRoot(2,1/2)"])
      igual(encerrarExpresionReal(peticion(s),fijo).estado,"no-soportado",s);
    igual(encerrarExpresionReal({...peticion("1"),expresion:literal(numFlotante(1))},fijo).estado,"no-soportado");
  });
  test("precisión, dominio explícito, contadores, reloj y cancelación no producen resultados parciales",()=>{
    for(const bits of [0,1025,NaN,2.5])igual(encerrarExpresionReal(peticion("pi",bits),fijo).estado,"entrada-invalida");
    igual(encerrarExpresionReal({...peticion("pi"),dominio:"complejo" as "real"},fijo).estado,"entrada-invalida");
    for(const presupuesto of [{operaciones:0},{bits:16},{celdas:0},{nodos:0},{profundidad:0},{milisegundos:0}])
      igual(encerrarExpresionReal(peticion("pi"),{...fijo,presupuesto}).estado,"presupuesto");
    igual(encerrarExpresionReal(peticion("pi"),{cancelado:()=>true}).estado,"cancelado");
    let llamadas=0;igual(encerrarExpresionReal(peticion("exp(pi)"),{reloj:()=>0,cancelado:()=>++llamadas>100}).estado,"cancelado");
    let t=0;igual(encerrarExpresionReal(peticion("pi"),{reloj:()=>t++?0:1}).estado,"entrada-invalida");
    const p={...peticion("1"),expresion:sumaAST(Array.from({length:50},()=>entero(1)))};
    igual(encerrarExpresionReal(p,{...fijo,presupuesto:{nodos:24}}).estado,"presupuesto");
  });
  test("agotamiento o cancelación dentro del comprobador conserva el estado de la sesión",()=>{
    const p=peticion("pi",128),r=encerrarExpresionReal(p,fijo);
    if(r.estado!=="calculado")throw new Error(r.motivo);
    const limitado=encerrarExpresionReal(p,{...fijo,presupuesto:{operaciones:Math.floor(r.estadisticas.operaciones/2)}});
    igual(limitado.estado,"presupuesto","fallo durante la comprobación de la hoja pi");
    let consultas=0;
    igual(encerrarExpresionReal(p,{...fijo,cancelado:()=>{consultas++;return false;}}).estado,"calculado");
    let actuales=0;
    igual(encerrarExpresionReal(p,{...fijo,cancelado:()=>++actuales>=consultas-5}).estado,"cancelado","cancelación en comprobación final");
  });
  test("el verificador rechaza otra fuente, precisión falsa y árboles o testigos adulterados",()=>{
    const p=peticion("exp(pi)+ln(2)"),v=calcular("exp(pi)+ln(2)");
    for(const falso of [{...v,inferior:CERO,superior:CERO},{...v,bitsAbsolutos:128},{...v,bitsTrabajo:2049},
      {...v,dominio:"complejo" as "real"},{...v,certificado:{...v.certificado,hijos:[]}},
      {...v,certificado:{...v.certificado,exponenciales:[v.certificado.hijos[0].exponenciales[0]]}},
      {...v,certificado:{...v.certificado,inferior:UNO,superior:UNO}}])
      assert(!verificarEvaluacionReal(p,falso,amplio),"certificado falso");
    const alterado=structuredClone(v);
    const testigo=alterado.certificado.hijos.flatMap(h=>h.exponenciales)[0];
    assert(!!testigo,"testigo exp");Reflect.set(testigo,"argumento",rac(1n));
    assert(!verificarEvaluacionReal(p,alterado,amplio),"argumento de hoja alterado");
    assert(!verificarEvaluacionReal(peticion("exp(pi)+ln(3)"),v,amplio),"problema distinto");
    assert(!verificarEvaluacionReal(p,v,{presupuesto:{operaciones:0}}),"presupuesto del comprobador");
    assert(!verificarEvaluacionReal(p,v,{cancelado:()=>true}),"cancelación del comprobador");
  });
  test("el consumidor de dominio demuestra signos compuestos y deja el solape sin decidir",()=>{
    for(const [a,op,b] of [["pi^2",">","9"],["exp(pi)",">","23"],["ln(pi)",">","1"],
      ["ln(ln(3))",">","0"],["log(pi,2)",">","3/2"],["log(2,pi)","<","1"],
      ["exp(ln(2))",">","1"],["e^pi",">","20"],["(pi-4)^2",">","0"]] as const)
      igual(consultarRelacionSupuestos(leer(a),op,leer(b),contexto,amplio),"demostrado",`${a}${op}${b}`);
    igual(consultarRelacionSupuestos(leer("exp(ln(2))"),"=",leer("2"),contexto,amplio),"desconocido","solape no demuestra igualdad");
    for(const s of ["ln(-pi)","log(2,1)","1/(pi-pi)"])
      igual(consultarRelacionSupuestos(leer(s),">",leer("0"),contexto,amplio),"desconocido",s);
  });
  test("aislar logaritmos afines conserva desigualdades, signos y el dominio original",()=>{
    for(const [a,op,b] of [["ln(pi)-1",">","0"],["-2*ln(pi)+3","<","1"],["1",">","-2*ln(pi)+3"],
      ["2*(ln(pi)-1)",">","0"],["ln(2)","<","10000"],["ln(1)","=","0"],
      ["2*ln(1)+3","=","3"],["-2*ln(1)+3","=","3"],["ln(1/2)","<","0"],
      ["3","<","2*ln(pi)+1"]] as const)
      igual(consultarRelacionSupuestos(leer(a),op,leer(b),contexto,amplio),"demostrado",`${a}${op}${b}`);
    for(const limite of ["100","1000","10000"])
      igual(consultarRelacionSupuestos(leer("ln(2)"),"<",leer(limite),contexto,fijo),"demostrado","objetivo grande con presupuesto habitual");
    for(const a of ["ln(-pi)-1","-2*ln(-pi)+3","0*ln(-pi)+1","ln(0)-1"])
      igual(consultarRelacionSupuestos(leer(a),">",leer("0"),contexto,amplio),"desconocido",a);
  });
  test("reutilizar cotas de signo comprobadas no omite dominio, recursos ni identidad de fuente",()=>{
    const p=leer("ln(pi)-1"),cero=leer("0");
    igual(consultarRelacionSupuestos(p,">",cero,contexto,amplio),"demostrado");
    igual(consultarRelacionSupuestos(p,">",cero,contexto,amplio),"demostrado","consulta repetida");
    for(const presupuesto of [{operaciones:0},{celdas:0},{bits:16},{milisegundos:0}])
      igual(consultarRelacionSupuestos(p,">",cero,contexto,{...fijo,presupuesto}),"desconocido","recursos actuales incluso con caché");
    igual(consultarRelacionSupuestos(p,">",cero,contexto,{cancelado:()=>true}),"desconocido");
    const distinto={...leer("ln(pi)-2"),hash:p.hash};
    igual(consultarRelacionSupuestos(distinto,">",cero,contexto,amplio),"refutado","mismo hash no es misma fuente");
    igual(consultarRelacionSupuestos(leer("0*ln(-pi)"),"=",cero,contexto,amplio),"desconocido","hueco conservado");
  });
  test("cotas comprobadas se reutilizan al reordenar sumas y productos sin omitir operandos",()=>{
    const cero=leer("0");
    for(const [a,b] of [["atan(sqrt(2))-91/100","-91/100+atan(sqrt(2))"],
      ["atan(sqrt(2))*7/11","7/11*atan(sqrt(2))"]]) {
      igual(consultarRelacionSupuestos(leer(a),">",cero,contexto,amplio),"demostrado","calentar fuente original");
      igual(consultarRelacionSupuestos(leer(b),">",cero,contexto,{...fijo,presupuesto:{operaciones:1000}}),"demostrado","cota privada compartida tras reordenación");
      igual(consultarRelacionSupuestos(leer(b),">",cero,contexto,{...fijo,presupuesto:{operaciones:0}}),"desconocido","caché no omite presupuesto actual");
    }
    igual(consultarRelacionSupuestos(leer("-91/100+atan(sqrt(2))+0*ln(-1)"),">",cero,contexto,amplio),"desconocido","el término de dominio no desaparece");
    igual(consultarRelacionSupuestos(leer("7/11*atan(sqrt(2))*0*ln(-1)"),"=",cero,contexto,amplio),"desconocido","el factor de dominio no desaparece");
  });
  test("la simplificación productiva conserva expresión exacta y verifica la trayectoria",()=>{
    for(const s of ["abs(ln(pi)-1)","abs(log(pi,2)-3/2)","abs(sqrt(pi)-1)"]) {
      const r=simplificarElementalTexto(s,fijo);
      assert(r.estado==="verificada",r.estado==="verificada"?r.texto:r.motivo);
      if(r.estado==="verificada") {
        assert(!r.texto.includes("abs")&&r.texto.includes("pi"),r.texto);
        assert(verificarTrayectoria(leer(s),r.trayectoria,contexto),"trayectoria exacta");
      }
      const panel=simplificarEcuaciones([s])[0];assert(!panel.includes("abs")&&panel.includes("pi"),panel);
    }
  });
});
