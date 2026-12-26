/** Independent forward-mode proof of real differential results. This module
 * never calls the differential generator or catalogue derivative/domain rules.
 * Local analytic identities are trusted theorems; exact rational algebra checks
 * their composition. Original definedness and sufficient open conditions are
 * checked separately from value, before opaque atoms can cancel. */
import {type Expresion,type Condicion,entero,racional,simbolo,constante,suma,producto,potencia,cociente,resta,opuesto,aplicacion,hijos,contieneSimbolo,simbolosDe} from "../nucleo/expresion";
import {iguales} from "../nucleo/igualdad";
import {normalizar,normalizarInversosDeProducto} from "../normal/canonica";
import {fichaDe} from "../registro/catalogo";
import {conRecursos} from "../transformar/exactos/proveedores";
import {type OpcionesExactas,RecursosExactos,FalloProveedor} from "../transformar/exactos/recursos";
import {AlgebraReal} from "../transformar/calculo/algebraReal";
import {encerrarExpresionReal,encerrarEnIntervaloReal} from "../numeros/evaluacionReal";
import type {DiferencialGeneral,DiferencialVectorial} from "./diferencialGeneral";
import type {DiferencialImplicito} from "./derivadaImplicita";

const f=(id:string,u:Expresion)=>aplicacion(id,[u]);
const sq=(u:Expresion)=>potencia(u,entero(2));
const ln=(u:Expresion)=>aplicacion("log",[u,constante("e")]);
const q=(e:Expresion)=>e.clase==="literal"&&e.numero.clase==="racional"?e.numero.valor:null;
const cero=(e:Expresion)=>q(e)?.n===0n;
const unoMenos=(u:Expresion)=>resta(entero(1),sq(u));
const unoMas=(u:Expresion)=>suma([entero(1),sq(u)]);
const mayorUno=(u:Expresion)=>resta(sq(u),entero(1));
type Atoma=Exclude<Condicion,{tipo:"y"}>;
interface MemoEstructural { validadas:WeakSet<Expresion>; normales:WeakMap<Expresion,Expresion> }
const condicion=(tipo:Atoma["tipo"],expr:Expresion):Atoma=>({tipo,expr});

/** Differential identities, deliberately separate from registro/simbolico.ts. */
function pendiente(id:string,u:Expresion):Expresion {
  switch(id) {
    case "sin":return f("cos",u);case "cos":return opuesto(f("sin",u));
    case "tan":return sq(f("sec",u));case "cot":return opuesto(sq(f("csc",u)));
    case "sec":return producto([f("tan",u),f("sec",u)]);
    case "csc":return opuesto(producto([f("cot",u),f("csc",u)]));
    case "asin":return cociente(entero(1),f("sqrt",unoMenos(u)));
    case "acos":return opuesto(cociente(entero(1),f("sqrt",unoMenos(u))));
    case "atan":return cociente(entero(1),unoMas(u));case "acot":return opuesto(cociente(entero(1),unoMas(u)));
    case "asec":return cociente(entero(1),producto([f("sqrt",mayorUno(u)),f("abs",u)]));
    case "acsc":return opuesto(cociente(entero(1),producto([f("sqrt",mayorUno(u)),f("abs",u)])));
    case "sinh":return f("cosh",u);case "cosh":return f("sinh",u);
    case "tanh":return sq(f("sech",u));case "coth":return opuesto(sq(f("csch",u)));
    case "sech":return opuesto(producto([f("tanh",u),f("sech",u)]));
    case "csch":return opuesto(producto([f("coth",u),f("csch",u)]));
    case "asinh":return cociente(entero(1),f("sqrt",unoMas(u)));
    case "acosh":return cociente(entero(1),f("sqrt",mayorUno(u)));
    case "atanh":return cociente(entero(1),unoMenos(u));
    case "acoth":return cociente(entero(1),resta(entero(1),sq(u)));
    case "asech":return opuesto(cociente(entero(1),producto([f("sqrt",unoMenos(u)),u])));
    case "acsch":return opuesto(cociente(entero(1),producto([f("sqrt",unoMas(u)),f("abs",u)])));
    case "exp":case "expm1":return f("exp",u);
    case "sqrt":return cociente(entero(1),producto([f("sqrt",u),entero(2)]));
    case "cbrt":return cociente(entero(1),producto([sq(f("cbrt",u)),entero(3)]));
    case "abs":return f("sign",u);
    case "sign":case "floor":case "ceil":case "round":case "fix":return entero(0);
    default:throw new FalloProveedor("no-soportado",`identidad diferencial de ${id}`);
  }
}

