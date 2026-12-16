import {describe,test,assert,igual} from "../runner";
import {factorizarFinito,verificarFactorizacionFinita,factorizarRacional,verificarFactorizacionRacional,racionales,type ResultadoExacto} from "../../src/CAS/api";
const fijo={reloj:()=>0,presupuesto:{operaciones:2000000,celdas:2000000}},valor=<T>(r:ResultadoExacto<T>):T=>{if(r.estado!=="calculado")throw new Error(r.motivo);return r.valor;};
function producto(a:readonly number[],b:readonly number[],p:number):number[] {const out=Array(a.length+b.length-1).fill(0);for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)out[i+j]=(out[i+j]+a[i]*b[j])%p;return out;}
function potencia(a:number[],n:number,p:number):number[] {let out=[1];for(let i=0;i<n;i++)out=producto(out,a,p);return out;}
describe("Factorización en cuerpos primos: Berlekamp y verificador Rabin",()=>{
  test("x^4+1 se separa en dos cuadráticas sobre F5",()=>{
    const f=[1,0,0,0,1],v=valor(factorizarFinito(f,5,fijo));igual(v.factores.length,2);igual(JSON.stringify(v.factores.map(t=>t.factor)),"[[2,0,1],[3,0,1]]");assert(verificarFactorizacionFinita(f,5,v,fijo),"identidad e irreducibilidad");
  });
  test("todos los factores lineales de x^p-x",()=>{
    for(const p of [2,3,5,7,11,19]){const f=Array(p+1).fill(0);f[1]=p-1;f[p]=1;const v=valor(factorizarFinito(f,p,fijo));igual(v.factores.length,p);assert(v.factores.every(t=>t.factor.length===2&&t.multiplicidad===1),"todos distintos");assert(verificarFactorizacionFinita(f,p,v,fijo),"factorización completa");}
  });
  test("la derivada cero exige raíz p-ésima y conserva multiplicidades",()=>{
    for(const p of [2,3,5,7]){
      const f=potencia([1,1],p,p),v=valor(factorizarFinito(f,p,fijo));igual(v.factores.length,1);igual(v.factores[0].multiplicidad,p);assert(verificarFactorizacionFinita(f,p,v,fijo),"inseparabilidad");
    }
    const f=potencia([1,1,1],8,2),v=valor(factorizarFinito(f,2,fijo));igual(v.factores.length,1);igual(v.factores[0].multiplicidad,8);assert(verificarFactorizacionFinita(f,2,v,fijo),"tres extracciones sucesivas");
  });
  test("mezcla factores separables e inseparables",()=>{
    const f=producto(potencia([1,1],3,3),potencia([2,1],2,3),3),v=valor(factorizarFinito(f,3,fijo));igual(v.factores.length,2);igual(v.factores.map(t=>t.multiplicidad).sort().join(),"2,3");assert(verificarFactorizacionFinita(f,3,v,fijo),"cada multiplicidad exacta");
  });
  test("contenido, constantes, ceros finales y coeficientes canónicos",()=>{
    const f=[2,4,2,0,0],v=valor(factorizarFinito(f,5,fijo));igual(v.contenido,2);igual(v.factores[0].multiplicidad,2);assert(verificarFactorizacionFinita(f,5,v,fijo),"contenido");
    const k=valor(factorizarFinito([3],5,fijo));igual(k.factores.length,0);assert(verificarFactorizacionFinita([3],5,k,fijo),"constante no nula");
    igual(factorizarFinito([],5,fijo).estado,"entrada-invalida");igual(factorizarFinito([0,0],5,fijo).estado,"entrada-invalida");
  });
  test("reconstrucción no basta para aceptar un factor reducible",()=>{
    const f=[1,0,0,0,1],v=valor(factorizarFinito(f,5,fijo));
    assert(!verificarFactorizacionFinita(f,5,{...v,factores:[{factor:f,multiplicidad:1}]},fijo),"Rabin rechaza un producto");
    assert(!verificarFactorizacionFinita(f,5,{...v,factores:v.factores.map(t=>({...t,multiplicidad:2}))},fijo),"multiplicidad falsa");
    assert(!verificarFactorizacionFinita(f,5,{...v,contenido:2},fijo),"contenido falso");
    assert(!verificarFactorizacionFinita(f,5,{...v,primo:7},fijo),"cuerpo distinto");
  });
  test("Rabin rechaza también un único factor inseparable",()=>{
    const f=[1,0,1],v=valor(factorizarFinito(f,2,fijo));assert(!verificarFactorizacionFinita(f,2,{...v,factores:[{factor:f,multiplicidad:1}]},fijo),"derivada cero no significa irreducible");
  });
  test("60 polinomios plantados con raíces, cuadráticas y repeticiones",()=>{
    for(let k=0;k<60;k++){
      const p=[2,3,5,7,11,13][k%6],a=[k%p,1],b=[(k+1)%p,1],d=[(k+2)%p,k%p,1],f=producto(producto(potencia(a,1+k%3,p),potencia(b,1+k%2,p),p),d,p),v=valor(factorizarFinito(f,p,fijo));
      assert(verificarFactorizacionFinita(f,p,v,fijo),"producto exacto e irreducibles");igual(v.factores.reduce((s,t)=>s+(t.factor.length-1)*t.multiplicidad,0),f.length-1);
    }
  });
  test("los 126 polinomios mónicos de grados 1..6 sobre F2",()=>{
    // Referencia exhaustiva: éstos son todos los irreducibles de grados <=3.
    // Un compuesto de grado <=6 tiene necesariamente uno de esos divisores.
    const pequenos=[[0,1],[1,1],[1,1,1],[1,1,0,1],[1,0,1,1]];
    const dividir=(f:number[],g:number[]):number[]|null=>{
      const resto=[...f],q=Array(Math.max(0,f.length-g.length+1)).fill(0);
      while(resto.length>=g.length){const k=resto.length-g.length;q[k]=1;
        for(let j=0;j<g.length;j++)resto[j+k]^=g[j];while(resto.length&&resto[resto.length-1]===0)resto.pop();
      }
      return resto.length?null:q;
    };
    let cantidad=0;
    for(let grado=1;grado<=6;grado++)for(let mascara=0;mascara<(1<<grado);mascara++) {
      const f=Array.from({length:grado+1},(_,j)=>j===grado?1:(mascara>>j)&1),esperados:{factor:number[];multiplicidad:number}[]=[];
      let resto=[...f];
      for(const g of pequenos){let multiplicidad=0;while(resto.length>=g.length){const q=dividir(resto,g);if(!q)break;resto=q;multiplicidad++;}
        if(multiplicidad)esperados.push({factor:g,multiplicidad});}
      if(resto.length>1)esperados.push({factor:resto,multiplicidad:1});
      esperados.sort((a,b)=>JSON.stringify(a.factor)<JSON.stringify(b.factor)?-1:1);
      const v=valor(factorizarFinito(f,2,fijo));igual(JSON.stringify(v.factores),JSON.stringify(esperados),`grado ${grado}, máscara ${mascara}`);
      assert(verificarFactorizacionFinita(f,2,v,fijo),"todos los factores y multiplicidades");cantidad++;
    }
    igual(cantidad,126);
  });
  test("primos grandes admitidos, entradas inválidas y límites declarados",()=>{
    const f=[250,0,1],v=valor(factorizarFinito(f,251,fijo));assert(verificarFactorizacionFinita(f,251,v,fijo),"mayor primo admitido");
    for(const p of [0,1,4,9,15,25,49,Infinity,2.5])igual(factorizarFinito([1,1],p,fijo).estado,"entrada-invalida");
    igual(factorizarFinito([1,1],257,fijo).estado,"no-soportado");
    for(const f of [[-1,1],[5,1],[0.5,1],[NaN,1]])igual(factorizarFinito(f,5,fijo).estado,"entrada-invalida");
    igual(factorizarFinito([1,0,1],3,{presupuesto:{operaciones:0}}).estado,"presupuesto");igual(factorizarFinito([1,0,1],3,{cancelado:()=>true}).estado,"cancelado");
    assert(!verificarFactorizacionFinita([250,0,1],251,v,{presupuesto:{operaciones:1}}),"el verificador también tiene presupuesto");
  });
  test("la prueba modular evita enumerar divisores de coeficientes enormes",()=>{
    const n=10n**100n,f=[racionales.rac(n),racionales.rac(0n),racionales.rac(1n)],v=valor(factorizarRacional(f,{reloj:()=>0,presupuesto:{operaciones:10000}}));
    igual(v.factores.length,1);igual(v.metodo,"modular-y-Kronecker");assert(verificarFactorizacionRacional(f,v,{reloj:()=>0,presupuesto:{operaciones:10000}}),"irreducible módulo 3, por tanto sobre Q");
  });
  test("una reducción de grado o un primo malo no prueba irreducibilidad racional",()=>{
    const q=(n:number,d=1)=>racionales.rac(BigInt(n),BigInt(d)),f=[q(1,2),q(3,2),q(1)],v=valor(factorizarRacional(f,fijo));igual(v.factores.length,2);assert(verificarFactorizacionRacional(f,v,fijo),"dos factores aunque 2 divida un denominador");
  });
});
