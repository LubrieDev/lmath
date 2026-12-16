import type {Algebraico} from "../numeros/algebraico";
import type {Polinomio} from "../../math/polinomio";
import {UNO} from "../../math/racional";
import {CampoRaizReal} from "./campoAlgebraico";
import {conRecursos,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {FalloProveedor,type OpcionesExactas} from "../transformar/exactos/recursos";
export type MatrizCampoAlgebraico=readonly (readonly Polinomio[])[];
export interface CertificadoLinealAlgebraico {
  readonly reducida:MatrizCampoAlgebraico; readonly transformacion:MatrizCampoAlgebraico;
  readonly inversaTransformacion:MatrizCampoAlgebraico; readonly pivotes:readonly number[];
}
export type LinealAlgebraicoExacto={readonly rango:number;readonly certificado:CertificadoLinealAlgebraico} & (
  | {readonly tipo:"unica"|"familia";readonly particular:readonly Polinomio[];readonly baseNucleo:readonly (readonly Polinomio[])[]}
  | {readonly tipo:"incompatible"}
);
function matriz(a:MatrizCampoAlgebraico,m:number,n:number,c:CampoRaizReal):Polinomio[][] {
  if(a.length!==m || a.some(f=>f.length!==n)) throw new FalloProveedor("entrada-invalida","matriz algebraica irregular");
  c.p.r.reservar(m*n);return a.map(f=>f.map(q=>c.entrada(q)));
}
function original(a:MatrizCampoAlgebraico,b:readonly Polinomio[],c:CampoRaizReal):Polinomio[][] {
  const m=a.length,n=a[0]?.length??0;
  if(!m || !n || b.length!==m) throw new FalloProveedor("entrada-invalida","dimensiones del sistema algebraico");
  if(m>12 || n>12) throw new FalloProveedor("no-soportado","sistema algebraico de dimensión mayor que 12");
  const A=matriz(a,m,n,c);c.p.r.reservar(m);
  return A.map((f,i)=>[...f,c.entrada(b[i])]);
}
function identidad(n:number,c:CampoRaizReal):Polinomio[][] {
  c.p.r.reservar(n*n);return Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?[UNO]:[]));
}
/** RREF sobre Q(α). Las coordenadas son representantes polinómicos en la raíz
 * seleccionada; los parámetros de la familia recorren R, no solo Q(α). */
export function resolverLinealAlgebraico(raiz:Algebraico,a:MatrizCampoAlgebraico,b:readonly Polinomio[],opciones:OpcionesExactas={}):ResultadoExacto<LinealAlgebraicoExacto> {
  return conRecursos(opciones,p=>{
    const c=new CampoRaizReal(raiz,p),t=original(a,b,c),m=t.length,n=t[0].length-1,e=identidad(m,c),inv=identidad(m,c),pivotes:number[]=[];
    let fila=0;
    for(let col=0;col<n && fila<m;col++) {
      p.r.paso();const pivotFila=t.findIndex((f,i)=>i>=fila && !c.cero(f[col]));if(pivotFila<0)continue;
      [t[fila],t[pivotFila]]=[t[pivotFila],t[fila]];[e[fila],e[pivotFila]]=[e[pivotFila],e[fila]];
      for(const f of inv)[f[fila],f[pivotFila]]=[f[pivotFila],f[fila]];
      const pivot=t[fila][col],inverso=c.inverso(pivot);
      for(let j=0;j<=n;j++)t[fila][j]=c.producto(t[fila][j],inverso);
      for(let j=0;j<m;j++){e[fila][j]=c.producto(e[fila][j],inverso);inv[j][fila]=c.producto(inv[j][fila],pivot);}
      for(let i=0;i<m;i++) {
        if(i===fila || c.cero(t[i][col]))continue;const k=t[i][col];
        for(let j=0;j<=n;j++)t[i][j]=c.resta(t[i][j],c.producto(k,t[fila][j]));
        for(let j=0;j<m;j++)e[i][j]=c.resta(e[i][j],c.producto(k,e[fila][j]));
        for(let j=0;j<m;j++)inv[j][fila]=c.suma(inv[j][fila],c.producto(k,inv[j][i]));
      }
      pivotes.push(col);fila++;
    }
    const certificado={reducida:t,transformacion:e,inversaTransformacion:inv,pivotes},comun={rango:fila,certificado};
    if(t.some(f=>f.slice(0,n).every(q=>c.cero(q)) && !c.cero(f[n])))return {...comun,tipo:"incompatible" as const};
    p.r.reservar(n);const particular:Polinomio[]=Array.from({length:n},()=>[]),baseNucleo:Polinomio[][]=[];
    pivotes.forEach((j,i)=>{particular[j]=t[i][n];});
    for(let j=0;j<n;j++){if(pivotes.includes(j))continue;p.r.reservar(n);const v:Polinomio[]=Array.from({length:n},()=>[]);v[j]=[UNO];pivotes.forEach((col,i)=>{v[col]=c.resta([],t[i][j]);});baseNucleo.push(v);}
    return {...comun,tipo:baseNucleo.length?"familia" as const:"unica" as const,particular,baseNucleo};
  });
}
/** Identidades E*E^-1=I y E*[A|b]=R, estructura RREF y coordenadas libres de
 * identidad prueban equivalencia y completitud sin volver a reducir filas. */
