import { describe,test,assert,igual,aprox } from "../runner";
import { resolverEDOLineal,verificarEDOLineal,expresionEDOLineal,expresionExactaTexto,aMathjs,racionales,
  type Expresion,type PeticionEDOLineal,type ResultadoExacto } from "../../src/CAS/api";
const q = (n:number,d=1) => racionales.rac(BigInt(n),BigInt(d));
const valor = <T>(r:ResultadoExacto<T>):T => { if(r.estado!=="calculado") throw new Error(r.motivo); return r.valor; };
const fijo = { reloj:()=>0 };
const compilar=(e:Expresion)=>{const nodo=aMathjs(e); if(!nodo) throw new Error("puente sin expresión"); return nodo.compile();};
describe("EDO lineal racional de primer orden",()=>{
  test("y'+2y=x²: particular polinómica y familia global",()=>{
    const s:PeticionEDOLineal={a:q(1),b:q(2),forzamiento:[q(0),q(0),q(1)],variable:"x"},v=valor(resolverEDOLineal(s));
    igual(v.particular.map(racionales.aTexto).join(),"1/4,-1/2,1/2"); igual(racionales.aTexto(v.tasa),"-2");
    assert(v.tipo==="familia" && v.conjuntoParametro==="reales","todos los C reales"); assert(verificarEDOLineal(s,v),"ecuación diferencial");
    const e=valor(expresionEDOLineal(s,v)), f=compilar(e);
    for(const x of [-2,-.25,0,1,3]) for(const C of [-3,0,2]) aprox(Number(f.evaluate({x,C})),x*x/2-x/2+.25+C*Math.exp(-2*x),1e-10,"fórmula consumible");
    const t=expresionExactaTexto(e); assert(t.includes("exp") && t.includes("C"),"presentación simbólica");
  });
  test("condición inicial en centro distinto de cero",()=>{
    const s:PeticionEDOLineal={a:q(1),b:q(2),forzamiento:[q(0),q(0),q(1)],variable:"x",inicial:{punto:q(2),valor:q(5)}},v=valor(resolverEDOLineal(s));
    if(v.tipo!=="inicial") throw new Error("tipo"); igual(racionales.aTexto(v.amplitud),"15/4"); assert(verificarEDOLineal(s,v),"valor inicial");
    const f=compilar(valor(expresionEDOLineal(s,v)));
    for(const x of [-1,0,2,4]) aprox(Number(f.evaluate({x})),x*x/2-x/2+.25+3.75*Math.exp(-2*(x-2)),1e-9,"solución única");
  });
  test("b=0, forzamiento cero y coeficientes fraccionarios",()=>{
    const s:PeticionEDOLineal={a:q(2,3),b:q(0),forzamiento:[q(1),q(-2),q(3)],variable:"x"},v=valor(resolverEDOLineal(s));
    igual(v.particular.map(racionales.aTexto).join(),"0,3/2,-3/2,3/2"); igual(v.tasa.n,0n); assert(verificarEDOLineal(s,v),"antiderivada exacta");
    for(const b of [q(0),q(2),q(-1,3)]) { const t={...s,b,forzamiento:[],inicial:{punto:q(-2),valor:q(7)}},r=valor(resolverEDOLineal(t));
      assert(verificarEDOLineal(t,r),"homogénea"); aprox(Number(compilar(valor(expresionEDOLineal(t,r))).evaluate({x:-2})),7,1e-12,"inicial"); }
    const t={...s,variable:"C"},r=valor(resolverEDOLineal(t)); assert(r.tipo==="familia" && r.parametro==="K","parámetro fresco");
  });
  test("40 particulares plantadas verifican la familia sin muestreo",()=>{
    for(let k=1;k<=40;k++) {
      const a=q(k%5+1,3),b=q(k%7-3,2),Q=Array.from({length:1+k%8},(_,j)=>q((k*7+j*3)%13-6,5));
      if(!b.n) Q[0]=q(0);
      const P=Q.map((c,j)=>racionales.suma(racionales.producto(b,c),j+1<Q.length?racionales.producto(a,racionales.producto(q(j+1),Q[j+1])):q(0)));
      const s:PeticionEDOLineal={a,b,forzamiento:P,variable:"x"},v=valor(resolverEDOLineal(s,fijo));
      while(Q.length && !Q[Q.length-1].n) Q.pop(); igual(v.particular.map(racionales.aTexto).join(),Q.map(racionales.aTexto).join()); assert(verificarEDOLineal(s,v,fijo),"solución plantada");
    }
  });
  test("rechaza certificados alterados y distingue falta de soporte y presupuesto",()=>{
    const s:PeticionEDOLineal={a:q(1),b:q(2),forzamiento:[q(0),q(0),q(1)],variable:"x",inicial:{punto:q(2),valor:q(5)}},v=valor(resolverEDOLineal(s));
    assert(!verificarEDOLineal(s,{...v,tasa:q(-1)}),"exponente falso"); assert(!verificarEDOLineal(s,{...v,particular:[q(1)]}),"particular falsa");
    if(v.tipo!=="inicial") throw new Error("tipo"); assert(!verificarEDOLineal(s,{...v,amplitud:q(0)}),"inicial falsa");
    igual(expresionEDOLineal(s,{...v,amplitud:q(0)}).estado,"entrada-invalida","no imprimir fórmula falsa");
    igual(resolverEDOLineal({...s,a:q(0)}).estado,"no-soportado"); igual(resolverEDOLineal({...s,variable:"e"}).estado,"entrada-invalida");
    igual(resolverEDOLineal(s,{cancelado:()=>true}).estado,"cancelado"); igual(resolverEDOLineal(s,{presupuesto:{operaciones:0}}).estado,"presupuesto");
  });
});
