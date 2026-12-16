import {CERO,UNO,negado,type Racional} from "../../../math/racional";
import {FalloProveedor,type RecursosExactos} from "./recursos";
/** f(t)=sum c_j t^j+O(t^orden). Missing stored coefficients below orden are
 * zero. An empty coefficient list gives a lower bound, not an identity f=0. */
export interface JetRacional {
  readonly inicio:number;readonly coeficientes:readonly Racional[];readonly orden:number;
}
export class PrecisionSerieInsuficiente extends Error {}
export class SeriesExactas {
  constructor(readonly r:RecursosExactos,readonly precision:number) {
    if(!Number.isSafeInteger(precision)||precision<1||precision>32)throw new FalloProveedor("entrada-invalida","precisión formal 1..32");r.grado(precision);
  }
  normal(inicio:number,cs:readonly Racional[],orden:number):JetRacional {
    if(!Number.isSafeInteger(orden)||Math.abs(orden)>this.r.p.grado || !Number.isSafeInteger(inicio)||Math.abs(inicio)>this.r.p.grado)this.r.limite("orden de Laurent");
    let a=0,b=Math.min(cs.length,Math.max(0,orden-inicio));
    while(a<b&&!cs[a].n){this.r.paso();a++;}while(b>a&&!cs[b-1].n){this.r.paso();b--;}
    if(a===b)return {inicio:0,coeficientes:[],orden};
    this.r.reservar(b-a);return {inicio:inicio+a,coeficientes:cs.slice(a,b),orden};
  }
  entrada(j:JetRacional):JetRacional {
    if(j.orden>this.precision || j.coeficientes.length>2*this.r.p.grado+1 || j.coeficientes.length>0 && j.inicio+j.coeficientes.length>j.orden)
      throw new FalloProveedor("entrada-invalida","jet fuera del orden declarado");
    const c=j.coeficientes.map(q=>this.r.entrada(q)),v=this.normal(j.inicio,c,j.orden);
    if(v.inicio!==j.inicio || v.coeficientes.length!==c.length)throw new FalloProveedor("entrada-invalida","jet no normalizado");return v;
  }
  valoracion(j:JetRacional):number{return j.coeficientes.length?j.inicio:j.orden;}
  coeficiente(j:JetRacional,k:number):Racional{return k<j.inicio || k>=j.orden?CERO:j.coeficientes[k-j.inicio]??CERO;}
  constante(q:Racional,orden=this.precision):JetRacional{return this.normal(0,[q],orden);}
  truncar(j:JetRacional,orden:number):JetRacional {
    if(orden>j.orden)throw new PrecisionSerieInsuficiente();return this.normal(j.inicio,j.coeficientes,orden);
  }
  escalar(j:JetRacional,q:Racional):JetRacional {
    this.r.reservar(j.coeficientes.length);return this.normal(j.inicio,j.coeficientes.map(c=>this.r.producto(c,q)),j.orden);
  }
  suma(a:JetRacional,b:JetRacional):JetRacional {
    const orden=Math.min(a.orden,b.orden),inicio=Math.min(this.valoracion(a),this.valoracion(b));
    const cs=this.r.ceros(Math.max(0,orden-inicio));for(let j=0;j<cs.length;j++)cs[j]=this.r.suma(this.coeficiente(a,j+inicio),this.coeficiente(b,j+inicio));
    return this.normal(inicio,cs,orden);
  }
  resta(a:JetRacional,b:JetRacional):JetRacional{return this.suma(a,this.escalar(b,{n:-1n,d:1n}));}
  producto(a:JetRacional,b:JetRacional):JetRacional {
    const va=this.valoracion(a),vb=this.valoracion(b),orden=Math.min(this.precision,a.orden+vb,b.orden+va),inicio=va+vb;
    if(Math.abs(inicio)>this.r.p.grado && a.coeficientes.length && b.coeficientes.length)this.r.limite("polo de Laurent");
    if(!a.coeficientes.length || !b.coeficientes.length)return this.normal(0,[],orden);
    const cs=this.r.ceros(Math.max(0,orden-inicio));
    for(let i=0;i<a.coeficientes.length;i++)for(let j=0;j<b.coeficientes.length && i+j<cs.length;j++)cs[i+j]=this.r.suma(cs[i+j],this.r.producto(a.coeficientes[i],b.coeficientes[j]));
    return this.normal(inicio,cs,orden);
  }
  ordenCociente(a:JetRacional,b:JetRacional):number {
    if(!b.coeficientes.length)throw new PrecisionSerieInsuficiente();
    return Math.min(this.precision,a.orden-b.inicio,b.orden+this.valoracion(a)-2*b.inicio);
  }
  cociente(a:JetRacional,b:JetRacional):JetRacional {
    const orden=this.ordenCociente(a,b),inicio=this.valoracion(a)-b.inicio;
    if(!a.coeficientes.length)return this.normal(0,[],orden);
    const cs=this.r.ceros(Math.max(0,orden-inicio));
    for(let j=0;j<cs.length;j++) {
      let c=a.coeficientes[j]??CERO;
      for(let k=1;k<=j && k<b.coeficientes.length;k++)c=this.r.suma(c,negado(this.r.producto(b.coeficientes[k],cs[j-k])));
      cs[j]=this.r.cociente(c,b.coeficientes[0]);
    }
    return this.normal(inicio,cs,orden);
  }
  potencia(a:JetRacional,k:number):JetRacional {
    let A=this.constante(UNO),B=a;
    while(k){this.r.paso();if(k%2)A=this.producto(A,B);k=Math.floor(k/2);if(k)B=this.producto(B,B);}return A;
  }
  derivada(a:JetRacional):JetRacional {
    const cs=a.coeficientes.map((q,j)=>this.r.producto(q,this.r.racional(BigInt(a.inicio+j))));
    return this.normal(a.inicio-1,cs,a.orden-1);
  }
  equivalentes(a:JetRacional,b:JetRacional,orden:number):boolean {
    if(a.orden<orden || b.orden<orden)return false;
    const inicio=Math.min(this.valoracion(a),this.valoracion(b));
    for(let k=inicio;k<orden;k++)if(this.r.comparar(this.coeficiente(a,k),this.coeficiente(b,k)))return false;
    return true;
  }
  esCero(a:JetRacional,orden:number):boolean{return a.orden>=orden && (!a.coeficientes.length || a.inicio>=orden);}
}
