import {describe,test,igual,assert} from "../runner";
import {encerrarExponencial,verificarEncierroExponencial,consultarRelacionSupuestos,leerEntradaSimbolica,
  simplificarElementalTexto,type ContextoSimbolico,type OpcionesExactas} from "../../src/CAS/api";
import {rac,comparar,suma,negado,producto,UNO} from "../../src/math/racional";
import {simplificarEcuaciones} from "../../src/algebra/simplificar";
const fijo={reloj:()=>0};
const amplio:OpcionesExactas={reloj:()=>0,presupuesto:{bits:8192,operaciones:2000000}};
const leer=(s:string)=>leerEntradaSimbolica(s,"matematico")!.expresion;
const base:ContextoSimbolico={uso:"presentar",variable:"x",supuestos:[]};
describe("Exponencial con cotas racionales verificadas",()=>{
  test("e incluye su referencia decimal independiente más allá de binary64",()=>{
    const prefijo=27182818284590452353602874713526624977572470936999595749669676277240766303535475945713821785251664274n;
    const den=10n**100n,lo=rac(prefijo,den),hi=rac(prefijo+1n,den);
    for(const bits of [1,8,16,32,64,128,256]) {
      const r=encerrarExponencial(UNO,bits,fijo);if(r.estado!=="calculado")throw new Error(`${bits}: ${r.motivo}`);
      assert(comparar(r.valor.inferior,lo)<0&&comparar(r.valor.superior,hi)>0,`referencia: ${bits}`);
      assert(comparar(suma(r.valor.superior,negado(r.valor.inferior)),rac(1n,1n<<BigInt(bits)))<=0,"anchura");
      assert(verificarEncierroExponencial(UNO,r.valor,fijo),"verificador independiente");
    }
  });
  test("reducción, recíprocos y alta precisión conservan anchura absoluta y positividad",()=>{
    for(const x of [rac(-100n),rac(-7n,3n),rac(-1n),rac(1n,3n),rac(1n,2n),rac(3n,2n),rac(100n)])
      for(const bits of [32,256,512,1024]) {
        const r=encerrarExponencial(x,bits,amplio);if(r.estado!=="calculado")throw new Error(`${x.n}/${x.d},${bits}: ${r.motivo}`);
        assert(r.valor.inferior.n>0n,"cota positiva");
        assert(comparar(suma(r.valor.superior,negado(r.valor.inferior)),rac(1n,1n<<BigInt(bits)))<=0,"anchura absoluta");
        assert(verificarEncierroExponencial(x,r.valor,amplio),"certificado");
      }
  });
  test("exp(0) es uno exacto y los argumentos diminutos no se redondean a cero",()=>{
    const cero=encerrarExponencial(rac(0n),1024,fijo);if(cero.estado!=="calculado")throw new Error(cero.motivo);
    igual(comparar(cero.valor.inferior,UNO),0);igual(comparar(cero.valor.superior,UNO),0);
    assert(verificarEncierroExponencial(rac(0n),cero.valor,fijo),"exp(0)");
    for(const signo of [-1n,1n]) {
      const x=rac(signo,1n<<100n),r=encerrarExponencial(x,128,fijo);
      if(r.estado!=="calculado")throw new Error(r.motivo);
      assert(signo>0n?comparar(r.valor.inferior,UNO)>0:comparar(r.valor.superior,UNO)<0,"separación de uno");
    }
  });
  test("un resultado público no permite alterar las constantes del núcleo",()=>{
    const r=encerrarExponencial(rac(0n),64,fijo);if(r.estado!=="calculado")throw new Error(r.motivo);
    const previo={...UNO};
    try {
      Reflect.set(r.valor.inferior,"n",999n);
      igual(UNO.n,previo.n,"constante global intacta");
      igual(r.valor.inferior.n,1n,"resultado protegido");
      const siguiente=encerrarExponencial(rac(0n),64,fijo);
      assert(siguiente.estado==="calculado"&&siguiente.valor.inferior.n===1n,"segunda llamada intacta");
    }finally{Reflect.set(UNO,"n",previo.n);}
  });
  test("certificados alterados, falsa precisión y cambio de fuente se rechazan",()=>{
    const x=rac(2n,3n),r=encerrarExponencial(x,64,fijo);if(r.estado!=="calculado")throw new Error(r.motivo);
    const v=r.valor;
    for(const adulterado of [
      {...v,inferior:suma(v.inferior,UNO),superior:suma(v.superior,UNO)},
      {...v,inferior:v.superior,superior:v.inferior},
      {...v,inferior:UNO,superior:UNO},
      {...v,bitsAbsolutos:256},
      {...v,certificado:{...v.certificado,reducciones:0}},
      {...v,certificado:{...v.certificado,terminos:0}},
      {...v,certificado:{...v.certificado,terminos:NaN}},
      {...v,certificado:{...v.certificado,bitsTrabajo:1000000}},
    ])assert(!verificarEncierroExponencial(x,adulterado,fijo),"alteración rechazada");
    assert(!verificarEncierroExponencial(rac(1n),v,fijo),"otra fuente");
    assert(!verificarEncierroExponencial(x,v,{presupuesto:{operaciones:0}}),"prueba agotada");
    assert(!verificarEncierroExponencial(x,v,{cancelado:()=>true}),"prueba cancelada");
  });
  test("ley exp(x)*exp(-x)=1 y cotas elementales se contrastan por intervalos",()=>{
    for(const x of [rac(1n,100n),rac(1n,3n),rac(1n),rac(12n)]) {
      const a=encerrarExponencial(x,128,amplio),b=encerrarExponencial(negado(x),128,amplio);
      if(a.estado!=="calculado"||b.estado!=="calculado")throw new Error("encierros");
      assert(comparar(producto(a.valor.inferior,b.valor.inferior),UNO)<=0&&
        comparar(producto(a.valor.superior,b.valor.superior),UNO)>=0,"producto incluye uno");
      assert(comparar(a.valor.inferior,suma(UNO,x))>0,"exp(x)>1+x");
    }
  });
  test("precisión, dominio admitido, tiempo, bits y cancelación tienen fallos explícitos",()=>{
    for(const bits of [0,1025,NaN,1.5])igual(encerrarExponencial(UNO,bits).estado,"entrada-invalida");
    igual(encerrarExponencial(rac(1025n),64,fijo).estado,"no-soportado");
    igual(encerrarExponencial({n:2n,d:2n},64,fijo).estado,"entrada-invalida");
    igual(encerrarExponencial({n:1n,d:0n},64,fijo).estado,"entrada-invalida");
    igual(encerrarExponencial(UNO,64,{cancelado:()=>true}).estado,"cancelado");
    for(const presupuesto of [{operaciones:0},{bits:16},{celdas:0},{milisegundos:0}])
      igual(encerrarExponencial(UNO,64,{...fijo,presupuesto}).estado,"presupuesto");
    let t=0;igual(encerrarExponencial(UNO,64,{reloj:()=>t++?0:1}).estado,"entrada-invalida");
  });
  test("el comprobador real compara exp y e con racionales sin convertirlos a Number",()=>{
    for(const [a,op,b] of [["e",">","2"],["e","<","3"],["exp(-1)",">","1/3"],
      ["exp(1/3)","<","3/2"],["e^(1/3)",">","4/3"],
      ["exp(1)-3","<","0"],["exp(0)","=","1"],
      ["exp(1/1267650600228229401496703205376)",">","1"],
      ["exp(-1/1267650600228229401496703205376)","<","1"],
      ["1/(exp(1)-3)","<","0"],["exp(1)","<","pi"]] as const)
      igual(consultarRelacionSupuestos(leer(a),op,leer(b),base,fijo),"demostrado",`${a}${op}${b}`);
    for(const [a,b] of [["exp(1)","exp(1)"],["exp(x)","1"],["exp(1/x)","0"],["exp(1)/(1-1)","0"],["exp(1+i)","2"]])
      igual(consultarRelacionSupuestos(leer(a),"=",leer(b),base,fijo),"desconocido",a);
    igual(consultarRelacionSupuestos(leer("exp(pi)"),"=",leer("2"),base,fijo),"refutado","argumento compuesto ahora admitido");
    igual(consultarRelacionSupuestos(leer("e"),"<",leer("2"),base,fijo),"refutado");
    igual(consultarRelacionSupuestos(leer("e"),">",leer("2"),base,{presupuesto:{operaciones:0}}),"desconocido");
  });
  test("la simplificación productiva usa el signo certificado y conserva el valor exacto",()=>{
    const r=simplificarElementalTexto("abs(exp(1)-2)",fijo);
    assert(r.estado==="verificada",r.estado==="verificada"?r.texto:r.motivo);
    if(r.estado==="verificada")assert(!r.texto.includes("abs")&&r.texto.includes("exp"),r.texto);
    const panel=simplificarEcuaciones(["abs(exp(1)-2)"])[0];
    assert(!panel.includes("abs"),panel);
  });
});
