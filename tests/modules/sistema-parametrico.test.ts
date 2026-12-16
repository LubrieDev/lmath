import {describe,test,assert,igual} from "../runner";
import {resolverSistemaParametrico,verificarSistemaParametrico,resolverLinealExacto,racionales,
  type PeticionSistemaParametrico,type ResultadoExacto,type FuncionRacionalExacta,type Polinomio} from "../../src/CAS/api";
const q=(n:number)=>racionales.rac(BigInt(n)),P=(...ns:number[])=>ns.map(q),fijo={reloj:()=>0};
const valor=<T>(r:ResultadoExacto<T>):T=>{if(r.estado!=="calculado")throw new Error(r.motivo);return r.valor;};
const entrada=(matriz:PeticionSistemaParametrico["matriz"],independientes:PeticionSistemaParametrico["independientes"]):PeticionSistemaParametrico=>({parametro:"p",variables:matriz[0].map((_,j)=>"xyzuvw"[j]),matriz,independientes});
const evaluar=(p:Polinomio,x:number)=>p.reduceRight((s,a)=>racionales.suma(racionales.producto(s,q(x)),a),q(0));
const evaluarF=(f:FuncionRacionalExacta,x:number)=>racionales.cociente(evaluar(f.numerador,x),evaluar(f.denominador,x));
describe("Sistemas lineales con un parámetro: todas las ramas reales",()=>{
  test("dos incógnitas, excepción compatible e incompatible tras cancelar",()=>{
    const s=entrada([[P(-1,0,1),P()],[P(),P(1)]],[P(-1,1),P(3)]),v=valor(resolverSistemaParametrico(s,fijo));
    igual(v.generica.tipo,"unica");igual(v.excepciones.length,2);igual(v.excepciones[0].solucion.tipo,"incompatible");igual(v.excepciones[1].solucion.tipo,"familia");
    assert(verificarSistemaParametrico(s,v,fijo),"ramas y certificados");
    if(v.generica.tipo==="incompatible")return;igual(v.generica.particular[0].denominador.length,2);igual(evaluarF(v.generica.particular[0],2).n,1n);igual(evaluarF(v.generica.particular[0],2).d,3n);
  });
  test("el intercambio de filas produce una excepción sin caída de rango",()=>{
    const s=entrada([[P(0,1),P(1)],[P(1),P()]],[P(2,1),P(1)]),v=valor(resolverSistemaParametrico(s,fijo));
    igual(v.excepciones.length,1);igual(v.excepciones[0].solucion.tipo,"unica");assert(verificarSistemaParametrico(s,v,fijo),"certificado invertible a ambos lados y en cero");
    if(v.generica.tipo!=="unica")throw new Error("única");igual(evaluarF(v.generica.particular[0],0).n,1n);igual(evaluarF(v.generica.particular[1],0).n,2n);
  });
  test("rango genérico dos y familias de dimensión dos en ±√2",()=>{
    const s=entrada([[P(-2,0,1),P(1),P()],[P(),P(-2,0,1),P()]],[P(),P()]),v=valor(resolverSistemaParametrico(s,fijo));
    igual(v.generica.rango,2);igual(v.generica.tipo,"familia");igual(v.excepciones.length,2);
    for(const e of v.excepciones){igual(e.solucion.rango,1);if(e.solucion.tipo!=="familia")throw new Error("familia");igual(e.solucion.baseNucleo.length,2);}
    assert(verificarSistemaParametrico(s,v,fijo),"excepciones algebraicas completas");
  });
  test("incompatibilidad genérica puede convertirse en una familia",()=>{
    const s=entrada([[P(),P()],[P(),P()]],[P(-2,0,1),P()]),v=valor(resolverSistemaParametrico(s,fijo));
    igual(v.generica.tipo,"incompatible");igual(v.excepciones.length,2);assert(v.excepciones.every(e=>e.solucion.tipo==="familia"),"ambas contradicciones desaparecen");assert(verificarSistemaParametrico(s,v,fijo),"certificado de ausencia fuera de las excepciones");
  });
  test("sistemas constantes y nulos sin excepciones artificiales",()=>{
    for(const s of [entrada([[P(2),P(1)],[P(1),P(-1)]],[P(5),P(1)]),entrada([[P(),P()]],[P()]),entrada([[P(),P()]],[P(1)])]) {
      const v=valor(resolverSistemaParametrico(s,fijo));igual(v.excepciones.length,0);igual(v.critico.length,1);assert(verificarSistemaParametrico(s,v,fijo),"rama global constante");
    }
  });
  test("treinta sistemas plantados: identidad genérica y especialización racional",()=>{
    for(let k=0;k<30;k++) {
      const a=[[P(k%3-1,1),P(1),P(k%2)],[P(1),P(k%4,1),P(-1)]],plantado=[k%3-1,2,-1],b=a.map(f=>f.reduce((p,v,j)=>{
        const out=Array.from({length:Math.max(p.length,v.length)},(_,i)=>racionales.suma(p[i]??q(0),racionales.producto(v[i]??q(0),q(plantado[j]))));return out;
      },P())),s=entrada(a,b),v=valor(resolverSistemaParametrico(s,fijo));
      assert(verificarSistemaParametrico(s,v,fijo),"equivalencia exacta de cada sistema");
      for(const t of [-3,-1,0,2,4]){
        if(!evaluar(v.critico,t).n)continue;
        const r=resolverLinealExacto(a.map(f=>f.map(p=>evaluar(p,t))),b.map(p=>evaluar(p,t)),fijo);
        assert(r.estado==="demostrada","reducción racional");if(r.estado!=="demostrada")continue;
        igual(r.tipo,v.generica.tipo);igual(r.rango,v.generica.rango);
      }
    }
  });
  test("rechaza excepciones omitidas y un polinomio crítico truncado",()=>{
    const s=entrada([[P(-1,0,1),P()],[P(),P(1)]],[P(-1,1),P(3)]),v=valor(resolverSistemaParametrico(s,fijo));
    assert(!verificarSistemaParametrico(s,{...v,excepciones:v.excepciones.slice(1)},fijo),"no puede omitir raíces");
    assert(!verificarSistemaParametrico(s,{...v,critico:P(1),excepciones:[]},fijo),"los denominadores del certificado obligan a mantener excepciones");
    assert(!verificarSistemaParametrico(s,{...v,excepciones:[v.excepciones[0],v.excepciones[0]]},fijo),"raíces duplicadas");
  });
  test("rechaza rango, inversa y vector particular falsificados",()=>{
    const s=entrada([[P(0,1),P(1)],[P(1),P()]],[P(2,1),P(1)]),v=valor(resolverSistemaParametrico(s,fijo)),g=v.generica;
    if(g.tipo!=="unica")throw new Error("única");
    assert(!verificarSistemaParametrico(s,{...v,generica:{...g,rango:1}},fijo),"rango falso");
    assert(!verificarSistemaParametrico(s,{...v,generica:{...g,particular:g.particular.map(()=>({numerador:P(),denominador:P(1)}))}},fijo),"particular falsa");
    assert(!verificarSistemaParametrico(s,{...v,generica:{...g,certificado:{...g.certificado,inversaTransformacion:g.certificado.inversaTransformacion.map(f=>f.map(()=>({numerador:P(),denominador:P(1)})))}}},fijo),"inversa falsa");
  });
  test("base completa e incompatibilidad sin fingir una contradicción constante",()=>{
    const s=entrada([[P(0,1),P(1),P()]],[P(2)]),v=valor(resolverSistemaParametrico(s,fijo)),g=v.generica;
    if(g.tipo!=="familia")throw new Error("familia");
    assert(!verificarSistemaParametrico(s,{...v,generica:{...g,baseNucleo:g.baseNucleo.slice(1)}},fijo),"dirección perdida");
    const t=entrada([[P()]],[P(-2,0,1)]),w=valor(resolverSistemaParametrico(t,fijo));
    assert(!verificarSistemaParametrico(t,{...w,critico:P(1),excepciones:[]},fijo),"contradicción cambia en raíces sin denominadores");
  });
  test("dimensiones, símbolos, presupuestos y cancelación explícitos",()=>{
    const s=entrada([[P(0,1)]],[P(1)]);
    igual(resolverSistemaParametrico({...s,parametro:"x"},fijo).estado,"entrada-invalida");
    igual(resolverSistemaParametrico({...s,variables:["e"]},fijo).estado,"entrada-invalida");
    igual(resolverSistemaParametrico({...s,independientes:[]},fijo).estado,"entrada-invalida");
    igual(resolverSistemaParametrico(s,{presupuesto:{operaciones:0}}).estado,"presupuesto");
    igual(resolverSistemaParametrico(s,{cancelado:()=>true}).estado,"cancelado");
    const v=valor(resolverSistemaParametrico(s,fijo));assert(!verificarSistemaParametrico(s,v,{presupuesto:{operaciones:1}}),"comprobación también consume presupuesto");
  });
});