class Comprobador {
  // Request-local memoization of immutable AST checks, never an expression
  // result cache shared by calls, conditions or timings.
  private readonly validadas:WeakSet<Expresion>;
  private readonly normales:WeakMap<Expresion,Expresion>;
  private readonly hechos:Atoma[]=[];
  private readonly originales:Expresion[]=[];
  private readonly atomos:Expresion[]=[];
  private readonly nombres=new Set<string>();
  constructor(readonly r:RecursosExactos,definidas:readonly Expresion[],condiciones:readonly Condicion[],readonly algebraPresentacion=false,memo?:MemoEstructural,private readonly canonizarHechos=true) {
    this.validadas=memo?.validadas??new WeakSet();this.normales=memo?.normales??new WeakMap();
    if(condiciones.length>r.p.nodos)r.limite("condiciones diferenciales");
    for(const e of definidas){this.validar(e);this.visitar(e,h=>{
      this.originales.push(h);if(h.clase==="simbolo")this.nombres.add(h.nombre);
      this.naturales(h,false).forEach(c=>this.hechos.push(this.normalCondicion(c)));
    });}
    const pila=condiciones.map(c=>({c,nivel:1}));let cantidad=0;
    while(pila.length){r.paso();const {c,nivel}=pila.pop()!;
      if(++cantidad>r.p.nodos||nivel>r.p.profundidad)r.limite("conjunción diferencial");
      if(c.tipo==="y"){r.reservar(c.partes.length);for(const h of c.partes)pila.push({c:h,nivel:nivel+1});}
      else {if(!["positivo","noNegativo","noCero","acotado"].includes(c.tipo))throw new FalloProveedor("entrada-invalida","condición diferencial");
        this.validar(c.expr);this.hechos.push(this.normalCondicion(c));
        // A true real comparison also requires its expression to be defined.
        // Thus 0/u>=0 carries u!=0, even though its value is zero there.
        this.visitar(c.expr,h=>this.naturales(h,false).forEach(g=>this.hechos.push(this.normalCondicion(g))));}
    }
    // Necessary consequences of a defined, nonzero product/power/root.
    // These facts come from the original's definedness, never from a proposed
    // equality that could have cancelled a denominator.
    for(let i=0;i<this.hechos.length;i++) {
      r.paso();if(this.hechos.length>r.p.celdas)r.limite("hechos diferenciales");
      const h=this.hechos[i],e=h.expr;
      const agregar=(tipo:Atoma["tipo"],expr:Expresion)=>{const c=this.normalCondicion(condicion(tipo,expr));
        if(!this.hechos.some(g=>g.tipo===c.tipo&&iguales(g.expr,c.expr))){r.reservar(1);this.hechos.push(c);}};
      if(h.tipo==="noCero") {
        if(e.clase==="producto")e.factores.forEach(x=>agregar("noCero",x));
        if(e.clase==="potencia"&&q(e.exponente)?.n!==0n)agregar("noCero",e.base);
        if(e.clase==="aplicacion"&&e.funcion==="potenciaReal"&&q(e.args[1])&&q(e.args[1])!.n!==0n)agregar("noCero",e.args[0]);
        if(e.clase==="aplicacion"&&e.funcion==="sqrt")agregar("positivo",e.args[0]);
        if(e.clase==="aplicacion"&&["abs","sinh","tanh","cbrt","asinh","atan","expm1","sign"].includes(e.funcion))agregar("noCero",e.args[0]);
      }
      if(h.tipo==="positivo"&&e.clase==="aplicacion"&&e.funcion==="sqrt")agregar("positivo",e.args[0]);
      if(h.tipo==="positivo"&&e.clase==="producto")e.factores.forEach(x=>agregar("noCero",x));
    }
  }
  private visitar(e:Expresion,accion:(e:Expresion)=>void):void {
    const pila=[e];while(pila.length){this.r.paso();const h=pila.pop()!;accion(h);pila.push(...hijos(h));}
  }
  validar(e:Expresion):void {
    this.r.paso();if(this.validadas.has(e))return;
    const pila=[{e,nivel:1}];let n=0;
    while(pila.length){this.r.paso();const {e:h,nivel}=pila.pop()!;
      if(++n>this.r.p.nodos||nivel>this.r.p.profundidad)this.r.limite("AST de prueba diferencial");
      if(h.clase==="literal"){if(h.numero.clase!=="racional")throw new FalloProveedor("no-soportado","literal diferencial no exacto");this.r.entrada(h.numero.valor);}
      else if(!["simbolo","constante","suma","producto","potencia","aplicacion","condicionado"].includes(h.clase))throw new FalloProveedor("no-soportado","clase diferencial");
      if(h.clase==="constante"&&!["pi","e","tau","phi"].includes(h.nombre))throw new FalloProveedor("entrada-invalida","constante diferencial");
      if(h.clase==="condicionado") {
        const condiciones=[{c:h.condicion,nivel:1}];let cantidad=0;
        while(condiciones.length){this.r.paso();const {c,nivel}=condiciones.pop()!;
          if(++cantidad>this.r.p.nodos||nivel>this.r.p.profundidad)this.r.limite("condición del AST diferencial");
          if(c.tipo==="y"){for(const parte of c.partes)condiciones.push({c:parte,nivel:nivel+1});}
          else if(!["positivo","noNegativo","noCero","acotado"].includes(c.tipo))throw new FalloProveedor("entrada-invalida","condición del AST diferencial");
        }
      }
      if(h.clase==="aplicacion"){const ficha=fichaDe(h.funcion);if(!ficha||!h.args.length||ficha.aridad!==null&&ficha.aridad!==h.args.length)throw new FalloProveedor("entrada-invalida","aridad diferencial");}
      const hs=hijos(h);if(n+pila.length+hs.length>this.r.p.nodos)this.r.limite("AST de prueba diferencial");
      for(const e of hs)pila.push({e,nivel:nivel+1});
    }
    this.r.reservar(1);this.validadas.add(e);
  }
  normal(e:Expresion):Expresion {
    this.validar(e);const previa=this.normales.get(e);if(previa)return previa;
    const n=normalizar(e);this.validar(n);this.r.reservar(1);this.normales.set(e,n);return n;
  }
  private normalCondicion(c:Atoma):Atoma{return condicion(c.tipo,this.canonizarHechos?this.normal(c.expr):c.expr);}
  /** Necessary domain facts from the original; sufficient candidate domains.
   * In particular definedness of u^v NEVER implies u>0 for a variable v. */
  private naturales(e:Expresion,candidato:boolean):Atoma[] {
    if(e.clase==="condicionado") {
      const salida:Atoma[]=[],pila=[e.condicion];
      while(pila.length){this.r.paso();const c=pila.pop()!;if(c.tipo==="y")pila.push(...c.partes);else salida.push(c);}
      return salida;
    }
    if(e.clase==="potencia") {
      const k=q(this.normal(e.exponente));
      if(k?.d===1n)return k.n<=0n?[condicion("noCero",e.base)]:[];
      if(k&&k.d%2n===0n)return [condicion(k.n>0n?"noNegativo":"positivo",e.base)];
      if(k)return k.n<0n?[condicion("noCero",e.base)]:[];
      return candidato?[condicion("positivo",e.base)]:[];
    }
    if(e.clase!=="aplicacion")return [];
    const [u,b]=e.args;
    switch(e.funcion) {
      case "log":return [condicion("positivo",u),condicion("positivo",b),condicion("noCero",resta(b,entero(1)))];
      case "sqrt":return [condicion("noNegativo",u)];
      case "asin":case "acos":return [condicion("acotado",u)];
      case "asec":case "acsc":return [condicion("noNegativo",mayorUno(u))];
      case "acosh":return [condicion("noNegativo",resta(u,entero(1)))];
      case "atanh":return [condicion("positivo",unoMenos(u))];
      case "acoth":return [condicion("positivo",mayorUno(u))];
      case "asech":return [condicion("positivo",u),condicion("noNegativo",resta(entero(1),u))];
      case "acsch":return [condicion("noCero",u)];
      case "tan":case "sec":return [condicion("noCero",f("cos",u))];
      case "cot":case "csc":return [condicion("noCero",f("sin",u))];
      case "csch":case "coth":return [condicion("noCero",u)];
      case "atan2":return candidato?[condicion("positivo",suma(e.args.map(sq)))]:[];
      case "nthRoot": {
        const k=q(this.normal(b));
        return [condicion("noCero",b),...(k?.d===1n&&k.n%2n!==0n
          ? k.n<0n?[condicion("noCero",u)]:[]
          : candidato?[condicion(k&&k.n>0n?"noNegativo":"positivo",u)]:[])];
      }
      case "potenciaReal": {
        const k=q(this.normal(b));
        if(k?.d===1n)return k.n<=0n?[condicion("noCero",u)]:[];
        if(k)return [condicion(k.n>0n?"noNegativo":"positivo",u)];
        return candidato?[condicion("positivo",u)]:[];
      }
      default:return [];
    }
  }
  /** Sufficient exact zero-at-origin theorem, not numerical evaluation. Every
   * accepted subtree is defined there. Unsupported functions stay opaque. */
  private anulaEnOrigen(e:Expresion,variable:string):boolean {
    this.r.paso();
    if(cero(e))return true;
    if(e.clase==="simbolo")return e.nombre===variable;
    if(e.clase==="suma")return e.sumandos.every(h=>this.anulaEnOrigen(h,variable));
    if(e.clase==="producto")return e.factores.every(h=>h.clase==="literal"||h.clase==="constante"||this.anulaEnOrigen(h,variable))&&
      e.factores.some(h=>this.anulaEnOrigen(h,variable));
    if(e.clase==="potencia") {const k=q(e.exponente);return k?.d===1n&&k.n>0n&&this.anulaEnOrigen(e.base,variable);}
    if(e.clase==="aplicacion"&&e.funcion==="sqrt")return this.anulaEnOrigen(e.args[0],variable);
    if(e.clase==="aplicacion"&&e.funcion==="nthRoot") {
      const k=q(e.args[1]);return k?.d===1n&&k.n>0n&&this.anulaEnOrigen(e.args[0],variable);
    }
    return false;
  }
  probar(c:Atoma,nivel=0):boolean {
    this.r.paso();if(nivel>this.r.p.profundidad)return false;
    // A previously validated, identical domain fact needs no algebraic
    // normalization of its unchanged logarithm/root arguments.
    if(this.hechos.some(h=>iguales(h.expr,c.expr)&&(h.tipo===c.tipo||h.tipo==="positivo"&&["noCero","noNegativo"].includes(c.tipo))))return true;
    if(c.tipo==="noCero"&&c.expr.clase==="producto"&&c.expr.factores.every(h=>this.probar(condicion("noCero",h),nivel+1)))return true;
    const e=this.normal(c.expr),v=q(e),rec=(tipo:Atoma["tipo"],expr:Expresion)=>this.probar(condicion(tipo,expr),nivel+1);
    if(this.hechos.some(h=>iguales(h.expr,e)&&(h.tipo===c.tipo||h.tipo==="positivo"&&["noCero","noNegativo"].includes(c.tipo))))return true;
    if(c.tipo==="positivo"&&this.hechos.some(h=>h.tipo==="noNegativo"&&iguales(h.expr,e))&&
      this.hechos.some(h=>h.tipo==="noCero"&&iguales(h.expr,e)))return true;
    if(v)return c.tipo==="positivo"?v.n>0n:c.tipo==="noNegativo"?v.n>=0n:c.tipo==="noCero"?v.n!==0n:v.n<=v.d&&v.n>=-v.d;
    // A necessary strict domain fact g(x)>0 (or g(x)!=0) excludes x=0
    // when exact interval evaluation at that singleton proves g(0)=0.
    // Both endpoints must be exactly zero; merely containing zero proves nothing.
    if(c.tipo==="noCero"&&e.clase==="simbolo"&&this.algebraPresentacion) {
      if(this.hechos.some(h=>["positivo","noCero"].includes(h.tipo)&&this.anulaEnOrigen(h.expr,e.nombre))) {
        this.r.reservar(1);this.hechos.push(condicion("noCero",e));return true;
      }
      for(const h of this.hechos)if(["positivo","noCero"].includes(h.tipo)&&contieneSimbolo(h.expr,e.nombre)&&
          simbolosDe(h.expr).every(s=>s===e.nombre)) {
        const valor=encerrarEnIntervaloReal({dominio:"real",expresion:h.expr,variable:e.nombre,
          intervalo:{inferior:{n:0n,d:1n},superior:{n:0n,d:1n}},bitsTrabajo:8},{recursos:this.r});
        if(valor.estado==="calculado"&&valor.valor.inferior.n===0n&&valor.valor.superior.n===0n) {
          this.r.reservar(1);this.hechos.push(condicion("noCero",e));return true;
        }
      }
    }
    if(c.tipo==="acotado")return rec("noNegativo",unoMenos(e));
    if(e.clase==="constante")return true;
    // Sign theorems for positive-base powers/roots precede optional enclosure
    // of constants: proving 948^(e^pi)>0 never needs to compute its magnitude.
    if(e.clase==="aplicacion"&&e.funcion==="potenciaReal"&&rec("positivo",e.args[0])&&this.dominio(e.args[1]))return true;
    if(e.clase==="aplicacion"&&e.funcion==="nthRoot") {
      const indice=q(this.normal(e.args[1]));
      if(indice?.d===1n&&indice.n!==0n&&rec("positivo",e.args[0]))return true;
    }
    if(this.algebraPresentacion&&!simbolosDe(e).length){
      try {
        const algebra=new AlgebraReal({uso:"presentar",variable:"x",supuestos:[]},this.r);
        const guardar=()=>{this.r.reservar(1);this.hechos.push(condicion(c.tipo,e));return true;};
        algebra.validar(e);
        if(algebra.definida(e)){
          if(c.tipo==="noCero"&&algebra.noCero(e)||["positivo","noNegativo"].includes(c.tipo)&&algebra.positivo(e))return guardar();
          // Exact algebra handles rational powers of positive constants before
          // a low working precision enclosure supplies a strict sign witness.
          const intervalo=encerrarEnIntervaloReal({dominio:"real",expresion:algebra.normal(e),variable:"__constante",
            intervalo:{inferior:{n:0n,d:1n},superior:{n:0n,d:1n}},bitsTrabajo:8},{recursos:this.r});
          if(intervalo.estado==="calculado"){
            const {inferior,superior}=intervalo.valor;
            if(c.tipo==="positivo"&&inferior.n>0n||c.tipo==="noNegativo"&&inferior.n>=0n||
                c.tipo==="noCero"&&(inferior.n>0n||superior.n<0n))return guardar();
          }
        }
      }catch(error){if(!(error instanceof FalloProveedor)||error.estado!=="no-soportado")throw error;}
    }
    if(e.clase==="producto") {
      if(e.factores.some(cero))return (c.tipo==="noNegativo")&&this.dominio(e);
      if(c.tipo==="noCero")return e.factores.every(h=>rec("noCero",h));
      if(c.tipo==="positivo")return e.factores.every(h=>rec("positivo",h));
      if(c.tipo==="noNegativo")return e.factores.every(h=>rec("noNegativo",h));
    }
    if(e.clase==="suma") {
      // Every named real constant in this kernel is strictly greater than one.
      // This closes, for example, the fixed logarithm-base condition e-1!=0.
      if(e.sumandos.length===2&&e.sumandos.some(h=>h.clase==="constante")&&e.sumandos.some(h=>{
        const k=q(h);return k!==null&&k.n>=-k.d;
      }))return true;
      // Normalization flattens sums. Preserve a known positive grouped
      // subsum: x+1>0 also proves x+1+(x²+1)²>0.
      for(const h of this.hechos)if(["positivo","noNegativo"].includes(h.tipo)&&h.expr.clase==="suma"&&h.expr.sumandos.length<e.sumandos.length) {
        const restantes=[...e.sumandos];let incluida=true;
        for(const t of h.expr.sumandos){this.r.paso();const i=restantes.findIndex(u=>iguales(u,t));if(i<0){incluida=false;break;}restantes.splice(i,1);}
        if(incluida&&restantes.every(t=>rec("noNegativo",t))&&
          (c.tipo==="noNegativo"||h.tipo==="positivo"||restantes.some(t=>rec("positivo",t))))return true;
      }
      if(c.tipo==="positivo"||c.tipo==="noCero")return e.sumandos.every(h=>rec("noNegativo",h))&&e.sumandos.some(h=>rec("positivo",h));
      if(c.tipo==="noNegativo")return e.sumandos.every(h=>rec("noNegativo",h));
    }
    if(e.clase==="potencia") {
      const k=q(e.exponente);
      if(c.tipo==="noCero")return rec("noCero",e.base);
      if(k?.d===1n&&k.n%2n===0n)return c.tipo==="noNegativo"||c.tipo==="positivo"&&rec("noCero",e.base);
      if(c.tipo==="positivo"||c.tipo==="noNegativo")return rec("positivo",e.base);
    }
    if(e.clase==="aplicacion") {
      const u=e.args[0];
      if(c.tipo==="noCero"&&["sin","cos"].includes(e.funcion)&&!simbolosDe(u).length)return this.constanteNoNula(e);
      if(["exp","cosh","sech"].includes(e.funcion))return true;
      if(c.tipo==="noNegativo"&&["sqrt","abs","hypot"].includes(e.funcion))return true;
      if(["cbrt","sinh","tanh","asinh","atan","expm1","abs","sign"].includes(e.funcion)&&c.tipo==="noCero")return rec("noCero",u);
      if(e.funcion==="sqrt"&&(c.tipo==="positivo"||c.tipo==="noCero"))return rec("positivo",u);
      if(e.funcion==="abs"&&c.tipo==="positivo")return rec("noCero",u);
      if(e.funcion==="log"&&c.tipo==="noCero")return rec("positivo",u)&&rec("noCero",resta(u,entero(1)));
      if(e.funcion==="nthRoot"&&c.tipo==="noCero")return rec("positivo",u);
      if(e.funcion==="nthRoot"&&["positivo","noNegativo"].includes(c.tipo)) {
        const indice=q(this.normal(e.args[1]));
        if(indice?.d===1n&&indice.n!==0n)return rec("positivo",u);
      }
      if(e.funcion==="potenciaReal")return this.dominio(e)&&rec(c.tipo==="noCero"?"noCero":"positivo",u);
      if(e.funcion==="hypot"&&(c.tipo==="positivo"||c.tipo==="noCero"))return e.args.some(h=>rec("noCero",h));
    }
    return false;
  }
  /** `tan(2)` existe porque el encierro garantizado de `cos(2)` deja fuera el cero; el de `cos(pi/2)` lo contiene y no prueba nada. */
  private constanteNoNula(e:Expresion):boolean {
    if(!this.dominio(e))return false;
    const valor=encerrarEnIntervaloReal({dominio:"real",expresion:e,variable:"__constante",
      intervalo:{inferior:{n:0n,d:1n},superior:{n:0n,d:1n}},bitsTrabajo:32},{recursos:this.r});
    return valor.estado==="calculado"&&(valor.valor.inferior.n>0n||valor.valor.superior.n<0n);
  }
  implica(condiciones:readonly Condicion[]):boolean {
    const pila=condiciones.map(c=>({c,nivel:1}));let n=0;
    while(pila.length){this.r.paso();const {c,nivel}=pila.pop()!;
      if(++n>this.r.p.nodos||nivel>this.r.p.profundidad)this.r.limite("condiciones implicadas");
      if(c.tipo==="y"){this.r.reservar(c.partes.length);for(const h of c.partes)pila.push({c:h,nivel:nivel+1});}
      else {
        if(!["positivo","noNegativo","noCero","acotado"].includes(c.tipo))throw new FalloProveedor("entrada-invalida","condición diferencial");
        this.validar(c.expr);if(!this.dominio(c.expr)||!this.probar(c))return false;
      }
    }
    return true;
  }
  dominio(e:Expresion):boolean {
    this.validar(e);let valida=true;
    this.visitar(e,h=>{if(!valida||this.originales.some(o=>iguales(o,h)))return;
      if(h.clase==="aplicacion"&&["gamma","factorial","min","max","mod","gcd","lcm"].includes(h.funcion)){valida=false;return;}
      if(!this.naturales(h,true).every(c=>this.probar(c)))valida=false;
    });return valida;
  }
  private raizReducida(e:Expresion):Expresion|undefined {
    this.r.paso();if(e.clase!=="aplicacion")return;
    const n=e.funcion==="cbrt"?{n:3n,d:1n}:e.funcion==="nthRoot"?q(this.normal(e.args[1])):null;
    if(!n||n.d!==1n||n.n<=0n||n.n%2n!==1n)return;
    const u=e.args[0];if(n.n===1n)return u;
    if(u.clase==="potencia") {const k=q(this.normal(u.exponente));if(k?.d===1n&&k.n===n.n)return u.base;}
  }
  private regular(e:Expresion,variable:string):void {
    this.r.paso();if(!contieneSimbolo(e,variable))return;
    // A guard restricts where the body is evaluated. Its derivative is not
    // part of the function's derivative, even when the guard has a corner.
    if(e.clase==="condicionado"){this.regular(e.cuerpo,variable);return;}
    const reducida=this.raizReducida(e);if(reducida){this.regular(reducida,variable);return;}
    for(const h of hijos(e))this.regular(h,variable);
    let requisitos:Atoma[]=[];
    if(e.clase==="potencia") {
      const k=q(this.normal(e.exponente));
      requisitos=k?.d===1n?k.n<=0n?[condicion("noCero",e.base)]:[]:
        [condicion(k&&k.d%2n===1n?"noCero":"positivo",e.base)];
    }
    if(e.clase==="aplicacion") {
      const [u,b]=e.args;
      switch(e.funcion) {
        case "sqrt":requisitos=[condicion("positivo",u)];break;
        case "cbrt":case "abs":case "sign":case "csch":case "coth":requisitos=[condicion("noCero",u)];break;
        case "asin":case "acos":case "atanh":requisitos=[condicion("positivo",unoMenos(u))];break;
        case "asec":case "acsc":case "acosh":requisitos=[condicion("positivo",mayorUno(u))];break;
        case "acoth":requisitos=[condicion("positivo",mayorUno(u))];break;
        case "asech":requisitos=[condicion("positivo",u),condicion("positivo",unoMenos(u))];break;
        case "acsch":requisitos=[condicion("noCero",u)];break;
        case "tan":case "sec":requisitos=[condicion("noCero",f("cos",u))];break;
        case "cot":case "csc":requisitos=[condicion("noCero",f("sin",u))];break;
        case "floor":case "ceil":case "fix":requisitos=[condicion("noCero",f("sin",producto([constante("pi"),u])))];break;
        case "round":requisitos=[condicion("noCero",f("cos",producto([constante("pi"),u])))];break;
        case "log":requisitos=this.naturales(e,true);break;
        case "atan2":requisitos=[condicion("noCero",u)];break;
        case "hypot":requisitos=[condicion("noCero",e)];break;
        case "nthRoot": {const k=q(this.normal(b));requisitos=[condicion(k?.d===1n&&k.n%2n!==0n?"noCero":"positivo",u),condicion("noCero",b)];break;}
        case "potenciaReal": {const k=q(this.normal(b));requisitos=k?.d===1n?k.n<=0n?[condicion("noCero",u)]:[]:[condicion("positivo",u)];break;}
      }
    }
    if(!requisitos.every(c=>this.probar(c)))throw new FalloProveedor("no-soportado","condición abierta diferencial ausente");
  }
  /** (value,tangent) propagation. Products accumulate pairs incrementally,
   * rather than generating one product per original factor as the generator. */
  private dual(e:Expresion,v:string):readonly [Expresion,Expresion] {
    this.r.paso();if(!contieneSimbolo(e,v))return [e,entero(0)];
    if(e.clase==="condicionado")return [e,this.dual(e.cuerpo,v)[1]];
    const reducida=this.raizReducida(e);if(reducida)return [e,this.dual(reducida,v)[1]];
    if(e.clase==="simbolo")return [e,entero(1)];
    if(e.clase==="suma")return [e,suma(e.sumandos.map(h=>this.dual(h,v)[1]))];
    if(e.clase==="producto") {
      let valor:Expresion=entero(1),tangente:Expresion=entero(0);
      for(const h of e.factores){const [b,db]=this.dual(h,v);this.r.reservar(8);
        tangente=suma([...(cero(tangente)?[]:[producto([tangente,b])]),...(cero(db)?[]:[producto([valor,db])])]);valor=producto([valor,b]);}
      return [e,tangente];
    }
    if(e.clase==="potencia") {
      const b=e.base,n=this.normal(e.exponente),db=this.dual(b,v)[1],dn=this.dual(n,v)[1],k=q(n);this.r.reservar(12);
      if(cero(dn)){if(k?.n===0n)return [e,entero(0)];if(k&&k.n===k.d)return [e,db];return [e,producto([n,potencia(b,this.normal(resta(n,entero(1)))),db])];}
      return [e,producto([e,suma([producto([dn,ln(b)]),...(cero(db)?[]:[cociente(producto([n,db]),b)])])])];
    }
    if(e.clase!=="aplicacion")throw new FalloProveedor("no-soportado","nodo dual");
    const a=e.args,d=a.map(h=>this.dual(h,v)[1]),[u,b]=a,[du,db]=d;this.r.reservar(8*a.length+12);
    if(e.funcion==="log") {
      if(b.clase==="constante"&&b.nombre==="e")return [e,cociente(du,u)];
      const terminos:Expresion[]=[];
      if(!cero(du))terminos.push(cociente(du,producto([u,ln(b)])));
      if(!cero(db))terminos.push(opuesto(cociente(producto([ln(u),db]),producto([b,sq(ln(b))]))));
      return [e,suma(terminos)];
    }
    if(e.funcion==="atan2")return [e,cociente(resta(producto([b,du]),producto([u,db])),suma(a.map(sq)))];
    if(e.funcion==="hypot")return [e,cociente(suma(a.map((h,i)=>producto([h,d[i]]))),e)];
    if(e.funcion==="nthRoot") {
      const terminos:Expresion[]=[];
      if(!cero(du))terminos.push(cociente(du,producto([u,b])));
      if(!cero(db))terminos.push(opuesto(cociente(producto([ln(u),db]),sq(b))));
      return [e,producto([e,suma(terminos)])];
    }
    if(e.funcion==="potenciaReal") {
      const k=q(this.normal(b));
      return [e,suma([...(cero(du)||k?.n===0n?[]:k&&k.n===k.d?[du]:[producto([b,potencia(u,resta(b,entero(1))),du])]),...(cero(db)?[]:[producto([e,ln(u),db])])])];
    }
    return [e,producto([pendiente(e.funcion,u),du])];
  }
  derivada(e:Expresion,variable:string,orden=1):Expresion {
    variableValida(variable);if(!Number.isSafeInteger(orden)||orden<1||orden>12)throw new FalloProveedor("entrada-invalida","orden diferencial");
    let actual=e;
    for(let i=0;i<orden;i++){this.validar(actual);this.regular(actual,variable);actual=this.normal(this.dual(actual,variable)[1]);}
    return actual;
  }
  igualdad(a:Expresion,b:Expresion,envoltura=false):boolean {
    // Keep the written rational power until the existing real-field algebra
    // has compared it. Canonical sqrt(x^3) otherwise hides x^(3/2)'s degree.
    if(this.algebraPresentacion&&!envoltura)try {
      const potencias=(e:Expresion):Expresion=>{
        this.r.paso();
        if(e.clase==="suma")return suma(e.sumandos.map(potencias));
        if(e.clase==="producto")return producto(e.factores.map(potencias));
        if(e.clase==="potencia")return potencia(potencias(e.base),potencias(e.exponente));
        if(e.clase!=="aplicacion")return e;
        const args=e.args.map(potencias);
        if(e.funcion==="sqrt"&&args[0].clase==="potencia"){
          const u=args[0],n=q(u.exponente);
          if(n?.d===1n&&this.probar(condicion("positivo",u.base)))
            return potencia(u.base,racional(this.r.racional(n.n,2n)));
        }
        return aplicacion(e.funcion,args);
      };
      const supuestos=this.hechos.flatMap(h=>h.expr.clase==="simbolo"&&["positivo","noCero"].includes(h.tipo)
        ?[{simbolo:h.expr.nombre,propiedad:h.tipo as "positivo"|"noCero"}]:[]);
      const algebra=new AlgebraReal({uso:"presentar",variable:"x",supuestos},this.r);
      algebra.validar(a);algebra.validar(b);
      if(algebra.equivalentes(potencias(a),potencias(b)))return true;
    }catch(error){if(!(error instanceof FalloProveedor)||error.estado!=="no-soportado")throw error;}
    if(!envoltura){a=this.normal(a);b=this.normal(b);}if(iguales(a,b))return true;
    const atomo=(e:Expresion):Expresion=>{
      if(envoltura&&!simbolosDe(e).length)e=this.normal(e);
      let i=this.atomos.findIndex(h=>iguales(h,e));if(i<0){this.r.reservar(1);i=this.atomos.length;this.atomos.push(e);}
      let nombre=`__prueba_diferencial_${i}`;while(this.nombres.has(nombre))nombre+="_";return simbolo(nombre);
    };
    if(envoltura) {
      for(const e of [a,b])this.visitar(e,h=>{if(h.clase==="simbolo")this.nombres.add(h.nombre);});
      const exterior=(e:Expresion):Expresion=>{
        this.r.paso();
        if(e.clase==="literal"||e.clase==="simbolo")return e;
        if(e.clase==="suma")return suma(e.sumandos.map(exterior));
        if(e.clase==="producto")return producto(e.factores.map(exterior));
        if(e.clase==="potencia") {
          const k=q(this.normal(e.exponente));
          if(k?.d===1n)return potencia(exterior(e.base),racional(k));
        }
        if(e.clase==="aplicacion"&&e.funcion==="nthRoot") {
          const indice=q(this.normal(e.args[1])),u=e.args[0];
          const p=u.clase==="potencia"?[u.base,u.exponente]:u.clase==="aplicacion"&&u.funcion==="potenciaReal"?u.args:null;
          if(p&&indice?.d===1n&&indice.n>0n&&this.probar(condicion("positivo",p[0])))
            return atomo(aplicacion("potenciaReal",[p[0],producto([p[1],racional(this.r.racional(1n,indice.n))]) ]));
        }
        // Function arguments and general powers remain opaque. Only the
        // positive-base root theorem above changes an atom's representation.
        return atomo(e);
      };
      return new AlgebraReal({uso:"presentar",variable:"x",supuestos:[]},this.r).equivalentes(exterior(a),exterior(b));
    }
    const reemplazar=(e:Expresion,inversos:boolean):Expresion=>{
      this.r.paso();if(e.clase==="literal"||e.clase==="simbolo")return e;
      if(e.clase==="suma")return suma(e.sumandos.map(h=>reemplazar(h,inversos)));
      if(e.clase==="producto")return producto(e.factores.map(h=>reemplazar(h,inversos)));
      // Principal and rational powers agree on a strictly positive base. This
      // local branch theorem permits conventional output only after its sign
      // hypothesis has been proved in the differential context.
      if(e.clase==="aplicacion"&&e.funcion==="potenciaReal"&&this.probar(condicion("positivo",e.args[0])))
        return reemplazar(potencia(e.args[0],e.args[1]),inversos);
      if(e.clase==="aplicacion"&&e.funcion==="log"&&iguales(e.args[0],e.args[1])&&
        this.probar(condicion("positivo",e.args[0]))&&this.probar(condicion("noCero",resta(e.args[0],entero(1)))))return entero(1);
      if(e.clase==="aplicacion"&&e.funcion==="nthRoot") {
        const n=q(this.normal(e.args[1]));
        if(n?.d===1n&&n.n!==0n&&(n.n%2n!==0n||this.probar(condicion("positivo",e.args[0]))))
          return reemplazar(potencia(e.args[0],racional(this.r.racional(1n,n.n))),inversos);
      }
      const k=e.clase==="potencia"?q(this.normal(e.exponente)):null;
      if(e.clase==="potencia") {
        const interior=e.base.clase==="potencia"?[e.base.base,e.base.exponente]:
          e.base.clase==="aplicacion"&&e.base.funcion==="potenciaReal"?e.base.args:null;
        // (a^u)^v=a^(uv) is used only after proving a>0. Negative bases and
        // their principal branches are deliberately excluded from this theorem.
        if(interior&&this.probar(condicion("positivo",interior[0])))
          return reemplazar(potencia(interior[0],this.normal(producto([interior[1],e.exponente]))),inversos);
      }
      if(this.algebraPresentacion&&e.clase==="aplicacion"&&e.funcion==="sqrt"&&e.args[0].clase==="potencia"){
        const u=e.args[0],n=q(u.exponente);
        if(n?.d===1n&&this.probar(condicion("positivo",u.base)))
          return reemplazar(potencia(u.base,racional(this.r.racional(n.n,2n))),inversos);
      }
      if(this.algebraPresentacion&&e.clase==="potencia"&&k?.d===2n&&this.probar(condicion("positivo",e.base))){
        const m=k.n/2n,resto=k.n%2n;
        return reemplazar(producto([potencia(e.base,entero(m)),potencia(f("sqrt",e.base),entero(resto))]),inversos);
      }
      if(e.clase==="potencia"&&e.base.clase==="aplicacion"&&e.base.funcion==="sqrt"&&k?.d===1n&&k.n%2n===0n)
        return reemplazar(potencia(e.base.args[0],entero(k.n/2n)),inversos);
      if(e.clase==="potencia"&&e.exponente.clase==="suma"&&this.probar(condicion("positivo",e.base))) {
        const desplazamiento=e.exponente.sumandos.find(h=>q(h)?.d===1n);
        if(desplazamiento) {
          const resto=suma(e.exponente.sumandos.filter(h=>h!==desplazamiento));
          return producto([reemplazar(potencia(e.base,resto),inversos),reemplazar(potencia(e.base,desplazamiento),inversos)]);
        }
      }
      if(e.clase==="potencia"&&k?.d===1n&&k.n<=BigInt(this.r.p.grado)&&k.n>=-BigInt(this.r.p.grado)) {
        const j=e.base.clase==="potencia"?q(e.base.exponente):null;
        if(inversos&&e.base.clase==="producto")return producto(e.base.factores.map(h=>reemplazar(potencia(h,e.exponente),true)));
        if(inversos&&e.base.clase==="potencia"&&j?.d===1n)return reemplazar(potencia(e.base.base,entero(this.r.multiplicarEnteros(j.n,k.n))),true);
        if(inversos&&k.n<0n)return potencia(atomo(potencia(e.base,entero(-1))),entero(-k.n));
        return potencia(reemplazar(e.base,inversos),e.exponente);
      }
      return atomo(e);
    };
    // Reserve every input symbol before assigning opaque atoms, so adversarial
    // user names cannot collide with the proof's temporary indeterminates.
    for(const e of [a,b])this.visitar(e,h=>{if(h.clase==="simbolo")this.nombres.add(h.nombre);});
    const algebra=new AlgebraReal({uso:"presentar",variable:"x",supuestos:[]},this.r);
    // Treat normalized inverse factors as independent atoms first. This proves
    // distributive identities without multiplying repeated common denominators
    // to ever larger powers. No inverse relation is assumed in this first pass.
    // A cleared Laurent sum needs the field relation x*x^-1=1, after the
    // separate domain proof. Independent inverse atoms cannot establish it.
    if(!envoltura&&algebra.equivalentes(reemplazar(a,true),reemplazar(b,true)))return true;
    const A=reemplazar(a,false),B=reemplazar(b,false);
    if(algebra.equivalentes(A,B))return true;
    const relaciones:{simbolo:Expresion;cuadrado:Expresion}[]=[];
    for(let i=0;i<this.atomos.length;i++) {
      this.r.paso();const h=this.atomos[i];
      if(h.clase==="aplicacion"&&h.funcion==="sqrt")relaciones.push({simbolo:atomo(h),cuadrado:reemplazar(h.args[0],false)});
    }
    return !!relaciones.length&&algebra.equivalentesCuadrados(A,B,relaciones);
  }
}
function variableValida(v:string):void {if(!v||v.length>1024)throw new FalloProveedor("entrada-invalida","variable diferencial");}
function variablesValidas(v:readonly string[]):void {if(!v.length||v.length>12||new Set(v).size!==v.length)throw new FalloProveedor("entrada-invalida","variables diferenciales");v.forEach(variableValida);}
function comprobar(opciones:OpcionesExactas,accion:(r:RecursosExactos)=>boolean):boolean {const r=conRecursos(opciones,p=>accion(p.r));return r.estado==="calculado"&&r.valor;}
/** Proves original definedness from the supplied conditions alone. Unlike the
 * differential verifier, it must not infer facts from an assumed-defined
 * original. This closes the separate obligation before a consumer can publish
 * a formula using only the displayed conditions. Sufficient, not maximal. */
