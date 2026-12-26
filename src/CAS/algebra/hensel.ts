import type {Polinomio} from "../../math/polinomio";
import {UNO} from "../../math/racional";
import type {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {PolinomiosFinitos,factorizarFinito,verificarFactorizacionFinita,type FactorizacionFinita,type PolinomioFinito} from "./polinomiosFinitos";

export interface LevantamientoHensel {
  readonly primo:number;readonly exponente:number;readonly modulo:bigint;
  readonly base:FactorizacionFinita;readonly factores:readonly Polinomio[];
  readonly alcance:"factores-monicos-congruentes-modulo-potencia-prima";
}
function monicoEntero(f:Polinomio,p:PolinomiosExactos):Polinomio {
  const F=p.entrada(f);
  if(!F.length)throw new FalloProveedor("entrada-invalida","Hensel no admite el polinomio cero");
  if(F.length<2||F.some(q=>q.d!==1n)||F[F.length-1].n!==1n)throw new FalloProveedor("no-soportado","Hensel requiere un polinomio mónico entero no constante");
  return F;
}
function residuo(n:bigint,m:bigint,p:PolinomiosExactos):bigint {p.r.paso();return ((n%m)+m)%m;}
function reduccion(f:Polinomio,c:PolinomiosFinitos):PolinomioFinito {c.r.reservar(f.length);return f.map(q=>c.reducir(Number(q.n%BigInt(c.primo))));}
function productoModulo(a:Polinomio,b:Polinomio,m:bigint,p:PolinomiosExactos):Polinomio {
  if(!a.length||!b.length)return [];p.r.grado(a.length+b.length-2);const out=p.r.ceros(a.length+b.length-1);
  for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)out[i+j]=p.r.racional(residuo(p.r.suma(out[i+j],p.r.producto(a[i],b[j])).n,m,p));
  return p.normal(out);
}
function exponenteValido(n:number):void {if(!Number.isSafeInteger(n)||n<1||n>1024)throw new FalloProveedor("entrada-invalida","exponente de Hensel fuera de 1..1024");}
/** Corrección simultánea por CRT. Si F=∏g_i mod m, el error /m mod p
 * se reparte como c_i∏_{j≠i}g_j; entonces g_i+m*c_i levanta a m*p. */
function levantar(F:Polinomio,base:FactorizacionFinita,exponente:number,p:PolinomiosExactos):LevantamientoHensel {
  exponenteValido(exponente);const c=new PolinomiosFinitos(base.primo,p.r),f=reduccion(F,c),primo=BigInt(c.primo);
  if(!verificarFactorizacionFinita(f,c.primo,base,{recursos:p.r})||base.contenido!==1||base.factores.some(t=>t.multiplicidad!==1))throw new FalloProveedor("no-soportado","el primo de Hensel debe dar una reducción libre de cuadrados");
  const inversos=base.factores.map((t,i)=>{
    let h:PolinomioFinito=[1];for(let j=0;j<base.factores.length;j++)if(i!==j)h=c.productoModulo(h,base.factores[j].factor,t.factor);
    let orden=1n;for(let j=1;j<t.factor.length;j++)orden=p.r.multiplicarEnteros(orden,primo);
    const inv=c.potenciaModulo(h,orden-2n,t.factor);
    if(!c.iguales(c.productoModulo(h,inv,t.factor),[1]))throw new Error("Cofactor de Hensel sin inverso");return inv;
  });
  p.r.reservar(base.factores.length);let factores=base.factores.map(t=>{p.r.reservar(t.factor.length);return t.factor.map(n=>p.r.racional(BigInt(n)));}),modulo=primo;
  for(let k=1;k<exponente;k++) {
    p.r.paso();const nuevo=p.r.multiplicarEnteros(modulo,primo);
    let producto:Polinomio=[UNO];for(const f of factores)producto=productoModulo(producto,f,nuevo,p);
    const error:number[]=[];p.r.reservar(F.length);
    for(let j=0;j<F.length;j++){const n=residuo((F[j]?.n??0n)-(producto[j]?.n??0n),nuevo,p);
      if(n%modulo!==0n)throw new Error("El producto de Hensel perdió la congruencia previa");error.push(Number(n/modulo));}
    const E=c.normal(error);
    factores=factores.map((g,i)=>{const correccion=c.productoModulo(E,inversos[i],base.factores[i].factor);p.r.reservar(g.length);
      return g.map((q,j)=>p.r.racional(q.n+p.r.multiplicarEnteros(modulo,BigInt(correccion[j]??0))));});
    modulo=nuevo;
  }
  return {primo:c.primo,exponente,modulo,base,factores,alcance:"factores-monicos-congruentes-modulo-potencia-prima"};
}
export function levantarHensel(original:Polinomio,primo:number,exponente:number,opciones:OpcionesExactas={}):ResultadoExacto<LevantamientoHensel> {
  return conRecursos(opciones,p=>{
    exponenteValido(exponente);const F=monicoEntero(original,p),c=new PolinomiosFinitos(primo,p.r),f=reduccion(F,c);
    if(c.mcd(f,c.derivada(f)).length!==1)throw new FalloProveedor("no-soportado","primo malo: reducción inseparable");
    const base=factorizarFinito(f,primo,{recursos:p.r});if(base.estado!=="calculado")throw new FalloProveedor(base.estado,base.motivo);
    return levantar(F,base.valor,exponente,p);
  });
}
/** Reconstrucción final, grados, residuos canónicos y correspondencia con la
 * base coprima verificada. No reproduce las correcciones del generador. */
