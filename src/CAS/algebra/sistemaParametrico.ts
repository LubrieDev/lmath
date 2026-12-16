import type {Polinomio} from "../../math/polinomio";
import {UNO} from "../../math/racional";
import type {Algebraico} from "../numeros/algebraico";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {verificarProveedorExacto} from "../transformar/exactos/verificar";
import {FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
import {FuncionesRacionalesExactas,type FuncionRacionalExacta} from "./funcionesRacionales";
import {resolverLinealAlgebraico,verificarLinealAlgebraico,type MatrizCampoAlgebraico,type LinealAlgebraicoExacto} from "./linealAlgebraica";

type MatrizRacionalParametro=readonly (readonly FuncionRacionalExacta[])[];
export interface PeticionSistemaParametrico {
  readonly parametro:string;
  readonly variables:readonly string[];
  /** Coeficientes polinómicos totales en un único parámetro real. */
  readonly matriz:MatrizCampoAlgebraico;
  readonly independientes:readonly Polinomio[];
}
export interface CertificadoLinealParametro {
  readonly reducida:MatrizRacionalParametro;
  readonly transformacion:MatrizRacionalParametro;
  readonly inversaTransformacion:MatrizRacionalParametro;
  readonly pivotes:readonly number[];
}
export type RamaLinealParametro={readonly rango:number;readonly certificado:CertificadoLinealParametro} & (
  | {readonly tipo:"unica"|"familia";readonly particular:readonly FuncionRacionalExacta[];readonly baseNucleo:readonly (readonly FuncionRacionalExacta[])[]}
  | {readonly tipo:"incompatible"}
);
export interface SistemaParametricoExacto {
  readonly parametro:string;readonly variables:readonly string[];
  /** La rama genérica exige critico(p)!=0. Las excepciones cubren todos sus ceros reales. */
  readonly critico:Polinomio;readonly generica:RamaLinealParametro;
  readonly excepciones:readonly {readonly parametro:Algebraico;readonly solucion:LinealAlgebraicoExacto}[];
  readonly alcance:"todos-los-parametros-reales-del-sistema-lineal";
}
function entrada(s:PeticionSistemaParametrico,c:FuncionesRacionalesExactas):{a:Polinomio[][];b:Polinomio[];t:FuncionRacionalExacta[][]} {
  const m=s.matriz.length,n=s.variables.length;
  if(!m||!n||s.independientes.length!==m||s.matriz.some(f=>f.length!==n)||
    new Set([s.parametro,...s.variables]).size!==n+1||![s.parametro,...s.variables].every(v=>/^[A-Za-z]$/.test(v)&&v!=="e"))throw new FalloProveedor("entrada-invalida","sistema paramétrico irregular o símbolos ambiguos");
  if(m>12||n>12)throw new FalloProveedor("no-soportado","sistema paramétrico de dimensión mayor que 12");
  c.p.r.reservar(m*(n+1));const a=s.matriz.map(f=>f.map(q=>c.p.entrada(q))),b=s.independientes.map(q=>c.p.entrada(q));
  return {a,b,t:a.map((f,i)=>[...f,b[i]].map(numerador=>({numerador,denominador:[UNO]})))};
}
function identidad(n:number,c:FuncionesRacionalesExactas):FuncionRacionalExacta[][] {
  c.p.r.reservar(n*n);return Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>({numerador:i===j?[UNO]:[],denominador:[UNO]})));
}
function matriz(a:MatrizRacionalParametro,m:number,n:number,c:FuncionesRacionalesExactas,critico:Polinomio):FuncionRacionalExacta[][] {
  if(a.length!==m||a.some(f=>f.length!==n))throw new FalloProveedor("entrada-invalida","certificado paramétrico irregular");
  c.p.r.reservar(m*n);
  return a.map(f=>f.map(v=>{
    // Comprobar también el denominador entregado antes de normalizarlo.
    const d=c.p.entrada(v.denominador);
    if(!d.length||c.p.dividir(critico,c.p.libre(d)).resto.length)throw new FalloProveedor("entrada-invalida","denominador fuera de los casos excepcionales");
    return c.entrada(v);
  }));
}
/** Gauss sobre Q(p), seguido de especialización exacta en cada cero real de
 * los pivotes. Una cancelación racional nunca borra una excepción. */