export function verificarDominioDiferencialGeneral(e:Expresion,condiciones:readonly Condicion[],opciones:OpcionesExactas={}):boolean {
  return comprobar(opciones,r=>new Comprobador(r,[],condiciones).dominio(e));
}
/** Exact value equality and both original-domain implications, relative to the
 * explicitly supplied conditions. The caller must justify those conditions. */
export function verificarEquivalenciaReal(a:Expresion,b:Expresion,opciones:OpcionesExactas={},condiciones:readonly Condicion[]=[]):boolean {
  return comprobar(opciones,r=>{
    const memo:MemoEstructural={validadas:new WeakSet(),normales:new WeakMap()};
    const validar=new Comprobador(r,[],[],false,memo);validar.validar(a);validar.validar(b);
    const laurent=(e:Expresion,enSuma=false):boolean=>{
      r.paso();
      if(enSuma&&e.clase==="potencia"&&e.base.clase==="simbolo"){const k=q(normalizar(e.exponente));if(k&&k.n<0n)return true;}
      return hijos(e).some(h=>laurent(h,enSuma||e.clase==="suma"));
    };
    const envolturaLaurent=laurent(a)!==laurent(b);
    // A trusted structural identity already preserves both domains. In
    // particular grouping nonzero factors in one denominator needs no field
    // expansion, transcendental evaluation or repeated domain inference.
    if(!envolturaLaurent&&iguales(normalizarInversosDeProducto(a,()=>r.paso()),normalizarInversosDeProducto(b,()=>r.paso())))return true;
    const constantes=(e:Expresion):Expresion=>{
      r.paso();
      if(e.clase==="suma")return suma(e.sumandos.map(constantes));
      if(e.clase==="producto")return producto(e.factores.map(constantes));
      if(e.clase==="potencia")return potencia(constantes(e.base),constantes(e.exponente));
      if(e.clase!=="aplicacion")return e;
      const args=e.args.map(constantes),f=aplicacion(e.funcion,args);
      if(["sqrt","cbrt","nthRoot"].includes(e.funcion)&&args.every(h=>q(normalizar(h)))){
        const c=encerrarExpresionReal({dominio:"real",expresion:f,bitsAbsolutos:8},{recursos:r});
        if(c.estado==="calculado"&&r.comparar(c.valor.inferior,c.valor.superior)===0)return racional(c.valor.inferior);
      }
      return f;
    };
    a=constantes(a);b=constantes(b);
    const ida=new Comprobador(r,[a],condiciones,true,memo,!envolturaLaurent),vuelta=new Comprobador(r,[b],condiciones,true,memo,!envolturaLaurent);
    if(!ida.dominio(b)||!vuelta.dominio(a))return false;
    // log_b(u)=k is exact when positive rational b!=1 and b^k=u.
    // A bounded integer search supplies a theorem witness, never a float guess.
    const preparar=(e:Expresion):Expresion=>{
      r.paso();
      if(e.clase==="suma")return suma(e.sumandos.map(preparar));
      if(e.clase==="producto")return producto(e.factores.map(preparar));
      if(e.clase==="potencia")return potencia(preparar(e.base),preparar(e.exponente));
      if(e.clase!=="aplicacion")return e;
      const args=e.args.map(preparar);
      if(e.funcion==="log"&&args.length===2){
        const u=q(normalizar(args[0])),base=q(normalizar(args[1]));
        if(u&&base&&u.n>0n&&base.n>0n&&base.n!==base.d){
          let p=r.racional(1n);
          for(let k=0;k<=Math.min(r.p.grado,32);k++){
            if(r.comparar(p,u)===0)return entero(k);
            if(r.comparar(r.cociente(r.racional(1n),p),u)===0)return entero(-k);
            p=r.producto(p,base);
          }
        }
      }
      return aplicacion(e.funcion,args);
    };
    return ida.igualdad(preparar(a),preparar(b),envolturaLaurent);
  });
}
/** Necessary domain facts of e may discharge redundant output guards.
 * This proves only defined(e) => conditions, not definedness of e itself. */
