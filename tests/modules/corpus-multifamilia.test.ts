import { describe, test, assert } from "../runner";
import { generarCorpusMultifamilia, observarCasoGenerado } from "../referencia/corpus-multifamilia";
import { modeloDe, evaluar, fraccion } from "../referencia/generador-simbolico";
import { leerEntradaSimbolica } from "../../src/CAS/api";
import { simplificarEcuaciones } from "../../src/algebra/simplificar";
import { parsearBloqueVector, dibujoDeBloque } from "../../src/vector/bloqueVector";
import { analizarDibujo } from "../../src/vector/analisisVector";
describe("Corpus generado multifamilia · semilla 20261017", () => {
  test("el oráculo independiente admite exponentes enteros escritos sin normalizarlos en producción",()=>{
    for(const s of ["x^(-2)","x^(1-3)","x^(-4/2)"]){
      const m=modeloDe(leerEntradaSimbolica(s,"lmath")!.expresion),v=evaluar(m,{x:fraccion(2n)});
      assert(v!==null&&v[0]===1n&&v[1]===4n,s);
      assert(evaluar(m,{x:fraccion(0n)})===null,"conservar polo");
    }
  });
  test("el simplificador histórico no convierte coeficientes racionales multivariantes en decimales cercanos",()=>{
    for(const [source,n,d]of [["x+1/3+1/(1+y)",4n,3n],["x+1/7+1/(1+y)",8n,7n],
      ["x-13/6+1/(1+2*y)",-7n,6n],["x-5/3-1/2+1/(1+2*y)",-7n,6n]] as const){
      const output=simplificarEcuaciones([source])[0];
      const m=modeloDe(leerEntradaSimbolica(output,"lmath")!.expresion),v=evaluar(m,{x:fraccion(0n),y:fraccion(0n)});
      assert(v!==null&&v[0]*d===n*v[1],source+" -> "+output);
    }
  });
  test("las aproximaciones internas no se reconstruyen como coordenadas racionales",()=>{
    for(const source of ["u=(cos(1e-20),0)","A=(cos(1e-20),0)\nB=(2,0)\nAB"]){
      const r=analizarDibujo(dibujoDeBloque(parsearBloqueVector(source)));
      assert(r?.vectores.length===1,"una flecha");
      if(!r)throw new Error("análisis ausente");
      assert(r.vectores[0].componentesExactas===undefined&&r.vectores[0].modulo.exacto===null,source);
    }
  });
  for(const c of generarCorpusMultifamilia()) test(`${c.id} ${c.variante}`,()=>{
    const r=observarCasoGenerado(c);
    assert(r.estado!=="fallo",JSON.stringify({fuente:c.fuente,errores:r.errores}));
    // A bounded unsupported/exhausted operation is not a mathematical result.
    // The diagnostic report counts partial outcomes separately, never as values.
    if(r.estado==="ok")assert(r.comprobaciones>0,"no aceptar observaciones vacías");
  });
});
