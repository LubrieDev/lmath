import {describe,test,assert,igual} from "../runner";
import {serieElemental,verificarSerieElemental,limiteElemental,verificarLimiteElemental,leerEntradaSimbolica,racionales,type ResultadoExacto,type SerieElemental,type PeticionLimiteRacional} from "../../src/CAS/api";
const q=(n:number,d=1)=>racionales.rac(BigInt(n),BigInt(d));
const leer=(s:string)=>{const e=leerEntradaSimbolica(s,"matematico");if(!e)throw new Error(s);return e.expresion;};
const valor=<T>(r:ResultadoExacto<T>):T=>{if(r.estado!=="calculado")throw new Error(r.motivo);return r.valor;};
const fijo={reloj:()=>0,presupuesto:{operaciones:2000000,celdas:2000000}};
const peticion=(e:string,orden=6,centro=q(0))=>({expresion:leer(e),variable:"x",centro,orden});
const cs=(v:SerieElemental)=>v.coeficientes.map(racionales.aTexto).join();
describe("Series elementales: coeficientes, polos y prueba diferencial",()=>{
  test("sin, cos y exp con los coeficientes clásicos exactos",()=>{
    for(const [e,esperado,inicio] of [["sin(x)","1,0,-1/6,0,1/120",1],["cos(x)","1,0,-1/2,0,1/24,0",0],["exp(x)","1,1,1/2,1/6,1/24,1/120",0]] as const){const s=peticion(e),v=valor(serieElemental(s));igual(v.inicio,inicio);igual(cs(v),esperado);assert(verificarSerieElemental(s,v),"ODE e iniciales independientes");}
  });
  test("singularidades removibles y el dominio original se conservan",()=>{
    for(const [e,esperado] of [["sin(x)/x","1,0,-1/6,0,1/120,0"],["(exp(x)-1)/x","1,1/2,1/6,1/24,1/120,1/720"],["(1-cos(x))/x^2","1/2,0,-1/24,0,1/720,0"]]){const s=peticion(e),v=valor(serieElemental(s));igual(v.inicio,0);igual(cs(v),esperado);assert(verificarSerieElemental(s,v),e);assert(v.definida===s.expresion,"obligación original, sin redefinir el centro");}
  });
  test("Laurent de csc, cot y polos compuestos",()=>{
    for(const [e,inicio,esperado] of [["csc(x)",-1,"1,0,1/6,0,7/360,0,31/15120"],["cot(x)",-1,"1,0,-1/3,0,-1/45,0,-2/945"],["1/sin(x)^2",-2,"1,0,1/3,0,1/15,0,2/189,0"]] as const){const s=peticion(e),v=valor(serieElemental(s,fijo));igual(v.inicio,inicio);igual(cs(v),esperado);assert(verificarSerieElemental(s,v,fijo),e);}
  });
  test("logaritmo natural, arcotangente y potencias reales cerca de uno",()=>{
    for(const [e,esperado] of [["ln(1+x)","1,-1/2,1/3,-1/4,1/5"],["atan(x)","1,0,-1/3,0,1/5"],["sqrt(1+x)","1,1/2,-1/8,1/16,-5/128,7/256"],["cbrt(1+x)","1,1/3,-1/9,5/81,-10/243,22/729"]]){const s=peticion(e),v=valor(serieElemental(s,fijo));igual(cs(v),esperado);assert(verificarSerieElemental(s,v,fijo),e);}
  });
  test("composición no lineal y centro racional desplazado",()=>{
    for(const e of ["exp(sin(x))","ln(cos(x))","tan(x+x^2)","exp(sin(x)/x-1)","atanh(x)","sinh(x)","cosh(x)","tanh(x)","sech(x)","csch(x)","coth(x)","(1+x)^(2/3)","expm1(x)","abs(-1+x)"]){const s=peticion(e),v=valor(serieElemental(s,fijo));assert(verificarSerieElemental(s,v,fijo),e);}
    const s=peticion("sin(x-2)/(x-2)",6,q(2)),v=valor(serieElemental(s,fijo));igual(cs(v),"1,0,-1/6,0,1/120,0");assert(verificarSerieElemental(s,v,fijo),"centro desplazado");
  });
  test("coeficientes racionales existentes, restos y ceros de orden alto",()=>{
    for(const e of ["1/(x*(1-x))","(x^2-1)/(x-1)","0/x","x^32"]){const s=peticion(e),v=valor(serieElemental(s,fijo));assert(v.certificado.tipo==="racional","proveedor existente");assert(verificarSerieElemental(s,v,fijo),e);}
  });
  test("una ecuación diferencial sin iniciales correctas no prueba la función",()=>{
    const s=peticion("exp(x)"),v=valor(serieElemental(s));if(v.certificado.tipo!=="reglas-analiticas")throw new Error("certificado");
    const arbol=v.certificado.arbol,jet=arbol.serie;
    const falso={...v,certificado:{...v.certificado,arbol:{...arbol,serie:{...jet,coeficientes:jet.coeficientes.map(c=>racionales.producto(c,q(2)))}}}};
    assert(!verificarSerieElemental(s,falso),"2exp(x) también satisface y'=y, pero no y(0)=1");
    assert(!verificarSerieElemental(s,{...v,coeficientes:v.coeficientes.map(()=>q(0))}),"coeficientes públicos");
    assert(!verificarSerieElemental(s,{...v,restoOrden:12}),"orden declarado");
    assert(!verificarSerieElemental(s,{...v,definida:leer("0")}),"original perdido");
  });
  test("la pareja trigonométrica no se puede falsificar ni omitir",()=>{
    const s=peticion("sin(x)"),v=valor(serieElemental(s));if(v.certificado.tipo!=="reglas-analiticas")throw new Error("certificado");
    const arbol=v.certificado.arbol;assert(!verificarSerieElemental(s,{...v,certificado:{...v.certificado,arbol:{...arbol,pareja:undefined}}}),"pareja omitida");
    assert(!verificarSerieElemental(s,{...v,certificado:{...v.certificado,arbol:{...arbol,pareja:[arbol.pareja![0],{...arbol.pareja![1],coeficientes:[]}]}}}),"coseno falso");
  });
  test("no confunde oscilaciones, raíces en cero y ramas con Taylor",()=>{
    for(const e of ["sin(1/x)","exp(1/x)","ln(x)","sqrt(x)","abs(x)","x^x","sin(x+1)","gamma(x)"]){igual(serieElemental(peticion(e),fijo).estado,"no-soportado",e);}
    igual(serieElemental(peticion("sin(x)/x^32"),fijo).estado,"presupuesto","la precisión disponible no basta");
    igual(serieElemental(peticion("sin(x)"),{presupuesto:{operaciones:0}}).estado,"presupuesto");
    igual(serieElemental(peticion("sin(x)"),{cancelado:()=>true}).estado,"cancelado");
  });
});
describe("Límites elementales desde coeficientes dominantes exactos",()=>{
  const limite=(e:string,direccion:PeticionLimiteRacional["direccion"]="ambas"):PeticionLimiteRacional=>({expresion:leer(e),variable:"x",punto:{tipo:"finito",valor:q(0)},direccion});
  test("sin(x)/x y otras indeterminaciones removibles",()=>{
    for(const [e,esperado] of [["sin(x)/x","1"],["(exp(x)-1)/x","1"],["(1-cos(x))/x^2","1/2"],["ln(1+x)/x","1"],["(sqrt(1+x)-1)/x","1/2"],["(tan(x)-x)/x^3","1/3"],["(sin(x)-x)/x^3","-1/6"]]){const s=limite(e),v=valor(limiteElemental(s,fijo));if(v.limite.tipo!=="finito")throw new Error(e);igual(racionales.aTexto(v.limite.valor),esperado);assert(verificarLimiteElemental(s,v,fijo),e);}
  });
  test("polos pares e impares distinguen laterales y no existencia",()=>{
    const s=limite("csc(x)"),v=valor(limiteElemental(s));assert(v.limite.tipo==="no-existe" && v.limite.izquierda.tipo==="infinito" && v.limite.izquierda.signo===-1 && v.limite.derecha.tipo==="infinito" && v.limite.derecha.signo===1,"laterales opuestos");assert(verificarLimiteElemental(s,v),"bilateral");
    for(const [e,direccion,signo] of [["1/sin(x)^2","ambas",1],["-1/sin(x)^2","ambas",-1],["csc(x)","izquierda",-1],["csc(x)","derecha",1]] as const){const s=limite(e,direccion),v=valor(limiteElemental(s));assert(v.limite.tipo==="infinito" && v.limite.signo===signo,e);assert(verificarLimiteElemental(s,v),"signos exactos");}
  });
  test("cancelación de orden alto, centro desplazado y racional en infinito",()=>{
    const s=limite("(exp(x)-1-x-x^2/2-x^3/6-x^4/24)/x^5"),v=valor(limiteElemental(s,fijo));assert(v.limite.tipo==="finito" && racionales.aTexto(v.limite.valor)==="1/120","cancelación exacta");assert(verificarLimiteElemental(s,v,fijo),"orden dominante");
    const t:PeticionLimiteRacional={...limite("sin(x-1)/(x-1)"),punto:{tipo:"finito",valor:q(1)}},w=valor(limiteElemental(t));assert(w.limite.tipo==="finito" && w.limite.valor.n===1n && verificarLimiteElemental(t,w),"centro uno");
    const a:PeticionLimiteRacional={...limite("(3*x^2+1)/(x^2-1)"),punto:{tipo:"infinito",signo:-1}},r=valor(limiteElemental(a));assert(r.limite.tipo==="finito" && r.limite.valor.n===3n && verificarLimiteElemental(a,r),"proveedor racional preservado");
  });
  test("no certifica el valor incorrecto ni presupone límites oscilatorios",()=>{
    const s=limite("sin(x)/x"),v=valor(limiteElemental(s));assert(!verificarLimiteElemental(s,{...v,limite:{tipo:"finito",valor:q(2)}}),"valor falso");
    for(const e of ["sin(1/x)","exp(1/x)","sqrt(x)","abs(x)/x"]){igual(limiteElemental(limite(e),fijo).estado,"no-soportado",e);}
    igual(limiteElemental(s,{presupuesto:{operaciones:0}}).estado,"presupuesto");igual(limiteElemental(s,{cancelado:()=>true}).estado,"cancelado");
  });
});
