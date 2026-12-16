// Typed consumer of the OWN scalar parser/AST. No MathJS nodes, host, numeric
// recognizer or second arithmetic engine. Vector components use CAS constructors;
// exact folding and binary64 projection remain separate existing services.
import {
  leerEntradaSimbolica, evaluarConstanteRacionalTexto, LIMITES_CONSTANTE_TEXTO, expresionExactaTexto,
  expresionExactaLatex, ErrorPresentacion, compilarRealRapido, ejecutarConRecursos,
  producto, suma, racional, entero, verificarEquivalenciaReal, recorrer, racionales,
  resolverLinealExacto, verificarLinealExacto,
  type Expresion, type OpcionesExactas, type ResultadoLinealExacto,
} from "../CAS/api";
import { NOMBRE_VECTOR, desnudarFlecha } from "./nombresVector";
import { separarPar } from "./parVector";
import { productoEscalarRacional2D } from "./aritmeticaVector";
import type { Par, Genero } from "./bloqueVector";
import { plazoSeguridad } from "../CAS/api";
type Q = racionales.Racional;
type Componentes = readonly [Expresion, Expresion];

export type ExpresionVectorial =
  | { readonly tipo: "referencia"; readonly nombre: string }
  | { readonly tipo: "suma"; readonly terminos: readonly ExpresionVectorial[] }
  | { readonly tipo: "escala"; readonly coeficiente: Q; readonly vector: ExpresionVectorial }
  | { readonly tipo: "proyeccion"; readonly componente: "paralela" | "perpendicular";
      readonly vector: ExpresionVectorial; readonly sobre: ExpresionVectorial };
export interface DefinicionVectorial {
  readonly indice: number;
  readonly nombre: string;
  readonly genero: Genero;
  readonly par?: Par;
  readonly expresion?: string;
}
export interface ConsultaVectorial { readonly indice: number; readonly texto: string; readonly nombre?: string }
export interface OperacionVectorial {
  readonly arbol: ExpresionVectorial;
  readonly par: Par;
}
/** Relative coordinates carry their ordered frame. They are not world vectors
 * and deliberately cannot appear in ExpresionVectorial or its reference cache. */