export function verificarLinealAlgebraico(raiz:Algebraico,a:MatrizCampoAlgebraico,b:readonly Polinomio[],v:LinealAlgebraicoExacto,opciones:OpcionesExactas={}):boolean {
  const r=conRecursos(opciones,p=>{
    const c=new CampoRaizReal(raiz,p),A=original(a,b,c),m=A.length,n=A[0].length-1,{pivotes}=v.certificado;
    if(pivotes.length>Math.min(m,n) || v.rango!==pivotes.length || pivotes.some((j,i)=>!Number.isSafeInteger(j)||j<0||j>=n||(i>0&&j<=pivotes[i-1])))return false;
    const t=matriz(v.certificado.reducida,m,n+1,c),e=matriz(v.certificado.transformacion,m,m,c),inv=matriz(v.certificado.inversaTransformacion,m,m,c);
    const entradaProducto=(a:Polinomio[][],b:Polinomio[][],i:number,j:number):Polinomio=>a[i].reduce((s,q,k)=>c.suma(s,c.producto(q,b[k][j])),[] as Polinomio);
    for(let i=0;i<m;i++) {
      for(let j=0;j<m;j++)if(!c.iguales(entradaProducto(e,inv,i,j),i===j?[UNO]:[]))return false;
      for(let j=0;j<=n;j++)if(!c.iguales(entradaProducto(e,A,i,j),t[i][j]))return false;
    }
    for(let i=0;i<pivotes.length;i++){const col=pivotes[i];if(t[i].slice(0,col).some(q=>!c.cero(q)))return false;for(let j=0;j<m;j++)if(!c.iguales(t[j][col],i===j?[UNO]:[]))return false;}
    if(t.slice(pivotes.length).some(f=>f.slice(0,n).some(q=>!c.cero(q))))return false;
    const incompatible=t.some(f=>f.slice(0,n).every(q=>c.cero(q)) && !c.cero(f[n]));
    if(v.tipo==="incompatible")return incompatible;
    if(incompatible || v.particular.length!==n || v.baseNucleo.length!==n-pivotes.length || (v.tipo==="unica")!==(pivotes.length===n))return false;
    const libres=Array.from({length:n},(_,j)=>j).filter(j=>!pivotes.includes(j));
    for(const [indice,f] of [v.particular,...v.baseNucleo].entries()) {
      if(f.length!==n)return false;const vector=f.map(q=>c.entrada(q));
      for(let i=0;i<m;i++){const s=vector.reduce((s,q,j)=>c.suma(s,c.producto(A[i][j],q)),[] as Polinomio);if(!c.iguales(s,indice===0?A[i][n]:[]))return false;}
      for(let j=0;j<libres.length;j++)if(!c.iguales(vector[libres[j]],indice===j+1?[UNO]:[]))return false;
    }
    return true;
  });
  return r.estado==="calculado" && r.valor;
}