export function resolverSistemaParametrico(s:PeticionSistemaParametrico,opciones:OpcionesExactas={}):ResultadoExacto<SistemaParametricoExacto> {
  return conRecursos(opciones,p=>{
    const c=new FuncionesRacionalesExactas(p),{a,b,t}=entrada(s,c),m=t.length,n=s.variables.length,
      e=identidad(m,c),inv=identidad(m,c),pivotes:number[]=[];
    let critico:Polinomio=[UNO],fila=0;
    const excluir=(q:Polinomio):void=>{if(q.length>1){const f=p.libre(q);critico=p.monico(p.producto(critico,p.exacta(f,p.mcd(critico,f))));}};
    for(let col=0;col<n&&fila<m;col++) {
      p.r.paso();const k=t.findIndex((f,i)=>i>=fila&&!c.cero(f[col]));if(k<0)continue;
      [t[fila],t[k]]=[t[k],t[fila]];[e[fila],e[k]]=[e[k],e[fila]];
      for(const f of inv)[f[fila],f[k]]=[f[k],f[fila]];
      const pivot=t[fila][col],inverso=c.inverso(pivot);excluir(pivot.numerador);
      for(let j=0;j<=n;j++)t[fila][j]=c.producto(t[fila][j],inverso);
      for(let j=0;j<m;j++){e[fila][j]=c.producto(e[fila][j],inverso);inv[j][fila]=c.producto(inv[j][fila],pivot);}
      for(let i=0;i<m;i++) {
        if(i===fila||c.cero(t[i][col]))continue;const q=t[i][col];
        for(let j=0;j<=n;j++)t[i][j]=c.resta(t[i][j],c.producto(q,t[fila][j]));
        for(let j=0;j<m;j++)e[i][j]=c.resta(e[i][j],c.producto(q,e[fila][j]));
        for(let j=0;j<m;j++)inv[j][fila]=c.suma(inv[j][fila],c.producto(q,inv[j][i]));
      }
      pivotes.push(col);fila++;
    }
    for(const M of [t,e,inv])for(const f of M)for(const q of f)excluir(q.denominador);
    const certificado={reducida:t,transformacion:e,inversaTransformacion:inv,pivotes},comun={rango:fila,certificado};
    let generica:RamaLinealParametro;
    const contradicciones=t.filter(f=>f.slice(0,n).every(q=>c.cero(q))&&!c.cero(f[n]));
    if(contradicciones.length){for(const f of contradicciones)excluir(f[n].numerador);generica={...comun,tipo:"incompatible"};}
    else {
      p.r.reservar(n);const particular=Array.from({length:n},()=>c.polinomio([])),baseNucleo:FuncionRacionalExacta[][]=[];
      pivotes.forEach((j,i)=>{particular[j]=t[i][n];});
      for(let j=0;j<n;j++){if(pivotes.includes(j))continue;p.r.reservar(n);const v=Array.from({length:n},()=>c.polinomio([]));v[j]=c.polinomio([UNO]);pivotes.forEach((col,i)=>{v[col]=c.negado(t[i][j]);});baseNucleo.push(v);}
      generica={...comun,tipo:baseNucleo.length?"familia":"unica",particular,baseNucleo};
    }
    const excepciones=p.raices(critico).map(parametro=>{
      const r=resolverLinealAlgebraico(parametro,a,b,{recursos:p.r});if(r.estado!=="calculado")throw new FalloProveedor(r.estado,r.motivo);
      return {parametro,solucion:r.valor};
    });
    return {parametro:s.parametro,variables:[...s.variables],critico,generica,excepciones,alcance:"todos-los-parametros-reales-del-sistema-lineal"};
  });
}
/** Verifica identidades racionales E*E^-1=I y E*[A|b]=R, rango y base
 * completa en la rama genérica; Sturm y certificados especializados cubren
 * cada excepción. No ejecuta de nuevo la eliminación paramétrica. */
