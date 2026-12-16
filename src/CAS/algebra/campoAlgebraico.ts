import type { Algebraico } from "../numeros/algebraico";
import type { Polinomio } from "../../math/polinomio";
import { UNO } from "../../math/racional";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

/** Representantes polinómicos en una raíz real aislada α. No presupone que el
 * polinomio aislante sea mínimo o irreducible. La igualdad se decide en α por
 * mcd/Sturm; una reducción módulo el aislante no es por sí sola una prueba de
 * desigualdad. Todas las operaciones siguen la sesión del consumidor. */
export class CampoRaizReal {
  readonly raiz: Algebraico; readonly modulo: Polinomio;
  constructor(raiz: Algebraico, readonly p: PolinomiosExactos) {
    const f = p.entrada(raiz.polinomio), a = p.r.entrada(raiz.a), b = p.r.entrada(raiz.b);
    if (f.length < 2 || p.r.comparar(a,b) >= 0) throw new FalloProveedor("entrada-invalida","raíz algebraica aislada");
    this.modulo = p.libre(f);
    const sturm = p.sturm(this.modulo);
    if (p.variaciones(sturm,a)-p.variaciones(sturm,b) !== 1) throw new FalloProveedor("entrada-invalida","el intervalo no aísla una raíz");
    this.raiz = {polinomio:this.modulo,a,b};
  }
  entrada(a:Polinomio):Polinomio { return this.reducir(this.p.entrada(a)); }
  reducir(a:Polinomio):Polinomio { return this.p.dividir(a,this.modulo).resto; }
  suma(a:Polinomio,b:Polinomio):Polinomio { return this.reducir(this.p.suma(a,b)); }
  resta(a:Polinomio,b:Polinomio):Polinomio { return this.reducir(this.p.resta(a,b)); }
  producto(a:Polinomio,b:Polinomio):Polinomio { return this.reducir(this.p.producto(a,b)); }
  cero(a:Polinomio):boolean {
    a=this.reducir(a); if(!a.length) return true; if(a.length===1) return false;
    const g=this.p.mcd(a,this.modulo), s=this.p.sturm(g);
    return this.p.variaciones(s,this.raiz.a)-this.p.variaciones(s,this.raiz.b)===1;
  }
  iguales(a:Polinomio,b:Polinomio):boolean { return this.cero(this.resta(a,b)); }
  inverso(a:Polinomio):Polinomio {
    a=this.reducir(a); if(this.cero(a)) throw new FalloProveedor("entrada-invalida","división por cero en la raíz seleccionada");
    if(a.length===1) return [this.p.r.cociente(UNO,a[0])];
    // Elimina solamente componentes donde a=0. El mcd no contiene α, por la
    // prueba anterior; h sí contiene α y a es una unidad módulo h.
    const g=this.p.mcd(a,this.modulo), h=this.p.exacta(this.modulo,g), bezout=this.p.bezout(a,h);
    if(!this.p.iguales(bezout.mcd,[UNO])) throw new Error("inversión algebraica sin unidad");
    return this.reducir(bezout.s);
  }
  cociente(a:Polinomio,b:Polinomio):Polinomio { return this.producto(a,this.inverso(b)); }
  signo(a:Polinomio):-1|0|1 {
    a=this.reducir(a); if(this.cero(a)) return 0;
    const s=this.p.sturm(this.p.libre(a)), m=this.p.sturm(this.modulo);
    let izq=this.raiz.a, der=this.raiz.b;
    for(;;) {
      this.p.r.paso(); const valor=this.p.evaluar(a,der);
      if(!this.p.evaluar(this.modulo,der).n || this.p.variaciones(s,izq)-this.p.variaciones(s,der)===0) return valor.n<0n?-1:1;
      const medio=this.p.r.cociente(this.p.r.suma(izq,der),this.p.r.racional(2n));
      if(this.p.variaciones(m,izq)-this.p.variaciones(m,medio)===1) der=medio; else izq=medio;
    }
  }
}
export interface PeticionCampoAlgebraico {
  readonly raiz:Algebraico; readonly a:Polinomio; readonly b:Polinomio;
  readonly operacion:"sumar"|"multiplicar"|"dividir"|"comparar";
}
export type ValorCampoAlgebraico =
  | {readonly operacion:"sumar"|"multiplicar"|"dividir";readonly polinomio:Polinomio}
  | {readonly operacion:"comparar";readonly signo:-1|0|1};
/** Operaciones dentro de una sola extensión Q(α); no combina generadores
 * distintos ni promete una base mínima canónica. */
export function operarCampoAlgebraico(s:PeticionCampoAlgebraico,opciones:OpcionesExactas={}):ResultadoExacto<ValorCampoAlgebraico> {
  return conRecursos(opciones,p=>{
    const c=new CampoRaizReal(s.raiz,p),a=c.entrada(s.a),b=c.entrada(s.b);
    if(s.operacion==="comparar") return {operacion:s.operacion,signo:c.signo(c.resta(a,b))};
    if(s.operacion==="sumar") return {operacion:s.operacion,polinomio:c.suma(a,b)};
    if(s.operacion==="multiplicar") return {operacion:s.operacion,polinomio:c.producto(a,b)};
    if(s.operacion==="dividir") return {operacion:s.operacion,polinomio:c.cociente(a,b)};
    throw new FalloProveedor("entrada-invalida","operación del campo algebraico");
  });
}
export function verificarCampoAlgebraico(s:PeticionCampoAlgebraico,v:ValorCampoAlgebraico,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>{
    if(s.operacion!==v.operacion) return false;
    const c=new CampoRaizReal(s.raiz,p),a=c.entrada(s.a),b=c.entrada(s.b);
    if(v.operacion==="comparar") return v.signo===c.signo(c.resta(a,b));
    const resultado=c.entrada(v.polinomio);
    if(v.operacion==="dividir") return !c.cero(b) && c.iguales(c.producto(b,resultado),a);
    if(v.operacion==="sumar") return c.cero(c.resta(c.resta(resultado,a),b));
    return c.iguales(c.producto(a,b),resultado);
  });
  return r.estado==="calculado" && r.valor;
}
