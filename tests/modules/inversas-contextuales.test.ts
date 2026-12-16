import {describe,test,igual,assert} from "../runner";
import {buscarTransformacion,verificarTrayectoria,verificarCandidato,leerEntradaSimbolica,expresionExactaTexto,iguales,
  simplificarElementalTexto,normalizarEstructural,CATALOGO,type ContextoSimbolico,type FormulaSupuestos} from "../../src/CAS/api";
import {simplificarEcuaciones} from "../../src/algebra/simplificar";
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const base:ContextoSimbolico={uso:"presentar",variable:"x",supuestos:[]};
const cmp=(a:string,operador:"<"|"<="|">"|">="|"="|"!=",b:string):FormulaSupuestos=>({tipo:"comparacion",izquierda:leer(a),operador,derecha:leer(b)});
const ctx=(...condiciones:FormulaSupuestos[]):ContextoSimbolico=>({...base,condiciones:{tipo:"y",condiciones}});
const rango=(a:string,b:string,ca=true,cb=true)=>ctx(cmp("x",ca?">=":">",a),cmp("x",cb?"<=":"<",b));
const transformar=(s:string,c=base)=>{const e=leer(s),r=buscarTransformacion(e,c,{reloj:()=>0});assert(verificarTrayectoria(e,r,c),s);return r;};
const normal=(s:string,c=base)=>{const r=normalizarEstructural(leer(s),c,{reloj:()=>0});igual(r.estado,"normalizado");return r.expresion;};
const es=(s:string,t:string,c=base)=>{const r=transformar(s,c);assert(iguales(r.expresion,normal(t,c)),`${s}: ${expresionExactaTexto(r.expresion)}`);};
const probar=(s:string,t:string,c=base)=>verificarCandidato(leer(s),{transformacion:"externa",ley:"composicion-inversa",ruta:[],resultado:leer(t)},c).estado;
describe("Composiciones inversas en sus ramas reales",()=>{
  test("las biyecciones globales conservan argumentos parciales",()=>{
    for(const [f,g] of [["tan","atan"],["cot","acot"],["sinh","asinh"],["asinh","sinh"],["atanh","tanh"]]) {
      es(`${f}(${g}(x))`,"x");es(`${f}(${g}(1/x))`,"x^(-1)");
    }
  });
  test("seno y coseno inversos usan extremos cerrados exactos",()=>{
    es("asin(sin(x))","x",rango("-pi/2","pi/2"));es("acos(cos(x))","x",rango("0","pi"));
    for(const x of ["-pi/2","pi/2"])igual(probar(`asin(sin(${x}))`,x),"demostrada",x);
    for(const x of ["0","pi"])igual(probar(`acos(cos(${x}))`,x),"demostrada",x);
    for(const s of ["asin(sin(x))","acos(cos(x))"])igual(probar(s,"x"),"rechazada","sin rama global");
  });
  test("tangente y cotangente inversas mantienen los polos como extremos abiertos",()=>{
    es("atan(tan(x))","x",rango("-pi/2","pi/2",false,false));
    es("acot(cot(x))","x",rango("0","pi",false,false));
    igual(probar("atan(tan(x))","x",rango("-pi/2","pi/2")),"rechazada","polos incluidos");
    igual(probar("acot(cot(x))","x",rango("0","pi")),"rechazada");
    for(const x of ["-pi/2","pi/2"])igual(probar(`atan(tan(${x}))`,x),"rechazada",x);
    for(const x of ["0","pi"])igual(probar(`acot(cot(${x}))`,x),"rechazada",x);
  });
  test("la unión de ramas de secante y cosecante no llena el hueco",()=>{
    const componentes=(a:FormulaSupuestos,b:FormulaSupuestos):ContextoSimbolico=>({...base,condiciones:{tipo:"o",condiciones:[a,b]}});
    const externo=componentes(cmp("x","<=","-1"),cmp("x",">=","1"));
    es("sec(asec(x))","x",externo);es("csc(acsc(x))","x",externo);
    const angular=componentes(rango("0","pi/2",true,false).condiciones!,rango("pi/2","pi",false,true).condiciones!);
    es("asec(sec(x))","x",angular);
    const angularCsc=componentes(rango("-pi/2","0",true,false).condiciones!,rango("0","pi/2",false,true).condiciones!);
    es("acsc(csc(x))","x",angularCsc);
    igual(probar("asec(sec(x))","x",rango("0","pi")),"rechazada");
    igual(probar("acsc(csc(x))","x",rango("-pi/2","pi/2")),"rechazada");
    igual(probar("asec(sec(pi/2))","pi/2"),"rechazada");igual(probar("acsc(csc(0))","0"),"rechazada");
  });
  test("las inversas con dominio restringido no borran sus puntos inválidos",()=>{
    for(const f of ["sin(asin(x))","cos(acos(x))"]) {
      es(f,"x",rango("-1","1"));igual(probar(f,"x"),"rechazada");
    }
    es("tanh(atanh(x))","x",rango("-1","1",false,false));
    igual(probar("tanh(atanh(x))","x",rango("-1","1")),"rechazada");
    es("cosh(acosh(x))","x",ctx(cmp("x",">=","1")));
    igual(probar("cosh(acosh(x))","x"),"rechazada");
  });
  test("acosh de cosh devuelve módulo en toda la recta real",()=>{
    es("acosh(cosh(x))","abs(x)");es("acosh(cosh(1/x))","abs(x^(-1))");
    es("acosh(cosh(x))","x",ctx(cmp("x",">=","0")));
    igual(probar("acosh(cosh(x))","x"),"rechazada","el generador no decide la rama positiva");
  });
  test("las condiciones pueden limitar diferencias de símbolos",()=>{
    es("asin(sin(x-y))","x-y",ctx(cmp("x-y",">=","-pi/2"),cmp("x-y","<=","pi/2")));
    igual(probar("asin(sin(x-y))","x-y",ctx(cmp("x-y",">=","-pi"),cmp("x-y","<=","pi"))),"rechazada");
  });
  test("un certificado no importa su intervalo a otro contexto",()=>{
    const e=leer("asin(sin(x))"),c=rango("-pi/2","pi/2"),r=transformar("asin(sin(x))",c);
    assert(!verificarTrayectoria(e,r,base),"intervalo perdido");
    const paso=r.pasos.find(p=>p.propuesta.ley==="composicion-inversa")!;assert(!!paso,"paso inverso");
    igual(verificarCandidato(paso.origen,{...paso.propuesta,resultado:leer("x+1")},c).estado,"rechazada");
  });
  test("el consumidor productivo adopta biyecciones y conserva restricciones desconocidas",()=>{
    for(const [s,t] of [["asinh(sinh(x))","x"],["atanh(tanh(1/x))","x^(-1)"],["acosh(cosh(x))","abs(x)"]]) {
      const r=simplificarElementalTexto(s,{reloj:()=>0});assert(r.estado==="verificada",s);
      const texto=simplificarEcuaciones([s])[0];assert(iguales(transformar(texto).expresion,normal(t)),texto);
      igual(simplificarEcuaciones([texto])[0],texto,"idempotencia");
    }
    for(const s of ["asin(sin(x))","acos(cos(x))","atan(tan(x))","sin(asin(x))","tanh(atanh(x))"])
      igual(simplificarElementalTexto(s,{reloj:()=>0}).estado,"no-soportado",s);
  });
  test("los veinticuatro metadatos son recíprocos y explicitan su rango",()=>{
    const entradas=[...CATALOGO.values()].filter(f=>!!f.inversa);igual(entradas.length,24);
    for(const f of entradas){igual(CATALOGO.get(f.inversa!.funcion)!.inversa!.funcion,f.id);assert(!!f.rangoReal?.length,f.id);}
  });
});