export function verificarSistemaParametrico(s:PeticionSistemaParametrico,v:SistemaParametricoExacto,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>{
    const c=new FuncionesRacionalesExactas(p),{a,b,t:A}=entrada(s,c),m=A.length,n=s.variables.length,critico=p.entrada(v.critico),g=v.generica,{pivotes}=g.certificado;
    if(v.alcance!=="todos-los-parametros-reales-del-sistema-lineal"||v.parametro!==s.parametro||v.variables.length!==n||v.variables.some((q,i)=>q!==s.variables[i])||!critico.length||!p.iguales(critico,p.libre(critico)))return false;
    if(verificarProveedorExacto({operacion:"raices",polinomio:critico},{operacion:"raices",raices:v.excepciones.map(e=>e.parametro)},{recursos:p.r}).estado!=="demostrada")return false;
    if(g.rango!==pivotes.length||pivotes.length>Math.min(m,n)||pivotes.some((j,i)=>!Number.isSafeInteger(j)||j<0||j>=n||(i>0&&j<=pivotes[i-1])))return false;
    const t=matriz(g.certificado.reducida,m,n+1,c,critico),e=matriz(g.certificado.transformacion,m,m,c,critico),inv=matriz(g.certificado.inversaTransformacion,m,m,c,critico);
    const producto=(a:FuncionRacionalExacta[][],b:FuncionRacionalExacta[][],i:number,j:number):FuncionRacionalExacta=>a[i].reduce((s,q,k)=>c.suma(s,c.producto(q,b[k][j])),c.polinomio([]));
    for(let i=0;i<m;i++){for(let j=0;j<m;j++)if(!c.iguales(producto(e,inv,i,j),c.polinomio(i===j?[UNO]:[])))return false;for(let j=0;j<=n;j++)if(!c.iguales(producto(e,A,i,j),t[i][j]))return false;}
    for(let i=0;i<pivotes.length;i++){const col=pivotes[i];if(t[i].slice(0,col).some(q=>!c.cero(q)))return false;for(let j=0;j<m;j++)if(!c.iguales(t[j][col],c.polinomio(i===j?[UNO]:[])))return false;}
    if(t.slice(pivotes.length).some(f=>f.slice(0,n).some(q=>!c.cero(q))))return false;
    const contradicciones=t.filter(f=>f.slice(0,n).every(q=>c.cero(q))&&!c.cero(f[n]));
    if(g.tipo==="incompatible") {
      if(!contradicciones.some(f=>!p.dividir(critico,p.libre(f[n].numerador)).resto.length))return false;
    } else {
      if(contradicciones.length||g.particular.length!==n||g.baseNucleo.length!==n-pivotes.length||(g.tipo==="unica")!==(pivotes.length===n))return false;
      const libres=Array.from({length:n},(_,j)=>j).filter(j=>!pivotes.includes(j));
      for(const [indice,f] of [g.particular,...g.baseNucleo].entries()) {
        const vector=matriz([f],1,n,c,critico)[0];
        for(let i=0;i<m;i++){const s=vector.reduce((s,q,j)=>c.suma(s,c.producto(A[i][j],q)),c.polinomio([]));if(!c.iguales(s,indice===0?A[i][n]:c.polinomio([])))return false;}
        for(let j=0;j<libres.length;j++)if(!c.iguales(vector[libres[j]],c.polinomio(indice===j+1?[UNO]:[])))return false;
      }
    }
    return v.excepciones.every(e=>verificarLinealAlgebraico(e.parametro,a,b,e.solucion,{recursos:p.r}));
  });
  return r.estado==="calculado"&&r.valor;
}
