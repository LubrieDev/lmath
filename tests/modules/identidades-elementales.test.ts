import {describe,test,assert,igual,aprox} from "../runner";
import {buscarTransformacion,verificarTrayectoria,verificarCandidato,leerEntradaSimbolica,expresionExactaTexto,entero,CATALOGO,
  consultarSupuesto,type ContextoSimbolico,type Propuesta} from "../../src/CAS/api";
const leer=(s:string)=>{const r=leerEntradaSimbolica(s,"matematico");if(!r)throw new Error(s);return r.expresion;};
const contexto:ContextoSimbolico={uso:"presentar",variable:"x",supuestos:[]};
function transformar(s:string,c:ContextoSimbolico=contexto) {
  const e=leer(s),r=buscarTransformacion(e,c,{reloj:()=>0});
  assert(verificarTrayectoria(e,r,c),s);return r;
}
describe("Identidades elementales y dominios de las funciones reales",()=>{
  test("paridad de funciones trigonométricas, hiperbólicas e inversas sin borrar polos",()=>{
    for(const [f,par] of [["sin",false],["cos",true],["tan",false],["cot",false],["sec",true],["csc",false],
      ["sinh",false],["cosh",true],["tanh",false],["sech",true],["csch",false],["coth",false],["asinh",false],["atan",false],["asin",false],["atanh",false],["acsc",false],["cbrt",false]] as const) {
      const r=transformar(`${f}(-1/x)`),s=expresionExactaTexto(r.expresion);
      assert(r.pasos.some(p=>p.propuesta.ley==="paridad-funcion"),f);assert(s.includes("x"),"conservar x=0 excluido");
      assert(s.includes(f),"conservar función parcial");assert(par?!s.includes("(-1)*" ):s.includes("(-1)*"),s);
    }
    igual(transformar("acot(-x)").pasos.filter(p=>p.propuesta.ley==="paridad-funcion").length,0,"acot no es impar");
  });
  test("pitagórica e identidad hiperbólica requieren argumento definido",()=>{
    for(const s of ["sin(x)^2+cos(x)^2","cosh(x)^2-sinh(x)^2","3*sin(x)^2+3*cos(x)^2"]) {
      const r=transformar(s);igual(expresionExactaTexto(r.expresion),s.startsWith("3")?"3":"1");
    }
    for(const s of ["sin(1/x)^2+cos(1/x)^2","cosh(1/x)^2-sinh(1/x)^2"]) {
      const r=transformar(s);assert(expresionExactaTexto(r.expresion)!=="1","no borrar el agujero");
      igual(expresionExactaTexto(transformar(s,{...contexto,supuestos:[{simbolo:"x",propiedad:"noCero"}]}).expresion),"1");
    }
  });
  test("logaritmo del cuadrado mantiene el módulo, la base y el punto excluido",()=>{
    const r=transformar("log(x^2,2)",{...contexto,uso:"expandir"});
    assert(expresionExactaTexto(r.expresion).includes("abs(x)"),"no log(x) para x negativo");
    const e=leer("log(x^2,2)"),p:Propuesta={ley:"logaritmo-cuadrado",transformacion:"externa",ruta:[],resultado:leer("2*log(x,2)")};
    igual(verificarCandidato(e,p,contexto).estado,"rechazada","módulo perdido");
    igual(verificarCandidato(e,{...p,resultado:leer("2*log(abs(x),10)")},contexto).estado,"rechazada","base alterada");
  });
  test("componer inversas requiere positividad cuando se pierde un dominio",()=>{
    igual(expresionExactaTexto(transformar("log(exp(1/x))").expresion),"(x^(-1))");
    assert(expresionExactaTexto(transformar("exp(log(x))").expresion)!=="x","x negativo sigue excluido");
    igual(expresionExactaTexto(transformar("exp(log(x))",{...contexto,supuestos:[{simbolo:"x",propiedad:"positivo"}]}).expresion),"x");
    assert(expresionExactaTexto(transformar("log(exp(x),10)").expresion)!=="x","log decimal no es ln");
    assert(expresionExactaTexto(transformar("sqrt(x)^2").expresion)!=="x","sin añadir x negativos");
    igual(expresionExactaTexto(transformar("sqrt(x)^2",{...contexto,supuestos:[{simbolo:"x",propiedad:"noNegativo"}]}).expresion),"x");
  });
  test("el testigo local conserva la prueba cuando se aplana un producto padre",()=>{
    const r=transformar("-sin(-x)");igual(expresionExactaTexto(r.expresion),"sin(x)");
    const paso=r.pasos.find(p=>p.propuesta.ley==="paridad-funcion");if(!paso)throw new Error("paridad");
    igual(verificarCandidato(paso.origen,{...paso.propuesta,subresultado:entero(42)},contexto).estado,"rechazada","testigo falso");
    igual(verificarCandidato(paso.origen,{...paso.propuesta,resultado:entero(42)},contexto).estado,"rechazada","ancestro adulterado");
  });
  test("notables exactos se verifican contra el catálogo y no anulan una base inválida",()=>{
    for(const [f,v] of [["sin","0"],["cos","1"],["cosh","1"],["tanh","0"],["expm1","0"],["exp","1"],["atanh","0"]])igual(expresionExactaTexto(transformar(`${f}(0)`).expresion),v);
    const acos=transformar("acos(0)");assert(expresionExactaTexto(acos.expresion).includes("pi"),"acos(0)=pi/2");
    igual(expresionExactaTexto(transformar("log(1,2)").expresion),"0");
    assert(expresionExactaTexto(transformar("log(1,1)").expresion)!=="0","base uno indefinida");
    assert(expresionExactaTexto(transformar("log(1,x)").expresion)!=="0","base desconocida no desaparece");
  });
  test("atanh excluye ambos extremos en el dominio declarado y numérico",()=>{
    const ficha=CATALOGO.get("atanh")!;
    for(const v of [-2,-1,1,2]) {assert(Number.isNaN(ficha.evaluar([v])),String(v));igual(consultarSupuesto(leer(`atanh(${v})`),"definida",contexto),v<0?"desconocido":"refutado");}
    aprox(ficha.evaluar([0.5]),Math.log(3)/2,1e-14);
    const d=ficha.dominioNatural!([entero(1)]);igual(d[0].tipo,"positivo");
    igual(consultarSupuesto(leer("cbrt(0)"),"derivable",contexto),"desconocido");
    igual(consultarSupuesto(leer("cosh(x)"),"positivo",contexto),"demostrado");
  });
  test("presupuesto, cancelación y contradicciones no producen una respuesta completa",()=>{
    const e=leer("cosh(x)^2-sinh(x)^2");
    igual(buscarTransformacion(e,contexto,{presupuesto:{candidatos:0},reloj:()=>0}).parada,"presupuesto");
    igual(buscarTransformacion(e,contexto,{cancelado:()=>true}).parada,"cancelado");
    igual(buscarTransformacion(e,{...contexto,supuestos:[{simbolo:"x",propiedad:"positivo"},{simbolo:"x",propiedad:"negativo"}]}).parada,"supuestos-inconsistentes");
  });
});
