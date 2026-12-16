import {FalloProveedor,RecursosExactos,type OpcionesExactas} from "../transformar/exactos/recursos";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";

/** Coeficientes canónicos 0..p-1 en orden constante primero. */
export type PolinomioFinito=readonly number[];
export interface FactorizacionFinita {
  readonly primo:number;readonly contenido:number;
  readonly factores:readonly {readonly factor:PolinomioFinito;readonly multiplicidad:number}[];
  readonly alcance:"irreducible-sobre-cuerpo-primo";readonly metodo:"Berlekamp";
}
/** F_p[x], para primos pequeños. Todos los productos enteros están por debajo
 * de 2^53, con reducción tras cada operación; Number no aproxima esta aritmética.
 * Las reservas y las operaciones comparten la sesión del consumidor. */
export class PolinomiosFinitos {
  constructor(readonly primo:number,readonly r:RecursosExactos) {
    if(!Number.isSafeInteger(primo)||primo<2)throw new FalloProveedor("entrada-invalida","módulo primo inválido");
    if(primo>251)throw new FalloProveedor("no-soportado","Berlekamp admite primos hasta 251");
    for(let k=2;k*k<=primo;k++){r.paso();if(primo%k===0)throw new FalloProveedor("entrada-invalida","el módulo debe ser primo");}
    r.comprobarBits(Math.ceil(Math.log2(primo)));r.paso();
  }
  reducir(a:number):number {this.r.paso();return ((a%this.primo)+this.primo)%this.primo;}
  normal(a:PolinomioFinito):PolinomioFinito {
    let n=a.length;while(n&&a[n-1]===0){this.r.paso();n--;}
    if(n===a.length)return a;this.r.reservar(n);return a.slice(0,n);
  }
  entrada(a:PolinomioFinito):PolinomioFinito {
    this.r.grado(a.length-1);this.r.reservar(a.length);
    return this.normal(a.map(x=>{this.r.paso();if(!Number.isSafeInteger(x)||x<0||x>=this.primo)throw new FalloProveedor("entrada-invalida","coeficiente fuera de F_p");return x;}));
  }
  ceros(n:number):number[] {this.r.reservar(n);return Array<number>(n).fill(0);}
  iguales(a:PolinomioFinito,b:PolinomioFinito):boolean {const A=this.normal(a),B=this.normal(b);return A.length===B.length&&A.every((x,i)=>{this.r.paso();return x===B[i];});}
  inverso(a:number):number {
    if(!a)throw new FalloProveedor("entrada-invalida","inverso de cero en F_p");
    this.r.paso();if(a===1)return 1;
    let x=a,n=this.primo-2,y=1;
    while(n){this.r.paso();if(n%2)y=this.reducir(y*x);n=Math.floor(n/2);if(n)x=this.reducir(x*x);}return y;
  }
  escalar(a:PolinomioFinito,k:number):PolinomioFinito {this.r.paso();if(!k)return [];if(k===1)return a;this.r.reservar(a.length);return this.normal(a.map(x=>this.reducir(x*k)));}
  monico(a:PolinomioFinito):PolinomioFinito {return a.length?this.escalar(a,this.inverso(a[a.length-1])):[];}
  suma(a:PolinomioFinito,b:PolinomioFinito):PolinomioFinito {
    this.r.paso();if(!a.length)return b;if(!b.length)return a;
    const out=this.ceros(Math.max(a.length,b.length));for(let i=0;i<out.length;i++)out[i]=this.reducir((a[i]??0)+(b[i]??0));return this.normal(out);
  }
  resta(a:PolinomioFinito,b:PolinomioFinito):PolinomioFinito {return this.suma(a,this.escalar(b,this.primo-1));}
  producto(a:PolinomioFinito,b:PolinomioFinito):PolinomioFinito {
    this.r.paso();if(!a.length||!b.length)return [];this.r.grado(a.length+b.length-2);
    const out=this.ceros(a.length+b.length-1);for(let i=0;i<a.length;i++){this.r.paso();if(!a[i])continue;for(let j=0;j<b.length;j++){this.r.paso();if(b[j])out[i+j]=this.reducir(out[i+j]+a[i]*b[j]);}}return this.normal(out);
  }
  dividir(a:PolinomioFinito,b:PolinomioFinito):{cociente:PolinomioFinito;resto:PolinomioFinito} {
    if(!b.length)throw new FalloProveedor("entrada-invalida","divisor polinómico cero en F_p");
    this.r.reservar(a.length);let resto=[...a];const q=this.ceros(Math.max(0,a.length-b.length+1)),inv=this.inverso(b[b.length-1]);
    while(resto.length>=b.length){this.r.paso();const k=resto.length-b.length,c=this.reducir(resto[resto.length-1]*inv);q[k]=c;
      for(let j=0;j<b.length;j++)resto[j+k]=this.reducir(resto[j+k]-c*b[j]);
      while(resto.length&&resto[resto.length-1]===0){this.r.paso();resto.pop();}
    }return {cociente:this.normal(q),resto};
  }
  exacta(a:PolinomioFinito,b:PolinomioFinito):PolinomioFinito {const r=this.dividir(a,b);if(r.resto.length)throw new FalloProveedor("entrada-invalida","división no exacta en F_p");return r.cociente;}
  mcd(a:PolinomioFinito,b:PolinomioFinito):PolinomioFinito {while(b.length){this.r.paso();[a,b]=[b,this.dividir(a,b).resto];}return this.monico(a);}
  derivada(a:PolinomioFinito):PolinomioFinito {const out=this.ceros(Math.max(0,a.length-1));for(let i=1;i<a.length;i++)out[i-1]=this.reducir(a[i]*this.reducir(i));return this.normal(out);}
  /** Horner modular: los intermedios no exceden el grado del módulo. */
  productoModulo(a:PolinomioFinito,b:PolinomioFinito,f:PolinomioFinito):PolinomioFinito {
    if(f.length<2)throw new FalloProveedor("entrada-invalida","módulo polinómico no constante requerido");
    const B=this.dividir(b,f).resto,inv=this.inverso(f[f.length-1]);let out:PolinomioFinito=[];
    if(!B.length)return [];
    for(let i=a.length-1;i>=0;i--){this.r.paso();if(out.length){this.r.reservar(out.length+1);out=[0,...out];}
      if(out.length===f.length)out=this.resta(out,this.escalar(f,this.reducir(out[out.length-1]*inv)));
      if(a[i])out=this.suma(out,this.escalar(B,a[i]));
    }return out;
  }
  potenciaModulo(a:PolinomioFinito,n:bigint,f:PolinomioFinito):PolinomioFinito {
    if(n<0n)throw new FalloProveedor("entrada-invalida","exponente modular negativo");
    const techo=1n<<BigInt(this.r.p.bits);if(n>=techo)this.r.limite("bits del exponente modular");
    let out:PolinomioFinito=[1],b=this.dividir(a,f).resto;
    while(n){this.r.paso();if(n&1n)out=this.productoModulo(out,b,f);n>>=1n;if(n)b=this.productoModulo(b,b,f);}return out;
  }
  potencia(a:PolinomioFinito,n:number):PolinomioFinito {
    if(!Number.isSafeInteger(n)||n<0)throw new FalloProveedor("entrada-invalida","potencia polinómica inválida");
    this.r.grado(Math.max(0,a.length-1)*n);let out:PolinomioFinito=[1],b=a;
    while(n){this.r.paso();if(n%2)out=this.producto(out,b);n=Math.floor(n/2);if(n)b=this.producto(b,b);}return out;
  }
}
/** Rabin: x^(p^n)=x mod f y gcd(f,x^(p^(n/q))-x)=1 para
 * cada divisor primo q de n. Es independiente de la separación de Berlekamp. */
