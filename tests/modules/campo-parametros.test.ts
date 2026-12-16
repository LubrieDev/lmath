import {describe,test,assert,igual} from "../runner";
import {operarCampoAlgebraico,verificarCampoAlgebraico,resolverLinealParametrica,verificarLinealParametrica,
  ejecutarProveedorExacto,racionales,type Algebraico,type PeticionCampoAlgebraico,type PeticionLinealParametrica,type ResultadoExacto} from "../../src/CAS/api";
const q=(n:number,d=1)=>racionales.rac(BigInt(n),BigInt(d));
const P=(...ns:number[])=>ns.map(n=>q(n));
const valor=<T>(r:ResultadoExacto<T>):T=>{if(r.estado!=="calculado")throw new Error(r.motivo);return r.valor;};
const raices=(p:ReturnType<typeof P>):readonly Algebraico[]=>{const r=valor(ejecutarProveedorExacto({operacion:"raices",polinomio:p}));if(r.operacion!=="raices")throw new Error("raices");return r.raices;};
const fijo={reloj:()=>0};
describe("Coeficientes en una raíz real algebraica",()=>{
  test("√2²=2, inversos y orden exacto",()=>{
    const raiz=raices(P(-2,0,1))[1];
    const multiplicar:PeticionCampoAlgebraico={raiz,a:P(0,1),b:P(0,1),operacion:"multiplicar"},r=valor(operarCampoAlgebraico(multiplicar));
    assert(r.operacion!=="comparar","producto"); if(r.operacion==="comparar")return; igual(r.polinomio.map(racionales.aTexto).join(),"2"); assert(verificarCampoAlgebraico(multiplicar,r),"identidad");
    const dividir:PeticionCampoAlgebraico={raiz,a:P(1),b:P(0,1),operacion:"dividir"},s=valor(operarCampoAlgebraico(dividir));
    assert(s.operacion!=="comparar","inverso"); if(s.operacion==="comparar")return; igual(s.polinomio.map(racionales.aTexto).join(),"0,1/2"); assert(verificarCampoAlgebraico(dividir,s),"inversión");
    for(const [a,b,signo] of [[P(0,1),P(1),1],[P(0,1),P(2),-1],[P(-2,0,1),[],0]] as const){const t:PeticionCampoAlgebraico={raiz,a,b,operacion:"comparar"},v=valor(operarCampoAlgebraico(t));assert(v.operacion==="comparar","orden");if(v.operacion==="comparar")igual(v.signo,signo);assert(verificarCampoAlgebraico(t,v),"orden sin aproximación");}
  });
  test("polinomio reducible: una componente nula no anula la raíz elegida",()=>{
    // (t²-2)(t-1); no se exige factorización irreducible previa.
    const rs=raices(P(2,-2,-1,1)),raiz=rs[2],t:PeticionCampoAlgebraico={raiz,a:P(1),b:P(-1,1),operacion:"dividir"},v=valor(operarCampoAlgebraico(t));
    assert(v.operacion!=="comparar","cociente");if(v.operacion==="comparar")return;
    igual(v.polinomio.map(racionales.aTexto).join(),"1,1");assert(verificarCampoAlgebraico(t,v),"Bézout en la componente que contiene α");
    assert(!verificarCampoAlgebraico(t,{...v,polinomio:P(-1,1)}),"inverso falso");
    igual(operarCampoAlgebraico({...t,raiz:rs[1]}).estado,"entrada-invalida","denominador sí nulo en α=1");
    const cero:PeticionCampoAlgebraico={raiz,a:P(-2,0,1),b:[],operacion:"comparar"},z=valor(operarCampoAlgebraico(cero));assert(z.operacion==="comparar" && z.signo===0,"igualdad local aunque no sea cero módulo el aislante");
  });
  test("∛2: refinamiento de signos y denominadores que casi se anulan",()=>{
    const raiz=raices(P(-2,0,0,1))[0];
    for(const [a,signo] of [[P(-1,1),1],[P(-2,1),-1],[P(-2,0,0,1),0]] as const){const t:PeticionCampoAlgebraico={raiz,a,b:[],operacion:"comparar"},v=valor(operarCampoAlgebraico(t));assert(v.operacion==="comparar" && v.signo===signo,"signo exacto de ∛2");}
    const t:PeticionCampoAlgebraico={raiz,a:P(1),b:[q(-1259921049894873,1000000000000000),q(1)],operacion:"dividir"},v=valor(operarCampoAlgebraico(t,fijo));assert(verificarCampoAlgebraico(t,v,fijo),"no se decide el cero por tolerancia");
  });
  test("rechaza intervalos con varias raíces, división por cero y presupuestos",()=>{
    const raiz=raices(P(-2,0,1))[1],s:PeticionCampoAlgebraico={raiz,a:P(1),b:P(-2,0,1),operacion:"dividir"};
    igual(operarCampoAlgebraico(s).estado,"entrada-invalida");
    igual(operarCampoAlgebraico({...s,raiz:{...raiz,a:q(-3),b:q(3)}}).estado,"entrada-invalida");
    igual(operarCampoAlgebraico(s,{presupuesto:{operaciones:0}}).estado,"presupuesto");igual(operarCampoAlgebraico(s,{cancelado:()=>true}).estado,"cancelado");
  });
});
describe("Ecuación lineal con un parámetro real: todos los casos",()=>{
  test("una misma ecuación tiene excepciones de clases distintas",()=>{
    const s={a:P(-1,0,1),b:P(-1,1),parametro:"p",variable:"x"},v=valor(resolverLinealParametrica(s));
    igual(v.excepciones.map(e=>e.tipo).join(),"incompatible,familia");assert(verificarLinealParametrica(s,v),"p=-1 y p=1 no se confunden");
  });
  test("p*x=1 conserva la excepción p=0 incompatible",()=>{
    const s:PeticionLinealParametrica={a:P(0,1),b:P(1),parametro:"p",variable:"x"},v=valor(resolverLinealParametrica(s));
    assert(v.generica.tipo==="unica","solución genérica");if(v.generica.tipo!=="unica")return;
    igual(v.generica.numerador.map(racionales.aTexto).join(),"1");igual(v.generica.denominador.map(racionales.aTexto).join(),"0,1");
    igual(v.excepciones.length,1);igual(v.excepciones[0].tipo,"incompatible");assert(verificarLinealParametrica(s,v),"todos los parámetros");
  });
  test("p*x=p y (p²-2)*x=(p²-2)*(p+1) conservan familias excepcionales",()=>{
    for(const [a,b,n] of [[P(0,1),P(0,1),1],[P(-2,0,1),P(-2,-2,1,1),2]] as const){const s={a,b,parametro:"p",variable:"x"},v=valor(resolverLinealParametrica(s));
      assert(v.generica.tipo==="unica" && v.generica.denominador.length===1,"fracción reducida");igual(v.excepciones.length,n);assert(v.excepciones.every(e=>e.tipo==="familia"),"no borrar las excepciones tras cancelar");assert(verificarLinealParametrica(s,v),"completitud");}
    const s={a:P(-2,0,1),b:P(-1,1),parametro:"p",variable:"x"},v=valor(resolverLinealParametrica(s));assert(v.excepciones.every(e=>e.tipo==="incompatible"),"excepciones irracionales sin decimales");
  });
  test("coeficiente idénticamente cero distingue familias y ninguna solución",()=>{
    for(const [b,tipo,n] of [[[],"familia",0],[P(1),"incompatible",0],[P(-1,0,1),"incompatible",2]] as const){const s={a:[],b,parametro:"p",variable:"x"},v=valor(resolverLinealParametrica(s));
      igual(v.generica.tipo,tipo);igual(v.excepciones.length,n);assert(v.excepciones.every(e=>e.tipo==="familia"),"0=0 en las raíces de b");assert(verificarLinealParametrica(s,v),"casos completos");}
  });
  test("excepción omitida, estado falso o fórmula genérica falsa no pasan",()=>{
    const s={a:P(-2,0,1),b:P(1),parametro:"p",variable:"x"},v=valor(resolverLinealParametrica(s));
    assert(!verificarLinealParametrica(s,{...v,excepciones:v.excepciones.slice(1)}),"raíz omitida");
    assert(!verificarLinealParametrica(s,{...v,excepciones:v.excepciones.map(e=>({...e,tipo:"familia"}))}),"familia falsa");
    assert(!verificarLinealParametrica(s,{...v,generica:{tipo:"unica",numerador:P(1),denominador:P(1)}}),"pivote simbólico");
    igual(resolverLinealParametrica({...s,variable:"p"}).estado,"entrada-invalida");igual(resolverLinealParametrica(s,{presupuesto:{operaciones:0}}).estado,"presupuesto");
  });
});
