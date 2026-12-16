import {describe,test,assert as afirmar,igual,aprox} from "../runner";
import {parse} from "mathjs";
import {compilarFuncion} from "../../src/algebra/evaluador";
import {leerEntradaSimbolica,derivarGeneral,gradienteGeneral,jacobianoGeneral,hessianoGeneral,derivarImplicitaGeneral,
  verificarDerivadaGeneral,verificarGradienteGeneral,verificarJacobianoGeneral,verificarHessianoGeneral,verificarDerivadaImplicitaGeneral,verificarDominioDiferencialGeneral,
  CATALOGO,entero,producto,cociente,suma,simbolo,normalizar,aMathjs,MotorTrabajosSimbolicos,type DiferencialGeneral,type Expresion,type OpcionesExactas} from "../../src/CAS/api";
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
function assert(v:unknown,mensaje="certificado diferencial"):asserts v {afirmar(!!v,mensaje);}
const opciones:OpcionesExactas={reloj:()=>0,presupuesto:{nodos:2048,celdas:2000000,operaciones:2000000}};
const derivada=(s:string,v="x",n=1)=>{const e=leer(s),r=derivarGeneral(e,v,n,opciones);if(r.estado!=="calculado")throw new Error(s+": "+r.motivo);return {e,r:r.valor};};
const probar=(e:Expresion,r:DiferencialGeneral)=>verificarDerivadaGeneral(e,r.variable,r.orden,r,opciones);
const vector=(s:string,operacion:"gradiente"|"hessiano")=>{const e=leer(s),variables=["x","y","z"],r=operacion==="gradiente"?gradienteGeneral(e,variables,opciones):hessianoGeneral(e,variables,opciones);if(r.estado!=="calculado")throw new Error(s);return {e,variables,r:r.valor};};