export function verificarCondicionesDesdeDefinicionDiferencial(e:Expresion,condiciones:readonly Condicion[],opciones:OpcionesExactas={}):boolean {
  return comprobar(opciones,r=>new Comprobador(r,[e],[]).implica(condiciones));
}
/** Exact sufficient implication; no assumed-defined original is available. */
export function verificarImplicacionCondicionesDiferenciales(supuestos:readonly Condicion[],conclusiones:readonly Condicion[],opciones:OpcionesExactas={}):boolean {
  return comprobar(opciones,r=>new Comprobador(r,[],supuestos).implica(conclusiones));
}
export function verificarDerivadaGeneral(e:Expresion,variable:string,orden:number,v:DiferencialGeneral,opciones:OpcionesExactas={}):boolean {
  return comprobar(opciones,r=>{
    if(v.variable!==variable||v.orden!==orden||v.metodo!=="reglas-registro-cadena-producto"||!iguales(v.definida,e))return false;
    const c=new Comprobador(r,[e],v.condiciones),referencia=c.derivada(e,variable,orden);
    return c.dominio(v.derivada)&&c.igualdad(referencia,v.derivada);
  });
}
/** Independent primitive identity on the supplied real open conditions and
 * original integrand domain. This checks the primitive's own definedness and
 * derivative; it does not assert continuity/convergence of a definite integral. */
