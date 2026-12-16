import {describe,test,assert,igual} from "../runner";
import { plazoSeguridad } from "../../src/CAS/api";
import {simplificarElementalTexto,leerEntradaSimbolica,verificarTrayectoria} from "../../src/CAS/api";
import {simplificarEcuaciones,simplificarBloqueLatex} from "../../src/algebra/simplificar";
const fijo={reloj:()=>0};
describe("Identidades elementales certificadas en el panel",()=>{
  test("el consumidor productivo publica una trayectoria comprobable",()=>{
    for(const [s,esperado] of [["cosh(x)^2-sinh(x)^2","1"],["sin(x)^2+cos(x)^2","1"],["ln(exp(x))","x"],
      ["sqrt(x^2)","abs(x)"],["abs(abs(x))","abs(x)"],["acos(0)","pi"],["cosh(-x)","cosh(x)"]]) {
      const r=simplificarElementalTexto(s,fijo);if(r.estado!=="verificada")throw new Error(`${s}: ${r.motivo}`);
      assert(r.texto.includes(esperado),r.texto);assert(["buscarTransformacion","reescritura-directa"].includes(r.proveedor),"proveedor declarado");igual(r.verificador,"verificarTrayectoria");
      const e=leerEntradaSimbolica(s,"lmath")!;assert(verificarTrayectoria(e.expresion,r.trayectoria,r.trayectoria.contexto),s);
      const panel=simplificarEcuaciones([s])[0];assert(panel.includes(esperado),panel);igual(simplificarEcuaciones([panel])[0],panel,"panel idempotente");
    }
  });
  test("el formato de compatibilidad no puede cambiar el valor, la rama ni el dominio",()=>{
    for(const candidato of ["x","sqrt(x)","abs(x)+0/x","acos(0)","NaN"]) {
      const r=simplificarElementalTexto("sqrt(x^2)",fijo,()=>candidato);
      assert(r.estado==="verificada"&&r.texto==="abs(x)",candidato);
    }
  });
  test("el formateador no permite redondeos de coeficientes exactos",()=>{
    const r=simplificarElementalTexto("9007199254740993*cosh(-x)",fijo,()=>"9007199254740992*cosh(x)");
    assert(r.estado==="verificada"&&r.texto.includes("9007199254740993"),"literal intacto");
    for(const s of ["9007199254740993*cosh(-x)","9007199254740993*cosh(x)"]) {
      const latex=simplificarBloqueLatex([s]);assert(latex.includes("9007199254740993"),latex);
      assert(!latex.includes("9007199254740992"),"coeficiente intacto en el panel LaTeX");
      const panel=simplificarEcuaciones([s])[0];igual(simplificarEcuaciones([panel])[0],panel,"segundo pase exacto");
    }
  });
  test("conserva entradas admitidas si cálculo, prueba o presentación se interrumpen",()=>{
    igual(simplificarElementalTexto("sqrt(x^2)",{presupuesto:{candidatos:0},reloj:()=>0}).estado,"conservada");
    igual(simplificarElementalTexto("sqrt(x^2)",{cancelado:()=>true}).estado,"conservada");
    let t=0;
    // Un formateador que se cuelga más allá del plazo de SEGURIDAD interrumpe sin respuesta parcial.
    igual(simplificarElementalTexto("sqrt(x^2)",{reloj:()=>t},s=>{t+=plazoSeguridad(24);return s;}).estado,"conservada");
  });
  test("el módulo con signo demostrado usa una arista directa y conserva su prueba de origen",()=>{
    const fuente="abs(atan(sqrt(2))-9/10)",r=simplificarElementalTexto(fuente,fijo);
    assert(r.estado==="verificada","identidad real comprobada");
    if(r.estado==="verificada") {
      igual(r.proveedor,"reescritura-directa");assert(!r.texto.includes("abs")&&r.texto.includes("atan"),"módulo eliminado sin perder la inversa exacta");
      assert(verificarTrayectoria(leerEntradaSimbolica(fuente,"lmath")!.expresion,r.trayectoria,r.trayectoria.contexto),"trayectoria independiente de origen");
      igual(r.trayectoria.estadisticas.fronteraMaxima,0,"sin frontera de búsqueda innecesaria");
    }
    const encadenada=simplificarElementalTexto("abs(cosh(-x))",fijo);
    assert(encadenada.estado==="verificada"&&encadenada.texto==="cosh(x)","las identidades restantes mantienen la búsqueda completa");
  });
  test("la propuesta de formato opcional se intenta igual sea cual sea el reloj, y la prueba sigue",()=>{
    // Antes se saltaba si había pasado más de la mitad de 24 ms: el texto publicado dependía de la
    // velocidad de la máquina. Ahora se intenta siempre; el reloj solo interrumpe en el plazo de
    // seguridad, y entonces el resultado se conserva (nunca se publica a medias).
    for (const tarde of [0, 13, 400]) {
      let inicio=true,llamadas=0;
      const r=simplificarElementalTexto("sqrt(x^2)",{reloj:()=>{if(inicio){inicio=false;return 0;}return tarde;}},s=>{llamadas++;return s;});
      igual(llamadas,1,`formato intentado con ${tarde} ms simulados`);
      assert(r.estado==="verificada"&&r.texto==="abs(x)"&&r.latex.length>0,"salida exacta y comprobada");
      if(r.estado==="verificada")assert(verificarTrayectoria(leerEntradaSimbolica("sqrt(x^2)","lmath")!.expresion,r.trayectoria,r.trayectoria.contexto),"trayectoria comprobada");
    }
    let inicio=true;
    const colgada=simplificarElementalTexto("sqrt(x^2)",{reloj:()=>{if(inicio){inicio=false;return 0;}return plazoSeguridad(24);}},s=>s);
    igual(colgada.estado,"conservada","superado el plazo de seguridad no hay respuesta parcial");
  });
  test("el signo demostrado se publica sin depender de un formateador general frío",()=>{
    let t=0,llamadas=0;const fuente="abs(atan(sqrt(2))-9/10)";
    const r=simplificarElementalTexto(fuente,{reloj:()=>t},texto=>{llamadas++;t+=1000;return texto;});
    igual(llamadas,0,"el formato opcional no puede agotar la reescritura ya terminada");
    assert(r.estado==="verificada"&&r.texto.includes("atan")&&!r.texto.includes("abs")&&r.latex.length>0,"texto y LaTeX exactos publicados");
    if(r.estado==="verificada")assert(verificarTrayectoria(leerEntradaSimbolica(fuente,"lmath")!.expresion,r.trayectoria,r.trayectoria.contexto),"prueba de origen completa");
  });
  test("no borra singularidades ni impone la identidad de una rama inversa",()=>{
    for(const s of ["exp(ln(x))","sqrt(x)^2","asin(sin(x))","cosh(1/x)^2-sinh(1/x)^2","0*atanh(x)"]) {
      const r=simplificarElementalTexto(s,fijo);igual(r.estado,"no-soportado",s);
    }
  });
});
