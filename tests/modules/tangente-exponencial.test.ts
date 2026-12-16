import {describe,test,assert,igual} from "../runner";
import {leerEntradaSimbolica,reducirCerosElementales,verificarCerosElementales} from "../../src/CAS/api";
import {resolverBloque} from "../../src/CAS/api-legado";
const fijo={reloj:()=>0};
function reloj<T>(f:()=>T):T{const d=Object.getOwnPropertyDescriptor(globalThis,"performance")!;try{Object.defineProperty(globalThis,"performance",{configurable:true,value:{now:()=>0}});return f();}finally{Object.defineProperty(globalThis,"performance",d);}}
describe("Certificado global de la tangente exponencial",()=>{
 test("exp(x)=1+x tiene solamente el punto exacto cero",()=>reloj(()=>{const r=resolverBloque(["y=exp(x)-1","y=x"]);igual(r.puntos.length,1);igual(r.puntos[0].x,0);igual(r.aproximado,false);igual(r.exploradas.length,0);}));
 test("el sistema exp/log/identidad es imposible globalmente",()=>reloj(()=>{const r=resolverBloque(["y=e^x-1","y=ln(x)+1","y=x"]);igual(r.puntos.length,0);igual(r.aproximado,false);igual(r.parcial,false);igual(r.exploradas.length,0);}));
 test("exp(x)=x se refuta por desigualdad global, no por búsqueda",()=>reloj(()=>{const r=resolverBloque(["y=exp(x)","y=x"]);igual(r.puntos.length,0);igual(r.aproximado,false);igual(r.parcial,false);}));
 test("signos, pendientes y factores racionales diminutos no alteran el teorema",()=>{
  for(const s of ["exp(2*x-3)-1-(2*x-3)","-7*(e^(-3*x+2)-1-(-3*x+2))","1e-30*(exp(x)-1-x)","exp(x)-x-1+1e-30"]){
   const e=leerEntradaSimbolica(s,"lmath")!.expresion,r=reducirCerosElementales(e,fijo);igual(r.estado,"calculado");if(r.estado!=="calculado")continue;assert(r.valor.pasos.some(p=>p.regla==="tangente-exponencial"),"regla global");assert(verificarCerosElementales(e,r.valor,fijo),"replay");
  }
 });
 test("el lado opuesto, coeficientes incorrectos y argumentos parciales no se certifican",()=>{
  for(const s of ["exp(x)-x-2","exp(x)-2*x-1","exp(1/x)-1-1/x","0*(exp(x)-1-x)"]){const e=leerEntradaSimbolica(s,"lmath")!.expresion,r=reducirCerosElementales(e,fijo);assert(r.estado!=="calculado"||!r.valor.pasos.some(p=>p.regla==="tangente-exponencial"),s);}
 });
 test("fuente y conclusión alteradas no reutilizan un teorema",()=>{
  const e=leerEntradaSimbolica("exp(x)-1-x","lmath")!.expresion,r=reducirCerosElementales(e,fijo);igual(r.estado,"calculado");if(r.estado!=="calculado")return;
  assert(!verificarCerosElementales(leerEntradaSimbolica("exp(x)-2-x","lmath")!.expresion,r.valor,fijo),"cambio de nivel");
  assert(!verificarCerosElementales(e,{...r.valor,reducida:leerEntradaSimbolica("x-1","lmath")!.expresion},fijo),"otra raíz");
 });
});
