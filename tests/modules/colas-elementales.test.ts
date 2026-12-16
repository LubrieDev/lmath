import { describe, test, assert, igual, aprox } from "../runner";
import { plazoSeguridad } from "../../src/CAS/api";
import { integralColaElementalTexto, verificarIntegralColaElementalTexto, entero } from "../../src/CAS/api";
const fijo = { reloj: () => 0 };
describe("Colas elementales: pruebas propias de integrales ordinarias", () => {
  test("exponenciales afines decrecientes conservan valor exacto, orientación y proyección separada", () => {
    for (const [e,a,b,n] of [["exp(-x)","0","Infinity",1], ["exp(-x)","Infinity","0",-1],
      ["exp(x)","-Infinity","0",1], ["exp(x)","0","-Infinity",-1],
      ["2*exp(-2*x)","0","inf",1], ["exp(-x)","1","∞",1/Math.E],
      ["exp(-2*x+1)","1/2","\\infty",1/2]] as const) {
      const r = integralColaElementalTexto(e,a,b,fijo);
      assert(r.estado === "calculado", e + ": " + r.estado);
      if (r.estado !== "calculado") continue;
      igual(r.valor.certificado.tipo,"valor");assert(r.valor.latex !== null && r.valor.texto !== null,"presentación exacta");
      aprox(r.valor.numero!,n,1e-14);
      assert(verificarIntegralColaElementalTexto(e,a,b,r.valor.certificado,fijo),"replay independiente");
    }
  });
  test("crecimiento, oscilación y raíz inversa no se confunden con convergencia o valor principal", () => {
    for (const [e,a,b] of [["exp(x)","0","inf"],["exp(-x)","-inf","0"],
      ["sin(x)","0","inf"],["cos(2*x+1)","-inf","2"], ["-3*sin(-2*x+1)","inf","0"],
      ["1/sqrt(x)","1","inf"],["x^(-1/2)","inf","1"],["-2/sqrt(x)","1/2","inf"]]) {
      const r=integralColaElementalTexto(e,a,b,fijo);
      assert(r.estado === "calculado",e+": "+r.estado);
      if(r.estado === "calculado") {
        igual(r.valor.certificado.tipo,"divergente");igual(r.valor.latex,null);igual(r.valor.numero,null);
        assert(verificarIntegralColaElementalTexto(e,a,b,r.valor.certificado,fijo),e);
      }
    }
  });
  test("no cancela huecos ni extiende el fragmento a productos, parámetros o ramas sin prueba", () => {
    for (const [e,a,b] of [["exp(-x^2)","0","inf"],["sin(x)/x","0","inf"],
      ["x*exp(-x)","0","inf"],["exp((x^2-1)/(x-1))","0","inf"],
      ["exp(a*x)","0","inf"],["1/sqrt(x)","-1","inf"], ["1/sqrt(x)","0","inf"],
      ["1/sqrt(x)","-inf","-1"],["0*exp(-x)","0","inf"],["exp(-x)","0","1"],
      ["tan(x)","0","inf"],["x^(-3/2)","1","inf"],
      ["sin(0*x)","0","inf"],["exp(0*x)","0","inf"]])
      igual(integralColaElementalTexto(e,a,b,fijo).estado,"no-soportado",e);
  });
  test("certificados alterados no adoptan valores, primitivas, reglas o extremos falsos", () => {
    const r=integralColaElementalTexto("exp(-x)","0","inf",fijo);assert(r.estado==="calculado","fuente");
    if(r.estado!=="calculado")return;
    const c=r.valor.certificado;
    for(const v of [{...c,valor:"2"},{...c,primitiva:"0"},{...c,valor:entero(2)},{...c,primitiva:entero(0)},
      {...c,primitiva:{}},{...c,primitiva:{clase:"aplicacion"}},{...c,valor:{}},
      {...c,primitiva:"exp("},{...c,primitiva:" ".repeat(513)},
      {...c,tipo:"divergente"},{...c,regla:"oscilacion-periodica"},
      {...c,convencion:"valor-principal"},null,{}, {tipo:"valor"}])
      assert(!verificarIntegralColaElementalTexto("exp(-x)","0","inf",v as typeof c,fijo),"rechaza testigo alterado");
    assert(!verificarIntegralColaElementalTexto("exp(-x)","1","inf",c,fijo),"no adopta otro extremo");
    assert(!verificarIntegralColaElementalTexto("exp(x)","0","inf",c,fijo),"no adopta otra fuente");
  });
  test("presupuestos, cancelación y reloj conservan sus estados y el techo de seguridad del consumidor", () => {
    igual(integralColaElementalTexto("exp(-x)","0","inf",{cancelado:()=>true}).estado,"cancelado");
    igual(integralColaElementalTexto("exp(-x)","0","inf",{presupuesto:{operaciones:0}}).estado,"presupuesto");
    igual(integralColaElementalTexto("exp(-x)","0","inf",{presupuesto:{milisegundos:Infinity}}).estado,"entrada-invalida");
    // Pedir más tiempo no sube el techo del consumidor (`plazoSeguridad(24)`): con un reloj que
    // avanza 100 ms por lectura, se interrumpe en ese techo aunque se pidan 10 s.
    let tick=0;
    igual(integralColaElementalTexto("exp(-x)","0","inf",{reloj:()=>(tick+=100),presupuesto:{milisegundos:10000}}).estado,"presupuesto");
    assert(tick<=plazoSeguridad(24)+1000,"se corta en el techo del consumidor, no en lo pedido");
    igual(integralColaElementalTexto("exp(-x)","inf","inf",fijo).estado,"entrada-invalida");
    const error = new Error("callback del consumidor"); let observado: unknown;
    try { integralColaElementalTexto("exp(-x)","0","inf",{cancelado:()=>{throw error;}}); } catch(e) { observado=e; }
    igual(observado,error,"no disfraza excepciones del consumidor");
  });
  test("un valor exacto diminuto conserva su expresión y no publica una proyección cero", () => {
    const r=integralColaElementalTexto("1e-400*exp(-x)","0","inf",fijo);
    assert(r.estado==="calculado","coeficiente escrito exacto");
    if(r.estado==="calculado") {igual(r.valor.certificado.tipo,"valor");igual(r.valor.numero,null);assert(r.valor.latex!=="0","valor no nulo");}
  });
});
