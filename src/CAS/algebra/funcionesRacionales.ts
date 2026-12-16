import type {Polinomio} from "../../math/polinomio";
import {UNO} from "../../math/racional";
import type {PolinomiosExactos} from "../transformar/exactos/polinomios";
import {FalloProveedor} from "../transformar/exactos/recursos";

/** Elemento de Q(p). El dominio original pertenece al consumidor: cancelar
 * factores aquí nunca autoriza eliminar sus casos excepcionales. */
export interface FuncionRacionalExacta {
  readonly numerador:Polinomio;
  readonly denominador:Polinomio;
}
export class FuncionesRacionalesExactas {
  constructor(readonly p:PolinomiosExactos) {}
  normal(n:Polinomio,d:Polinomio):FuncionRacionalExacta {
    if(!d.length)throw new FalloProveedor("entrada-invalida","denominador racional cero");
    if(!n.length)return {numerador:[],denominador:[UNO]};
    const g=this.p.mcd(n,d),N=this.p.exacta(n,g),D=this.p.exacta(d,g),k=this.p.r.cociente(UNO,D[D.length-1]);
    return {numerador:this.p.escalar(N,k),denominador:this.p.escalar(D,k)};
  }
  entrada(v:FuncionRacionalExacta):FuncionRacionalExacta {return this.normal(this.p.entrada(v.numerador),this.p.entrada(v.denominador));}
  polinomio(v:Polinomio):FuncionRacionalExacta {return {numerador:this.p.entrada(v),denominador:[UNO]};}
  cero(v:FuncionRacionalExacta):boolean {this.p.r.paso();return !v.numerador.length;}
  iguales(a:FuncionRacionalExacta,b:FuncionRacionalExacta):boolean {
    return this.p.iguales(this.p.producto(a.numerador,b.denominador),this.p.producto(b.numerador,a.denominador));
  }
  suma(a:FuncionRacionalExacta,b:FuncionRacionalExacta):FuncionRacionalExacta {
    const g=this.p.mcd(a.denominador,b.denominador),A=this.p.exacta(a.denominador,g),B=this.p.exacta(b.denominador,g);
    return this.normal(this.p.suma(this.p.producto(a.numerador,B),this.p.producto(b.numerador,A)),this.p.producto(A,b.denominador));
  }
  negado(a:FuncionRacionalExacta):FuncionRacionalExacta {return {numerador:this.p.resta([],a.numerador),denominador:a.denominador};}
  resta(a:FuncionRacionalExacta,b:FuncionRacionalExacta):FuncionRacionalExacta {return this.suma(a,this.negado(b));}
  producto(a:FuncionRacionalExacta,b:FuncionRacionalExacta):FuncionRacionalExacta {
    if(this.cero(a)||this.cero(b))return {numerador:[],denominador:[UNO]};
    const g=this.p.mcd(a.numerador,b.denominador),h=this.p.mcd(b.numerador,a.denominador);
    return this.normal(this.p.producto(this.p.exacta(a.numerador,g),this.p.exacta(b.numerador,h)),
      this.p.producto(this.p.exacta(a.denominador,h),this.p.exacta(b.denominador,g)));
  }
  inverso(a:FuncionRacionalExacta):FuncionRacionalExacta {return this.normal(a.denominador,a.numerador);}
}