export function verificarHensel(original:Polinomio,v:LevantamientoHensel,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>{
    const F=monicoEntero(original,p),c=new PolinomiosFinitos(v.primo,p.r);exponenteValido(v.exponente);
    let modulo=1n;for(let i=0;i<v.exponente;i++)modulo=p.r.multiplicarEnteros(modulo,BigInt(v.primo));
    if(v.modulo!==modulo||v.alcance!=="factores-monicos-congruentes-modulo-potencia-prima"||v.base.primo!==v.primo||v.base.contenido!==1||v.base.factores.some(t=>t.multiplicidad!==1)||v.factores.length!==v.base.factores.length)return false;
    if(!verificarFactorizacionFinita(reduccion(F,c),v.primo,v.base,{recursos:p.r}))return false;
    let producto:Polinomio=[UNO];
    for(let i=0;i<v.factores.length;i++){const f=p.entrada(v.factores[i]),b=v.base.factores[i].factor;
      if(f.length!==b.length||f[f.length-1].n!==1n||f.some(q=>q.d!==1n||q.n<0n||q.n>=modulo)||!c.iguales(reduccion(f,c),b))return false;
      producto=productoModulo(producto,f,modulo,p);
    }
    return F.length===producto.length&&F.every((q,i)=>residuo(q.n,modulo,p)===producto[i].n);
  });return r.estado==="calculado"&&r.valor;
}
/** Recombinación exhaustiva bajo una cota conservadora de Mignotte:
 * todo divisor mónico tiene |coef| <= 2^n*sum |coef(F)|. */
export function buscarFactorHenselMonico(F:Polinomio,p:PolinomiosExactos):{readonly factor:Polinomio|null}|null {
  monicoEntero(F,p);const n=F.length-1;let mejor:FactorizacionFinita|undefined,buenos=0;
  for(let primo=2;primo<=251&&buenos<3;primo++) {
    p.r.paso();let esPrimo=true;for(let k=2;k*k<=primo;k++){p.r.paso();if(primo%k===0){esPrimo=false;break;}}if(!esPrimo)continue;
    const c=new PolinomiosFinitos(primo,p.r),f=reduccion(F,c);if(c.mcd(f,c.derivada(f)).length!==1)continue;
    const v=factorizarFinito(f,primo,{recursos:p.r});if(v.estado!=="calculado")throw new FalloProveedor(v.estado,v.motivo);
    buenos++;if(!mejor||v.valor.factores.length<mejor.factores.length)mejor=v.valor;
    if(mejor.factores.length===1){if(!verificarFactorizacionFinita(f,primo,mejor,{recursos:p.r}))throw new Error("Prueba modular de irreducibilidad rechazada");return {factor:null};}
  }
  if(!mejor)return null;
  let norma=0n;for(const q of F){p.r.paso();norma=p.r.suma(p.r.racional(norma),p.r.racional(q.n<0n?-q.n:q.n)).n;}
  const cota=p.r.multiplicarEnteros(1n<<BigInt(n),norma),doble=p.r.multiplicarEnteros(2n,cota);
  let modulo=BigInt(mejor.primo),exponente=1;while(modulo<=doble){p.r.paso();modulo=p.r.multiplicarEnteros(modulo,BigInt(mejor.primo));exponente++;}
  const v=levantar(F,mejor,exponente,p);
  if(!verificarHensel(F,v,{recursos:p.r}))throw new FalloProveedor("presupuesto","levantamiento sin verificar");
  const limite=Math.floor(n/2),fs=v.factores;
  function recorrer(indice:number,producto:Polinomio,grado:number):Polinomio|null {
    p.r.paso();
    if(grado>0){p.r.reservar(producto.length);const g=producto.map(q=>p.r.racional(q.n>modulo/2n?q.n-modulo:q.n));
      if(g.every(q=>(q.n<0n?-q.n:q.n)<=cota)&&!p.dividir(F,g).resto.length)return g;
    }
    for(let j=indice;j<fs.length;j++){const d=fs[j].length-1;if(grado+d>limite)continue;
      const g=recorrer(j+1,productoModulo(producto,fs[j],modulo,p),grado+d);if(g)return g;
    }return null;
  }
  return {factor:recorrer(0,[UNO],0)};
}
