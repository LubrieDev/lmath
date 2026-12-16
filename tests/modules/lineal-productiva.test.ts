import {describe,test,assert,igual} from "../runner";
import {resolverLinealTexto,racionales} from "../../src/CAS/api";
import {resolverSistema} from "../../src/math/resolverSistema";
import {aTextoE as aTexto} from "../../src/math/simbolico/valorExacto";
const fijo={reloj:()=>0};
describe("Sistemas afines certificados en el consumidor 2D",()=>{
  test("la notación de usuario llega al mismo sistema racional",()=>{
    for(const [a,b] of [["2x+y=5","x-y=1"],["\\frac{x}{2}+y=4","x-y=2"],["2*x+1","-x+4"]]) {
      const r=resolverLinealTexto(a,b,fijo);assert(r.estado==="verificada",`${a} y ${b}`);if(r.estado!=="verificada")continue;
      igual(r.proveedor,"resolverLinealExacto");igual(r.verificador,"verificarLinealExacto");igual(r.resultado.tipo,"unica");
      const s=resolverSistema(a,b);igual(s.tipo,"puntos");if(s.tipo!=="puntos")continue;igual(s.puntos.length,1);assert(s.puntos[0].exactoX!==null&&s.puntos[0].exactoY!==null,"coordenadas exactas para el panel");
    }
  });
  test("coeficientes diminutos no desaparecen ni descartan un punto válido",()=>{
    const s=resolverSistema("0.000000000000000000000000000001*x=0.000000000000000000000000000002","y=3");
    if(s.tipo!=="puntos")throw new Error(s.tipo);igual(s.puntos.length,1);igual(s.puntos[0].x,2);igual(s.puntos[0].y,3);igual(aTexto(s.puntos[0].exactoX!),"2");
  });
  test("conserva dígitos racionales fuera de la precisión double del texto",()=>{
    const r=resolverLinealTexto("100000000000000000000000000001*x=1","y=1/7",fijo);if(r.estado!=="verificada"||r.resultado.tipo!=="unica")throw new Error("única");
    igual(racionales.aTexto(r.resultado.particular[0]),"1/100000000000000000000000000001");igual(racionales.aTexto(r.resultado.particular[1]),"1/7");
  });
  test("incompatibilidad, familias y ecuaciones nulas",()=>{
    for(const [a,b,tipo] of [["y=x+1","y=x+2","incompatible"],["x+y=1","2*x+2*y=2","familia"],["0=0","x=1","familia"],["0=1","y=2","incompatible"]]){
      const r=resolverLinealTexto(a,b,fijo);if(r.estado!=="verificada")throw new Error(r.motivo);igual(r.resultado.tipo,tipo);
      const s=resolverSistema(a,b);igual(s.tipo,tipo==="familia"?"solape":"puntos");if(s.tipo==="puntos")igual(s.puntos.length,0);
    }
  });
  test("no migra agujeros, parámetros, no lineales ni ecuaciones ilegibles",()=>{
    for(const a of ["x/x=1","0*(1/x)+y=1","x^0+y=1","x*y=1","x^2+y=1","p*x+y=1","sin(x)+y=1","x=1=2","=1"])
      igual(resolverLinealTexto(a,"y=1",fijo).estado,"conservar",a);
    igual(resolverLinealTexto("x=1","y=2",{presupuesto:{operaciones:0}}).estado,"conservar");
    igual(resolverLinealTexto("x=1","y=2",{cancelado:()=>true}).estado,"conservar");
  });
  test("una coordenada exacta fuera del rango gráfico no se convierte en cero",()=>{
    igual(resolverSistema(`x=1/${"1"+"0".repeat(400)}`,"y=1").tipo,"noResoluble");
  });
});