describe("Prueba independiente de derivadas y matrices diferenciales",()=>{
  test("todas las reglas del catálogo pasan sin utilizar sus derivadas en el comprobador",()=>{
    let n=0;
    for(const f of CATALOGO.values())if(f.derivada) {
      const s=f.aridad===1?`${f.id}(x)`:f.id==="hypot"?"hypot(x,y,z)":`${f.id}(x,y)`;
      for(const variable of ["x","y"]){const {e,r}=derivada(s,variable);assert(probar(e,r),s+" respecto de "+variable);n++;}
    }
    igual(n,78);
  });
  test("productos incrementales, bases y exponentes variables y segundas derivadas",()=>{
    for(const s of ["exp(sin(x))*log(1+x^2,e)","x^x","log(x,2*x)","atan2(x,x^2+1)","nthRoot(x,2+x)","hypot(x,2*x)","0/x","sqrt(1+x^2)","abs(x)","sin(x)*exp(x)*(1+x^2)","gamma(y)*x","9007199254740993*x^2","x^0","cbrt(x)"])
      for(const n of [1,2]){const {e,r}=derivada(s,"x",n);assert(probar(e,r),`${s}, orden ${n}`);assert(!probar(e,{...r,derivada:suma([r.derivada,entero(1)])}),"resultado falso");}
  });
  test("una regla dañada en el generador no puede certificarse a sí misma",()=>{
    const ficha=CATALOGO.get("sin")!,anterior=ficha.derivada;
    try {
      (ficha as {derivada:typeof anterior}).derivada=()=>entero(0);
      const {e,r}=derivada("sin(x)");igual(r.derivada.clase,"literal");assert(!probar(e,r),"catálogo corrupto");
      const motor=new MotorTrabajosSimbolicos(),trabajo=motor.ejecutar({tipo:"derivada-general",expresion:e,variable:"x",orden:1});
      igual(trabajo.estado,"error");igual(motor.estadisticasCache().entradas,0,"resultado dañado no memorizado");
    } finally {(ficha as {derivada:typeof anterior}).derivada=anterior;}
  });
  test("el original, variable, orden y método forman parte del enunciado",()=>{
    const {e,r}=derivada("sin(x)");
    assert(!verificarDerivadaGeneral(e,"y",1,r,opciones));assert(!verificarDerivadaGeneral(e,"x",2,r,opciones));
    assert(!probar(e,{...r,definida:entero(0)}));assert(!probar(e,{...r,metodo:"otro" as DiferencialGeneral["metodo"]}));
    assert(!verificarDerivadaGeneral(leer("cos(x)"),"x",1,r,opciones));
  });
  test("no borrar las condiciones de fronteras, ramas, saltos o índice cero",()=>{
    for(const s of ["abs(x)","sign(x)","floor(x)","ceil(x)","round(x)","fix(x)","sqrt(x)","asin(x)","acos(x)","asec(x)","acsc(x)","acosh(x)","x^x","nthRoot(x,x)","hypot(x,y)","atan2(x,y)"]){
      const {e,r}=derivada(s);assert(!probar(e,{...r,condiciones:[]}),s);
    }
    // Original atanh definedness already entails its open (-1,1) domain;
    // original tan/sec definedness entails their excluded poles too.
    for(const s of ["atanh(x)","tan(x)","0/x"]){const {e,r}=derivada(s);assert(probar(e,{...r,condiciones:[]}),"original definido: "+s);}
  });
  test("la identidad de valor no autoriza agujeros adicionales en la propuesta",()=>{
    const {e,r}=derivada("sin(x)");
    const falsa=normalizar(producto([r.derivada,cociente(leer("x-1"),leer("x-1"))]));
    assert(!probar(e,{...r,derivada:falsa}),"agujero x=1 no cubierto");
    assert(probar(e,{...r,derivada:falsa,condiciones:[{tipo:"noCero",expr:leer("x-1")}]}),"alcance suficiente restringido explícitamente");
    const nula=normalizar(suma([r.derivada,producto([entero(0),cociente(entero(1),leer("x-1"))])]));
    assert(!probar(e,{...r,derivada:nula}),"cero por una función parcial");
  });
  test("definida x^x no implica base positiva en sus puntos enteros negativos",()=>{
    const {e,r}=derivada("x^x");assert(!probar(e,{...r,condiciones:[]}),"la definición original no prueba regularidad abierta");
    const {e:a,r:b}=derivada("potenciaReal(x,x)");assert(!probar(a,{...b,condiciones:[]}),"potencia principal real");
  });
  test("la presentación solo puede omitir definida si las condiciones prueban el dominio original",()=>{
    for(const s of ["0/x","sqrt(x)","log(x,e)","asin(x)","acosh(x)","atanh(x)","tan(x)","nthRoot(x,x)","potenciaReal(x,x)","atan2(x,y)"]){
      const {e,r}=derivada(s);assert(!verificarDominioDiferencialGeneral(e,[],opciones),"sin suponer definido: "+s);
      assert(verificarDominioDiferencialGeneral(e,r.condiciones,opciones),"condiciones suficientes: "+s);
    }
    for(const s of ["x^2+sin(x)","cbrt(x)","exp(x)+hypot(x,y)","floor(x)"])
      assert(verificarDominioDiferencialGeneral(leer(s),[],opciones),"dominio total: "+s);
    assert(!verificarDominioDiferencialGeneral(leer("x^x"),[],opciones),"no asumir la rama positiva");
    assert(!verificarDominioDiferencialGeneral(leer("gamma(x)"),[],opciones),"polos fuera del fragmento");
    assert(!verificarDominioDiferencialGeneral(leer("0/x"),[{tipo:"noCero",expr:leer("y")}],opciones),"condición ajena");
    assert(!verificarDominioDiferencialGeneral(leer("sin(x)"),[],{presupuesto:{operaciones:0}}));
  });
  test("gradiente, jacobiano y hessiano verifican entradas y cada dimensión",()=>{
    for(const s of ["x^2+y^2+z^2","sin(x*y)+z","exp(x)+y^3","x*y+1/y"]) {
      const g=vector(s,"gradiente"),h=vector(s,"hessiano");assert(verificarGradienteGeneral(g.e,g.variables,g.r,opciones),s);
      assert(verificarHessianoGeneral(h.e,h.variables,h.r,opciones),s);
      const falsa={...h.r,expresiones:h.r.expresiones.map((fila,i)=>fila.map((e,j)=>i===0&&j===1?suma([e,entero(1)]):e))};
      assert(!verificarHessianoGeneral(h.e,h.variables,falsa,opciones),"mixta alterada");
      assert(!verificarGradienteGeneral(g.e,["y","x","z"],g.r,opciones));
      assert(!verificarHessianoGeneral(h.e,h.variables,{...h.r,expresiones:h.r.expresiones.slice(1)},opciones));
    }
    const es=[leer("sin(x*y)"),leer("x+y+z")],vs=["x","y","z"],j=jacobianoGeneral(es,vs,opciones);if(j.estado!=="calculado")throw new Error("jacobiano");
    assert(verificarJacobianoGeneral(es,vs,j.valor,opciones));assert(!verificarJacobianoGeneral([...es].reverse(),vs,j.valor,opciones));
    assert(!verificarJacobianoGeneral(es,vs,{...j.valor,definidas:[]},opciones));
  });
  test("la ecuación implícita, F_y no cero y las dos identidades locales se comprueban",()=>{
    for(const s of ["x^2+y^2-1","sin(x*y)+z","exp(x)+y^3","x*y+1/y"])for(const orden of [1,2] as const){
      const e=leer(s),r=derivarImplicitaGeneral(e,"x","y",orden,opciones);if(r.estado!=="calculado")throw new Error(s);
      const verificar=(v:typeof r.valor)=>verificarDerivadaImplicitaGeneral(e,"x","y",orden,v,opciones);
      assert(verificar(r.valor),s);assert(!verificar({...r.valor,primera:suma([r.valor.primera,entero(1)])}),"primera falsa");
      if(orden===2)assert(!verificar({...r.valor,segunda:suma([r.valor.segunda!,entero(1)])}),"segunda falsa");
      assert(!verificar({...r.valor,ecuacion:entero(0)}));assert(!verificar({...r.valor,condiciones:[]}),"F_y y dominio");
    }
  });
  test("átomos internos no colisionan con nombres elegidos por el consumidor",()=>{
    const x=simbolo("__prueba_diferencial_0"),e=producto([x,x]),r=derivarGeneral(e,x.nombre,1,opciones);if(r.estado!=="calculado")throw new Error("nombre");
    assert(verificarDerivadaGeneral(e,x.nombre,1,r.valor,opciones));
    const {e:a,r:b}=derivada("sin(x)*exp(x)");
    assert(!probar(a,{...b,derivada:suma([b.derivada,x])}),"símbolo externo no se transforma en seno");
  });
  test("los recursos y cancelación de la comprobación tienen efecto",()=>{
    const {e,r}=derivada("exp(sin(x))");
    assert(!verificarDerivadaGeneral(e,"x",1,r,{cancelado:()=>true}));
    assert(!verificarDerivadaGeneral(e,"x",1,r,{presupuesto:{operaciones:0}}));
    assert(!verificarDerivadaGeneral(e,"x",1,r,{presupuesto:{nodos:1}}));
    const vs=["x","y","z"],es=[leer("sin(x*y)+z^2"),leer("exp(z)+x")];
    const generaciones=[
      {trabajo:{tipo:"derivada-general" as const,expresion:e,variable:"x",orden:1},r:derivarGeneral(e,"x",1,opciones)},
      {trabajo:{tipo:"gradiente-general" as const,expresion:es[0],variables:vs},r:gradienteGeneral(es[0],vs,opciones)},
      {trabajo:{tipo:"jacobiano-general" as const,expresiones:es,variables:vs},r:jacobianoGeneral(es,vs,opciones)},
      {trabajo:{tipo:"hessiano-general" as const,expresion:es[0],variables:vs},r:hessianoGeneral(es[0],vs,opciones)},
      {trabajo:{tipo:"derivada-implicita" as const,expresion:es[0],independiente:"x",dependiente:"y",orden:2 as const},r:derivarImplicitaGeneral(es[0],"x","y",2,opciones)},
    ];
    for(const {trabajo,r:generada} of generaciones){
      assert(generada.estado==="calculado",trabajo.tipo);
      const motor=new MotorTrabajosSimbolicos();
      const resultado=motor.ejecutar({...trabajo,presupuesto:{operaciones:generada.estadisticas.operaciones}});
      igual(resultado.estado,"presupuesto",trabajo.tipo+": la prueba no reinicia el contador del generador");
      igual(motor.estadisticasCache().entradas,0,"no publicar una propuesta cuyo presupuesto no alcanza para probarla");
    }
    let error=false;try{verificarDerivadaGeneral(e,"x",1,r,{cancelado:()=>{throw new Error("callback diferencial");}});}catch(e){error=(e as Error).message==="callback diferencial";}
    assert(error,"un error del consumidor no se oculta como fallo matemático");
  });
  test("evidencia numérica independiente de segundo orden y una parcial mixta",()=>{
    for(const s of ["exp(sin(x))*log(1+x^2,e)","sin(x)*exp(x)","1/(1+x^2)","sqrt(1+x^2)","x^x","asinh(x)","atanh(x)","abs(x)"]) {
      const {e,r}=derivada(s,"x",2);assert(probar(e,r),s);
      const original=compilarFuncion(s,"x"),d=parse(aMathjs(r.derivada)!.toString()).compile();let puntos=0;
      for(const x of [-0.7,0.4,0.7,1.3]) {
        const h=2e-4,a=Number(original(x+h)),b=Number(original(x)),c=Number(original(x-h)),v=Number(d.evaluate({x}));
        if(![a,b,c,v].every(Number.isFinite))continue;
        aprox(v,(a-2*b+c)/(h*h),2e-5*(1+Math.abs(v)),s+" en "+x);puntos++;
      }
      assert(puntos>=2,"puntos regulares de "+s);
    }
    const {e,variables,r}=vector("sin(x*y)+z^2+exp(z)","hessiano");assert(verificarHessianoGeneral(e,variables,r,opciones));
    const F=parse(aMathjs(e)!.toString()).compile(),x=0.7,y=1.2,z=0.4,h=1e-4;
    const evaluar=(x:number,y:number)=>Number(F.evaluate({x,y,z}));
    const mixta=(evaluar(x+h,y+h)-evaluar(x+h,y-h)-evaluar(x-h,y+h)+evaluar(x-h,y-h))/(4*h*h);
    aprox(Number(parse(aMathjs(r.expresiones[0][1])!.toString()).evaluate({x,y,z})),mixta,2e-6,"parcial x,y");
  });
});
