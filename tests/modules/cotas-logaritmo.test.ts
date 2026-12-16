import {describe,test,igual,assert} from "../runner";
import {encerrarLogaritmo,verificarEncierroLogaritmo,consultarRelacionSupuestos,leerEntradaSimbolica,
  simplificarElementalTexto,verificarTrayectoria,type ContextoSimbolico,type OpcionesExactas} from "../../src/CAS/api";
import {rac,comparar,suma,negado,producto,CERO,UNO} from "../../src/math/racional";
import {simplificarEcuaciones} from "../../src/algebra/simplificar";
const fijo={reloj:()=>0};
const amplio:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const base:ContextoSimbolico={uso:"presentar",variable:"x",supuestos:[]};
describe("Logaritmo real con cotas racionales verificadas",()=>{
  test("ln(2) respeta cotas analíticas y anchura absoluta desde 1 hasta 1024 bits",()=>{
    for(const bits of [1,8,16,32,64,128,256,512,1024]) {
      const r=encerrarLogaritmo(rac(2n),bits,amplio);if(r.estado!=="calculado")throw new Error(r.motivo);
      assert(comparar(r.valor.inferior,rac(2n,3n))>0&&comparar(r.valor.superior,rac(3n,4n))<0,"2/3<ln(2)<3/4");
      assert(comparar(suma(r.valor.superior,negado(r.valor.inferior)),rac(1n,1n<<BigInt(bits)))<=0,"anchura");
      assert(verificarEncierroLogaritmo(rac(2n),r.valor,amplio),"certificado independiente");
    }
  });
  test("recíprocos, mantisas y escalas extremas conservan signo y precisión",()=>{
    for(const x of [rac(1n,3n),rac(1n,2n),rac(7n,3n),rac(123456789n,1000000n),
      rac(1n,1n<<4096n),rac(1n<<4096n),rac((1n<<4096n)+1n,3n)])for(const bits of [64,1024]) {
      const r=encerrarLogaritmo(x,bits,amplio);if(r.estado!=="calculado")throw new Error(`${x.n}/${x.d}, ${bits}: ${r.motivo}`);
      assert(x.n<x.d?r.valor.superior.n<0n:r.valor.inferior.n>0n,"signo real");
      assert(verificarEncierroLogaritmo(x,r.valor,amplio),"certificado extremo");
      assert(comparar(suma(r.valor.superior,negado(r.valor.inferior)),rac(1n,1n<<BigInt(bits)))<=0,"anchura");
    }
  });
  test("argumentos a ambos lados de uno conservan diferencias que Number pierde",()=>{
    const den=1n<<100n,e=rac(1n,den);
    for(const signo of [-1n,1n]) {
      const x=rac(den+signo,den),r=encerrarLogaritmo(x,256,amplio);
      if(r.estado!=="calculado")throw new Error(r.motivo);
      assert(signo>0n?r.valor.inferior.n>0n:r.valor.superior.n<0n,"signo sin redondear el argumento");
      const l=signo>0n?rac(1n,den+1n):rac(-1n,den-1n),h=signo>0n?e:negado(e);
      assert(comparar(r.valor.inferior,l)>0&&comparar(r.valor.superior,h)<0,"cotas logarítmicas estrictas");
    }
  });
  test("ln(1) es cero exacto y el resultado público no expone constantes mutables",()=>{
    const r=encerrarLogaritmo(UNO,1024,fijo);if(r.estado!=="calculado")throw new Error(r.motivo);
    igual(r.valor.inferior.n,0n);igual(r.valor.superior.n,0n);
    assert(verificarEncierroLogaritmo(UNO,r.valor,fijo),"ln(1)");
    const previo={...CERO};
    try {Reflect.set(r.valor.inferior,"n",999n);igual(CERO.n,previo.n);igual(r.valor.inferior.n,0n);}
    finally{Reflect.set(CERO,"n",previo.n);}
  });
  test("fuente, reducción, términos y precisión adulterados son rechazados",()=>{
    const x=rac(7n,3n),r=encerrarLogaritmo(x,64,fijo);if(r.estado!=="calculado")throw new Error(r.motivo);const v=r.valor;
    for(const adulterado of [
      {...v,inferior:suma(v.inferior,UNO),superior:suma(v.superior,UNO)},
      {...v,inferior:v.superior,superior:v.inferior}, {...v,inferior:CERO,superior:CERO},
      {...v,bitsAbsolutos:256},
      {...v,certificado:{...v.certificado,reciproco:true}},
      {...v,certificado:{...v.certificado,exponenteBinario:0}},
      {...v,certificado:{...v.certificado,terminosMantisa:0}},
      {...v,certificado:{...v.certificado,terminosDos:0}},
      {...v,certificado:{...v.certificado,terminosMantisa:NaN}},
      {...v,certificado:{...v.certificado,bitsTrabajo:1000000}},
    ])assert(!verificarEncierroLogaritmo(x,adulterado,fijo),"certificado falso");
    assert(!verificarEncierroLogaritmo(rac(3n),v,fijo),"otra fuente");
  });
  test("identidades de recíproco y producto se contrastan con intervalos",()=>{
    for(const x of [rac(1n,13n),rac(3n,2n),rac(2n),rac(1234n)]) {
      const a=encerrarLogaritmo(x,128,amplio),b=encerrarLogaritmo(rac(x.d,x.n),128,amplio);
      if(a.estado!=="calculado"||b.estado!=="calculado")throw new Error("recíproco");
      assert(suma(a.valor.inferior,b.valor.inferior).n<=0n&&suma(a.valor.superior,b.valor.superior).n>=0n,"suma contiene cero");
      const c=encerrarLogaritmo(producto(x,x),128,amplio);if(c.estado!=="calculado")throw new Error(c.motivo);
      assert(comparar(producto(rac(2n),a.valor.inferior),c.valor.superior)<=0&&
        comparar(producto(rac(2n),a.valor.superior),c.valor.inferior)>=0,"ln(x^2)=2ln(x), x>0");
    }
  });
  test("dominio real, precisión, presupuestos y cancelación conservan sus fallos",()=>{
    for(const x of [rac(0n),rac(-1n)])igual(encerrarLogaritmo(x,64,fijo).estado,"no-soportado");
    for(const bits of [0,1025,NaN,1.5])igual(encerrarLogaritmo(rac(2n),bits,fijo).estado,"entrada-invalida");
    igual(encerrarLogaritmo({n:2n,d:2n},64,fijo).estado,"entrada-invalida");
    igual(encerrarLogaritmo(rac(2n),64,{cancelado:()=>true}).estado,"cancelado");
    for(const presupuesto of [{operaciones:0},{bits:16},{celdas:0},{milisegundos:0}])
      igual(encerrarLogaritmo(rac(2n),64,{...fijo,presupuesto}).estado,"presupuesto");
    const r=encerrarLogaritmo(rac(2n),64,fijo);if(r.estado!=="calculado")throw new Error(r.motivo);
    assert(!verificarEncierroLogaritmo(rac(2n),r.valor,{presupuesto:{operaciones:0}}),"verificación agotada");
    assert(!verificarEncierroLogaritmo(rac(2n),r.valor,{cancelado:()=>true}),"verificación cancelada");
    let t=0;igual(encerrarLogaritmo(rac(2n),64,{reloj:()=>t++?0:1}).estado,"entrada-invalida");
  });
  test("el comprobador real consume ln y bases racionales preservando el dominio",()=>{
    for(const [a,op,b] of [["ln(2)",">","2/3"],["ln(2)","<","7/10"],["ln(1/2)","<","0"],
      ["ln(1)","=","0"],["log(2,3)","<","1"],["log(2,1/3)","<","0"],
      ["ln(2^-100)","<","-60"],["ln(2^100)",">","60"],["ln(1+2^-100)",">","0"],
      ["ln(1-2^-100)","<","0"],["exp(2^-100)",">","1"],
      ["ln(1267650600228229401496703205377/1267650600228229401496703205376)",">","0"],
      ["1/ln(1267650600228229401496703205377/1267650600228229401496703205376)",">","1"],
      ["log(2,1267650600228229401496703205377/1267650600228229401496703205376)",">","1"],
      ["log(2,1267650600228229401496703205375/1267650600228229401496703205376)","<","0"]] as const)
      igual(consultarRelacionSupuestos(leer(a),op,leer(b),base,amplio),"demostrado",`${a}${op}${b}`);
    for(const a of ["ln(0)","ln(-1)","ln(x)","log(2,1)","log(2,-1)","log(2,0)","ln(2)/(1-1)","1/ln(1)","ln(0^0)","ln(0^-1)","ln((-1)^(1/2))"])
      igual(consultarRelacionSupuestos(leer(a),">",leer("0"),base,fijo),"desconocido",a);
    igual(consultarRelacionSupuestos(leer("log(8,2)"),"=",leer("3"),base,amplio),"desconocido","solape no prueba igualdad");
  });
  test("normalizar fracciones antes de buscar conserva presupuestos y rechaza formatos falsos",()=>{
    const fuente="abs(ln(2)-2/3)";
    for(const presupuesto of [{candidatos:1},{bytesRetenidos:1},{estados:1}])
      igual(simplificarElementalTexto(fuente,{...fijo,presupuesto}).estado,"conservada","presupuesto compartido");
    const r=simplificarElementalTexto(fuente,fijo,()=>"0");
    assert(r.estado==="verificada"&&r.texto!=="0","formato adulterado rechazado");
    if(r.estado==="verificada") {
      assert(r.trayectoria.estadisticas.bytesRetenidos<=262144,"retención total");
      assert(r.trayectoria.estadisticas.candidatos<=96,"admisión estructural y búsqueda comparten intentos");
      assert(r.trayectoria.pasos.some(p=>p.propuesta.transformacion==="normalizacion-estructural"),"normalización en el certificado");
    }
  });
  test("la simplificación productiva usa el signo y conserva el logaritmo exacto",()=>{
    const r=simplificarElementalTexto("abs(ln(2)-2/3)",fijo);
    assert(r.estado==="verificada",r.estado==="verificada"?r.texto:r.motivo);
    if(r.estado==="verificada")assert(!r.texto.includes("abs")&&r.texto.includes("log"),r.texto);
    if(r.estado==="verificada")assert(verificarTrayectoria(leer("abs(ln(2)-2/3)"),r.trayectoria,base),"trayectoria desde la fracción original");
    const panel=simplificarEcuaciones(["abs(ln(2)-2/3)"])[0];assert(!panel.includes("abs"),panel);
    for(const texto of ["abs(ln(-1))","abs(log(2,1))","abs(log(2,-1))","abs(1/ln(1))"])
      assert(simplificarEcuaciones([texto])[0]!=="0",texto);
  });
});