export interface CoordenadasVectoriales {
  readonly vector: ExpresionVectorial;
  readonly base: readonly [ExpresionVectorial, ExpresionVectorial];
  readonly par: Par;
  readonly resolucion: Extract<ResultadoLinealExacto, { estado: "demostrada"; particular: unknown }> & { readonly tipo: "unica" };
}
export interface IncidenciaVectorial {
  /** Index in the existing nonempty-line entry order; no UI text is injected. */
  readonly indice: number;
  readonly motivo: "ciclo" | "nombre-ambiguo" | "referencia-no-resuelta" | "tipo-invalido" |
    "no-soportado" | "presupuesto" | "cancelado" | "entrada-invalida" | "fuera-de-dominio" |
    "base-dependiente" | "verificacion-fallida";
}
export const LIMITES_OPERACIONES_VECTOR = Object.freeze({
  lineas: 128, caracteres: 2048, referencias: 32,
  operaciones: 24000, celdas: 24000, nodos: 512, profundidad: 32,
  grado: 32, bits: 4096, milisegundos: plazoSeguridad(24),
});
class RechazoVector extends Error {
  constructor(readonly motivo: IncidenciaVectorial["motivo"]) { super(motivo); }
}
const rechazar = (motivo: IncidenciaVectorial["motivo"]): never => { throw new RechazoVector(motivo); };
interface VectorLeido { readonly arbol: ExpresionVectorial; readonly componentes: Componentes }
type Tipado = { readonly tipo: "escalar"; readonly valor: Expresion } | { readonly tipo: "vector"; readonly valor: VectorLeido };
const PREFIJO = "LMATHVECTORREF";
const PREFIJO_NOMBRE = new RegExp(NOMBRE_VECTOR.source.replace(/\$$/, ""));
const LLAMADA_COORDENADAS = /^\s*(?:coords|\\operatorname\s*\{coords\})\s*(?=(?:\\left\s*)?\()/;

/** Replace only declared references by opaque symbols for the SAME scalar
 * parser. Numeric lexemes are copied whole, so the vector e cannot capture a
 * scientific exponent. Unknown names are never split into known vector names. */
function leerOperacion(texto: string, nombres: ReadonlyMap<string, readonly DefinicionVectorial[]>):
  { expresion: Expresion; referencias: ReadonlyMap<string, string> } | null {
  const referencias = new Map<string, string>();
  let prefijo=PREFIJO;
  while(texto.includes(prefijo))prefijo+="Q";
  const marca = (nombre: string): string => {
    // Alphabetic TeX command names avoid accidental command/digit splitting.
    let n = referencias.size, id = "";
    do { id = String.fromCharCode(65+n%26)+id; n=Math.floor(n/26)-1; } while(n>=0);
    const clave=prefijo+id;referencias.set(clave,nombre);return `\\${clave} `;
  };
  let out="", i=0;
  while(i<texto.length) {
    const tail=texto.slice(i);
    const numero=/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(tail);
    if(numero){out+=numero[0];i+=numero[0].length;continue;}
    if(texto[i]==="\\") {
      const cmd=/^\\[A-Za-z]+/.exec(tail);
      if(cmd&&(cmd[0]==="\\vec"||cmd[0]==="\\overrightarrow")) {
        let j=i+cmd[0].length;while(/\s/.test(texto[j]??"")&&j<texto.length)j++;
        if(texto[j]!=="{")return null;
        const inicio=j;let nivel=0;
        do {if(texto[j]==="{")nivel++;else if(texto[j]==="}")nivel--;j++;}while(j<texto.length&&nivel>0);
        if(nivel!==0)return null;
        const nombre=desnudarFlecha(cmd[0]+texto.slice(inicio,j));
        if(!NOMBRE_VECTOR.test(nombre))return null;
        out+=marca(nombre);i=j;continue;
      }
      if(cmd){out+=cmd[0];i+=cmd[0].length;continue;}
      // Keep escaped punctuation intact; it is notation, not a bare name.
      out+=texto.slice(i,i+2);i+=2;continue;
    }
    const nombre=PREFIJO_NOMBRE.exec(tail);
    if(nombre){
      const next=texto[i+nombre[0].length]??"";
      if(/[A-Za-z0-9_']/.test(next))return null;
      out+=nombres.has(nombre[0])?marca(nombre[0]):nombre[0];i+=nombre[0].length;continue;
    }
    out+=texto[i++];
  }
  const leida=leerEntradaSimbolica(out,"lmath");
  return leida?{expresion:leida.expresion,referencias}:null;
}

export function resolverOperacionesVectoriales(definiciones: readonly DefinicionVectorial[], consultas: readonly ConsultaVectorial[],
  opciones: OpcionesExactas = {}): { readonly operaciones: ReadonlyMap<number, OperacionVectorial>;
    readonly coordenadas: ReadonlyMap<number, CoordenadasVectoriales>; readonly incidencias: readonly IncidenciaVectorial[] } {
  const operaciones=new Map<number,OperacionVectorial>(),coordenadas=new Map<number,CoordenadasVectoriales>(),incidencias:IncidenciaVectorial[]=[];
  if(!consultas.length)return{operaciones,coordenadas,incidencias};
  const pendientes=new Set(consultas.map(c=>c.indice));
  const resultado=ejecutarConRecursos(opciones,padre=>ejecutarConRecursos({recursos:padre,presupuesto:LIMITES_OPERACIONES_VECTOR},r=>{
    if(new Set([...definiciones,...consultas].map(d=>d.indice)).size>LIMITES_OPERACIONES_VECTOR.lineas)r.limite("líneas vectoriales");
    const nombres=new Map<string,DefinicionVectorial[]>();
    for(const d of definiciones){r.paso();const ds=nombres.get(d.nombre)??[];ds.push(d);nombres.set(d.nombre,ds);}
    const cache=new Map<number,VectorLeido>(),visitando=new Set<number>();
    const contar=(e:Expresion):number=>{let n=0;recorrer(e,h=>{r.paso();if(++n>r.p.nodos)r.limite("nodos vectoriales");
      if(h.clase==="rama"||h.clase==="familia")rechazar("no-soportado");});return n;};
    const scalar=(e:Expresion):Q=>{
      const q=evaluarConstanteRacionalTexto(expresionExactaTexto(e),{recursos:r});r.paso(0);
      if(q.estado!=="calculado")return rechazar("no-soportado");
      return q.valor;
    };
    const componente=(e:Expresion):Q=>e.clase==="literal"&&e.numero.clase==="racional"
      ?r.entrada(e.numero.valor):scalar(e);
    const racionalesDe=(v:VectorLeido):readonly [Q,Q]=>[componente(v.componentes[0]),componente(v.componentes[1])];
    const preparar=(componentes:Componentes):{par:Par;componentes:Componentes}=>{
      const textos:string[]=[],exprs:Expresion[]=[],qs:(Q|null)[]=[],valores:(number|null)[]=[];
      for(const e of componentes){
        contar(e);let expr=e,texto=expresionExactaTexto(e),q:Q|null=null;
        // Long supported expressions may remain symbolic; do not poison the
        // shared session by asking the rational adapter to read past its limit.
        if(texto.length<=LIMITES_CONSTANTE_TEXTO.caracteres){const exacta=evaluarConstanteRacionalTexto(texto,{recursos:r});r.paso(0);if(exacta.estado==="calculado")q=exacta.valor;}
        if(q){expr=racional(q);texto=racionales.aTexto(q);}
        expresionExactaLatex(expr); // Admission includes the actual displayed form.
        const fn=q?null:compilarRealRapido(texto,[],"finito"),valor=q?racionales.aNumero(q):fn?.();
        // A rounded zero may be exp(-1000), not the zero vector. Only the
        // existing exact identity/domain checker can promote an unknown zero.
        if(!q&&valor===0){
          if(verificarEquivalenciaReal(expr,entero(0),{recursos:r})){
            q=r.racional(0n);expr=racional(q);texto="0";
          }
          r.paso(0);
        }
        const proyectable=typeof valor==="number"&&Number.isFinite(valor)&&!(valor===0&&(!q||q.n!==0n));
        textos.push(texto);exprs.push(expr);qs.push(q);valores.push(proyectable?valor!:null);
      }
      const propias=[exprs[0],exprs[1]] as const;
      return{componentes:propias,par:{x:textos[0],y:textos[1],componentesPropias:propias,
        racionalesExactas:qs[0]&&qs[1]?[qs[0],qs[1]]:undefined,
        procedenciaAproximada:!(qs[0]&&qs[1]),valor:valores[0]!==null&&valores[1]!==null?[valores[0],valores[1]]:null}};
    };
    const escalar=(q:Q,v:VectorLeido):VectorLeido=>{
      for(const e of v.componentes)if(contar(e)+2>r.p.nodos)r.limite("producto vectorial escalar");
      const arbol:ExpresionVectorial=v.arbol.tipo==="escala"
        ?{tipo:"escala",coeficiente:r.producto(q,v.arbol.coeficiente),vector:v.arbol.vector}
        :{tipo:"escala",coeficiente:q,vector:v.arbol};
      r.reservar(4);return{arbol,componentes:[producto([racional(q),v.componentes[0]]),producto([racional(q),v.componentes[1]])]};
    };
    const sumar=(vs:readonly VectorLeido[]):VectorLeido=>{
      for(const k of [0,1] as const)if(vs.reduce((n,v)=>n+contar(v.componentes[k]),1)>r.p.nodos)r.limite("suma vectorial");
      r.reservar(vs.length*2);return{arbol:{tipo:"suma",terminos:vs.map(v=>v.arbol)},componentes:[suma(vs.map(v=>v.componentes[0])),suma(vs.map(v=>v.componentes[1]))]};
    };
    const resolverNombre=(nombre:string):VectorLeido=>{
      r.paso();const ds=nombres.get(nombre);if(!ds)return rechazar("referencia-no-resuelta");
      if(ds.length!==1)return rechazar("nombre-ambiguo");const d=ds[0];
      if(d.genero!=="vector")return rechazar("tipo-invalido");
      const v=resolverDefinicion(d);return{arbol:{tipo:"referencia",nombre},componentes:v.componentes};
    };
    const leer=(texto:string,nivel=0):VectorLeido=>{
      r.paso();if(texto.length>LIMITES_OPERACIONES_VECTOR.caracteres)r.limite("caracteres vectoriales");
      if(nivel>=r.p.profundidad)r.limite("anidamiento de operaciones vectoriales");
      if(LLAMADA_COORDENADAS.test(texto))return rechazar("tipo-invalido");
      // These are typed vector calls, not new scalar catalogue functions. The
      // existing pair splitter handles their two arguments; scalar expressions
      // and references inside each argument still use the same own reader.
      const llamada=/^\s*(?:(proj|perp)|\\operatorname\s*\{(proj|perp)\})\s*(?=(?:\\left\s*)?\()/.exec(texto);
      if(llamada){
        const args=separarPar(texto.slice(llamada[0].length));
        if(!args)return rechazar("no-soportado");
        const a=leer(args[0],nivel+1),b=leer(args[1],nivel+1);
        const u=racionalesDe(a),v=racionalesDe(b);
        const norma=productoEscalarRacional2D(v,v,r);
        if(norma.n===0n)return rechazar("fuera-de-dominio");
        const coeficiente=r.cociente(productoEscalarRacional2D(u,v,r),norma);
        const paralelo=[r.producto(coeficiente,v[0]),r.producto(coeficiente,v[1])] as const;
        const perpendicular=(llamada[1]??llamada[2])==="perp";
        const valores=perpendicular
          ?u.map((q,i)=>r.suma(q,r.producto(r.racional(-1n),paralelo[i]))) : paralelo;
        r.reservar(4);
        return{arbol:{tipo:"proyeccion",componente:perpendicular?"perpendicular":"paralela",vector:a.arbol,sobre:b.arbol},
          componentes:[racional(valores[0]),racional(valores[1])]};
      }
      const leida=leerOperacion(texto,nombres);if(!leida)return rechazar("no-soportado");
      contar(leida.expresion);
      const contieneRef=(e:Expresion):boolean=>{let hay=false;recorrer(e,h=>{r.paso();if(h.clase==="simbolo"&&leida.referencias.has(h.nombre))hay=true;});return hay;};
      const visitar=(e:Expresion):Tipado=>{
        r.paso();
        if(e.clase==="simbolo"&&leida.referencias.has(e.nombre))return{tipo:"vector",valor:resolverNombre(leida.referencias.get(e.nombre)!)};
        if(!contieneRef(e))return{tipo:"escalar",valor:racional(scalar(e))};
        if(e.clase==="suma"){
          const vs=e.sumandos.map(visitar);if(vs.some(v=>v.tipo!=="vector"))return rechazar("tipo-invalido");
          return{tipo:"vector",valor:sumar(vs.map(v=>(v as Extract<Tipado,{tipo:"vector"}>).valor))};
        }
        if(e.clase==="producto"){
          const hs=e.factores.map(visitar),vs=hs.filter((h):h is Extract<Tipado,{tipo:"vector"}>=>h.tipo==="vector");
          if(vs.length!==1)return rechazar("tipo-invalido");
          const ss=hs.filter((h):h is Extract<Tipado,{tipo:"escalar"}>=>h.tipo==="escalar");
          const q=scalar(producto(ss.map(s=>s.valor)));return{tipo:"vector",valor:escalar(q,vs[0].valor)};
        }
        return rechazar("tipo-invalido"); // No powers/functions/products of vectors.
      };
      const v=visitar(leida.expresion);return v.tipo==="vector"?v.valor:rechazar("tipo-invalido");
    };
    const resolverDefinicion=(d:DefinicionVectorial):VectorLeido=>{
      r.paso();const previa=cache.get(d.indice);if(previa)return previa;
      if(visitando.has(d.indice))return rechazar("ciclo");
      if(visitando.size>=LIMITES_OPERACIONES_VECTOR.referencias)r.limite("profundidad de referencias");
      visitando.add(d.indice);
      try{
        let v:VectorLeido;
        if(d.par){
          if(d.par.procedenciaAproximada)return rechazar("no-soportado");
          const a=leerEntradaSimbolica(d.par.x,"lmath"),b=leerEntradaSimbolica(d.par.y,"lmath");
          if(!a||!b)return rechazar("no-soportado");
          v={arbol:{tipo:"referencia",nombre:d.nombre},componentes:[a.expresion,b.expresion]};
        }else v=leer(d.expresion??"");
        const p=preparar(v.componentes);const valor={arbol:v.arbol,componentes:p.componentes};cache.set(d.indice,valor);return valor;
      }finally{visitando.delete(d.indice);}
    };
    for(const c of consultas){
      r.paso();
      try{
        let definicion:DefinicionVectorial|undefined;
        if(c.nombre){const ds=nombres.get(c.nombre);if(!ds||ds.length!==1)throw new RechazoVector("nombre-ambiguo");
          definicion=ds[0];if(definicion.genero!=="vector")rechazar("tipo-invalido");}
        const llamada=LLAMADA_COORDENADAS.exec(c.texto);
        if(llamada){
          if(c.texto.length>LIMITES_OPERACIONES_VECTOR.caracteres)r.limite("caracteres vectoriales");
          const args=separarPar(c.texto.slice(llamada[0].length)),base=args&&separarPar(args[1]);
          if(!args||!base)return rechazar("no-soportado");
          const u=leer(args[0],1),v=leer(base[0],1),w=leer(base[1],1);
          const U=racionalesDe(u),V=racionalesDe(v),W=racionalesDe(w);
          // Basis vectors are columns, in the explicitly written order. Use
          // the existing solver AND independent certificate verifier, never a
          // floating determinant or a second inversion implementation.
          const A=[[V[0],W[0]],[V[1],W[1]]],sol=resolverLinealExacto(A,U,{recursos:r});r.paso(0);
          if(sol.estado!=="demostrada")return rechazar(sol.estado);
          if(!verificarLinealExacto(A,U,sol,{recursos:r})){r.paso(0);rechazar("verificacion-fallida");}
          r.paso(0);
          if(sol.tipo!=="unica"||sol.rango!==2)return rechazar("base-dependiente");
          // The verified solver already proves these rationals, even when the
          // displayed text exceeds the constant adapter's character limit.
          const qs=[sol.particular[0],sol.particular[1]] as const;
          const p=preparar([racional(qs[0]),racional(qs[1])]);
          coordenadas.set(c.indice,{vector:u.arbol,base:[v.arbol,w.arbol],
            par:{...p.par,racionalesExactas:qs,procedenciaAproximada:false},resolucion:{...sol,tipo:"unica"}});
        }else{
          const v=definicion?resolverDefinicion(definicion):leer(c.texto);
          const p=preparar(v.componentes);operaciones.set(c.indice,{arbol:v.arbol,par:p.par});
        }
      }catch(e){
        if(e instanceof RechazoVector)incidencias.push({indice:c.indice,motivo:e.motivo});
        else if(e instanceof ErrorPresentacion)incidencias.push({indice:c.indice,motivo:e.motivo==="presupuesto"?"presupuesto":"no-soportado"});
        else throw e;
      }
      pendientes.delete(c.indice);
    }
  }));
  const estado=resultado.estado!=="calculado"?resultado:resultado.valor;
  if(estado.estado!=="calculado")for(const indice of pendientes)incidencias.push({indice,motivo:estado.estado});
  return{operaciones,coordenadas,incidencias};
}
