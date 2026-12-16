import {describe,test,assert,igual} from "../runner";
import {levantarHensel,verificarHensel,factorizarRacional,verificarFactorizacionRacional,racionales,leerEntradaSimbolica,ejecutarProveedorExacto,
  type Polinomio,type ResultadoExacto} from "../../src/CAS/api";
const q=(n:number)=>racionales.rac(BigInt(n)),P=(...ns:number[])=>ns.map(q),fijo={reloj:()=>0,presupuesto:{operaciones:2000000,celdas:2000000}};
const valor=<T>(r:ResultadoExacto<T>):T=>{if(r.estado!=="calculado")throw new Error(r.motivo);return r.valor;};
const leer=(s:string):Polinomio=>{const e=leerEntradaSimbolica(s,"matematico");if(!e)throw new Error(s);const r=valor(ejecutarProveedorExacto({operacion:"polinomio",expresion:e.expresion,variable:"x"},fijo));if(r.operacion!=="polinomio")throw new Error(s);return r.polinomio;};
describe("Hensel multifactor y recombinación racional",()=>{
  test("x^4-1: congruencia hasta 3^8 y factores mónicos",()=>{
    const f=P(-1,0,0,0,1),v=valor(levantarHensel(f,3,8,fijo));igual(v.modulo,6561n);igual(v.factores.length,3);assert(verificarHensel(f,v,fijo),"reconstrucción independiente módulo 6561");
    assert(v.factores.every(f=>f[f.length-1].n===1n&&f.every(q=>q.d===1n&&q.n>=0n&&q.n<v.modulo)),"residuos canónicos");
  });
  test("factores modulares distintos pueden pertenecer a un mismo irreducible Q",()=>{
    const f=P(1,0,0,0,1),v=valor(levantarHensel(f,5,6,fijo));igual(v.factores.length,2);assert(verificarHensel(f,v,fijo),"ambas cuadráticas levantadas");
    const r=valor(factorizarRacional(f,fijo));igual(r.factores.length,1);assert(verificarFactorizacionRacional(f,r,fijo),"recombinación agotada demuestra irreducibilidad Q");
  });
  test("primos malos, no mónicos, no enteros y potencia inválida",()=>{
    igual(levantarHensel(P(-1,0,1),2,5,fijo).estado,"no-soportado");
    igual(levantarHensel(P(1,0,2),3,5,fijo).estado,"no-soportado");
    igual(levantarHensel([racionales.rac(1n,2n),q(1)],3,5,fijo).estado,"no-soportado");
    igual(levantarHensel(P(1),3,5,fijo).estado,"no-soportado");
    for(const e of [0,-1,1.5,1025,Infinity])igual(levantarHensel(P(-1,0,1),3,e,fijo).estado,"entrada-invalida");
    igual(levantarHensel(P(-1,0,1),3,5,{cancelado:()=>true}).estado,"cancelado");
    igual(levantarHensel(P(-1,0,1),3,100,{presupuesto:{bits:16}}).estado,"presupuesto");
  });
  test("rechaza módulo, coeficientes, grados y correspondencia modular falsos",()=>{
    const f=P(-1,0,0,0,1),v=valor(levantarHensel(f,3,4,fijo));
    assert(!verificarHensel(f,{...v,modulo:80n},fijo),"potencia prima exacta");
    assert(!verificarHensel(f,{...v,factores:v.factores.slice(1)},fijo),"factor perdido");
    assert(!verificarHensel(f,{...v,factores:[v.factores[1],v.factores[0],v.factores[2]]},fijo),"correspondencia de raíces");
    assert(!verificarHensel(f,{...v,factores:v.factores.map((g,i)=>i?g:[q(0),q(1)])},fijo),"producto alterado");
    assert(!verificarHensel(f,v,{presupuesto:{operaciones:1}}),"verificación acotada");
  });
  test("cuarenta levantamientos de productos enteros con signos y factores altos",()=>{
    for(let k=1;k<=40;k++) {
      const f=leer(`(x-${k})*(x^2+${k+1}*x+${k+2})`);
      let v:ReturnType<typeof levantarHensel>|undefined;
      for(const primo of [2,3,5,7,11]){const r=levantarHensel(f,primo,1+k%8,fijo);if(r.estado==="calculado"){v=r;break;}}
      if(!v||v.estado!=="calculado")throw new Error("primo bueno");assert(verificarHensel(f,v.valor,fijo),"congruencia y grados");
    }
  });
  test("no mónicos racionales: monicización entera y sustitución inversa",()=>{
    for(let k=1;k<=24;k++) {
      const f=leer(`(2*x^2+${k}*x+${k+2})*(3*x^2-${k}*x+${k+3})/7`),v=valor(factorizarRacional(f,fijo));
      assert(v.factores.length>=2,"factores de ambos polinomios");assert(verificarFactorizacionRacional(f,v,fijo),"contenido y factores mónicos Q");
    }
  });
  test("coeficientes grandes: factores sin enumerar divisores",()=>{
    const f=leer("(x^2+1000003*x+1000033)*(x^2-1000037*x+1000039)"),v=valor(factorizarRacional(f,fijo));igual(v.factores.length,2);assert(verificarFactorizacionRacional(f,v,fijo),"factores cuadráticos exactos");
  });
  test("un levantamiento corto no se presenta como factorización racional",()=>{
    const f=leer("(x^2+1009)*(x^2+1013)"),v=valor(levantarHensel(f,3,1,fijo));assert(verificarHensel(f,v,fijo),"congruencia válida");
    const falso={contenido:q(1),factores:v.factores.map(factor=>({factor,multiplicidad:1})),alcance:"irreducible-sobre-racionales" as const,metodo:"modular-y-Kronecker" as const};
    assert(!verificarFactorizacionRacional(f,falso,fijo),"la congruencia no implica reconstrucción sobre Q");
  });
});
