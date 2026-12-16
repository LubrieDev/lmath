import {describe,test,igual,assert} from "../runner";
import {encerrarPi,verificarEncierroPi,consultarRelacionSupuestos,analizarSupuestos,leerEntradaSimbolica,entero,type ContextoSimbolico,type FormulaSupuestos} from "../../src/CAS/api";
import {rac,comparar,suma,negado} from "../../src/math/racional";
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const base:ContextoSimbolico={uso:"presentar",variable:"x",supuestos:[]};
const cmp=(a:string,operador:"<"|"<="|">"|">="|"="|"!=",b:string):FormulaSupuestos=>({tipo:"comparacion",izquierda:leer(a),operador,derecha:leer(b)});
const contexto=(...condiciones:FormulaSupuestos[]):ContextoSimbolico=>({...base,condiciones:{tipo:"y",condiciones}});
describe("Cotas exactas de pi y condiciones angulares",()=>{
  test("encierros binarios incluyen una referencia decimal independiente y cumplen la anchura",()=>{
    const prefijo=31415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679n;
    const den=10n**100n,lo=rac(prefijo,den),hi=rac(prefijo+1n,den);
    for(const bits of [1,2,8,16,32,64,128,256]) {
      const r=encerrarPi(bits,{reloj:()=>0});if(r.estado!=="calculado")throw new Error(r.motivo);
      assert(comparar(r.valor.inferior,lo)<0&&comparar(r.valor.superior,hi)>0,`pi en el intervalo: ${bits}`);
      assert(comparar(suma(r.valor.superior,negado(r.valor.inferior)),rac(1n,1n<<BigInt(bits)))<=0,"anchura declarada");
      igual(r.valor.bitsAbsolutos,bits);
    }
  });
  test("pi se compara sin usar Number, incluso más allá de sus dieciséis cifras",()=>{
    for(const [q,op] of [["3","<"],["22/7",">"],["355/113",">"],["3.1415926535897932384626433832795028841971","<"],["3.1415926535897932384626433832795028841972",">"]] as const)
      igual(consultarRelacionSupuestos(leer(q),op,leer("pi"),base,{reloj:()=>0}),"demostrado",q);
    igual(consultarRelacionSupuestos(leer("3*pi/2-pi/2"),"=",leer("pi"),base),"demostrado","coeficientes exactos de pi");
  });
  test("las sumas racionales independientes rechazan encierros desplazados o de falsa precisión",()=>{
    for(const bits of [8,32,64,128,256]) {
      const r=encerrarPi(bits,{reloj:()=>0});if(r.estado!=="calculado")throw new Error(r.motivo);const v=r.valor;
      assert(verificarEncierroPi(v,{reloj:()=>0}),String(bits));
      assert(!verificarEncierroPi({...v,inferior:suma(v.inferior,rac(1n)),superior:suma(v.superior,rac(1n))},{reloj:()=>0}),"encierro desplazado");
      assert(!verificarEncierroPi({...v,bitsAbsolutos:bits+24},{reloj:()=>0}),"anchura incorrecta");
    }
    const r=encerrarPi(32,{reloj:()=>0});if(r.estado!=="calculado")throw new Error(r.motivo);
    for(const bits of [512,1024]) {
      const opciones={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
      const alto=encerrarPi(bits,opciones);if(alto.estado!=="calculado")throw new Error(alto.motivo);
      assert(verificarEncierroPi(alto.valor,opciones),`precisión superior declarada: ${bits}`);
    }
    assert(!verificarEncierroPi(r.valor,{presupuesto:{operaciones:0}}),"prueba agotada");
    assert(!verificarEncierroPi(r.valor,{cancelado:()=>true}),"prueba cancelada");
  });
  test("transitividad, extremos estrictos y contradicciones conservan pi simbólico",()=>{
    const c=contexto(cmp("x","<=","pi/2"),cmp("y","<","x"));
    igual(consultarRelacionSupuestos(leer("y"),"<",leer("pi/2"),c),"demostrado");
    igual(consultarRelacionSupuestos(leer("x"),"<",leer("pi/2"),c),"desconocido");
    igual(analizarSupuestos(contexto(cmp("x",">=","pi"),cmp("x","<=","3"))).estado,"inconsistente");
    igual(analizarSupuestos(contexto(cmp("x",">=","pi/2"),cmp("x","<=","pi/2"))).estado,"compatible");
    igual(consultarRelacionSupuestos(leer("x"),"=",leer("pi/2"),contexto(cmp("x",">=","pi/2"),cmp("x","<=","pi/2"))),"demostrado");
  });
  test("redondeo entero de cotas irracionales no convierte pi en tres",()=>{
    const c={...contexto(cmp("x",">","pi"),cmp("x","<","2*pi")),supuestos:[{simbolo:"x",propiedad:"entero" as const}]};
    igual(consultarRelacionSupuestos(leer("x"),">=",entero(4),c),"demostrado");
    igual(consultarRelacionSupuestos(leer("x"),"<=",entero(6),c),"demostrado");
    igual(analizarSupuestos({...contexto(cmp("x",">","3"),cmp("x","<","pi")),supuestos:c.supuestos}).estado,"inconsistente");
  });
  test("precisión, operaciones, cancelación y constantes no admitidas tienen estados explícitos",()=>{
    igual(encerrarPi(0).estado,"entrada-invalida");igual(encerrarPi(1025).estado,"entrada-invalida");
    igual(encerrarPi(64,{cancelado:()=>true}).estado,"cancelado");igual(encerrarPi(64,{presupuesto:{operaciones:0}}).estado,"presupuesto");
    igual(encerrarPi(64,{presupuesto:{bits:16}}).estado,"presupuesto");
    igual(consultarRelacionSupuestos(leer("pi^2"),">",entero(9),base),"demostrado");
    igual(consultarRelacionSupuestos(leer("e"),">",entero(2),base),"demostrado");
  });
});