export function verificarPrimitivaRealGeneral(primitiva:Expresion,integrando:Expresion,variable:string,condiciones:readonly Condicion[]=[],opciones:OpcionesExactas={}):boolean {
  return comprobar(opciones,r=>{
    const c=new Comprobador(r,[integrando],condiciones,true);
    c.validar(primitiva);
    return c.dominio(primitiva)&&c.igualdad(c.derivada(primitiva,variable,1),integrando);
  });
}
function matriz(expresiones:readonly Expresion[],variables:readonly string[],v:DiferencialVectorial,hessiano:boolean,r:RecursosExactos):boolean {
  variablesValidas(variables);if(!expresiones.length||expresiones.length>12||hessiano&&expresiones.length!==1)return false;
  if(v.variables.length!==variables.length||!v.variables.every((x,i)=>x===variables[i])||v.definidas.length!==expresiones.length||!v.definidas.every((x,i)=>iguales(x,expresiones[i])))return false;
  const filas=hessiano?variables.length:expresiones.length;
  if(v.expresiones.length!==filas||v.expresiones.some(f=>f.length!==variables.length))return false;
  const c=new Comprobador(r,expresiones,v.condiciones);
  const bases=hessiano?variables.map(x=>c.derivada(expresiones[0],x)):expresiones;
  return bases.every((e,i)=>variables.every((x,j)=>{
    const d=c.derivada(e,x);return c.dominio(v.expresiones[i][j])&&c.igualdad(d,v.expresiones[i][j]);
  }));
}
export function verificarJacobianoGeneral(e:readonly Expresion[],variables:readonly string[],v:DiferencialVectorial,opciones:OpcionesExactas={}):boolean {return comprobar(opciones,r=>matriz(e,variables,v,false,r));}
export function verificarGradienteGeneral(e:Expresion,variables:readonly string[],v:DiferencialVectorial,opciones:OpcionesExactas={}):boolean {return verificarJacobianoGeneral([e],variables,v,opciones);}
export function verificarHessianoGeneral(e:Expresion,variables:readonly string[],v:DiferencialVectorial,opciones:OpcionesExactas={}):boolean {return comprobar(opciones,r=>matriz([e],variables,v,true,r));}
export function verificarDerivadaImplicitaGeneral(e:Expresion,x:string,y:string,orden:1|2,v:DiferencialImplicito,opciones:OpcionesExactas={}):boolean {
  return comprobar(opciones,r=>{
    variableValida(x);variableValida(y);
    if(x===y||![1,2].includes(orden)||v.independiente!==x||v.dependiente!==y||v.orden!==orden||v.alcance!=="rama-local-regular-de-F-igual-a-cero"||!iguales(v.ecuacion,e)||orden===1&&v.segunda!==undefined||orden===2&&!v.segunda)return false;
    const c=new Comprobador(r,[e],v.condiciones),fx=c.derivada(e,x),fy=c.derivada(e,y);
    if(!c.probar(condicion("noCero",fy))||!c.dominio(v.primera)||!c.igualdad(suma([fx,producto([fy,v.primera])]),entero(0)))return false;
    if(orden===1)return true;
    const fxx=c.derivada(fx,x),fxy=c.derivada(fx,y),fyy=c.derivada(fy,y);
    return c.dominio(v.segunda!)&&c.igualdad(suma([fxx,producto([entero(2),fxy,v.primera]),producto([fyy,sq(v.primera)]),producto([fy,v.segunda!])]),entero(0));
  });
}