export function irreducibleFinito(f:PolinomioFinito,c:PolinomiosFinitos):boolean {
  const n=f.length-1;if(n<1)return false;if(n===1)return true;
  const F=c.monico(f),divisores:number[]=[];let k=n;
  for(let q=2;q*q<=k;q++){c.r.paso();if(k%q===0){divisores.push(q);while(k%q===0)k/=q;}}if(k>1)divisores.push(k);
  const pasos=new Set(divisores.map(q=>n/q));let h:PolinomioFinito=[0,1];
  for(let i=1;i<=n;i++){c.r.paso();h=c.potenciaModulo(h,BigInt(c.primo),F);
    if(pasos.has(i)&&c.mcd(F,c.resta(h,[0,1])).length!==1)return false;
  }return c.iguales(h,c.dividir([0,1],F).resto);
}
function baseBerlekamp(f:PolinomioFinito,c:PolinomiosFinitos):PolinomioFinito[] {
  const n=f.length-1;c.r.reservar(n);const a=Array.from({length:n},()=>c.ceros(n)),xp=c.potenciaModulo([0,1],BigInt(c.primo),f);
  let h:PolinomioFinito=[1];for(let j=0;j<n;j++){for(let i=0;i<n;i++)a[i][j]=c.reducir((h[i]??0)-(i===j?1:0));h=c.productoModulo(h,xp,f);}
  const pivotes:number[]=[];let fila=0;
  for(let j=0;j<n&&fila<n;j++){c.r.paso();const i=a.findIndex((f,i)=>i>=fila&&f[j]!==0);if(i<0)continue;
    [a[fila],a[i]]=[a[i],a[fila]];const inv=c.inverso(a[fila][j]);for(let t=0;t<n;t++)a[fila][t]=c.reducir(a[fila][t]*inv);
    for(let k=0;k<n;k++){if(k===fila||!a[k][j])continue;const q=a[k][j];for(let t=0;t<n;t++)a[k][t]=c.reducir(a[k][t]-q*a[fila][t]);}
    pivotes.push(j);fila++;
  }
  const base:PolinomioFinito[]=[];for(let j=0;j<n;j++){if(pivotes.includes(j))continue;const v=c.ceros(n);v[j]=1;pivotes.forEach((col,i)=>{v[col]=c.reducir(-a[i][j]);});c.r.reservar(1);base.push(c.normal(v));}return base;
}
function berlekamp(f:PolinomioFinito,c:PolinomiosFinitos):PolinomioFinito[] {
  if(f.length===2)return [f];const base=baseBerlekamp(f,c);let fs=[f];
  for(const b of base){if(fs.length===base.length)break;
    for(let s=0;s<c.primo&&fs.length<base.length;s++){const out:PolinomioFinito[]=[];
      for(const g of fs){c.r.paso();const h=c.mcd(g,c.resta(b,[s]));
        if(h.length>1&&h.length<g.length){c.r.reservar(2);out.push(h,c.exacta(g,h));}else{c.r.reservar(1);out.push(g);}
      }fs=out;
    }
  }
  if(fs.length!==base.length)throw new Error("La base de Berlekamp no separó todos los factores");return fs;
}
function factorizar(f:PolinomioFinito,c:PolinomiosFinitos):FactorizacionFinita {
  if(!f.length)throw new FalloProveedor("entrada-invalida","factorización del polinomio cero");
  const contenido=f[f.length-1],factores:{factor:PolinomioFinito;multiplicidad:number}[]=[];
  function libre(F:PolinomioFinito,multiplicidad:number):void {
    c.r.paso();if(F.length<2)return;
    let g=c.mcd(F,c.derivada(F)),w=c.exacta(F,g),i=1;
    while(w.length>1){c.r.paso();const y=c.mcd(w,g),z=c.exacta(w,y);
      if(z.length>1)for(const factor of berlekamp(z,c)){c.r.reservar(1);factores.push({factor,multiplicidad:multiplicidad*i});}
      w=y;g=c.exacta(g,y);i++;
    }
    if(g.length>1){const raiz=c.ceros(Math.floor((g.length-1)/c.primo)+1);
      for(let j=0;j<g.length;j++){c.r.paso();if(j%c.primo!==0&&g[j]!==0)throw new Error("Resto inseparable no es una potencia p");if(j%c.primo===0)raiz[j/c.primo]=g[j];}
      libre(c.normal(raiz),multiplicidad*c.primo);
    }
  }
  libre(c.monico(f),1);factores.sort((a,b)=>{c.r.paso();const A=JSON.stringify(a.factor),B=JSON.stringify(b.factor);return A<B?-1:A>B?1:0;});
  return {primo:c.primo,contenido,factores,alcance:"irreducible-sobre-cuerpo-primo",metodo:"Berlekamp"};
}
export function factorizarFinito(original:PolinomioFinito,primo:number,opciones:OpcionesExactas={}):ResultadoExacto<FactorizacionFinita> {
  return conRecursos(opciones,p=>{const c=new PolinomiosFinitos(primo,p.r);return factorizar(c.entrada(original),c);});
}
export function verificarFactorizacionFinita(original:PolinomioFinito,primo:number,v:FactorizacionFinita,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>{
    const c=new PolinomiosFinitos(primo,p.r),f=c.entrada(original);
    if(!f.length||v.primo!==primo||v.alcance!=="irreducible-sobre-cuerpo-primo"||!Number.isSafeInteger(v.contenido)||v.contenido<1||v.contenido>=primo||v.factores.length>f.length-1)return false;
    let total:PolinomioFinito=[v.contenido];const previos:PolinomioFinito[]=[];
    for(const t of v.factores){const q=c.entrada(t.factor);
      if(q.length<2||q[q.length-1]!==1||!Number.isSafeInteger(t.multiplicidad)||t.multiplicidad<1||t.multiplicidad>f.length-1||!irreducibleFinito(q,c))return false;
      if(previos.some(g=>c.mcd(g,q).length!==1))return false;c.r.reservar(1);previos.push(q);total=c.producto(total,c.potencia(q,t.multiplicidad));
    }return c.iguales(total,f);
  });return r.estado==="calculado"&&r.valor;
}
